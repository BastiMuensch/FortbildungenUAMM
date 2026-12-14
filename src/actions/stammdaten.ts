"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { AuthError, referentScope, requireRole } from "@/lib/auth";
import { pruefeBezirk } from "@/lib/bezirke";
import { auditLog } from "@/lib/audit";
import { zuFeldFehlern, type FormularState } from "@/lib/validation/fortbildung";
import { normalisiereSchlagwort, schlagwortSchluessel } from "@/lib/schlagwort";
import { sperreNamensfreigabe, schreibeNamensfreigabe } from "@/lib/namensfreigabeSpeicher";

/**
 * Stammdaten: Referenten, Schlagworte, Veranstaltungsorte.
 *
 * Alle Aktionen prüfen die Rolle selbst — Server Actions sind eigene
 * Endpunkte, der Guard im Layout schützt sie nicht.
 */

async function rolle() {
  return requireRole("RVS", "ADMIN", "SCHULAMT");
}

function alsFehler(error: unknown): FormularState | null {
  return error instanceof AuthError ? { fehler: { _: error.message } } : null;
}

// ---------------------------------------------------------------------------
// Referenten
// ---------------------------------------------------------------------------

const ReferentSchema = z.object({
  vorname: z.string().trim().min(1, "Bitte den Vornamen angeben.").max(80),
  nachname: z.string().trim().min(1, "Bitte den Nachnamen angeben.").max(80),
  organisation: z.string().trim().max(120).optional().transform((w) => w || null),
  email: z
    .string()
    .trim()
    .optional()
    .transform((w) => w || null)
    .refine(
      (w) => w === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(w),
      "Bitte eine gültige E-Mail-Adresse eingeben.",
    ),
  notiz: z.string().trim().max(1000).optional().transform((w) => w || null),
});

export async function speichereReferent(
  id: string | null,
  _bisher: FormularState,
  formData: FormData,
): Promise<FormularState> {
  let user;
  try {
    user = await rolle();
  } catch (error) {
    const fehler = alsFehler(error);
    if (fehler) return fehler;
    throw error;
  }

  const geparst = ReferentSchema.safeParse({
    vorname: formData.get("vorname") ?? "",
    nachname: formData.get("nachname") ?? "",
    organisation: formData.get("organisation") ?? "",
    email: formData.get("email") ?? "",
    notiz: formData.get("notiz") ?? "",
  });

  if (!geparst.success) return { fehler: zuFeldFehlern(geparst.error) };

  const wirdAngelegt = id === null;
  const bezirkIds = [...new Set(formData.getAll("bezirkId").map(String).filter(Boolean))];
  if (bezirkIds.length === 0) return { fehler: { _: "Bitte mindestens einen Bezirk zuordnen." } };
  try {
    await Promise.all(bezirkIds.map((bezirkId) => pruefeBezirk(user, bezirkId)));
  } catch (error) {
    if (error instanceof AuthError) return { fehler: { _: error.message } };
    throw error;
  }

  if (id) {
    const referentId = id;
    const gespeichert = await prisma.$transaction(async (tx) => {
      await sperreNamensfreigabe(tx, referentId);
      const vorhanden = await tx.referent.findFirst({
        where: { AND: [{ id: referentId }, referentScope(user)] },
        select: { vorname: true, nachname: true, oeffentlichSichtbar: true },
      });
      if (!vorhanden) return false;
      // Der Verwaltung übermittelte Sichtbarkeitswerte werden niemals übernommen.
      await tx.referent.update({
        where: { id: referentId, AND: [referentScope(user)] },
        data: {
          ...geparst.data,
          bezirke: user.role === "RVS"
            ? { set: bezirkIds.map((id) => ({ id })) }
            : {
                disconnect: user.bezirkIds.filter((id) => !bezirkIds.includes(id)).map((id) => ({ id })),
                connect: bezirkIds.map((id) => ({ id })),
              },
        },
      });
      if (vorhanden.oeffentlichSichtbar &&
          (vorhanden.vorname !== geparst.data.vorname || vorhanden.nachname !== geparst.data.nachname)) {
        // Eine Namensänderung veröffentlicht keinen neuen Namen unter alter Zustimmung.
        await schreibeNamensfreigabe(tx, referentId, user.id, "GESTOPPT");
      }
      return true;
    });
    if (!gespeichert) return { fehler: { _: "Für diese Person fehlt die Berechtigung." } };
  } else {
    const neu = await prisma.referent.create({
      data: { ...geparst.data, bezirke: { connect: bezirkIds.map((id) => ({ id })) } },
    });
    id = neu.id;
  }

  await auditLog({
    userId: user.id,
    aktion: wirdAngelegt ? "CREATE" : "UPDATE",
    entitaet: "Referent",
    entitaetId: id,
  });

  revalidatePath("/", "layout");
  return { erfolg: true, meldung: "Gespeichert." };
}

