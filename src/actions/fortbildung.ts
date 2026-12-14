"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { pruefeBezirk } from "@/lib/bezirke";
import { prisma } from "@/lib/prisma";
import { AuthError, ERFASSER, darfBearbeiten, fortbildungScope, requireRole } from "@/lib/auth";
import { auditLog } from "@/lib/audit";
import { sanitizeBeschreibung, htmlZuText } from "@/lib/sanitize";
import { bildeSlug } from "@/lib/queries";
import { normalisiereSchlagwortListe, schlagwortSchluessel } from "@/lib/schlagwort";
import { istSchuljahrAbgelaufen, operativeFortbildungWhere, schuljahrBezeichnung, schuljahrFuerDatum } from "@/lib/schuljahr";
import { adminBereichUrl, einreichungenUrl, erlaubteAdminRueckkehr } from "@/lib/adminNavigation";
import {
  STATUS_FUER_REFERENTEN,
  darfFreigeben,
  type Rolle,
} from "@/constants/fortbildung";
import {
  FortbildungSchema,
  fehlendeReferentIds,
  formDataZuEingabe,
  pruefeVeroeffentlichung,
  zuFeldFehlern,
  type FormularState,
} from "@/lib/validation/fortbildung";

/**
 * Anlegen und Ändern einer Fortbildung.
 *
 * `id` wird über `.bind()` vorgegeben (siehe FortbildungForm) — leer bedeutet
 * "neu anlegen".
 */
