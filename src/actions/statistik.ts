"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { auditLog } from "@/lib/audit";
import { AuthError, fortbildungScope, requireRole, type SessionUser } from "@/lib/auth";
import { pruefeBezirk } from "@/lib/bezirke";
import { berlinIsoDatum, fromDatetimeLocalValue } from "@/lib/datetime";
import { prisma } from "@/lib/prisma";
import { normalisiereSchlagwortListe, schlagwortSchluessel } from "@/lib/schlagwort";
import { jahresZeitraum, zaehltFuerStatistik } from "@/lib/statistik";
import type { FormularState } from "@/lib/validation/fortbildung";
import {
  STATISTIK_KATEGORIEN,
  STATISTIK_TAGE_MAX,
  bogenFuerOrganisationsform,
  istStatistikBogen,
  istStatistikKategorie,
  type StatistikBogen,
} from "@/constants/statistik";

/**
 * Schulamtsstatistik pflegen: Zuordnung der Veranstaltungen, Nachträge und
 * die Schlagworte je Statistikzeile.
 *
 * Regierung, BdB und Schulamt dürfen pflegen; BdB und Schulamt nur in ihren
 * Bezirken. Jede Aktion prüft Rolle und Bezirk selbst.
 */
async function verwaltung(): Promise<SessionUser | FormularState> {
  try {
    return await requireRole("RVS", "ADMIN", "SCHULAMT");
  } catch (error) {
    if (error instanceof AuthError) return { fehler: { _: error.message } };
    throw error;
  }
}

function istFehler(wert: SessionUser | FormularState): wert is FormularState {
  return !("role" in wert);
}

const Ganzzahl = (meldung: string, max: number) =>
  z.string().trim().regex(/^\d{1,6}$/, meldung).transform(Number).refine((zahl) => zahl <= max, meldung);

/** Dauer in Tagen in halben Schritten (drei Nachmittage = 1,5). Komma und Punkt sind erlaubt. */
const Tage = z.string().trim().regex(/^\d{1,2}([.,][05])?$/, `Bitte die Dauer in halben Tagen zwischen 0,5 und ${STATISTIK_TAGE_MAX} angeben, zum Beispiel 0,5 oder 1,5.`)
  .transform((wert) => Number(wert.replace(",", ".")))
  .refine((tage) => tage >= 0.5 && tage <= STATISTIK_TAGE_MAX,
    `Bitte die Dauer in halben Tagen zwischen 0,5 und ${STATISTIK_TAGE_MAX} angeben, zum Beispiel 0,5 oder 1,5.`);

function ersterFehler(error: z.ZodError): FormularState {
  const problem = error.issues[0]!;
  return { fehler: { [problem.path.join(".") || "_"]: problem.message } };
}

// ---------------------------------------------------------------------------
// Angaben an einer Veranstaltung
// ---------------------------------------------------------------------------

const AngabenSchema = z.object({
  kategorie: z.string().trim().max(40),
  tage: z.union([z.literal(""), Tage]),
  inklusion: z.boolean(),
  teilnehmer: z.union([z.literal(""), Ganzzahl("Bitte eine Teilnehmerzahl zwischen 0 und 5000 angeben.", 5000)]),
});

/**
 * Speichert Zeile, Dauer, Inklusionskennzeichen und — falls angegeben — die
 * Teilnehmerzahl einer Veranstaltung. Leere Felder bedeuten „automatisch“
 * (Zeile, Dauer) beziehungsweise „unverändert“ (Teilnehmerzahl).
 */
