/**
 * Wertelisten der Schulamtsstatistik.
 *
 * Die Statistik bildet die Jahresmeldung der Staatlichen Schulämter an die
 * Regierung von Schwaben nach: Zeilen und Spalten entsprechen den dortigen
 * Bögen. Wie alle aufzählbaren Werte stehen sie als String in der Datenbank
 * und werden hier — und nur hier — gepflegt.
 */

type ValueOf<T extends ReadonlyArray<{ value: string }>> = T[number]["value"];

/**
 * Die beiden Bögen der Jahresmeldung. Welcher Bogen gilt, ergibt sich aus der
 * Organisationsform: RLFB zählt als lokale Fortbildung des Schulamts, SchiLf
 * als schulinterne Lehrerfortbildung. ALP-Lehrgänge meldet das Schulamt nicht.
 */
export const STATISTIK_BOEGEN = [
  { value: "LFB", label: "Fortbildungsveranstaltungen der Staatlichen Schulämter", kurz: "Lokale Fortbildung" },
  { value: "SCHILF", label: "Schulinterne Lehrerfortbildung", kurz: "SchiLf" },
] as const;

export type StatistikBogen = ValueOf<typeof STATISTIK_BOEGEN>;

export const STATISTIK_KATEGORIEN = {
  LFB: [
    { value: "SCHWERPUNKT", label: "Schwerpunktthemen" },
    { value: "SCHULPAEDAGOGIK", label: "Schulpädagogik" },
    { value: "FACHDIDAKTIK_GS", label: "Fachdidaktik GS" },
    { value: "FACHDIDAKTIK_MS", label: "Fachdidaktik MS" },
    { value: "DIENSTAUFGABEN", label: "Lehrgänge für bes. Dienstaufgaben" },
    { value: "SONSTIGE", label: "Sonstige Veranstaltungen" },
  ],
  SCHILF: [
    { value: "SCHULENTWICKLUNG", label: "Schulentwicklung" },
    { value: "FACHDIDAKTIK_GS", label: "Fachdidaktik Grundschule" },
    { value: "FACHDIDAKTIK_MS", label: "Fachdidaktik Mittelschule" },
    { value: "ERZIEHUNG", label: "Erziehungsaufgaben" },
    { value: "KOOPERATION", label: "Kooperation mit anderen Einrichtungen (z. B. Kindergärten, Wirtschaft)" },
    { value: "ELTERNARBEIT", label: "Elternarbeit" },
    { value: "NEUE_MEDIEN", label: "Neue Medien" },
    { value: "BELASTUNGEN", label: "Umgang mit beruflichen Belastungen" },
    { value: "SONSTIGES", label: "Sonstiges" },
  ],
} as const satisfies Record<StatistikBogen, ReadonlyArray<{ value: string; label: string }>>;

/** Spalten des Bogens der Schulämter und der allgemeinen Übersicht. */
export const DAUERKLASSEN = [
  { value: "HALB", label: "Halbtage" },
  { value: "T1", label: "1 Tag" },
  { value: "T2", label: "2 Tage" },
  { value: "T3", label: "3 Tage" },
  { value: "T4", label: "4 Tage" },
  { value: "T5", label: "5 Tage" },
  { value: "MEHR", label: "> 5 Tage" },
] as const;

export type Dauerklasse = ValueOf<typeof DAUERKLASSEN>;

/** Auswahl im Formular: Dauer je Veranstaltung in Tagen. */
export const STATISTIK_TAGE_AUSWAHL = [
  { tage: 0.5, label: "Halbtag" },
  { tage: 1, label: "1 Tag" },
  { tage: 1.5, label: "1,5 Tage (z. B. drei Nachmittage)" },
  { tage: 2, label: "2 Tage" },
  { tage: 2.5, label: "2,5 Tage" },
  { tage: 3, label: "3 Tage" },
  { tage: 3.5, label: "3,5 Tage" },
  { tage: 4, label: "4 Tage" },
  { tage: 4.5, label: "4,5 Tage" },
  { tage: 5, label: "5 Tage" },
] as const;

/** Längste Veranstaltung, die sich eintragen lässt — schützt vor Tippfehlern. */
export const STATISTIK_TAGE_MAX = 60;

/**
 * Bis zu dieser Länge gilt eine Veranstaltung an einem Kalendertag als Halbtag
 * (z. B. ein Nachmittag), darüber als ganzer Tag.
 */
export const HALBTAG_HOECHSTENS_STUNDEN = 5;

export function bogenFuerOrganisationsform(organisationsform: string): StatistikBogen | null {
  if (organisationsform === "REGIONAL") return "LFB";
  if (organisationsform === "SCHILF") return "SCHILF";
  return null;
}

export function istStatistikBogen(wert: string): wert is StatistikBogen {
  return STATISTIK_BOEGEN.some((bogen) => bogen.value === wert);
}

export function istStatistikKategorie(bogen: StatistikBogen, wert: string): boolean {
  return STATISTIK_KATEGORIEN[bogen].some((kategorie) => kategorie.value === wert);
}

export function statistikKategorieLabel(bogen: StatistikBogen, wert: string | null | undefined): string {
  if (!wert) return "—";
  return STATISTIK_KATEGORIEN[bogen].find((kategorie) => kategorie.value === wert)?.label ?? wert;
}
