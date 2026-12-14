/**
 * Quicklinks der öffentlichen Startseite: Themen und Fächer, nach denen
 * Lehrkräfte am häufigsten suchen.
 *
 * Jeder Eintrag ist eine gewöhnliche Volltextsuche (`q`). Der Suchbegriff ist
 * bewusst ein Wortstamm, damit „digital“ auch „Digitalisierung“ und „digitale
 * Medien“ findet. Sehr kurze Begriffe wie „KI“ fehlen absichtlich: Die Suche
 * vergleicht Wortteile und fände damit auch „Kinder“.
 */
export interface Themenzugriff {
  label: string;
  /** Wert für den Suchparameter `q`. */
  suche: string;
}

export const THEMEN_ZUGRIFFE: Themenzugriff[] = [
  { label: "Digitalisierung", suche: "digital" },
  { label: "Inklusion", suche: "Inklusion" },
  { label: "Leseförderung", suche: "Lesen" },
  { label: "Prävention", suche: "Prävention" },
  { label: "Lehrergesundheit", suche: "Gesundheit" },
  { label: "Schulentwicklung", suche: "Schulentwicklung" },
];

export const FACH_ZUGRIFFE: Themenzugriff[] = [
  { label: "Deutsch", suche: "Deutsch" },
  { label: "DaZ", suche: "DaZ" },
  { label: "Mathematik", suche: "Mathe" },
  { label: "Englisch", suche: "Englisch" },
  { label: "HSU", suche: "HSU" },
  { label: "Sport", suche: "Sport" },
  { label: "Musik", suche: "Musik" },
  { label: "Kunst", suche: "Kunst" },
  { label: "Religion", suche: "Religion" },
  { label: "Informatik", suche: "Informatik" },
];