export async function speichereStatistikAngaben(
  fortbildungId: string,
  _bisher: FormularState,
  formData: FormData,
): Promise<FormularState> {
  const user = await verwaltung();
  if (istFehler(user)) return user;

  const geparst = AngabenSchema.safeParse({
    kategorie: formData.get("kategorie")?.toString() ?? "",
    tage: formData.get("tage")?.toString().trim() ?? "",
    inklusion: formData.get("inklusion") === "on",
    teilnehmer: formData.get("teilnehmer")?.toString().trim() ?? "",
  });
  if (!geparst.success) return ersterFehler(geparst.error);

  const fortbildung = await prisma.fortbildung.findFirst({
    where: { AND: [{ id: fortbildungId }, fortbildungScope(user)] },
    select: { id: true, organisationsform: true, status: true, quelle: true, ende: true, tnTatsaechlich: true },
  });
  if (!fortbildung) return { fehler: { _: "Diese Veranstaltung gibt es nicht mehr oder sie liegt außerhalb Ihres Bereichs." } };

  const bogen = bogenFuerOrganisationsform(fortbildung.organisationsform);
  if (!bogen) return { fehler: { _: "ALP-Lehrgänge gehören nicht zur Schulamtsstatistik." } };
  const { kategorie, tage, inklusion, teilnehmer } = geparst.data;
  if (kategorie && !istStatistikKategorie(bogen, kategorie)) {
    return { fehler: { kategorie: "Diese Zeile gibt es auf dem Bogen nicht." } };
  }

  const meldetTeilnehmer = teilnehmer !== "" && teilnehmer !== fortbildung.tnTatsaechlich;
  if (meldetTeilnehmer && !zaehltFuerStatistik(fortbildung, new Date())) {
    return { fehler: { teilnehmer: "Eine Teilnehmerzahl lässt sich erst nach der Veranstaltung melden." } };
  }

  await prisma.fortbildung.update({
    where: { id: fortbildung.id, AND: [fortbildungScope(user)] },
    data: {
      statistikKategorie: kategorie || null,
      statistikTage: tage === "" ? null : tage,
      inklusion,
      ...(meldetTeilnehmer ? { tnTatsaechlich: teilnehmer, tnGemeldetAm: new Date(), tnGemeldetVonId: user.id } : {}),
    },
  });
  await auditLog({
    userId: user.id, aktion: "UPDATE", entitaet: "Fortbildung", entitaetId: fortbildung.id,
    details: { statistik: { kategorie: kategorie || null, tage: tage === "" ? null : tage, inklusion }, ...(meldetTeilnehmer ? { tnTatsaechlich: teilnehmer } : {}) },
  });

  revalidatePath("/admin/statistik");
  if (meldetTeilnehmer) revalidatePath("/admin", "layout");
  return { erfolg: true, meldung: "Gespeichert." };
}

// ---------------------------------------------------------------------------
// Nachträge
// ---------------------------------------------------------------------------

const NachtragSchema = z.object({
  bezirkId: z.string().uuid("Bitte ein Schulamt auswählen."),
  jahr: z.string().regex(/^\d{4}$/, "Bitte ein gültiges Jahr auswählen.").transform(Number),
  bogen: z.string().refine(istStatistikBogen, "Bitte einen Bogen auswählen."),
  kategorie: z.string().trim().min(1, "Bitte eine Zeile auswählen.").max(40),
  tage: Tage,
  anzahl: Ganzzahl("Bitte eine Anzahl zwischen 1 und 2000 angeben.", 2000).refine((zahl) => zahl >= 1, "Bitte eine Anzahl zwischen 1 und 2000 angeben."),
  teilnehmer: Ganzzahl("Bitte eine Teilnehmerzahl zwischen 0 und 100000 angeben.", 100000),
  davonWochenende: z.union([z.literal("").transform(() => 0), Ganzzahl("Bitte eine gültige Anzahl am Wochenende angeben.", 2000)]),
  inklusion: z.boolean(),
  mehrereTermine: z.boolean(),
  datum: z.string().trim(),
  thema: z.string().trim().max(200).transform((wert) => wert || null),
  ort: z.string().trim().max(150).transform((wert) => wert || null),
  bemerkung: z.string().trim().max(500).transform((wert) => wert || null),
});

