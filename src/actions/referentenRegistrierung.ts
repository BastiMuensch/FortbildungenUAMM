"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { AuthError, requireRole, setSessionCookie, signToken } from "@/lib/auth";
import { pruefeBezirk } from "@/lib/bezirke";
import { createRateLimiter, getClientIp } from "@/lib/rateLimit";
import { REGISTRIERUNG_STANDARD_NUTZUNGEN } from "@/constants/registrierung";
import {
  erzeugeReferentenRegistrierungslink,
  hashRegistrierungsToken,
  pruefeReferentenRegistrierungslink,
  referentenRegistrierungsLink,
} from "@/lib/referentenRegistrierung";
import type { FormularState } from "@/lib/validation/fortbildung";
import { leseNamensentscheidung } from "@/lib/namensfreigabe";
import { schreibeNamensfreigabe } from "@/lib/namensfreigabeSpeicher";

const RegistrierungsSchema = z.object({
  vorname: z.string().trim().min(2, "Bitte den Vornamen angeben.").max(80),
  nachname: z.string().trim().min(2, "Bitte den Nachnamen angeben.").max(80),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .refine(
      (wert) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(wert),
      "Bitte eine gültige E-Mail-Adresse eingeben.",
    ),
  passwort: z
    .string()
    .min(12, "Das Passwort muss mindestens 12 Zeichen haben.")
    .max(200, "Das Passwort ist zu lang."),
  wiederholung: z.string(),
  token: z.string().min(40).max(200),
});

/** Getrennte Limits für den öffentlichen, wiederverwendbaren Link. */
const proIp = createRateLimiter(10, 15 * 60);
const proLink = createRateLimiter(30, 15 * 60);

export interface ReferentenRegistrierungslinkState extends FormularState {
  link?: string;
  gueltigBis?: string;
}

const LinkSchema = z.object({
  bezirkId: z.string().uuid("Bitte einen Bezirk auswählen."),
  maxNutzungen: z.coerce
    .number()
    .int()
    .min(1, "Mindestens eine Registrierung erlauben.")
    .max(100, "Höchstens 100 Registrierungen pro Link erlauben."),
});

/**
 * Erzeugt den einen aktuell gültigen allgemeinen Registrierungslink.
 * Die Berechtigung wird in der Action selbst geprüft, nicht nur in der UI.
 */
export async function generiereReferentenRegistrierungslink(
  _bisher: ReferentenRegistrierungslinkState,
  formData: FormData,
): Promise<ReferentenRegistrierungslinkState> {
  let user;
  try {
    user = await requireRole("RVS", "ADMIN", "SCHULAMT");
  } catch (error) {
    if (error instanceof AuthError) return { fehler: { _: error.message } };
    throw error;
  }

  const eingabe = LinkSchema.safeParse({
    bezirkId: formData.get("bezirkId") ?? "",
    maxNutzungen:
      formData.get("maxNutzungen") ?? REGISTRIERUNG_STANDARD_NUTZUNGEN,
  });
  if (!eingabe.success) {
    return {
      fehler: { maxNutzungen: eingabe.error.issues[0]?.message ?? "Eingabe ungültig." },
    };
  }

  const { maxNutzungen, bezirkId } = eingabe.data;
  let bezirk;
  try {
    bezirk = await pruefeBezirk(user, bezirkId);
  } catch (error) {
    if (error instanceof AuthError) return { fehler: { bezirkId: error.message } };
    throw error;
  }
  const { token, gueltigBis } = await erzeugeReferentenRegistrierungslink(
    user.id,
    bezirk.id,
    maxNutzungen,
  );

  await auditLog({
    userId: user.id,
    aktion: "CREATE",
    entitaet: "ReferentenRegistrierungslink",
    details: { bezirkId: bezirk.id, bezirk: bezirk.name, gueltigBis: gueltigBis.toISOString(), maxNutzungen },
  });
  revalidatePath("/admin/referenten");

  return {
    erfolg: true,
    meldung: `Registrierungslink für ${bezirk.name} wurde erzeugt.`,
    link: referentenRegistrierungsLink(token),
    gueltigBis: gueltigBis.toISOString(),
  };
}

/**
 * Öffentliche Registrierung. Hier ist der gültige, nicht erratbare Link die
 * Berechtigung; daher gibt es bewusst kein requireRole().
 */
