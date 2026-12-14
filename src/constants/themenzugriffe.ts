/**
 * Quicklinks der öffentlichen Startseite: Themen und Fächer, nach denen
 * Lehrkräfte am häufigsten suchen.
 *
 * Jeder Eintrag ist ein eigener Filter (`thema=<schluessel>`), keine freie
 * Volltextsuche: Gesucht wird nur in Titel, Kurztitel, Fach und den frei
 * vergebenen Schlagworten, nicht in der Beschreibung und nicht im Ortsnamen.
 * Sonst fände „DaZ“ jedes „dazu“ und „Sport“ jede Veranstaltung in einer
 * Sporthalle. Pflicht-Schlagworte wie „Medienteam-UAMM“ zählen nicht, weil
 * sie an jeder Fortbildung eines Bezirks hängen.
 *
 * Diese Datei enthält nur Daten und reine Funktionen; die Datenbankbedingung
 * dazu baut `filterZuWhere()` in src/lib/filter.ts.
 */

export interface Suchwort {
  text: string;
  /**
   * Groß- und Kleinschreibung beachten. Für Abkürzungen, die als Wortteil
   * ständig vorkommen: „DaZ“ statt „dazu“, „HSU“ statt „Hsu…“.
   */
  exakt?: boolean;
}

export interface Themenzugriff {
  /** Wert des Suchparameters `thema`. */
  schluessel: string;
  label: string;
  gruppe: "THEMA" | "FACH";
  woerter: Suchwort[];
  /** Zusätzlich jede Fortbildung mit DigCompEdu-Kompetenz. */
  mitDigComp?: boolean;
}

const w = (...texte: string[]): Suchwort[] => texte.map((text) => ({ text }));

export const THEMENZUGRIFFE: Themenzugriff[] = [
  {
    schluessel: "digitalisierung", label: "Digitalisierung", gruppe: "THEMA", mitDigComp: true,
    woerter: w("digital", "Medienbildung", "Medienkompetenz", "Medienkonzept", "künstliche Intelligenz", "iPad", "BayernCloud", "mebis"),
  },
  { schluessel: "inklusion", label: "Inklusion", gruppe: "THEMA", woerter: w("Inklusion", "inklusiv", "Förderbedarf", "Förderschwerpunkt") },
  { schluessel: "lesefoerderung", label: "Leseförderung", gruppe: "THEMA", woerter: w("Leseförder", "Lesekompetenz", "Lesen", "Lesestrategie") },
  { schluessel: "praevention", label: "Prävention", gruppe: "THEMA", woerter: w("Prävention", "Mobbing", "Kinderschutz", "Suchtvorbeugung") },
  { schluessel: "gesundheit", label: "Lehrergesundheit", gruppe: "THEMA", woerter: w("Lehrergesundheit", "Gesundheit", "Resilienz", "Stressbewältigung", "Achtsamkeit") },
  { schluessel: "schulentwicklung", label: "Schulentwicklung", gruppe: "THEMA", woerter: w("Schulentwicklung", "Unterrichtsentwicklung", "Qualitätsentwicklung") },

  { schluessel: "deutsch", label: "Deutsch", gruppe: "FACH", woerter: w("Deutschunterricht", "Fach Deutsch", "Rechtschreib", "Grammatik", "Schreibkompetenz", "Deutsch") },
  { schluessel: "daz", label: "DaZ", gruppe: "FACH", woerter: [{ text: "DaZ", exakt: true }, { text: "Deutsch als Zweitsprache" }, { text: "Deutschklasse" }] },
  { schluessel: "mathematik", label: "Mathematik", gruppe: "FACH", woerter: w("Mathe") },
  { schluessel: "englisch", label: "Englisch", gruppe: "FACH", woerter: w("Englisch", "English") },
  { schluessel: "hsu", label: "HSU", gruppe: "FACH", woerter: [{ text: "HSU", exakt: true }, { text: "Heimat- und Sachunterricht" }, { text: "Sachunterricht" }] },
  { schluessel: "sport", label: "Sport", gruppe: "FACH", woerter: w("Sportunterricht", "Schwimm", "Sport") },
  { schluessel: "musik", label: "Musik", gruppe: "FACH", woerter: w("Musik") },
  { schluessel: "kunst", label: "Kunst", gruppe: "FACH", woerter: w("Kunstunterricht", "Fach Kunst", "Kunst") },
  { schluessel: "religion", label: "Religion", gruppe: "FACH", woerter: w("Religion", "Ethik") },
  { schluessel: "informatik", label: "Informatik", gruppe: "FACH", woerter: w("Informatik", "Programmier") },
];

export function findeThemenzugriff(schluessel: string | undefined): Themenzugriff | undefined {
  return schluessel ? THEMENZUGRIFFE.find((eintrag) => eintrag.schluessel === schluessel) : undefined;
}

/** Was eine Fortbildung für den Abgleich im Speicher braucht. */
export interface ThemenTreffer {
  titel: string;
  kurztitel: string | null;
  fach: string | null;
  /** Nur freie Schlagworte, keine Pflicht-Schlagworte. */
  schlagworte: string[];
  hatDigComp: boolean;
}

/**
 * Dieselbe Regel wie die Datenbankbedingung in filterZuWhere(), für die
 * Zählung auf der Startseite in einem einzigen Durchlauf.
 */
export function passtZuThema(fortbildung: ThemenTreffer, zugriff: Themenzugriff): boolean {
  if (zugriff.mitDigComp && fortbildung.hatDigComp) return true;
  const felder = [fortbildung.titel, fortbildung.kurztitel ?? "", fortbildung.fach ?? "", ...fortbildung.schlagworte];
  return zugriff.woerter.some(({ text, exakt }) => felder.some((feld) =>
    exakt ? feld.includes(text) : feld.toLocaleLowerCase("de").includes(text.toLocaleLowerCase("de"))));
}
