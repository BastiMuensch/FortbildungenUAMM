import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";

import { prisma } from "@/lib/prisma";
import { bildeSlug } from "@/lib/queries";
import { normalisiereSchlagwort, schlagwortSchluessel } from "@/lib/schlagwort";
import { istSchuljahrAbgelaufen, schuljahrFuerDatum } from "@/lib/schuljahr";

import { basisUrl, holeSuchergebnis, importAktiv } from "./client";
import { mapFibsLehrgang, type GemappteFortbildung } from "./mapper";
import { parseSuchergebnis } from "./parser";
import type {
  FibsImportErgebnis,
  FibsImportOptionen,
  FibsRohLehrgang,
  FibsVorschauZeile,
} from "./types";

/** Reicht für den Jahresbestand eines Schulamts in einem Lauf. */
const MAX_TREFFER = 300;

/** Reine Schutzregel, damit Vorschau und schreibender Import gleich entscheiden. */
export function darfImportSchreiben(
  beginn: Date,
  bestehendeAufbewahrungsfrist: Date | null,
  jetzt = new Date(),
): boolean {
  return !istSchuljahrAbgelaufen(beginn, jetzt) &&
    (!bestehendeAufbewahrungsfrist || bestehendeAufbewahrungsfrist > jetzt);
}

/**
 * Führt einen FIBS-Import durch.
 *
 * Voreinstellung ist ein Trockenlauf: Es wird gesucht, gelesen und gemappt,
 * aber nichts geschrieben. Erst ein ausdrückliches `dryRun: false` legt
 * Datensätze an.
 *
 * Grundregeln:
 *   - Die Suchbegriffe kommen aus den Schlagworten mit `fuerFibsImport`.
 *   - Deduplizierung über `externalId` ("fibs:<Lehrgangsnummer>").
 *   - Ein bestehender Datensatz mit `quelle = MANUELL` wird NIE überschrieben.
 *     Was die Redaktion von Hand gepflegt hat, gewinnt immer.
 *   - Importierte Einträge landen als ENTWURF, nicht direkt im Frontend.
 *   - Das Schlagwort, über das ein Lehrgang gefunden wurde, wird ihm
 *     angehängt. Darüber ordnet die Schulamtsstatistik ihn seiner Zeile zu
 *     (StatistikSchlagwort des Bezirks).
 */
