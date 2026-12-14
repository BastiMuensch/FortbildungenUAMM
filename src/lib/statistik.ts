import { berlinIsoDatum, fromDatetimeLocalValue, montagIndex } from "@/lib/datetime";
import { schlagwortSchluessel } from "@/lib/schlagwort";
import {
  DAUERKLASSEN,
  HALBTAG_HOECHSTENS_STUNDEN,
  STATISTIK_KATEGORIEN,
  bogenFuerOrganisationsform,
  istStatistikKategorie,
  type Dauerklasse,
  type StatistikBogen,
} from "@/constants/statistik";

/**
 * Schulamtsstatistik: die Jahresmeldung der Staatlichen Schulämter an die
 * Regierung von Schwaben.
 *
 * Diese Datei rechnet nur — sie liest nichts aus der Datenbank. Dadurch gelten
 * für die Seite, den Excel-Export und die Prüfungen dieselben Regeln.
 *
 * Kurseinheiten = Teilnehmende × Tage, ein Halbtag zählt 0,5. Bei mehreren
 * Veranstaltungen werden die Teilnehmenden mit Mehrfachzählung addiert
 * (Vorgabe „Berechnung der Kurseinheiten“ der Regierung).
 */

/** Eine im Portal erfasste Veranstaltung, soweit die Statistik sie braucht. */
export interface StatistikTermin {
  id: string;
  titel: string;
  beginn: Date;
  ende: Date;
  status: string;
  quelle: string;
  organisationsform: string;
  tnTatsaechlich: number | null;
  statistikKategorie: string | null;
  statistikTage: number | null;
  inklusion: boolean;
  bezirkId: string;
  ort: string;
  /** Sichtbare Namen der Schlagworte. */
  schlagworte: string[];
}

/** Von Hand gepflegte Zeile, siehe Modell StatistikNachtrag. */
export interface StatistikNachtragZeile {
  id: string;
  bezirkId: string;
  bogen: string;
  kategorie: string;
  tage: number;
  anzahl: number;
  teilnehmer: number;
  davonWochenende: number;
  inklusion: boolean;
  /** SchiLf an mehreren Tagen oder Nachmittagen zu einer Thematik. */
  mehrereTermine: boolean;
  datum: Date | null;
  thema: string | null;
  ort: string | null;
  bemerkung: string | null;
}

export interface SchlagwortZuordnung {
  bezirkId: string;
  bogen: string;
  kategorie: string;
  normalisiert: string;
}

/** Eine gezählte Position: ein Termin aus dem Portal oder ein Nachtrag. */
export interface StatistikPosten {
  herkunft: "PORTAL" | "NACHTRAG";
  id: string;
  bezirkId: string;
  bogen: StatistikBogen;
  /** null = keiner Zeile zugeordnet; fehlt dann in den Bögen. */
  kategorie: string | null;
  /** Wurde die Zeile aus einem Schlagwort abgeleitet statt ausdrücklich gewählt? */
  kategorieAusSchlagwort: boolean;
  /** Schlagworte passen zu mehreren Zeilen; das Schulamt muss wählen. */
  kategorieMehrdeutig: boolean;
  tage: number;
  /** Wurde die Dauer aus Beginn und Ende berechnet? */
  tageBerechnet: boolean;
  /** Findet an mehreren Kalendertagen statt (Reihe oder mehrtägige Veranstaltung). */
  mehrereTermine: boolean;
  /** Berechnete Dauer einer langen Reihe: bitte die tatsächlichen Tage eintragen. */
  dauerPruefen: boolean;
  /** Gleicher Tag und gleicher Titel wie ein anderer Eintrag: vermutlich doppelt erfasst. */
  moeglicheDublette: boolean;
  /**
   * FIBS-Entwurf, der dieselbe Veranstaltung wie ein von Hand gepflegter
   * Eintrag ist: wird nicht gezählt, damit nichts doppelt in die Meldung geht.
   */
  alsDubletteAusgelassen: boolean;
  /** Aus FIBS übernommener, noch nicht freigegebener Eintrag. */
  ausFibs: boolean;
  klasse: Dauerklasse;
  anzahl: number;
  /** null = Teilnehmerzahl noch nicht gemeldet. */
  teilnehmer: number | null;
  kurseinheiten: number;
  wochenende: number;
  inklusion: boolean;
  datum: Date | null;
  thema: string;
  ort: string;
}