/** Legt einen Nachtrag an oder ändert ihn. */
export async function speichereStatistikNachtrag(
  id: string | null,
  _bisher: FormularState,
  formData: FormData,
): Promise<FormularState> {
  const user = await verwaltung();
  if (istFehler(user)) return user;

  const text = (name: string) => formData.get(name)?.toString() ?? "";
  const geparst = NachtragSchema.safeParse({
    bezirkId: text("bezirkId"), jahr: text("jahr"), bogen: text("bogen"), kategorie: text("kategorie"),
    tage: text("tage"), anzahl: text("anzahl") || "1", teilnehmer: text("teilnehmer"),
    davonWochenende: text("davonWochenende").trim(), inklusion: formData.get("inklusion") === "on",
    mehrereTermine: formData.get("mehrereTermine") === "on",
    datum: text("datum"), thema: text("thema"), ort: text("ort"), bemerkung: text("bemerkung"),
  });
  if (!geparst.success) return ersterFehler(geparst.error);
  const daten = geparst.data;
  const bogen = daten.bogen as StatistikBogen;

  if (!istStatistikKategorie(bogen, daten.kategorie)) return { fehler: { kategorie: "Diese Zeile gibt es auf dem gewählten Bogen nicht." } };
  if (daten.davonWochenende > daten.anzahl) return { fehler: { davonWochenende: "Am Wochenende können nicht mehr Veranstaltungen liegen als insgesamt." } };

  let datum: Date | null = null;
  if (daten.datum) {
    // Der Kalendertag wird als reines Datum gespeichert; geprüft wird er als Berliner Tag.
    const geprueft = /^\d{4}-\d{2}-\d{2}$/.test(daten.datum) ? fromDatetimeLocalValue(`${daten.datum}T12:00`) : null;
    if (!geprueft || berlinIsoDatum(geprueft) !== daten.datum) return { fehler: { datum: "Bitte ein gültiges Datum eingeben." } };
    try {
      const { start, ende } = jahresZeitraum(daten.jahr);
      if (geprueft < start || geprueft >= ende) return { fehler: { datum: `Das Datum muss im Jahr ${daten.jahr} liegen.` } };
    } catch (error) {
      return { fehler: { jahr: (error as Error).message } };
    }
    datum = new Date(`${daten.datum}T00:00:00Z`);
  } else {
    try { jahresZeitraum(daten.jahr); } catch (error) { return { fehler: { jahr: (error as Error).message } }; }
  }

  try {
    await pruefeBezirk(user, daten.bezirkId);
  } catch (error) {
    if (error instanceof AuthError) return { fehler: { bezirkId: error.message } };
    throw error;
  }

  const werte = {
    bezirkId: daten.bezirkId, jahr: daten.jahr, bogen, kategorie: daten.kategorie, tage: daten.tage,
    anzahl: daten.anzahl, teilnehmer: daten.teilnehmer,
    davonWochenende: bogen === "SCHILF" ? daten.davonWochenende : 0,
    inklusion: bogen === "LFB" && daten.inklusion,
    mehrereTermine: bogen === "SCHILF" && daten.mehrereTermine,
    datum, thema: daten.thema, ort: daten.ort, bemerkung: daten.bemerkung,
  };

  let gespeichertId = id;
  if (id) {
    // Auch der bisherige Bezirk muss im eigenen Bereich liegen.
    const geaendert = await prisma.statistikNachtrag.updateMany({
      where: { id, ...(user.role === "RVS" ? {} : { bezirkId: { in: user.bezirkIds } }) },
      data: werte,
    });
    if (geaendert.count === 0) return { fehler: { _: "Diesen Nachtrag gibt es nicht mehr oder er liegt außerhalb Ihres Bereichs." } };
  } else {
    gespeichertId = (await prisma.statistikNachtrag.create({ data: { ...werte, erstelltVonId: user.id }, select: { id: true } })).id;
  }

  await auditLog({ userId: user.id, aktion: id ? "UPDATE" : "CREATE", entitaet: "StatistikNachtrag", entitaetId: gespeichertId, details: { jahr: daten.jahr, bogen, kategorie: daten.kategorie } });
  revalidatePath("/admin/statistik");
  return { erfolg: true, meldung: id ? "Nachtrag gespeichert." : "Nachtrag angelegt." };
}