export async function runFibsImport(
  optionen: FibsImportOptionen,
): Promise<FibsImportErgebnis> {
  const bezirk = await prisma.bezirk.findFirst({ where: { id: optionen.bezirkId, aktiv: true }, select: { id: true } });
  if (!bezirk) throw new Error("Bitte einen aktiven Zielbezirk wählen.");
  const dryRun = optionen.dryRun ?? true;
  const maxTreffer = Math.min(optionen.maxTreffer ?? MAX_TREFFER, MAX_TREFFER);

  const suchbegriffe = sortiereSuchbegriffe(
    optionen.suchbegriffe ??
      (
        await prisma.schlagwort.findMany({
          where: { fuerFibsImport: true },
          orderBy: { name: "asc" },
          select: { name: true },
        })
      ).map((s) => s.name),
    new Set((await prisma.statistikSchlagwort.findMany({ where: { bezirkId: bezirk.id }, select: { normalisiert: true } }))
      .map((zuordnung) => zuordnung.normalisiert)),
  );

  const job = await prisma.fibsImportJob.create({
    data: { dryRun, suchbegriffe },
    select: { id: true },
  });

  try {
    if (suchbegriffe.length === 0) {
      throw new Error(
        "Es ist kein Schlagwort für die FIBS-Suche markiert. Unter Schlagworte mindestens eines auswählen.",
      );
    }

    const { treffer: roh, abgeschnitten } = await sammleLehrgaenge(suchbegriffe, maxTreffer);
    const zeilen: FibsVorschauZeile[] = [];
    let neu = 0;
    let aktualisiert = 0;
    let uebersprungen = 0;

    for (const { lehrgang: eintrag, begriffe: fundbegriffe } of roh) {
      const gemappt = mapFibsLehrgang(eintrag, basisUrl());

      if (!gemappt.ok) {
        uebersprungen += 1;
        zeilen.push({
          lehrgangsnummer: eintrag.lehrgangsnummer,
          titel: eintrag.titel,
          beginn: eintrag.beginn ?? null,
          ende: eintrag.ende ?? null,
          ort: eintrag.ort ?? null,
          aktion: "uebersprungen",
          hinweis: gemappt.grund,
        });
        continue;
      }

      // Abgleich über die externalId UND die Lehrgangsnummer: Hat die
      // Redaktion einen Lehrgang von Hand erfasst und dabei die FIBS-Nummer
      // eingetragen, ist das derselbe Termin — ohne diese zweite Bedingung
      // stünde er nach dem Import doppelt im System.
      const bestehend = await prisma.fortbildung.findFirst({
        where: {
          OR: [
            { externalId: gemappt.daten.externalId },
            { fibsLehrgangsnummer: gemappt.daten.fibsLehrgangsnummer },
          ],
        },
        select: { id: true, quelle: true, bezirkId: true, aufbewahrenBis: true, schuljahr: true },
      });

      if (!darfImportSchreiben(gemappt.daten.beginn, bestehend?.aufbewahrenBis ?? null)) {
        uebersprungen += 1;
        const hinweis = istSchuljahrAbgelaufen(gemappt.daten.beginn)
          ? "Termin liegt in einem abgelaufenen Schuljahr"
          : "Abgelaufener Datensatz bleibt archiviert";
        zeilen.push(vorschau(gemappt.daten, "uebersprungen", hinweis));
        continue;
      }

      if (bestehend && (bestehend.quelle === "MANUELL" || bestehend.bezirkId !== bezirk.id)) {
        uebersprungen += 1;
        zeilen.push(
          vorschau(
            gemappt.daten,
            "uebersprungen",
            bestehend.bezirkId !== bezirk.id ? "Gehört zu einem anderen Bezirk — bleibt unverändert" : "Von Hand gepflegt — bleibt unverändert",
          ),
        );
        continue;
      }

      if (bestehend && bestehend.schuljahr !== schuljahrFuerDatum(gemappt.daten.beginn)) {
        uebersprungen += 1;
        zeilen.push(vorschau(gemappt.daten, "uebersprungen", "Termin läge in einem anderen Schuljahr — bestehender Datensatz bleibt unverändert"));
        continue;
      }

      if (!dryRun) {
        const geschrieben = await schreibe(gemappt.daten, bestehend?.id ?? null, bezirk.id, fundbegriffe);
        if (!geschrieben) {
          uebersprungen += 1;
          zeilen.push(vorschau(gemappt.daten, "uebersprungen", "Datensatz ist während des Imports abgelaufen und bleibt archiviert"));
          continue;
        }
      }

      if (bestehend) {
        aktualisiert += 1;
        zeilen.push(vorschau(gemappt.daten, "aktualisiert"));
      } else {
        neu += 1;
        zeilen.push(vorschau(gemappt.daten, "neu"));
      }
    }

    await prisma.fibsImportJob.update({
      where: { id: job.id },
      data: {
        finishedAt: new Date(),
        status: "ERFOLG",
        gefunden: roh.length,
        neu,
        aktualisiert,
        uebersprungen,
        rohdaten: dryRun ? JSON.parse(JSON.stringify(zeilen)) : undefined,
      },
    });

    return {
      jobId: job.id,
      dryRun,
      suchbegriffe,
      gefunden: roh.length,
      neu,
      aktualisiert,
      uebersprungen,
      zeilen,
      ...(abgeschnitten ? { hinweis: `Es wurden mehr als ${maxTreffer} Lehrgänge gefunden. Nur die ersten ${maxTreffer} wurden verarbeitet; bitte den Abgleich mit weniger Suchbegriffen wiederholen.` } : {}),
    };
  } catch (error) {
    const meldung = error instanceof Error ? error.message : "Unbekannter Fehler";

    await prisma.fibsImportJob.update({
      where: { id: job.id },
      data: { finishedAt: new Date(), status: "FEHLER", fehlermeldung: meldung },
    });

    return {
      jobId: job.id,
      dryRun,
      suchbegriffe,
      gefunden: 0,
      neu: 0,
      aktualisiert: 0,
      uebersprungen: 0,
      zeilen: [],
      fehler: meldung,
    };
  }
}