/**
 * Referenten werden deaktiviert statt gelöscht, solange sie an Fortbildungen
 * hängen oder Einwilligungsnachweise bestehen. Deren Aufbewahrung und spätere
 * Löschung werden im Löschkonzept gesondert geregelt.
 */
export async function entferneReferent(id: string): Promise<void> {
  const user = await requireRole("RVS", "ADMIN", "SCHULAMT");

  const referent = await prisma.referent.findFirst({
    where: { AND: [{ id }, referentScope(user)] },
    select: { id: true, bezirke: { select: { id: true } } },
  });
  if (!referent) throw new AuthError("Für diese Person fehlt die Berechtigung.");

  // Ein BdB kann nur die eigene Bezirksmitgliedschaft entfernen. Das schützt
  // geteilte Referentenkonten und deren Historie in anderen Bezirken.
  if (user.role !== "RVS") {
    const eigeneBezirkIds = referent.bezirke
      .map((bezirk) => bezirk.id)
      .filter((id) => user.bezirkIds.includes(id));
    if (eigeneBezirkIds.length === 0) throw new AuthError("Für diese Person fehlt die Berechtigung.");
    await prisma.referent.update({
      where: { id },
      data: { bezirke: { disconnect: eigeneBezirkIds.map((id) => ({ id })) } },
    });
    await auditLog({
      userId: user.id,
      aktion: "UPDATE",
      entitaet: "Referent",
      entitaetId: id,
      details: { bezirkzuordnungEntfernt: eigeneBezirkIds },
    });
    revalidatePath("/admin/referenten");
    return;
  }

  const [anzahl, nachweise] = await Promise.all([
    prisma.fortbildungReferent.count({ where: { referentId: id } }),
    prisma.namensfreigabeNachweis.count({ where: { referentId: id } }),
  ]);

  if (anzahl > 0 || nachweise > 0) {
    await prisma.referent.update({ where: { id }, data: { aktiv: false } });
    await auditLog({
      userId: user.id,
      aktion: "UPDATE",
      entitaet: "Referent",
      entitaetId: id,
      details: { deaktiviert: true, zuordnungen: anzahl },
    });
  } else {
    await prisma.referent.delete({ where: { id } });
    await auditLog({
      userId: user.id,
      aktion: "DELETE",
      entitaet: "Referent",
      entitaetId: id,
    });
  }

  revalidatePath("/", "layout");
}

// ---------------------------------------------------------------------------
// Schlagworte
// ---------------------------------------------------------------------------

export async function speichereSchlagwort(
  _bisher: FormularState,
  formData: FormData,
): Promise<FormularState> {
  try {
    await rolle();
  } catch (error) {
    const fehler = alsFehler(error);
    if (fehler) return fehler;
    throw error;
  }

  const name = normalisiereSchlagwort((formData.get("name") ?? "").toString());
  if (name.length < 2) {
    return { fehler: { name: "Ein Schlagwort braucht mindestens 2 Zeichen." } };
  }
  if (name.length > 60) {
    return { fehler: { name: "Ein Schlagwort darf höchstens 60 Zeichen haben." } };
  }

  const normalisiert = schlagwortSchluessel(name);
  const vorhanden = await prisma.schlagwort.findUnique({ where: { normalisiert } });
  if (vorhanden) return { fehler: { name: "Dieses Schlagwort gibt es bereits." } };

  await prisma.schlagwort.create({ data: { name, normalisiert } });
  revalidatePath("/admin/schlagworte");
  return { erfolg: true, meldung: `„${name}" wurde angelegt.` };
}