export async function saveFortbildung(
  id: string | null,
  _bisher: FormularState,
  formData: FormData,
): Promise<FormularState> {
  let user;
  try {
    user = await requireRole(...ERFASSER);
  } catch (error) {
    if (error instanceof AuthError) return { fehler: { _: error.message } };
    throw error;
  }

  const bestehend = id
    ? await prisma.fortbildung.findUnique({
        where: { id, AND: [fortbildungScope(user)] },
        select: { id: true, titel: true, beginn: true, status: true, schilfOeffentlich: true, schuljahr: true, updatedAt: true, createdById: true },
      })
    : null;
  // Referentinnen und Referenten dürfen nur an ihre eigenen Termine.
  if (id && !bestehend) {
    return {
      fehler: { _: "Diese Fortbildung gehört nicht zu Ihren Veranstaltungen." },
    };
  }

  const konflikt = {
    fehler: { _: "Die Fortbildung wurde inzwischen geändert. Sichern Sie Ihre Eingaben und laden Sie die Seite neu, bevor Sie erneut speichern." },
  };
  if (bestehend && formData.get("bearbeitungsstand") !== bestehend.updatedAt.toISOString()) {
    return konflikt;
  }

  const eingabe = formDataZuEingabe(formData);
  const gepruefterTermin = { beginn: eingabe.beginn, ende: eingabe.ende };
  if (!id && formData.get("speicherart") === "entwurf") eingabe.status = "ENTWURF";
  const geparst = FortbildungSchema.safeParse(eingabe);
  if (!geparst.success) {
    return { fehler: zuFeldFehlern(geparst.error), gepruefterTermin };
  }

  const daten = geparst.data;
  if (!id && istSchuljahrAbgelaufen(daten.beginn)) {
    return { fehler: { beginn: "Für ein abgelaufenes Schuljahr können keine neuen Fortbildungen angelegt werden." }, gepruefterTermin };
  }
  try {
    await pruefeBezirk(user, daten.bezirkId);
  } catch (error) {
    if (error instanceof AuthError) return { fehler: { bezirkId: error.message } };
    throw error;
  }


  // --- Was diese Rolle mit dem Status tun darf ------------------------------
  if (!darfFreigeben(user.role)) {
    if (!STATUS_FUER_REFERENTEN.includes(daten.status)) {
      return {
        fehler: {
          status:
            "Das Veröffentlichen übernimmt die Administration. Bitte zur Freigabe einreichen.",
        },
      };
    }

    // Eine bereits veröffentlichte Ausschreibung darf nicht unbemerkt
    // umgeschrieben werden — sonst wäre die Freigabe wertlos.
    if (bestehend && !STATUS_FUER_REFERENTEN.includes(bestehend.status as never)) {
      return {
        fehler: {
          _: "Diese Fortbildung ist bereits freigegeben und lässt sich nur noch von der Administration ändern. Die Teilnehmerzahl können Sie bei eigenen SchiLf weiterhin unter Nachbereitung melden.",
        },
      };
    }
  }

  // --- Ort prüfen und mit dem Format abgleichen ------------------------------
  const ort = await prisma.veranstaltungsort.findUnique({
    where: { id: daten.veranstaltungsortId },
    select: { id: true, istOnline: true, aktiv: true },
  });

  if (!ort || !ort.aktiv) {
    return { fehler: { veranstaltungsortId: "Dieser Veranstaltungsort existiert nicht mehr." } };
  }

  const formatFehler = pruefeFormatUndOrt(daten.format, ort.istOnline);
  if (formatFehler) return { fehler: formatFehler };

  // --- Kompetenzcodes gegen den Rahmen prüfen -------------------------------
  const gueltigeCodes = await bekannteKompetenzCodes(daten.kompetenzen);
  const unbekannt = daten.kompetenzen.filter((code) => !gueltigeCodes.has(code));
  if (unbekannt.length > 0) {
    return {
      fehler: {
        kompetenzen: `Unbekannte Kompetenz(en): ${unbekannt.join(", ")}. Bitte die Seite neu laden.`,
      },
    };
  }

  // Erst gegen die Datenbank auflösen: Eine manipulierte, aber formal gültige
  // UUID darf die Veröffentlichungs-Pflicht nicht nur scheinbar erfüllen.
  const referentIds = await pruefeReferenten(daten.referenten, daten.bezirkId);
  const fehlendeReferenten = fehlendeReferentIds(daten.referenten, referentIds);
  if (fehlendeReferenten.length > 0) {
    return {
      fehler: {
        referenten:
          "Mindestens eine ausgewählte Referentin oder ein ausgewählter Referent ist nicht aktiv oder gehört nicht zum gewählten Bezirk. Bitte die Auswahl prüfen.",
      },
    };
  }

  const unvollstaendig = pruefeVeroeffentlichung({
    ...daten,
    referenten: referentIds,
  });
  if (unvollstaendig) return { fehler: unvollstaendig };

  const schlagwortIds = await schlagworteAufloesen(daten.schlagworte, daten.bezirkId);

  const beschreibungHtml = sanitizeBeschreibung(daten.beschreibungHtml);
  const beschreibungText = htmlZuText(beschreibungHtml);

  const istSchilf = daten.organisationsform === "SCHILF";
  const schilfOeffentlich = istSchilf
    && ((darfFreigeben(user.role) ? daten.schilfOeffentlich : undefined) ?? bestehend?.schilfOeffentlich ?? false);
  const auditDetails = {
    titel: daten.titel,
    status: daten.status,
    ...(istSchilf ? { schilfOeffentlich } : {}),
  };
  const basisDaten = {
    bezirkId: daten.bezirkId,
    titel: daten.titel,
    kurztitel: daten.kurztitel,
    beschreibungHtml,
    beschreibungText,
    organisationsform: daten.organisationsform,
    schilfOeffentlich,
    maxTn: daten.maxTn,
    format: daten.format,
    beginn: daten.beginn,
    ende: daten.ende,
    veranstaltungsortId: daten.veranstaltungsortId,
    schularten: daten.schularten,
    fach: daten.fach,
    niveaustufe: daten.niveaustufe ?? null,
    fibsLehrgangsnummer: daten.fibsLehrgangsnummer,
    fibsUrl: daten.fibsUrl,
    status: daten.status,
  };

  const verknuepfungen = {
    schlagworte: {
      create: schlagwortIds.map((schlagwortId) => ({ schlagwortId })),
    },
    kompetenzen: {
      create: daten.kompetenzen.map((kompetenzCode) => ({ kompetenzCode })),
    },
    referenten: {
      create: referentIds.map((referentId) => ({ referentId })),
    },
  };

  let fortbildungId: string;

  if (bestehend) {
    const id = bestehend.id;
    if (bestehend.schuljahr !== schuljahrFuerDatum(daten.beginn)) {
      return { fehler: { beginn: "Der Termin kann nicht in ein anderes Schuljahr verschoben werden. Bitte für die neue Planung eine Kopie anlegen." }, gepruefterTermin };
    }

    // Beim Schreiben zugleich Frist, Zugriff und Formularstand prüfen.
    const gespeichert = await prisma.$transaction(async (tx) => {
      const aktualisiert = await tx.fortbildung.updateMany({
        where: {
          id,
          schuljahr: bestehend.schuljahr,
          status: bestehend.status,
          updatedAt: bestehend.updatedAt,
          AND: [fortbildungScope(user), operativeFortbildungWhere()],
        },
        data: {
          ...basisDaten,
          updatedAt: new Date(Math.max(Date.now(), bestehend.updatedAt.getTime() + 1)),
          ...statusMetadaten(bestehend.status, daten.status, user),
          ...(bestehend.titel !== daten.titel || bestehend.beginn.getTime() !== daten.beginn.getTime()
            ? { slug: bildeSlug(daten.titel, daten.beginn, bestehend.id) } : {}),
        },
      });
      if (aktualisiert.count !== 1) return false;
      // Verknüpfungen erst nach dem erfolgreichen, fristgebundenen Update
      // ersetzen, damit ein abgelaufener Datensatz unverändert bleibt.
      await tx.fortbildungSchlagwort.deleteMany({ where: { fortbildungId: id } });
      await tx.fortbildungKompetenz.deleteMany({ where: { fortbildungId: id } });
      await tx.fortbildungReferent.deleteMany({ where: { fortbildungId: id } });
      await tx.fortbildungSchlagwort.createMany({ data: schlagwortIds.map((schlagwortId) => ({ fortbildungId: id, schlagwortId })) });
      await tx.fortbildungKompetenz.createMany({ data: daten.kompetenzen.map((kompetenzCode) => ({ fortbildungId: id, kompetenzCode })) });
      await tx.fortbildungReferent.createMany({ data: referentIds.map((referentId) => ({ fortbildungId: id, referentId })) });
      return true;
    });
    if (!gespeichert) return konflikt;

    fortbildungId = id;
    await auditLog({
      userId: user.id,
      aktion: "UPDATE",
      entitaet: "Fortbildung",
      entitaetId: id,
      details: auditDetails,
    });
  } else {
    fortbildungId = crypto.randomUUID();
    await prisma.fortbildung.create({
      data: {
        id: fortbildungId,
        ...basisDaten,
        ...statusMetadaten(null, daten.status, user),
        slug: bildeSlug(daten.titel, daten.beginn, fortbildungId),
        createdById: user.id,
        quelle: "MANUELL",
        ...verknuepfungen,
      },
    });
    await auditLog({
      userId: user.id,
      aktion: "CREATE",
      entitaet: "Fortbildung",
      entitaetId: fortbildungId,
      details: auditDetails,
    });
  }

  revalidatePath("/", "layout");

  const kontext = {
    bezirk: daten.bezirkId,
    schuljahr: schuljahrBezeichnung(schuljahrFuerDatum(daten.beginn)),
  };
  if (
    bestehend &&
    user.role === "REFERENT" &&
    bestehend.createdById !== user.id &&
    (!user.referentId || !referentIds.includes(user.referentId))
  ) {
    redirect(adminBereichUrl("/admin/fortbildungen?zuordnung=beendet", kontext));
  }

  const neuEingereicht = daten.status === "EINGEREICHT" && bestehend?.status !== "EINGEREICHT";
  const rueckkehrUrl = neuEingereicht
    ? einreichungenUrl(user.role, kontext)
    : erlaubteAdminRueckkehr(formData.get("rueckkehr")?.toString());
  const ziel = new URL(`/admin/fortbildungen/${fortbildungId}`, "https://intern.invalid");
  ziel.searchParams.set("gespeichert", crypto.randomUUID());
  if (rueckkehrUrl) ziel.searchParams.set("zurueck", rueckkehrUrl);
  redirect(`${ziel.pathname}${ziel.search}`);
}