/**
 * Statistik-Schlagworte des Zielbezirks zuerst, danach die übrigen Begriffe
 * in der bisherigen Reihenfolge. So stehen die Begriffe, die über die Zeile
 * im Statistikbogen entscheiden, bei jedem Lehrgang sicher in der Fundliste.
 */
export function sortiereSuchbegriffe(begriffe: string[], statistikSchluessel: Set<string>): string[] {
  const statistik = begriffe.filter((begriff) => statistikSchluessel.has(schlagwortSchluessel(begriff)));
  return [...statistik, ...begriffe.filter((begriff) => !statistik.includes(begriff))];
}

/**
 * Sucht zu jedem Begriff und führt die Treffer zusammen.
 *
 * Ein Lehrgang behält ALLE Begriffe, mit denen er gefunden wurde. Die
 * FIBS-Suche ist eine Volltextsuche; welcher Begriff zuerst traf, sagt
 * deshalb nichts über die richtige Statistikzeile. Trifft ein Lehrgang mehrere
 * Statistikzeilen, entscheidet das Schulamt in der Statistik selbst.
 *
 * Solange der Import abgeschaltet ist, wird die mitgelieferte Beispieldatei
 * gelesen. Dadurch lässt sich die gesamte Kette — Parser, Mapping, Abgleich,
 * Vorschau — durchspielen, ohne FIBS anzufassen.
 */
export async function sammleLehrgaenge(
  begriffe: string[],
  maxTreffer: number,
  holeSeite: (begriff: string) => Promise<string> = async (begriff) => importAktiv() ? holeSuchergebnis(begriff) : beispielSeite(),
  nurErsterBegriff = !importAktiv(),
): Promise<{ treffer: Array<{ lehrgang: FibsRohLehrgang; begriffe: string[] }>; abgeschnitten: boolean }> {
  const nachNummer = new Map<string, { lehrgang: FibsRohLehrgang; begriffe: string[] }>();
  let abgeschnitten = false;

  for (const begriff of begriffe) {
    const html = await holeSeite(begriff);

    for (const lehrgang of parseSuchergebnis(html)) {
      const bekannt = nachNummer.get(lehrgang.lehrgangsnummer);
      if (bekannt) {
        if (!bekannt.begriffe.includes(begriff)) bekannt.begriffe.push(begriff);
        continue;
      }
      if (nachNummer.size >= maxTreffer) {
        abgeschnitten = true;
        continue;
      }
      nachNummer.set(lehrgang.lehrgangsnummer, { lehrgang, begriffe: [begriff] });
    }

    // Ohne echten Abruf bringt jeder weitere Begriff dasselbe Ergebnis.
    if (nurErsterBegriff) break;
  }

  return { treffer: [...nachNummer.values()], abgeschnitten };
}

async function beispielSeite(): Promise<string> {
  const datei = path.join(process.cwd(), "src/lib/fibs/fixtures/suchergebnis.html");
  return readFile(datei, "utf8");
}

/** Legt an oder aktualisiert — ohne die redaktionellen Felder anzutasten. */
async function schreibe(daten: GemappteFortbildung, id: string | null, bezirkId: string, fundbegriffe: string[]): Promise<boolean> {
  // Diese zweite Prüfung schützt auch Aufrufer innerhalb eines langen Imports.
  if (!darfImportSchreiben(daten.beginn, null)) return false;
  const ortId = await findeOrt(daten);

  const basis = {
    bezirkId,
    titel: daten.titel,
    beschreibungHtml: daten.beschreibungHtml,
    beschreibungText: daten.beschreibungText,
    beginn: daten.beginn,
    ende: daten.ende,
    format: daten.format,
    maxTn: daten.maxTn,
    schularten: daten.schularten,
    veranstaltungsortId: ortId,
    fibsLehrgangsnummer: daten.fibsLehrgangsnummer,
    fibsUrl: daten.fibsUrl,
    quelle: "FIBS_IMPORT",
    externalId: daten.externalId,
  };

  if (id) {
    // CAS auf der Aufbewahrungsfrist: Ein Import darf einen zwischen Lesen
    // und Schreiben abgelaufenen Datensatz niemals mit einem neuen Termin
    // wiederbeleben.
    const aktualisiert = await prisma.fortbildung.updateMany({
      where: { id, schuljahr: schuljahrFuerDatum(daten.beginn), aufbewahrenBis: { gt: new Date() } },
      data: basis,
    });
    if (aktualisiert.count !== 1) return false;
    // Auch ein früher importierter Lehrgang erhält seine Fundschlagworte nach.
    for (const begriff of fundbegriffe) {
      const schlagwortId = await fundSchlagwortId(begriff);
      await prisma.fortbildungSchlagwort.upsert({
        where: { fortbildungId_schlagwortId: { fortbildungId: id, schlagwortId } },
        update: {},
        create: { fortbildungId: id, schlagwortId },
      });
    }
    return true;
  }

  const angelegt = await prisma.fortbildung.create({
    data: {
      ...basis,
      // FIBS liefert die Organisationsform nicht mit; regional ist der
      // Regelfall und die Redaktion korrigiert es im Entwurf.
      organisationsform: "REGIONAL",
      status: "ENTWURF",
      slug: `fibs-${crypto.randomUUID()}`,
      schlagworte: {
        create: [...new Set([...(await pflichtSchlagwortIds(bezirkId)), ...(await Promise.all(fundbegriffe.map(fundSchlagwortId)))])]
          .map((schlagwortId) => ({ schlagwortId })),
      },
    },
    select: { id: true },
  });

  await prisma.fortbildung.update({
    where: { id: angelegt.id },
    data: { slug: bildeSlug(daten.titel, daten.beginn, angelegt.id) },
  });
  return true;
}

