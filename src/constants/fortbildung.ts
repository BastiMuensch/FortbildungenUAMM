/**
 * Zentrale Werteliste für alle aufzählbaren Felder einer Fortbildung.
 *
 * Die Datenbank speichert diese Werte als String (siehe Kommentar in
 * prisma/schema.prisma). Hier — und nur hier — werden sie gepflegt; zod,
 * Formular, Filter und Export leiten sich davon ab.
 */

/** Hilfstyp: aus einer `as const`-Liste den Union-Typ der `value`s ziehen. */
type ValueOf<T extends ReadonlyArray<{ value: string }>> = T[number]["value"];

// ---------------------------------------------------------------------------

/**
 * Die drei Ebenen der bayerischen Lehrerfortbildung.
 *
 * Der Datenbankwert `REGIONAL` bleibt aus Rücksicht auf bestehende Einträge
 * unverändert — nach außen heißt diese Ebene RLFB.
 */
export const ORGANISATIONSFORMEN = [
  {
    value: "SCHILF",
    label: "SchiLf",
    kurz: "SchiLf",
    beschreibung: "Schulinterne Lehrerfortbildung an einer einzelnen Schule.",
  },
  {
    value: "REGIONAL",
    label: "RLFB (regional)",
    kurz: "RLFB",
    beschreibung:
      "Regionale Lehrerfortbildung des Schulamts, ausgeschrieben über FIBS.",
  },
  {
    value: "ALP",
    label: "ALP Dillingen",
    kurz: "ALP",
    beschreibung:
      "Zentrale Lehrerfortbildung der Akademie für Lehrerfortbildung und Personalführung.",
  },
] as const;

export type Organisationsform = ValueOf<typeof ORGANISATIONSFORMEN>;

/** Reihenfolge für Berichte und Exporte: SchiLf, RLFB, ALP. */
export const ORGANISATIONSFORM_REIHENFOLGE: Organisationsform[] = [
  "SCHILF",
  "REGIONAL",
  "ALP",
];

/** Kurzform für Tabellen und PDF-Überschriften. */
export function organisationsformKurz(wert: string): string {
  return ORGANISATIONSFORMEN.find((o) => o.value === wert)?.kurz ?? wert;
}

/**
 * Farbklassen je Ebene.
 *
 * Als vollständige Klassennamen hinterlegt, weil Tailwind zusammengesetzte
 * Namen wie `bg-${wert}` nicht findet. Die Farben selbst stehen als Token in
 * globals.css und stammen aus den Wappen der Region.
 *
 *   flaeche — kräftig gefüllt, für Etiketten
 *   weich   — zurückhaltend, für größere Flächen wie Kalendereinträge
 *   kante   — linker Balken einer Listenzeile
 */
const EBENE_KLASSEN = {
  SCHILF: {
    text: "text-schilf",
    flaeche: "bg-schilf text-white",
    weich: "bg-schilf-weich text-schilf",
    balken: "bg-schilf",
    kante: "border-l-schilf",
  },
  REGIONAL: {
    text: "text-regional",
    flaeche: "bg-regional text-white",
    weich: "bg-regional-weich text-regional",
    balken: "bg-regional",
    kante: "border-l-regional",
  },
  ALP: {
    text: "text-alp",
    flaeche: "bg-alp text-white",
    weich: "bg-alp-weich text-alp",
    balken: "bg-alp",
    kante: "border-l-alp",
  },
} as const;

export function ebeneKlassen(wert: string) {
  return EBENE_KLASSEN[wert as keyof typeof EBENE_KLASSEN] ?? EBENE_KLASSEN.REGIONAL;
}

// ---------------------------------------------------------------------------

export const VERANSTALTUNGSFORMATE = [
  { value: "ESESSION", label: "eSession" },
  { value: "PRAESENZ", label: "Präsenz" },
] as const;

export type Veranstaltungsformat = ValueOf<typeof VERANSTALTUNGSFORMATE>;

// ---------------------------------------------------------------------------

/**
 * Schularten. `standard: true` wird im Formular vorausgewählt — das Schulamt
 * Memmingen-Unterallgäu ist für Grund- und Mittelschulen zuständig, alles
 * andere ist der Ausnahmefall.
 */