/**
 * Zeitpunkte gehören zu einem Statusübergang, nicht zu jedem Speichern.
 * Sonst würde eine Textkorrektur die ursprüngliche Einreichung oder Freigabe
 * nachträglich auf den aktuellen Zeitpunkt verschieben.
 */
function statusMetadaten(
  bisher: string | null,
  naechster: string,
  user: { id: string; role: Rolle },
) {
  const daten: {
    eingereichtAm?: Date | null;
    freigegebenAm?: Date;
    freigegebenVonId?: string;
    freigabeNotiz?: null;
  } = {};

  if (naechster === "EINGEREICHT" && bisher !== "EINGEREICHT") {
    daten.eingereichtAm = new Date();
    daten.freigabeNotiz = null;
  } else if (naechster === "ENTWURF" && bisher === "EINGEREICHT") {
    daten.eingereichtAm = null;
  }

  if (
    naechster === "VEROEFFENTLICHT" &&
    bisher !== "VEROEFFENTLICHT" &&
    darfFreigeben(user.role)
  ) {
    daten.freigegebenAm = new Date();
    daten.freigegebenVonId = user.id;
    daten.freigabeNotiz = null;
  }

  return daten;
}

// ---------------------------------------------------------------------------
// Weitere Aktionen der Listenansicht
// ---------------------------------------------------------------------------