export async function registriereReferent(
  _bisher: FormularState,
  formData: FormData,
): Promise<FormularState> {
  const namensentscheidung = leseNamensentscheidung(formData);
  if (!namensentscheidung.success) {
    return { fehler: { namensfreigabe: namensentscheidung.error.issues[0]!.message } };
  }
  const geparst = RegistrierungsSchema.safeParse({
    vorname: formData.get("vorname")?.toString() ?? "",
    nachname: formData.get("nachname")?.toString() ?? "",
    email: formData.get("email")?.toString() ?? "",
    passwort: formData.get("passwort")?.toString() ?? "",
    wiederholung: formData.get("wiederholung")?.toString() ?? "",
    token: formData.get("token")?.toString() ?? "",
  });
  if (!geparst.success) {
    const issue = geparst.error.issues[0];
    return { fehler: { [issue?.path[0]?.toString() ?? "_"]: issue?.message ?? "Eingabe ungültig." } };
  }

  const { vorname, nachname, email, passwort, wiederholung, token } = geparst.data;
  if (passwort !== wiederholung) {
    return { fehler: { wiederholung: "Die beiden Eingaben stimmen nicht überein." } };
  }

  const ip = getClientIp(await headers());
  const ipLimit = proIp.pruefen(ip);
  const linkLimit = proLink.pruefen(hashRegistrierungsToken(token));
  if (!ipLimit.erlaubt || !linkLimit.erlaubt) {
    const warten = Math.max(ipLimit.wartesekunden, linkLimit.wartesekunden);
    return {
      fehler: {
        _: `Zu viele Registrierungsversuche. Bitte in ${Math.ceil(warten / 60)} Minuten erneut versuchen.`,
      },
    };
  }

  // Vor dem rechenintensiven bcrypt-Hashing prüfen. Im Commit unten wird die
  // Gültigkeit erneut bedingt aktualisiert, damit ein gerade entzogener Link
  // auch bei parallelen Requests keine Registrierung mehr erlaubt.
  if (!(await pruefeReferentenRegistrierungslink(token))) {
    return { fehler: { _: "Dieser Registrierungslink ist nicht mehr gültig." } };
  }

  const passwordHash = await bcrypt.hash(passwort, 12);
  const jetzt = new Date();

  try {
    const ergebnis = await prisma.$transaction(async (tx) => {
      const link = await tx.referentenRegistrierungslink.findUnique({
        where: { tokenHash: hashRegistrierungsToken(token) },
        select: { id: true, maxNutzungen: true, bezirkId: true, bezirk: { select: { aktiv: true } } },
      });
      if (!link?.bezirk.aktiv) return { art: "ungueltig" as const };

      // Kein Konto und keinen zweiten Verzeichniseintrag mit derselben Adresse
      // anlegen. Die Prüfung bleibt im Commit, damit die Antwort robust gegen
      // parallele Formulareingaben ist.
      const [konto, vorhandeneReferenten] = await Promise.all([
        tx.user.findUnique({ where: { email }, select: { id: true } }),
        // E-Mail-Adressen in älteren Verzeichniseinträgen sind nicht durch
        // einen Datenbank-Unique-Index geschützt. Daher normalisieren wir für
        // den Vergleich auch historisch gespeicherte Schreibweisen.
        tx.referent.findMany({
          where: { email: { not: null } },
          select: { email: true },
        }),
      ]);
      const vorhandenerReferent = vorhandeneReferenten.some(
        (referent) => referent.email?.trim().toLowerCase() === email,
      );
      if (konto || vorhandenerReferent) return { art: "emailBelegt" as const };

      const verwendet = await tx.referentenRegistrierungslink.updateMany({
        where: {
          id: link.id,
          aktiv: true,
          expiresAt: { gt: jetzt },
          nutzungen: { lt: link.maxNutzungen },
        },
        data: { nutzungen: { increment: 1 }, letzteNutzungAm: jetzt },
      });
      if (verwendet.count !== 1) return { art: "ungueltig" as const };

      const user = await tx.user.create({
        data: {
          email,
          name: `${vorname} ${nachname}`,
          passwordHash,
          role: "REFERENT",
          referent: {
            create: {
              vorname,
              nachname,
              email,
              // Erst die gesonderte eigene Entscheidung mit Nachweis aktiviert die Anzeige.
              oeffentlichSichtbar: false,
              bezirke: { connect: { id: link.bezirkId } },
            },
          },
        },
        select: { id: true, sessionVersion: true, referent: { select: { id: true } } },
      });
      if (namensentscheidung.data.zustimmung) {
        // Der neue Datensatz ist bis zum Commit für andere Transaktionen unsichtbar.
        await schreibeNamensfreigabe(tx, user.referent!.id, user.id, "ERTEILT");
      }
      return { art: "erfolg" as const, user };
    });

    if (ergebnis.art === "ungueltig") {
      return { fehler: { _: "Dieser Registrierungslink ist nicht mehr gültig." } };
    }
    if (ergebnis.art === "emailBelegt") {
      return {
        fehler: {
          email: "Für diese E-Mail-Adresse besteht bereits ein Eintrag. Bitte an das zuständige Schulamt oder den zuständigen BdB wenden.",
        },
      };
    }

    // Erfolgreiche Registrierungen zählen weiter gegen das Limit. Sonst könnte
    // jemand mit einem weitergegebenen Link beliebig viele Konten nacheinander
    // anlegen und den Zähler nach jedem Erfolg wieder auf null setzen.
    await auditLog({
      userId: ergebnis.user.id,
      aktion: "CREATE",
      entitaet: "Referent",
      entitaetId: ergebnis.user.id,
      details: { selbstregistrierung: true },
    });
    revalidatePath("/admin/referenten");
    await setSessionCookie(await signToken(ergebnis.user.id, ergebnis.user.sessionVersion));
  } catch (error) {
    // Der Unique-Index der User-Tabelle ist die verbindliche letzte Absicherung
    // gegen eine parallele Registrierung mit derselben E-Mail-Adresse.
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return {
        fehler: {
          email: "Für diese E-Mail-Adresse besteht bereits ein Eintrag. Bitte an das zuständige Schulamt oder den zuständigen BdB wenden.",
        },
      };
    }
    throw error;
  }

  redirect("/admin?willkommen=1");
}