export const SCHULARTEN = [
  { value: "GRUNDSCHULE", label: "Grundschule", standard: true },
  { value: "MITTELSCHULE", label: "Mittelschule", standard: true },
  { value: "FOERDERSCHULE", label: "Förderschule", standard: false },
  { value: "REALSCHULE", label: "Realschule", standard: false },
  { value: "GYMNASIUM", label: "Gymnasium", standard: false },
  { value: "BERUFLICHE_SCHULE", label: "Berufliche Schule", standard: false },
  { value: "SCHULARTUEBERGREIFEND", label: "Schulartübergreifend", standard: false },
] as const;

export type Schulart = ValueOf<typeof SCHULARTEN>;

export const SCHULARTEN_STANDARD: Schulart[] = SCHULARTEN.filter(
  (s) => s.standard,
).map((s) => s.value);

// ---------------------------------------------------------------------------

export const NIVEAUSTUFEN = [
  { value: "NIVEAU_I_II", label: "Niveaustufe I/II" },
  { value: "NIVEAU_III_IV", label: "Niveaustufe III/IV" },
  { value: "NIVEAU_V_VI", label: "Niveaustufe V/VI" },
] as const;

export type Niveaustufe = ValueOf<typeof NIVEAUSTUFEN>;

// ---------------------------------------------------------------------------

export const STATUS = [
  {
    value: "ENTWURF",
    label: "Entwurf",
    beschreibung: "In Arbeit. Nur intern sichtbar, erscheint nicht im Frontend.",
  },
  {
    value: "EINGEREICHT",
    label: "Zur Freigabe eingereicht",
    beschreibung:
      "Wartet auf die Freigabe durch die Administration. Noch nicht im Frontend.",
  },
  {
    value: "VEROEFFENTLICHT",
    label: "Freigegeben",
    beschreibung: "Für Lehrkräfte sichtbar, im Kalender und im ICS-Feed.",
  },
  {
    value: "ABGESAGT",
    label: "Abgesagt",
    beschreibung: "Bleibt sichtbar, ist aber deutlich als abgesagt markiert.",
  },
  {
    value: "ARCHIVIERT",
    label: "Archiviert",
    beschreibung: "Aus dem Frontend genommen, im Admin weiter auffindbar.",
  },
] as const;

export type FortbildungStatus = ValueOf<typeof STATUS>;

/** Status, die grundsätzlich für die öffentliche Anzeige infrage kommen. */
export const STATUS_OEFFENTLICH: FortbildungStatus[] = [
  "VEROEFFENTLICHT",
  "ABGESAGT",
];

export function istInterneSchilf(fortbildung: { organisationsform: string; schilfOeffentlich: boolean }): boolean {
  return fortbildung.organisationsform === "SCHILF" && !fortbildung.schilfOeffentlich;
}

/**
 * Status, die Referentinnen und Referenten selbst setzen dürfen.
 *
 * Veröffentlichen ist ausdrücklich der Administration vorbehalten — eine
 * Ausschreibung auf der Seite des Schulamts soll niemand ohne Gegenlesen
 * online stellen können.
 */
export const STATUS_FUER_REFERENTEN: FortbildungStatus[] = [
  "ENTWURF",
  "EINGEREICHT",
];

/**
 * Veröffentlichen und Freigaben sind ein administrativer Schritt: Nur die
 * Administration kann eine Ausschreibung ins öffentliche Angebot überführen.
 */
export function darfFreigeben(rolle: Rolle): boolean {
  return istVerwaltungsRolle(rolle);
}

/**
 * Regierung, BdB und Schulamt. BdB und Schulamt bleiben in allen Abfragen auf
 * ihre zugeordneten Schulamtsbezirke begrenzt (siehe berechtigungsScope.ts).
 */
export function istVerwaltungsRolle(rolle: string): boolean {
  return rolle === "RVS" || rolle === "ADMIN" || rolle === "SCHULAMT";
}

/** BdB und Schulamt: Verwaltung mit Bezirksbindung. */
export function istBezirksVerwaltung(rolle: string): boolean {
  return rolle === "ADMIN" || rolle === "SCHULAMT";
}

/** Rollen, die über die RvS eingeladen und einem Bezirk zugeordnet werden. */
export const BEZIRKS_ROLLEN = ["ADMIN", "SCHULAMT"] as const;
export type BezirksRolle = (typeof BEZIRKS_ROLLEN)[number];

/** Alle Rollen, die Fortbildungen erfassen dürfen (auch im Client nutzbar). */
export const ERFASSER_ROLLEN: readonly string[] = ["RVS", "ADMIN", "SCHULAMT", "REFERENT"];

// ---------------------------------------------------------------------------

export const QUELLEN = [
  { value: "MANUELL", label: "Manuell erfasst" },
  { value: "FIBS_IMPORT", label: "Aus FIBS importiert" },
] as const;