type Klassenwerte = Record<Dauerklasse, number>;

export interface BogenZeile {
  kategorie: string;
  label: string;
  klassen: Klassenwerte;
  teilnehmer: number;
  kurseinheiten: number;
}

export interface SchilfZeile {
  kategorie: string;
  label: string;
  halbtaegig: number;
  ganztaegig: number;
  mehrtaegig: number;
  wochenende: number;
  teilnehmer: number;
  kurseinheiten: number;
}

function leereKlassen(): Klassenwerte {
  return Object.fromEntries(DAUERKLASSEN.map((klasse) => [klasse.value, 0])) as Klassenwerte;
}

/** Kalenderjahr in Berliner Zeit; `ende` ist der erste Moment des Folgejahres. */
export function jahresZeitraum(jahr: number): { start: Date; ende: Date } {
  if (!Number.isInteger(jahr) || jahr < 2000 || jahr > 2100) throw new Error("Bitte ein gültiges Jahr auswählen.");
  return {
    start: fromDatetimeLocalValue(`${jahr}-01-01T00:00`)!,
    ende: fromDatetimeLocalValue(`${jahr + 1}-01-01T00:00`)!,
  };
}

/** Liest das Kalenderjahr aus der Adresse; ohne Angabe gilt das laufende Jahr. */
export function leseStatistikJahr(wert: string | string[] | undefined, jetzt = new Date()): number {
  const text = (Array.isArray(wert) ? wert[0] : wert)?.trim();
  if (!text) return Number(berlinIsoDatum(jetzt).slice(0, 4));
  if (!/^\d{4}$/.test(text)) throw new Error("Bitte ein gültiges Jahr auswählen.");
  const jahr = Number(text);
  jahresZeitraum(jahr);
  return jahr;
}

/**
 * Dauer in Tagen aus Beginn und Ende.
 *
 * Am selben Berliner Kalendertag: bis einschließlich fünf Stunden ein Halbtag,
 * sonst ein Tag. Über mehrere Kalendertage: die Zahl der berührten Tage. Eine
 * Veranstaltung kennt nur Beginn und Ende; bei einer Reihe mit freien Tagen
 * dazwischen ist dieser Wert deshalb zu hoch. Das Schulamt trägt dann die
 * tatsächliche Dauer ein, siehe `dauerPruefen`.
 */
export function berechneTage(beginn: Date, ende: Date): number {
  const ersterTag = berlinIsoDatum(beginn);
  const letzterTag = berlinIsoDatum(ende);
  if (ersterTag === letzterTag) {
    const stunden = (ende.getTime() - beginn.getTime()) / 3_600_000;
    return stunden <= HALBTAG_HOECHSTENS_STUNDEN ? 0.5 : 1;
  }
  const tage = Math.round((Date.parse(`${letzterTag}T12:00:00Z`) - Date.parse(`${ersterTag}T12:00:00Z`)) / 86_400_000) + 1;
  return Math.max(1, tage);
}

/** Berührt die Veranstaltung mehr als einen Berliner Kalendertag? */
export function hatMehrereTermine(beginn: Date, ende: Date): boolean {
  return berlinIsoDatum(beginn) !== berlinIsoDatum(ende);
}

/** Vergleichsform eines Titels für den Dublettenhinweis. */
function titelSchluessel(titel: string): string {
  return titel.toLocaleLowerCase("de").normalize("NFKD").replace(/[^a-z0-9]+/g, "");
}