export async function loescheStatistikNachtrag(id: string): Promise<void> {
  const user = await requireRole("RVS", "ADMIN", "SCHULAMT");
  const geloescht = await prisma.statistikNachtrag.deleteMany({
    where: { id, ...(user.role === "RVS" ? {} : { bezirkId: { in: user.bezirkIds } }) },
  });
  if (geloescht.count === 0) throw new AuthError("Für diesen Nachtrag fehlt die Berechtigung.");
  await auditLog({ userId: user.id, aktion: "DELETE", entitaet: "StatistikNachtrag", entitaetId: id });
  revalidatePath("/admin/statistik");
}

// ---------------------------------------------------------------------------
// Schlagworte je Statistikzeile
// ---------------------------------------------------------------------------

/**
 * Ersetzt die Schlagwort-Zuordnung eines Bezirks vollständig.
 *
 * Erwartet je Zeile ein Feld `<Bogen>:<Zeile>` mit durch Komma oder
 * Zeilenumbruch getrennten Schlagworten. Die Begriffe werden zusätzlich als
 * Schlagworte angelegt, damit sie im Formular und für den FIBS-Abgleich zur
 * Verfügung stehen. Ob FIBS danach sucht, entscheidet weiterhin die RvS.
 */
export async function speichereStatistikSchlagworte(
  bezirkId: string,
  _bisher: FormularState,
  formData: FormData,
): Promise<FormularState> {
  const user = await verwaltung();
  if (istFehler(user)) return user;
  try {
    await pruefeBezirk(user, bezirkId);
  } catch (error) {
    if (error instanceof AuthError) return { fehler: { _: error.message } };
    throw error;
  }

  const zeilen: Array<{ bogen: StatistikBogen; kategorie: string; schlagwort: string; normalisiert: string }> = [];
  for (const bogen of Object.keys(STATISTIK_KATEGORIEN) as StatistikBogen[]) {
    const vergeben = new Map<string, string>();
    for (const { value, label } of STATISTIK_KATEGORIEN[bogen]) {
      const roh = formData.get(`${bogen}:${value}`)?.toString() ?? "";
      if (roh.length > 2000) return { fehler: { _: "Die Eingabe ist zu lang." } };
      for (const schlagwort of normalisiereSchlagwortListe(roh.split(/[,;\n]/))) {
        if (schlagwort.length < 2 || schlagwort.length > 60) {
          return { fehler: { _: `„${schlagwort}“: Schlagworte brauchen 2 bis 60 Zeichen.` } };
        }
        const normalisiert = schlagwortSchluessel(schlagwort);
        const andere = vergeben.get(normalisiert);
        if (andere) return { fehler: { _: `„${schlagwort}“ ist auf demselben Bogen bereits der Zeile „${andere}“ zugeordnet.` } };
        vergeben.set(normalisiert, label);
        zeilen.push({ bogen, kategorie: value, schlagwort, normalisiert });
      }
    }
  }
  if (zeilen.length > 200) return { fehler: { _: "Höchstens 200 Schlagworte je Schulamt." } };

  await prisma.$transaction(async (tx) => {
    await tx.statistikSchlagwort.deleteMany({ where: { bezirkId } });
    if (zeilen.length) await tx.statistikSchlagwort.createMany({ data: zeilen.map((zeile) => ({ ...zeile, bezirkId })) });
    for (const zeile of zeilen) {
      await tx.schlagwort.upsert({
        where: { normalisiert: zeile.normalisiert },
        update: {},
        create: { name: zeile.schlagwort, normalisiert: zeile.normalisiert },
      });
    }
  });

  await auditLog({ userId: user.id, aktion: "UPDATE", entitaet: "StatistikSchlagwort", entitaetId: bezirkId, details: { anzahl: zeilen.length } });
  revalidatePath("/admin/statistik");
  revalidatePath("/admin/schlagworte");
  return { erfolg: true, meldung: "Zuordnung gespeichert." };
}