const LinkTokenSchema = z.object({ token: z.string().min(40).max(200) });

/**
 * Ordnet einem bereits angemeldeten Referentenkonto einen weiteren Bezirk zu.
 * Der Login ist hier der Identitätsnachweis; eine angegebene E-Mail-Adresse
 * wäre dafür nicht ausreichend.
 */
export async function fuegeBezirkAusRegistrierungslinkHinzu(
  _bisher: FormularState,
  formData: FormData,
): Promise<FormularState> {
  const eingabe = LinkTokenSchema.safeParse({ token: formData.get("token")?.toString() ?? "" });
  if (!eingabe.success) return { fehler: { _: "Dieser Registrierungslink ist ungültig." } };

  let user;
  try {
    user = await requireRole("REFERENT");
  } catch (error) {
    if (error instanceof AuthError) return { fehler: { _: error.message } };
    throw error;
  }
  if (!user.referentId) {
    return { fehler: { _: "Dieser Link kann nur einem angemeldeten Referentenkonto hinzugefügt werden." } };
  }

  const jetzt = new Date();
  const ergebnis = await prisma.$transaction(async (tx) => {
    // Seralisiert konkurrierende Einlösungen für dasselbe Referentenkonto.
    // Nach dem Lock erkennt der zweite Request die bereits bestehende Relation
    // und verbraucht keine weitere Linknutzung.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${user.referentId!}))`;
    const link = await tx.referentenRegistrierungslink.findUnique({
      where: { tokenHash: hashRegistrierungsToken(eingabe.data.token) },
      select: {
        id: true,
        bezirkId: true,
        aktiv: true,
        expiresAt: true,
        nutzungen: true,
        maxNutzungen: true,
        bezirk: { select: { name: true, aktiv: true } },
      },
    });
    if (
      !link?.aktiv ||
      !link.bezirk.aktiv ||
      link.expiresAt <= jetzt ||
      link.nutzungen >= link.maxNutzungen
    ) return { art: "ungueltig" as const };

    const bereitsZugeordnet = await tx.referent.findFirst({
      where: { id: user.referentId!, bezirke: { some: { id: link.bezirkId } } },
      select: { id: true },
    });
    if (bereitsZugeordnet) return { art: "bereits" as const, bezirkName: link.bezirk.name };

    const verwendet = await tx.referentenRegistrierungslink.updateMany({
      where: { id: link.id, aktiv: true, expiresAt: { gt: jetzt }, nutzungen: { lt: link.maxNutzungen } },
      data: { nutzungen: { increment: 1 }, letzteNutzungAm: jetzt },
    });
    if (verwendet.count !== 1) return { art: "ungueltig" as const };

    await tx.referent.update({ where: { id: user.referentId! }, data: { bezirke: { connect: { id: link.bezirkId } } } });
    return { art: "erfolg" as const, bezirkName: link.bezirk.name };
  });

  if (ergebnis.art === "ungueltig") return { fehler: { _: "Dieser Registrierungslink ist nicht mehr gültig." } };
  if (ergebnis.art === "bereits") return { erfolg: true, meldung: `Der Bezirk ${ergebnis.bezirkName} ist bereits zugeordnet.` };
  await auditLog({ userId: user.id, aktion: "UPDATE", entitaet: "Referent", entitaetId: user.referentId, details: { bezirkHinzugefuegt: ergebnis.bezirkName } });
  revalidatePath("/admin/referenten");
  return { erfolg: true, meldung: `Der Bezirk ${ergebnis.bezirkName} wurde zugeordnet.` };
}