export type Quelle = ValueOf<typeof QUELLEN>;

// ---------------------------------------------------------------------------

export const ROLLEN = [
  {
    value: "RVS",
    label: "Regierung von Schwaben",
    beschreibung: "Verwaltet alle Bezirke und ihre Zuständigkeiten.",
  },
  {
    value: "ADMIN",
    label: "BdB",
    beschreibung: "Verwaltet die zugeordneten Schulamtsbezirke.",
  },
  {
    value: "SCHULAMT",
    label: "Schulamt",
    beschreibung:
      "Verwaltet die zugeordneten Schulamtsbezirke, eigene Referentinnen und Referenten samt Zugängen sowie die Schulamtsstatistik.",
  },
  {
    value: "REFERENT",
    label: "Referent",
    beschreibung:
      "Darf eigene Fortbildungen anlegen und pflegen sowie Teilnehmerzahlen für eigene SchiLf nachtragen.",
  },
] as const;

export type Rolle = ValueOf<typeof ROLLEN>;

// ---------------------------------------------------------------------------


// ---------------------------------------------------------------------------
// Hilfsfunktionen für Labels

function labelLookup<T extends ReadonlyArray<{ value: string; label: string }>>(
  list: T,
) {
  return (value: string | null | undefined): string => {
    if (!value) return "—";
    return list.find((entry) => entry.value === value)?.label ?? value;
  };
}

export const organisationsformLabel = labelLookup(ORGANISATIONSFORMEN);
export const formatLabel = labelLookup(VERANSTALTUNGSFORMATE);
export const schulartLabel = labelLookup(SCHULARTEN);
export const niveaustufeLabel = labelLookup(NIVEAUSTUFEN);
export const statusLabel = labelLookup(STATUS);
export const rolleLabel = labelLookup(ROLLEN);

/** Reine Werte-Arrays, wie zod sie für `z.enum()` erwartet. */
export const ORGANISATIONSFORM_VALUES = ORGANISATIONSFORMEN.map((o) => o.value) as [
  Organisationsform,
  ...Organisationsform[],
];
export const FORMAT_VALUES = VERANSTALTUNGSFORMATE.map((f) => f.value) as [
  Veranstaltungsformat,
  ...Veranstaltungsformat[],
];
export const SCHULART_VALUES = SCHULARTEN.map((s) => s.value) as [
  Schulart,
  ...Schulart[],
];
export const NIVEAUSTUFE_VALUES = NIVEAUSTUFEN.map((n) => n.value) as [
  Niveaustufe,
  ...Niveaustufe[],
];
export const STATUS_VALUES = STATUS.map((s) => s.value) as [
  FortbildungStatus,
  ...FortbildungStatus[],
];
export const ROLLE_VALUES = ROLLEN.map((r) => r.value) as [Rolle, ...Rolle[]];
/** Nachweisarten für die freiwillige öffentliche Namensnennung. */
export const NAMENSFREIGABE_ENTSCHEIDUNGEN = ["ERTEILT", "WIDERRUFEN", "GESTOPPT"] as const;

export const NAMENSFREIGABE_VERSION = "2026-10-05.1";
/** Status einer verschlüsselten täglichen Vollsicherung. */
export const DATENSICHERUNG_STATUS = ["LAEUFT", "BEREIT", "FEHLER"] as const;
export const NAMENSFREIGABE_TEXT =
  "Ich willige ein, dass die Regierung von Schwaben meinen Vor- und Nachnamen bei den mir zugeordneten veröffentlichten Fortbildungen in diesem Portal nennt: auf den Webseiten, in öffentlichen Kalenderfeeds (ICS) und in öffentlichen Ausschreibungs-PDFs. Mein Name darf außerdem auf Teilnahmebescheinigungen zu den mir zugeordneten SchiLf für die jeweiligen Teilnehmenden erscheinen. Dies gilt für alle meine Bezirkszuordnungen und auch für künftige Fortbildungen. Dienststelle und Kontaktdaten werden nicht veröffentlicht. Die Einwilligung ist freiwillig; eine Ablehnung oder ein Widerruf hat keine Nachteile für mein Konto oder meine dienstlichen Aufgaben. Ich kann sie jederzeit unter ‚Eigenes Konto‘ widerrufen. Die Rechtmäßigkeit der bisherigen Veröffentlichung bleibt unberührt. Bereits heruntergeladene oder gedruckte Kopien und Suchmaschinenkopien kann das Portal nicht zurückholen.";