/**
 * Kopie anlegen. Wiederkehrende Formate sind der Alltagsfall — ohne diese
 * Funktion tippt das Medienteam denselben Lehrgang jedes Halbjahr neu.
 */
export async function duplizieren(id: string) {
  const user = await requireRole(...ERFASSER);
  if (!(await darfBearbeiten(user, id))) return;

  const quelle = await prisma.fortbildung.findUnique({
    where: { id, AND: [fortbildungScope(user)] },
    include: { schlagworte: true, kompetenzen: true, referenten: true },
  });
  if (!quelle) return;
  if (istSchuljahrAbgelaufen(quelle.beginn)) return;
  await pruefeBezirk(user, quelle.bezirkId);
  const referentIds = await pruefeReferenten(quelle.referenten.map((r) => r.referentId), quelle.bezirkId);

  const kopie = await prisma.fortbildung.create({
    data: {
      bezirkId: quelle.bezirkId,
      titel: `${quelle.titel} (Kopie)`,
      kurztitel: quelle.kurztitel,
      beschreibungHtml: quelle.beschreibungHtml,
      beschreibungText: quelle.beschreibungText,
      organisationsform: quelle.organisationsform,
      maxTn: quelle.maxTn,
      format: quelle.format,
      beginn: quelle.beginn,
      ende: quelle.ende,
      veranstaltungsortId: quelle.veranstaltungsortId,
      schularten: quelle.schularten,
      fach: quelle.fach,
      niveaustufe: quelle.niveaustufe,
      // FIBS-Nummer bewusst NICHT kopieren: Sie gehört zu genau einem Termin.
      status: "ENTWURF",
      quelle: "MANUELL",
      createdById: user.id,
      slug: `kopie-${crypto.randomUUID()}`,
      schlagworte: {
        create: quelle.schlagworte.map((s) => ({ schlagwortId: s.schlagwortId })),
      },
      kompetenzen: {
        create: quelle.kompetenzen.map((k) => ({ kompetenzCode: k.kompetenzCode })),
      },
      referenten: {
        create: quelle.referenten.filter((r) => referentIds.includes(r.referentId)).map((r) => ({
          referentId: r.referentId,
          rolle: r.rolle,
        })),
      },
    },
    select: { id: true },
  });

  await prisma.fortbildung.update({
    where: { id: kopie.id },
    data: { slug: bildeSlug(`${quelle.titel} Kopie`, quelle.beginn, kopie.id) },
  });

  await auditLog({
    userId: user.id,
    aktion: "CREATE",
    entitaet: "Fortbildung",
    entitaetId: kopie.id,
    details: { kopieVon: id },
  });

  redirect(`/admin/fortbildungen/${kopie.id}`);
}