/** Ordnet den FIBS-Ortsnamen einem gepflegten Veranstaltungsort zu. */
async function findeOrt(daten: GemappteFortbildung): Promise<string> {
  if (daten.ortIstOnline) {
    const online = await prisma.veranstaltungsort.findFirst({
      where: { istOnline: true },
      select: { id: true },
    });
    if (online) return online.id;
  }

  if (daten.ortName) {
    const treffer = await prisma.veranstaltungsort.findFirst({
      where: { name: { equals: daten.ortName, mode: "insensitive" } },
      select: { id: true },
    });
    if (treffer) return treffer.id;

    // Unbekannter Ort: anlegen statt den Import scheitern zu lassen. Die
    // Redaktion sieht ihn dann in der Ortsverwaltung und kann ihn zusammen-
    // führen oder stilllegen.
    const angelegt = await prisma.veranstaltungsort.create({
      data: { name: daten.ortName, sortOrder: 90 },
      select: { id: true },
    });
    return angelegt.id;
  }

  const ersatz = await prisma.veranstaltungsort.findFirst({
    where: { istOnline: true },
    select: { id: true },
  });
  if (ersatz) return ersatz.id;

  throw new Error(
    "Es ist kein Online-Veranstaltungsort angelegt. Bitte den Seed ausführen.",
  );
}

/** Das Schlagwort des Suchbegriffs; es existiert in aller Regel bereits. */
async function fundSchlagwortId(begriff: string): Promise<string> {
  const name = normalisiereSchlagwort(begriff);
  const schlagwort = await prisma.schlagwort.upsert({
    where: { normalisiert: schlagwortSchluessel(name) },
    update: {},
    create: { name, normalisiert: schlagwortSchluessel(name) },
    select: { id: true },
  });
  return schlagwort.id;
}

async function pflichtSchlagwortIds(bezirkId: string): Promise<string[]> {
  const { pflichtSchlagworte } = await prisma.bezirk.findUniqueOrThrow({ where: { id: bezirkId }, select: { pflichtSchlagworte: true } });
  const treffer = await Promise.all(pflichtSchlagworte.map((name) => prisma.schlagwort.upsert({
    where: { normalisiert: schlagwortSchluessel(name) },
    update: {},
    create: { name, normalisiert: schlagwortSchluessel(name), istPflicht: true },
    select: { id: true },
  })));
  return treffer.map((t) => t.id);
}

function vorschau(
  daten: GemappteFortbildung,
  aktion: FibsVorschauZeile["aktion"],
  hinweis?: string,
): FibsVorschauZeile {
  return {
    lehrgangsnummer: daten.fibsLehrgangsnummer,
    titel: daten.titel,
    beginn: daten.beginn.toISOString(),
    ende: daten.ende.toISOString(),
    ort: daten.ortIstOnline ? "ViKo (online)" : daten.ortName,
    aktion,
    hinweis,
  };
}