/** Steuert, mit welchen Begriffen der FIBS-Import sucht. */
export async function setzeFibsSuche(id: string, aktiv: boolean): Promise<void> {
  await requireRole("RVS");
  await prisma.schlagwort.update({ where: { id }, data: { fuerFibsImport: aktiv } });
  revalidatePath("/admin/schlagworte");
}

export async function entferneSchlagwort(id: string): Promise<void> {
  const user = await requireRole("RVS");

  const schlagwort = await prisma.schlagwort.findUnique({ where: { id } });
  // Pflicht-Schlagworte sind Teil der fachlichen Festlegung des Schulamts und
  // werden von der Server Action ohnehin immer wieder angehängt.
  if (!schlagwort || schlagwort.istPflicht) return;

  await prisma.schlagwort.delete({ where: { id } });
  await auditLog({
    userId: user.id,
    aktion: "DELETE",
    entitaet: "Schlagwort",
    entitaetId: id,
    details: { name: schlagwort.name },
  });

  revalidatePath("/admin/schlagworte");
}

// ---------------------------------------------------------------------------
// Veranstaltungsorte
// ---------------------------------------------------------------------------

const OrtSchema = z.object({
  name: z.string().trim().min(2, "Bitte den Namen des Ortes angeben.").max(150),
  ort: z.string().trim().max(100).optional().transform((w) => w || null),
  strasse: z.string().trim().max(150).optional().transform((w) => w || null),
  schulnummer: z.string().trim().max(20).optional().transform((w) => w || null),
  schulamtId: z.string().uuid("Bitte ein gültiges Schulamt auswählen.").nullable(),
});

export async function speichereOrt(
  _bisher: FormularState,
  formData: FormData,
): Promise<FormularState> {
  let user;
  try {
    user = await requireRole("RVS", "ADMIN", "SCHULAMT");
  } catch (error) {
    const fehler = alsFehler(error);
    if (fehler) return fehler;
    throw error;
  }

  const geparst = OrtSchema.safeParse({
    name: formData.get("name") ?? "",
    ort: formData.get("ort") ?? "",
    strasse: formData.get("strasse") ?? "",
    schulnummer: formData.get("schulnummer") ?? "",
    schulamtId: formData.get("schulamtId") || null,
  });

  if (!geparst.success) return { fehler: zuFeldFehlern(geparst.error) };

  if (geparst.data.schulnummer && !geparst.data.schulamtId) return { fehler: { schulamtId: "Bitte für die Schule ein Schulamt auswählen." } };
  if (geparst.data.schulamtId) {
    try { await pruefeBezirk(user, geparst.data.schulamtId); }
    catch (error) { if (error instanceof AuthError) return { fehler: { schulamtId: error.message } }; throw error; }
  }
  const vorhanden = await prisma.veranstaltungsort.findFirst({
    where: { name: geparst.data.name, ort: geparst.data.ort },
  });
  if (vorhanden) return { fehler: { name: "Diesen Ort gibt es bereits." } };

  await prisma.veranstaltungsort.create({ data: geparst.data });
  revalidatePath("/admin/orte");
  return { erfolg: true, meldung: `„${geparst.data.name}" wurde angelegt.` };
}

/**
 * Orte werden nur stillgelegt, nie gelöscht: An ihnen hängen vergangene
 * Fortbildungen, deren Ortsangabe erhalten bleiben muss.
 */
export async function setzeOrtAktiv(id: string, aktiv: boolean): Promise<void> {
  await rolle();
  await prisma.veranstaltungsort.update({ where: { id }, data: { aktiv } });
  revalidatePath("/admin/orte");
}
