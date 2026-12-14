import {
  berlinIsoDatum,
  kalenderMonat,
  kalenderTage,
  leseKalendertag,
  montagIndex,
  tagesBeginn,
  verschiebeKalendertag,
} from "@/lib/datetime";
import { baueUrl, type SuchParameter } from "@/lib/filter";

type Ansicht = "woche" | "monat";

export function kalenderAuswahl(params: SuchParameter, standard: Ansicht, jetzt = new Date()) {
  const wert = (name: string) => {
    const roh = params[name];
    return Array.isArray(roh) ? roh[0] : roh;
  };
  const ansicht = wert("ansicht");
  const alterMonat = leseKalendertag(wert("monat") ? `${wert("monat")}-01` : undefined);
  const modus: Ansicht = ansicht === "woche" || ansicht === "monat" ? ansicht : alterMonat ? "monat" : standard;
  const bezug = leseKalendertag(wert("datum")) ?? alterMonat ?? jetzt;
  const monat = kalenderMonat(bezug);
  const montag = verschiebeKalendertag(bezug, -montagIndex(bezug));
  const sonntag = verschiebeKalendertag(montag, 6);
  const monatIso = berlinIsoDatum(monat).slice(0, 7);
  const monatsTage = kalenderTage(monat);
  // Ganze Wochen rendern, bis der letzte Tag des Monats erreicht ist.
  const endeMonat = monatsTage.findLastIndex((tag) => berlinIsoDatum(tag).startsWith(monatIso));
  const tage = modus === "woche"
    ? Array.from({ length: 7 }, (_, index) => verschiebeKalendertag(montag, index))
    : monatsTage.slice(0, (Math.floor(endeMonat / 7) + 1) * 7);
  const von = modus === "woche" ? montag : monat;
  const bisOffen = modus === "woche" ? verschiebeKalendertag(sonntag, 1) : kalenderMonat(monat, 1);
  const auswahl = leseKalendertag(wert("tag"));
  const tag = auswahl && auswahl >= von && auswahl < bisOffen ? auswahl : undefined;

  return {
    modus, bezug, monat, monatIso, montag, sonntag, tage, tag,
    heute: berlinIsoDatum(jetzt),
    von: tagesBeginn(von),
    bisOffen: tagesBeginn(bisOffen),
  };
}

export type KalenderAuswahl = ReturnType<typeof kalenderAuswahl>;

export function kalenderUrl(pfad: string, params: SuchParameter, ansicht: "woche" | "monat", datum?: Date, tag?: Date) {
  return baueUrl(pfad, params, {
    ansicht, monat: undefined, datum: datum && berlinIsoDatum(datum), tag: tag && berlinIsoDatum(tag),
  });
}

export function kalenderBelegung<T extends { beginn: Date; ende: Date }>(
  auswahl: KalenderAuswahl,
  termine: T[],
) {
  const mitTagen = termine.map((termin) => ({
    termin, von: berlinIsoDatum(termin.beginn), bis: berlinIsoDatum(termin.ende),
  }));
  const nachTag = new Map(auswahl.tage.map((tag) => {
    const iso = berlinIsoDatum(tag);
    return [iso, mitTagen.filter((t) => t.von <= iso && t.bis >= iso).length];
  }));
  const tag = auswahl.tag && berlinIsoDatum(auswahl.tag);
  const sichtbar = tag
    ? mitTagen.filter((t) => t.von <= tag && t.bis >= tag).map((t) => t.termin)
    : termine;
  return { nachTag, sichtbar };
}