export async function loeschen(id: string) {
  const user = await requireRole("RVS", "ADMIN", "SCHULAMT");

  if (!(await darfBearbeiten(user, id))) throw new AuthError("Kein Zugriff auf diese Fortbildung.");
  const fortbildung = await prisma.fortbildung.findUnique({
    where: { id, AND: [fortbildungScope(user)] },
    select: { titel: true },
  });

  await prisma.fortbildung.delete({ where: { id, AND: [fortbildungScope(user)] } });
  await auditLog({
    userId: user.id,
    aktion: "DELETE",
    entitaet: "Fortbildung",
    entitaetId: id,
    details: { titel: fortbildung?.titel },
  });

  revalidatePath("/admin", "layout");
  redirect("/admin");
}

// ---------------------------------------------------------------------------
// Hilfsfunktionen
// ---------------------------------------------------------------------------

/**
 * eSession und Präsenz müssen zum Ort passen. Ohne diese Prüfung landen
 * Online-Termine mit Schuladresse im Kalender — der häufigste Fehler beim
 * Abtippen aus der bisherigen Tabelle.
 */
function pruefeFormatUndOrt(
  format: string,
  ortIstOnline: boolean,
): Record<string, string> | null {
  if (format === "ESESSION" && !ortIstOnline) {
    return {
      veranstaltungsortId:
        "Eine eSession braucht den Veranstaltungsort ViKo (online).",
    };
  }
  if (format === "PRAESENZ" && ortIstOnline) {
    return {
      veranstaltungsortId:
        "Für eine Präsenzveranstaltung bitte einen konkreten Ort statt ViKo (online) wählen.",
    };
  }
  return null;
}

async function bekannteKompetenzCodes(codes: string[]): Promise<Set<string>> {
  if (codes.length === 0) return new Set();

  const treffer = await prisma.digCompKompetenz.findMany({
    where: { code: { in: codes }, aktiv: true },
    select: { code: true },
  });
  return new Set(treffer.map((t) => t.code));
}

/**
 * Schlagwort-Namen zu IDs auflösen und neue Begriffe anlegen.
 *
 * Die Pflicht-Schlagworte werden hier serverseitig ergänzt. Im Formular sind
 * sie zwar als nicht entfernbare Chips gesetzt, aber ein manipulierter Request
 * käme ohne sie an — und genau dann wären die Einträge in der späteren
 * FIBS-Suche nicht mehr auffindbar.
 */
async function schlagworteAufloesen(namen: string[], bezirkId: string): Promise<string[]> {
  const { pflichtSchlagworte } = await prisma.bezirk.findUniqueOrThrow({ where: { id: bezirkId }, select: { pflichtSchlagworte: true } });
  const eindeutig = normalisiereSchlagwortListe([
    ...pflichtSchlagworte,
    ...namen,
  ]);

  const ids: string[] = [];

  for (const name of eindeutig) {
    const normalisiert = schlagwortSchluessel(name);
    const schlagwort = await prisma.schlagwort.upsert({
      where: { normalisiert },
      update: {},
      create: {
        name,
        normalisiert,
        istPflicht: pflichtSchlagworte.some(
          (pflicht) => schlagwortSchluessel(pflicht) === normalisiert,
        ),
      },
      select: { id: true },
    });
    ids.push(schlagwort.id);
  }

  return ids;
}

async function pruefeReferenten(ids: string[], bezirkId: string): Promise<string[]> {
  if (ids.length === 0) return [];

  const vorhanden = await prisma.referent.findMany({
    where: { id: { in: ids }, aktiv: true, bezirke: { some: { id: bezirkId, aktiv: true } } },
    select: { id: true },
  });
  return vorhanden.map((r) => r.id);
}
