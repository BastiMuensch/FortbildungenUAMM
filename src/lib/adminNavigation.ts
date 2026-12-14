import { aktuellesSchuljahr } from "@/lib/datetime";
import { parseSchuljahr, schuljahrBezeichnung } from "@/lib/schuljahr";
import { darfFreigeben, type Rolle } from "@/constants/fortbildung";

type KontextParameter = {
  bezirk?: string | string[];
  schuljahr?: string | string[];
};

/** Bereich und Schuljahr reisen mit; lokale Such- und Arbeitsfilter bleiben auf ihrer Seite. */
export function adminBereichUrl(pfad: string, params: KontextParameter): string {
  const url = new URL(pfad, "https://intern.invalid");
  for (const name of ["bezirk", "schuljahr"] as const) {
    const roh = params[name];
    const wert = (Array.isArray(roh) ? roh[0] : roh)?.trim();
    if (wert) url.searchParams.set(name, wert);
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

export function fortbildungsDetailUrl(id: string, rueckkehrUrl?: string): string {
  const pfad = `/admin/fortbildungen/${id}`;
  return rueckkehrUrl ? `${pfad}?zurueck=${encodeURIComponent(rueckkehrUrl)}` : pfad;
}

/** Arbeitsliste für die Prüfung bzw. für die eigenen eingereichten Veranstaltungen. */
export function einreichungenUrl(rolle: Rolle, params: KontextParameter): string {
  const pfad = darfFreigeben(rolle) ? "/admin/freigaben" : "/admin/fortbildungen?ansicht=eingereicht";
  return adminBereichUrl(pfad, params);
}

/** Ordnet auch Unterseiten und die Herkunft einer geöffneten Veranstaltung ihrem Menüpunkt zu. */
export function aktivesMenueziel(pfad: string, params: Pick<URLSearchParams, "get">, rolle: Rolle): string {
  if (pfad.startsWith("/admin/fortbildungen/")) {
    const rueckkehr = erlaubteAdminRueckkehr(params.get("zurueck") ?? undefined);
    if (rueckkehr) {
      const liste = new URL(rueckkehr, "https://intern.invalid");
      pfad = liste.pathname;
      params = liste.searchParams;
    } else {
      return "/admin/fortbildungen";
    }
  }
  if (pfad === "/admin/freigaben") return einreichungenUrl(rolle, {});
  if (pfad === "/admin/fortbildungen") {
    const ansicht = params.get("ansicht");
    if (ansicht === "eingereicht") return einreichungenUrl(rolle, {});
    if (ansicht === "entwuerfe" || (ansicht === "fibs" && darfFreigeben(rolle))) return `${pfad}?ansicht=${ansicht}`;
  }
  // Die Schulamtsstatistik hat für die Verwaltung einen eigenen Menüpunkt.
  if (pfad === "/admin/statistik" && darfFreigeben(rolle)) return pfad;
  if (["/admin/auswertung", "/admin/statistik", "/admin/archiv"].includes(pfad)) return "/admin/katalog";
  if (["/admin/referenten", "/admin/bezirke"].includes(pfad)) return "/admin/personen";
  if (["/admin/orte", "/admin/schlagworte", "/admin/unterschriften", "/admin/kontakt", "/admin/import", "/admin/einrichtung", "/admin/texte", "/admin/datensicherung"].includes(pfad)) return "/admin/verwaltung";
  return pfad;
}

/** Auf Detailseiten steckt die Listenauswahl im Rücklink. Auch das Hauptmenü übernimmt sie. */
export function leseAdminKontext(params: Pick<URLSearchParams, "get">): KontextParameter {
  const rueckkehr = erlaubteAdminRueckkehr(params.get("zurueck") ?? undefined);
  const liste = rueckkehr ? new URL(rueckkehr, "https://intern.invalid").searchParams : null;
  return {
    bezirk: params.get("bezirk") ?? liste?.get("bezirk") ?? undefined,
    schuljahr: params.get("schuljahr") ?? liste?.get("schuljahr") ?? undefined,
  };
}

/** Dieselbe Vorgabe wie in den Arbeitsansichten; „alle“ ist eine bewusste Auswahl. */
export function adminSchuljahr(wert: string | null | undefined, aktuell = aktuellesSchuljahr()): string {
  if (wert === "alle") return "alle";
  const jahr = parseSchuljahr(wert ?? undefined);
  return jahr === null ? aktuell : schuljahrBezeichnung(jahr);
}

/** Erlaubt Rücksprünge nur in die bekannten internen Arbeitslisten. */
export function erlaubteAdminRueckkehr(wert: string | string[] | undefined): string | null {
  const text = (Array.isArray(wert) ? wert[0] : wert)?.trim();
  if (!text) return null;

  try {
    const url = new URL(text, "https://intern.invalid");
    if (url.origin !== "https://intern.invalid") return null;
    if (!["/admin", "/admin/fortbildungen", "/admin/freigaben", "/admin/nachbereitung", "/admin/katalog", "/admin/auswertung", "/admin/statistik", "/admin/kalender"].includes(url.pathname)) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}