/** Gleicher Titel oder einer steckt vollständig im anderen (FIBS kürzt gern). */
export function titelGleich(a: string, b: string): boolean {
  const x = titelSchluessel(a);
  const y = titelSchluessel(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [kurz, lang] = x.length <= y.length ? [x, y] : [y, x];
  return kurz.length >= 12 && lang.includes(kurz);
}

/**
 * Spalte des SchiLf-Bogens. „Mehrtägig“ heißt dort ausdrücklich auch „an
 * mehreren Nachmittagen zu einer Thematik“ — zwei Nachmittage sind zusammen
 * ein Tag, gehören aber nicht unter „ganztägig“.
 */
export function schilfSpalte(tage: number, mehrereTermine: boolean): "halbtaegig" | "ganztaegig" | "mehrtaegig" {
  if (mehrereTermine || tage > 1) return "mehrtaegig";
  return tage <= 0.5 ? "halbtaegig" : "ganztaegig";
}

/** Halbe Tage zählen zur nächsten vollen Spalte: 1,5 Tage stehen unter „2 Tage“. */
export function dauerklasse(tage: number): Dauerklasse {
  if (tage <= 0.5) return "HALB";
  const volle = Math.ceil(tage);
  if (volle > 5) return "MEHR";
  return `T${volle}` as Dauerklasse;
}

/**
 * Hat die Veranstaltung stattgefunden und zählt sie für die Meldung?
 *
 * Freigegebene und archivierte Veranstaltungen zählen nach ihrem Ende.
 * Zusätzlich zählen aus FIBS übernommene Entwürfe: Sie waren in FIBS bereits
 * ausgeschrieben und werden beim einmaligen Abgleich nur für die Statistik
 * übernommen. Abgesagte und von Hand angelegte, nicht freigegebene Einträge
 * zählen nie.
 */
export function zaehltFuerStatistik(termin: Pick<StatistikTermin, "status" | "quelle" | "ende">, jetzt: Date): boolean {
  if (termin.ende >= jetzt) return false;
  if (termin.status === "VEROEFFENTLICHT" || termin.status === "ARCHIVIERT") return true;
  return termin.quelle === "FIBS_IMPORT" && termin.status === "ENTWURF";
}

/**
 * Ausdrücklich gewählte Zeile gewinnt, sonst entscheidet das Schlagwort.
 *
 * Passen die Schlagworte zu mehreren Zeilen (etwa weil die FIBS-Volltextsuche
 * einen Lehrgang unter zwei Begriffen fand), wird NICHT geraten: Die
 * Veranstaltung bleibt ohne Zeile und ist als mehrdeutig markiert.
 */
export function ermittleKategorie(
  termin: Pick<StatistikTermin, "statistikKategorie" | "schlagworte" | "bezirkId">,
  bogen: StatistikBogen,
  zuordnungen: SchlagwortZuordnung[],
): { kategorie: string | null; ausSchlagwort: boolean; mehrdeutig: boolean } {
  if (termin.statistikKategorie && istStatistikKategorie(bogen, termin.statistikKategorie)) {
    return { kategorie: termin.statistikKategorie, ausSchlagwort: false, mehrdeutig: false };
  }
  const schluessel = new Set(termin.schlagworte.map(schlagwortSchluessel));
  const treffer = STATISTIK_KATEGORIEN[bogen].filter(({ value }) =>
    zuordnungen.some((zuordnung) =>
      zuordnung.bezirkId === termin.bezirkId && zuordnung.bogen === bogen &&
      zuordnung.kategorie === value && schluessel.has(zuordnung.normalisiert)));
  if (treffer.length === 1) return { kategorie: treffer[0]!.value, ausSchlagwort: true, mehrdeutig: false };
  return { kategorie: null, ausSchlagwort: false, mehrdeutig: treffer.length > 1 };
}

export function erstelleStatistik(eingabe: {
  jahr: number;
  termine: StatistikTermin[];
  nachtraege: StatistikNachtragZeile[];
  zuordnungen: SchlagwortZuordnung[];
  jetzt?: Date;
}) {
  const jetzt = eingabe.jetzt ?? new Date();
  const posten: StatistikPosten[] = [];

  for (const termin of eingabe.termine) {
    const bogen = bogenFuerOrganisationsform(termin.organisationsform);
    if (!bogen || !zaehltFuerStatistik(termin, jetzt)) continue;
    const { kategorie, ausSchlagwort, mehrdeutig } = ermittleKategorie(termin, bogen, eingabe.zuordnungen);
    const gesetzt = termin.statistikTage !== null && termin.statistikTage > 0;
    const tage = gesetzt ? termin.statistikTage! : berechneTage(termin.beginn, termin.ende);
    const mehrereTermine = hatMehrereTermine(termin.beginn, termin.ende);
    posten.push({
      herkunft: "PORTAL", id: termin.id, bezirkId: termin.bezirkId, bogen, kategorie,
      kategorieAusSchlagwort: ausSchlagwort, kategorieMehrdeutig: mehrdeutig, tage, tageBerechnet: !gesetzt, mehrereTermine,
      dauerPruefen: !gesetzt && tage > 5, moeglicheDublette: false, alsDubletteAusgelassen: false,
      ausFibs: termin.quelle === "FIBS_IMPORT" && termin.status === "ENTWURF", klasse: dauerklasse(tage),
      anzahl: 1, teilnehmer: termin.tnTatsaechlich, kurseinheiten: (termin.tnTatsaechlich ?? 0) * tage,
      wochenende: montagIndex(termin.beginn) >= 5 ? 1 : 0, inklusion: termin.inklusion,
      datum: termin.beginn, thema: termin.titel, ort: termin.ort,
    });
  }

  for (const nachtrag of eingabe.nachtraege) {
    if (nachtrag.bogen !== "LFB" && nachtrag.bogen !== "SCHILF") continue;
    const bogen: StatistikBogen = nachtrag.bogen;
    posten.push({
      herkunft: "NACHTRAG", id: nachtrag.id, bezirkId: nachtrag.bezirkId, bogen,
      kategorie: istStatistikKategorie(bogen, nachtrag.kategorie) ? nachtrag.kategorie : null,
      kategorieAusSchlagwort: false, kategorieMehrdeutig: false, tage: nachtrag.tage, tageBerechnet: false,
      mehrereTermine: bogen === "SCHILF" && nachtrag.mehrereTermine, dauerPruefen: false, moeglicheDublette: false, alsDubletteAusgelassen: false, ausFibs: false, klasse: dauerklasse(nachtrag.tage),
      anzahl: nachtrag.anzahl, teilnehmer: nachtrag.teilnehmer, kurseinheiten: nachtrag.teilnehmer * nachtrag.tage,
      wochenende: Math.min(nachtrag.davonWochenende, nachtrag.anzahl), inklusion: nachtrag.inklusion,
      datum: nachtrag.datum, thema: nachtrag.thema ?? "", ort: nachtrag.ort ?? "",
    });
  }

  // Dieselbe Veranstaltung kann von Hand erfasst UND aus FIBS übernommen sein
  // (ohne FIBS-Nummer am Handeintrag erkennt der Import sie nicht). Gleiches
  // Schulamt, gleicher Bogen, gleicher Tag und gleicher oder enthaltener Titel
  // gelten als dieselbe Veranstaltung. Gibt es dazu einen gepflegten Eintrag,
  // zählt nur dieser; die FIBS-Entwürfe bleiben sichtbar, zählen aber nicht.
  // Was sich so nicht auflösen lässt, wird nur markiert.
  const tage = new Map<string, StatistikPosten[]>();
  for (const eintrag of posten) {
    if (eintrag.herkunft !== "PORTAL" || !eintrag.datum) continue;
    const schluessel = [eintrag.bezirkId, eintrag.bogen, berlinIsoDatum(eintrag.datum)].join("|");
    tage.set(schluessel, [...(tage.get(schluessel) ?? []), eintrag]);
  }
  for (const eintraege of tage.values()) {
    for (let i = 0; i < eintraege.length; i += 1) {
      for (let j = i + 1; j < eintraege.length; j += 1) {
        if (!titelGleich(eintraege[i]!.thema, eintraege[j]!.thema)) continue;
        const paar = [eintraege[i]!, eintraege[j]!];
        const gepflegt = paar.filter((eintrag) => !eintrag.ausFibs);
        if (gepflegt.length === 1) {
          for (const eintrag of paar) if (eintrag.ausFibs) eintrag.alsDubletteAusgelassen = true;
        } else {
          for (const eintrag of paar) eintrag.moeglicheDublette = true;
        }
      }
    }
  }

  const gezaehlt = posten.filter((eintrag) => !eintrag.alsDubletteAusgelassen);
  const zugeordnet = gezaehlt.filter((eintrag) => eintrag.kategorie !== null);

  // --- Bogen „Fortbildungsveranstaltungen der Staatlichen Schulämter“ ---
  const lfbZeilen: BogenZeile[] = STATISTIK_KATEGORIEN.LFB.map(({ value, label }) => {
    const zeile: BogenZeile = { kategorie: value, label, klassen: leereKlassen(), teilnehmer: 0, kurseinheiten: 0 };
    for (const eintrag of zugeordnet) {
      if (eintrag.bogen !== "LFB" || eintrag.kategorie !== value) continue;
      zeile.klassen[eintrag.klasse] += eintrag.anzahl;
      zeile.teilnehmer += eintrag.teilnehmer ?? 0;
      zeile.kurseinheiten += eintrag.kurseinheiten;
    }
    return zeile;
  });
  const lfbGesamt: BogenZeile = { kategorie: "GESAMT", label: "Gesamt", klassen: leereKlassen(), teilnehmer: 0, kurseinheiten: 0 };
  for (const zeile of lfbZeilen) {
    for (const { value } of DAUERKLASSEN) lfbGesamt.klassen[value] += zeile.klassen[value];
    lfbGesamt.teilnehmer += zeile.teilnehmer;
    lfbGesamt.kurseinheiten += zeile.kurseinheiten;
  }

  // --- „Allgemeine Übersicht“: dieselben Veranstaltungen nur nach Dauer ---
  const teilnehmerJeKlasse = leereKlassen();
  for (const eintrag of zugeordnet) {
    if (eintrag.bogen === "LFB") teilnehmerJeKlasse[eintrag.klasse] += eintrag.teilnehmer ?? 0;
  }

  // --- Bogen „Schulinterne Lehrerfortbildung“ ---
  const schilfZeilen: SchilfZeile[] = STATISTIK_KATEGORIEN.SCHILF.map(({ value, label }) => {
    const zeile: SchilfZeile = { kategorie: value, label, halbtaegig: 0, ganztaegig: 0, mehrtaegig: 0, wochenende: 0, teilnehmer: 0, kurseinheiten: 0 };
    for (const eintrag of zugeordnet) {
      if (eintrag.bogen !== "SCHILF" || eintrag.kategorie !== value) continue;
      zeile[schilfSpalte(eintrag.tage, eintrag.mehrereTermine)] += eintrag.anzahl;
      zeile.wochenende += eintrag.wochenende;
      zeile.teilnehmer += eintrag.teilnehmer ?? 0;
      zeile.kurseinheiten += eintrag.kurseinheiten;
    }
    return zeile;
  });
  const schilfGesamt = schilfZeilen.reduce<SchilfZeile>((summe, zeile) => ({
    ...summe,
    halbtaegig: summe.halbtaegig + zeile.halbtaegig, ganztaegig: summe.ganztaegig + zeile.ganztaegig,
    mehrtaegig: summe.mehrtaegig + zeile.mehrtaegig, wochenende: summe.wochenende + zeile.wochenende,
    teilnehmer: summe.teilnehmer + zeile.teilnehmer, kurseinheiten: summe.kurseinheiten + zeile.kurseinheiten,
  }), { kategorie: "GESAMT", label: "Gesamt", halbtaegig: 0, ganztaegig: 0, mehrtaegig: 0, wochenende: 0, teilnehmer: 0, kurseinheiten: 0 });

  // --- Liste „lokale Fortbildungen zum Thema Inklusion“ ---
  const inklusion = gezaehlt
    .filter((eintrag) => eintrag.bogen === "LFB" && eintrag.inklusion)
    .sort((a, b) => (a.datum?.getTime() ?? Infinity) - (b.datum?.getTime() ?? Infinity) || a.thema.localeCompare(b.thema, "de"));

  const portal = gezaehlt.filter((eintrag) => eintrag.herkunft === "PORTAL");
  return {
    jahr: eingabe.jahr,
    jetzt,
    posten,
    lfb: { zeilen: lfbZeilen, gesamt: lfbGesamt },
    uebersicht: { veranstaltungen: lfbGesamt.klassen, teilnehmer: teilnehmerJeKlasse, teilnehmerGesamt: lfbGesamt.teilnehmer, kurseinheiten: lfbGesamt.kurseinheiten },
    schilf: { zeilen: schilfZeilen, gesamt: schilfGesamt },
    inklusion: { zeilen: inklusion, teilnehmer: inklusion.reduce((summe, eintrag) => summe + (eintrag.teilnehmer ?? 0), 0) },
    offen: {
      /** Fehlen in den Bögen, bis eine Zeile gewählt oder ein Schlagwort zugeordnet ist. */
      ohneKategorie: portal.filter((eintrag) => eintrag.kategorie === null).length,
      /** Davon: Schlagworte mehrerer Zeilen, bitte von Hand wählen. */
      mehrdeutig: portal.filter((eintrag) => eintrag.kategorieMehrdeutig).length,
      /** Zählen als Veranstaltung, aber mit 0 Teilnehmenden. */
      ohneTeilnehmer: portal.filter((eintrag) => eintrag.teilnehmer === null).length,
      /** Lange Reihen, deren Dauer noch aus Beginn und Ende geschätzt ist. */
      dauerPruefen: portal.filter((eintrag) => eintrag.dauerPruefen).length,
      /** Vermutlich doppelt erfasste Veranstaltungen (je beteiligtem Eintrag). */
      moeglicheDubletten: portal.filter((eintrag) => eintrag.moeglicheDublette).length,
      /** FIBS-Entwürfe, die wegen eines gepflegten Eintrags nicht zählen. */
      ausgelasseneDubletten: posten.filter((eintrag) => eintrag.alsDubletteAusgelassen).length,
    },
  };
}

export type Schulamtsstatistik = ReturnType<typeof erstelleStatistik>;

export const STATISTIK_HINWEISE = [
  "Gezählt werden beendete Veranstaltungen mit Beginn im gewählten Kalenderjahr: freigegebene und archivierte sowie aus FIBS übernommene Entwürfe. Abgesagte Veranstaltungen und ALP-Lehrgänge zählen nicht.",
  "RLFB erscheint im Bogen der Staatlichen Schulämter und in der allgemeinen Übersicht, SchiLf im Bogen der schulinternen Lehrerfortbildung.",
  "Die Zeile ergibt sich aus der ausdrücklichen Auswahl, sonst aus den zugeordneten Schlagworten des Schulamts. Veranstaltungen ohne Zeile fehlen in den Bögen, bis sie zugeordnet sind.",
  "Dauer: am selben Tag bis fünf Stunden ein Halbtag, sonst ein Tag; über mehrere Tage die Zahl der Kalendertage. Bei Reihen mit freien Tagen dazwischen bitte die tatsächliche Dauer eintragen, zum Beispiel 1,5 Tage für drei Nachmittage. Halbe Tage stehen im Bogen in der nächsten vollen Spalte (1,5 Tage unter „2 Tage“), die Kurseinheiten rechnen mit dem genauen Wert.",
  "SchiLf: „mehrtägig“ sind auch Veranstaltungen an mehreren Nachmittagen zu einer Thematik, selbst wenn sie zusammen nur einen Tag ergeben.",
  "Kurseinheiten = Teilnehmende × Tage, ein Halbtag zählt 0,5. Teilnehmende werden mit Mehrfachzählung addiert. Ohne gemeldete Teilnehmerzahl zählt die Veranstaltung mit 0 Teilnehmenden.",
  "Nachträge sind von Hand gepflegte Zeilen für Veranstaltungen, die nicht im Portal stehen. Sie werden zu den berechneten Werten addiert.",
  "Veranstaltungen werden nach Ablauf der Aufbewahrungsfrist aus dem Portal entfernt. Bitte die Excel-Bögen eines abgeschlossenen Jahres ablegen; später lässt sich die Meldung nicht mehr vollständig nachrechnen.",
];

export function statistikZahl(wert: number): string {
  return wert.toLocaleString("de-DE", { maximumFractionDigits: 2 });
}
