"use client";

import { useActionState, useState } from "react";
import Link from "next/link";

import { loescheStatistikNachtrag, speichereStatistikAngaben, speichereStatistikNachtrag, speichereStatistikSchlagworte } from "@/actions/statistik";
import { Button } from "@/components/ui/button";
import { STATISTIK_BOEGEN, STATISTIK_KATEGORIEN, STATISTIK_TAGE_AUSWAHL, type StatistikBogen } from "@/constants/statistik";
import type { FormularState } from "@/lib/validation/fortbildung";

const auswahlKlasse = "h-8 w-full min-w-0 rounded-lg border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

/**
 * Schlichtes Eingabefeld: Die Vorgabewerte ändern sich nach dem Speichern mit
 * den neu geladenen Daten, was die gekapselte Input-Komponente nicht vorsieht.
 */
function Input({ className = "", ...props }: React.ComponentProps<"input">) {
  return <input className={`${auswahlKlasse} ${className}`} {...props} />;
}

function tageText(tage: number): string {
  return tage === 0.5 ? "Halbtag" : `${tage.toLocaleString("de-DE")} ${tage === 1 ? "Tag" : "Tage"}`;
}

function Rueckmeldung({ zustand }: { zustand: FormularState }) {
  const fehler = zustand.fehler ? Object.values(zustand.fehler)[0] : null;
  if (fehler) return <p role="alert" className="text-xs text-destructive">{fehler}</p>;
  if (zustand.meldung) return <p role="status" className="text-xs text-primary">{zustand.meldung}</p>;
  return null;
}

// ---------------------------------------------------------------------------
// Veranstaltungen zuordnen
// ---------------------------------------------------------------------------

export interface StatistikVeranstaltung {
  id: string;
  titel: string;
  /** Fertig formatiert, damit Server und Browser dieselbe Zeitzone zeigen. */
  datum: string;
  ort: string;
  detailUrl: string;
  bogen: StatistikBogen;
  bezirkName: string | null;
  /** Ausdrücklich gewählte Zeile; leer = automatisch. */
  kategorieGesetzt: string;
  /** Zeile, die ohne Auswahl aus den Schlagworten folgt. */
  kategorieAutomatisch: string | null;
  tageGesetzt: number | null;
  tageBerechnet: number;
  inklusion: boolean;
  teilnehmer: number | null;
  /** Schlagworte mehrerer Zeilen: von Hand wählen. */
  kategorieMehrdeutig: boolean;
  /** Lange Reihe mit geschätzter Dauer. */
  dauerPruefen: boolean;
  /** Gleicher Tag und Titel wie ein anderer Eintrag, nicht automatisch auflösbar. */
  moeglicheDublette: boolean;
  /** FIBS-Entwurf, der wegen eines gepflegten Eintrags nicht zählt. */
  alsDubletteAusgelassen: boolean;
  ausFibs: boolean;
}

export function StatistikVeranstaltungen({ veranstaltungen }: { veranstaltungen: StatistikVeranstaltung[] }) {
  const [nurOffene, setNurOffene] = useState(false);
  const offen = (v: StatistikVeranstaltung) => !v.alsDubletteAusgelassen &&
    (v.teilnehmer === null || (!v.kategorieGesetzt && !v.kategorieAutomatisch) || v.dauerPruefen || v.moeglicheDublette);
  const sichtbar = nurOffene ? veranstaltungen.filter(offen) : veranstaltungen;
  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-sm print:hidden">
        <input type="checkbox" checked={nurOffene} onChange={(ereignis) => setNurOffene(ereignis.target.checked)} />
        Nur offene Punkte zeigen: ohne Zeile, ohne Teilnehmerzahl, Dauer prüfen oder vermutlich doppelt ({veranstaltungen.filter(offen).length})
      </label>
      {sichtbar.length === 0 ? <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">Keine Veranstaltungen in dieser Ansicht.</p> : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="auswertung-tabelle min-w-[66rem] w-full text-sm">
            <caption className="sr-only">Gezählte Veranstaltungen mit Zeile, Dauer und Teilnehmerzahl</caption>
            <thead><tr>
              <th scope="col" className="text-left">Veranstaltung</th>
              <th scope="col" className="text-left">Zeile im Bogen</th>
              <th scope="col" className="text-left">Dauer</th>
              <th scope="col" className="text-left">Teilnehmende</th>
              <th scope="col" className="text-left">Inklusion</th>
              <th scope="col" className="text-left"><span className="sr-only">Speichern</span></th>
            </tr></thead>
            <tbody>{sichtbar.map((veranstaltung) => <VeranstaltungsZeile key={veranstaltung.id} veranstaltung={veranstaltung} />)}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function VeranstaltungsZeile({ veranstaltung: v }: { veranstaltung: StatistikVeranstaltung }) {
  const [zustand, speichern, laeuft] = useActionState(speichereStatistikAngaben.bind(null, v.id), {});
  const formId = `statistik-${v.id}`;
  const kategorien = STATISTIK_KATEGORIEN[v.bogen];
  const automatik = v.kategorieAutomatisch ? kategorien.find((k) => k.value === v.kategorieAutomatisch)?.label : null;
  const ohneZeile = !v.kategorieGesetzt && !v.kategorieAutomatisch;
  const freieTage = v.tageGesetzt !== null && !STATISTIK_TAGE_AUSWAHL.some((eintrag) => eintrag.tage === v.tageGesetzt);
  return (
    <tr>
      <th scope="row" className="min-w-56 text-left font-normal">
        <Link href={v.detailUrl} className="font-medium underline decoration-border underline-offset-4 hover:decoration-primary">{v.titel}</Link>
        <span className="mt-1 block text-xs text-muted-foreground">{v.datum} · {v.bogen === "LFB" ? "RLFB" : "SchiLf"}{v.bezirkName ? ` · ${v.bezirkName}` : ""}</span>
        <span className="block text-xs text-muted-foreground">{v.ort}{v.ausFibs ? " · aus FIBS übernommen" : ""}</span>
        {v.alsDubletteAusgelassen ? <span className="mt-1 block text-xs font-medium text-muted-foreground">Zählt nicht: dieselbe Veranstaltung ist schon von Hand gepflegt.</span> : null}
        {v.moeglicheDublette ? <span className="mt-1 block text-xs font-medium text-amber-800">Vermutlich doppelt erfasst (gleicher Tag und Titel).</span> : null}
        {v.dauerPruefen ? <span className="mt-1 block text-xs font-medium text-amber-800">Dauer prüfen: aus Beginn und Ende geschätzt.</span> : null}
      </th>
      <td className="text-left">
        <select form={formId} name="kategorie" defaultValue={v.kategorieGesetzt} aria-label={`Zeile für ${v.titel}`} className={`${auswahlKlasse} ${ohneZeile ? "border-amber-600" : ""}`}>
          <option value="">{automatik ? `Automatisch: ${automatik}` : v.kategorieMehrdeutig ? "Mehrdeutig: bitte wählen" : "Noch keine Zeile"}</option>
          {kategorien.map((kategorie) => <option key={kategorie.value} value={kategorie.value}>{kategorie.label}</option>)}
        </select>
      </td>
      <td className="text-left">
        <select form={formId} name="tage" defaultValue={v.tageGesetzt === null ? "" : String(v.tageGesetzt)} aria-label={`Dauer von ${v.titel}`} className={`${auswahlKlasse} min-w-44 ${v.dauerPruefen ? "border-amber-600" : ""}`}>
          <option value="">Automatisch: {tageText(v.tageBerechnet)}</option>
          {STATISTIK_TAGE_AUSWAHL.map((eintrag) => <option key={eintrag.tage} value={eintrag.tage}>{eintrag.label}</option>)}
          {[6, 7, 8, 9, 10].map((tage) => <option key={tage} value={tage}>{tage} Tage</option>)}
          {freieTage ? <option value={String(v.tageGesetzt)}>{tageText(v.tageGesetzt!)}</option> : null}
        </select>
      </td>
      <td className="text-left">
        <Input form={formId} name="teilnehmer" inputMode="numeric" pattern="\d*" defaultValue={v.teilnehmer ?? ""} placeholder="offen" aria-label={`Teilnehmende bei ${v.titel}`} className={`w-20 ${v.teilnehmer === null ? "border-amber-600" : ""}`} />
      </td>
      <td className="text-left">
        {v.bogen === "LFB" ? <input form={formId} type="checkbox" name="inklusion" defaultChecked={v.inklusion} aria-label={`${v.titel} ist eine Inklusionsveranstaltung`} /> : <span className="text-muted-foreground">—</span>}
      </td>
      <td className="text-left">
        <form id={formId} action={speichern} className="space-y-1">
          <Button type="submit" size="sm" variant="outline" disabled={laeuft}>{laeuft ? "Speichert …" : "Speichern"}</Button>
          <Rueckmeldung zustand={zustand} />
        </form>
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------------------
// Nachträge
// ---------------------------------------------------------------------------

export interface StatistikNachtragAnzeige {
  id: string;
  bezirkId: string;
  bezirkName: string;
  bogen: StatistikBogen;
  kategorie: string;
  tage: number;
  anzahl: number;
  teilnehmer: number;
  davonWochenende: number;
  inklusion: boolean;
  mehrereTermine: boolean;
  /** ISO-Kalendertag oder leer. */
  datum: string;
  thema: string;
  ort: string;
  bemerkung: string;
}

type BezirkAuswahl = { id: string; name: string };

export function StatistikNachtraege({ nachtraege, bezirke, jahr }: { nachtraege: StatistikNachtragAnzeige[]; bezirke: BezirkAuswahl[]; jahr: number }) {
  return (
    <div className="space-y-4">
      {nachtraege.length ? (
        <ul className="divide-y rounded-xl border bg-card">
          {nachtraege.map((nachtrag) => <NachtragEintrag key={nachtrag.id} nachtrag={nachtrag} bezirke={bezirke} jahr={jahr} mehrereBezirke={bezirke.length > 1} />)}
        </ul>
      ) : <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">Für {jahr} gibt es noch keine Nachträge.</p>}
      {bezirke.length ? (
        <details className="rounded-xl border bg-card p-5">
          <summary className="cursor-pointer font-medium">Nachtrag hinzufügen</summary>
          <NachtragFormular nachtrag={null} bezirke={bezirke} jahr={jahr} />
        </details>
      ) : null}
    </div>
  );
}

function NachtragEintrag({ nachtrag, bezirke, jahr, mehrereBezirke }: { nachtrag: StatistikNachtragAnzeige; bezirke: BezirkAuswahl[]; jahr: number; mehrereBezirke: boolean }) {
  const kategorie = STATISTIK_KATEGORIEN[nachtrag.bogen].find((k) => k.value === nachtrag.kategorie)?.label ?? nachtrag.kategorie;
  return (
    <li className="p-4 text-sm">
      <details>
        <summary className="cursor-pointer">
          <span className="font-medium">{nachtrag.thema || kategorie}</span>
          <span className="text-muted-foreground"> · {nachtrag.bogen === "LFB" ? "Lokale Fortbildung" : "SchiLf"} · {kategorie} · {nachtrag.anzahl} × {tageText(nachtrag.tage)}{nachtrag.mehrereTermine ? " an mehreren Terminen" : ""} · {nachtrag.teilnehmer.toLocaleString("de-DE")} Teilnehmende{nachtrag.inklusion ? " · Inklusion" : ""}{mehrereBezirke ? ` · ${nachtrag.bezirkName}` : ""}</span>
        </summary>
        <NachtragFormular nachtrag={nachtrag} bezirke={bezirke} jahr={jahr} />
        <form action={loescheStatistikNachtrag.bind(null, nachtrag.id)} className="mt-3">
          <Button type="submit" size="sm" variant="destructive">Nachtrag löschen</Button>
        </form>
      </details>
    </li>
  );
}

function NachtragFormular({ nachtrag, bezirke, jahr }: { nachtrag: StatistikNachtragAnzeige | null; bezirke: BezirkAuswahl[]; jahr: number }) {
  const [zustand, speichern, laeuft] = useActionState(speichereStatistikNachtrag.bind(null, nachtrag?.id ?? null), {});
  const [bogen, setBogen] = useState<StatistikBogen>(nachtrag?.bogen ?? "SCHILF");
  const basis = nachtrag ? `nachtrag-${nachtrag.id}` : "nachtrag-neu";
  const feld = "block space-y-1 text-sm font-medium";
  return (
    // Der Schlüssel am Formular setzt die Felder nach dem Anlegen zurück.
    <form action={speichern} key={nachtrag ? undefined : zustand.meldung} className="mt-4 space-y-4">
      <input type="hidden" name="jahr" value={jahr} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {bezirke.length > 1 ? (
          <label className={feld} htmlFor={`${basis}-bezirk`}>Schulamt
            <select id={`${basis}-bezirk`} name="bezirkId" defaultValue={nachtrag?.bezirkId ?? ""} required className={auswahlKlasse}>
              <option value="" disabled>Bitte wählen</option>
              {bezirke.map((bezirk) => <option key={bezirk.id} value={bezirk.id}>{bezirk.name}</option>)}
            </select>
          </label>
        ) : <input type="hidden" name="bezirkId" value={bezirke[0]?.id ?? ""} />}
        <label className={feld} htmlFor={`${basis}-bogen`}>Bogen
          <select id={`${basis}-bogen`} name="bogen" value={bogen} onChange={(ereignis) => setBogen(ereignis.target.value as StatistikBogen)} className={auswahlKlasse}>
            {STATISTIK_BOEGEN.map((eintrag) => <option key={eintrag.value} value={eintrag.value}>{eintrag.kurz}</option>)}
          </select>
        </label>
        <label className={feld} htmlFor={`${basis}-kategorie`}>Zeile im Bogen
          <select id={`${basis}-kategorie`} name="kategorie" key={bogen} defaultValue={nachtrag?.bogen === bogen ? nachtrag.kategorie : ""} required className={auswahlKlasse}>
            <option value="" disabled>Bitte wählen</option>
            {STATISTIK_KATEGORIEN[bogen].map((kategorie) => <option key={kategorie.value} value={kategorie.value}>{kategorie.label}</option>)}
          </select>
        </label>
        <label className={feld} htmlFor={`${basis}-tage`}>Dauer je Veranstaltung (Tage)
          <Input id={`${basis}-tage`} name="tage" inputMode="decimal" required defaultValue={nachtrag ? String(nachtrag.tage).replace(".", ",") : "0,5"} />
          <span className="block text-xs font-normal text-muted-foreground">In halben Tagen: 0,5 = Halbtag, 1,5 = drei Nachmittage.</span>
        </label>
        <label className={feld} htmlFor={`${basis}-anzahl`}>Anzahl Veranstaltungen
          <Input id={`${basis}-anzahl`} name="anzahl" inputMode="numeric" required defaultValue={nachtrag?.anzahl ?? 1} />
          <span className="block text-xs font-normal text-muted-foreground">Mehrere gleich lange Veranstaltungen einer Zeile lassen sich zusammenfassen.</span>
        </label>
        <label className={feld} htmlFor={`${basis}-teilnehmer`}>Teilnehmende insgesamt
          <Input id={`${basis}-teilnehmer`} name="teilnehmer" inputMode="numeric" required defaultValue={nachtrag?.teilnehmer ?? ""} />
          <span className="block text-xs font-normal text-muted-foreground">Summe über alle zusammengefassten Veranstaltungen.</span>
        </label>
        {bogen === "SCHILF" ? (<>
          <label className={feld} htmlFor={`${basis}-wochenende`}>davon am Wochenende
            <Input id={`${basis}-wochenende`} name="davonWochenende" inputMode="numeric" defaultValue={nachtrag?.davonWochenende ?? 0} />
          </label>
          <label className="flex items-start gap-2 self-end pb-2 text-sm font-medium">
            <input type="checkbox" name="mehrereTermine" defaultChecked={nachtrag?.mehrereTermine ?? false} className="mt-1" />
            <span>An mehreren Terminen <span className="block text-xs font-normal text-muted-foreground">z. B. mehrere Nachmittage zu einer Thematik: zählt als „mehrtägig“</span></span>
          </label>
        </>) : (
          <label className="flex items-center gap-2 self-end pb-2 text-sm font-medium">
            <input type="checkbox" name="inklusion" defaultChecked={nachtrag?.inklusion ?? false} /> Thema Inklusion
          </label>
        )}
        <label className={feld} htmlFor={`${basis}-datum`}>Datum (optional)
          <Input id={`${basis}-datum`} name="datum" type="date" min={`${jahr}-01-01`} max={`${jahr}-12-31`} defaultValue={nachtrag?.datum ?? ""} />
        </label>
        <label className={`${feld} sm:col-span-2`} htmlFor={`${basis}-thema`}>Thema (optional)
          <Input id={`${basis}-thema`} name="thema" maxLength={200} defaultValue={nachtrag?.thema ?? ""} />
        </label>
        <label className={feld} htmlFor={`${basis}-ort`}>Ort (optional)
          <Input id={`${basis}-ort`} name="ort" maxLength={150} defaultValue={nachtrag?.ort ?? ""} />
        </label>
        <label className={`${feld} sm:col-span-2`} htmlFor={`${basis}-bemerkung`}>Bemerkung (intern, optional)
          <Input id={`${basis}-bemerkung`} name="bemerkung" maxLength={500} defaultValue={nachtrag?.bemerkung ?? ""} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={laeuft}>{laeuft ? "Speichert …" : nachtrag ? "Nachtrag speichern" : "Nachtrag anlegen"}</Button>
        <Rueckmeldung zustand={zustand} />
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Schlagworte je Statistikzeile
// ---------------------------------------------------------------------------

export function StatistikSchlagworte({ bezirk, zuordnungen }: {
  bezirk: BezirkAuswahl;
  zuordnungen: Array<{ bogen: string; kategorie: string; schlagwort: string }>;
}) {
  const [zustand, speichern, laeuft] = useActionState(speichereStatistikSchlagworte.bind(null, bezirk.id), {});
  return (
    <form action={speichern} className="space-y-5">
      {STATISTIK_BOEGEN.map((bogen) => (
        <fieldset key={bogen.value} className="space-y-3">
          <legend className="text-sm font-semibold">{bogen.label}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {STATISTIK_KATEGORIEN[bogen.value].map((kategorie) => {
              const id = `schlagworte-${bezirk.id}-${bogen.value}-${kategorie.value}`;
              return (
                <label key={kategorie.value} htmlFor={id} className="block space-y-1 text-sm">
                  <span className="font-medium">{kategorie.label}</span>
                  <Input id={id} name={`${bogen.value}:${kategorie.value}`} maxLength={2000} placeholder="Schlagworte, durch Komma getrennt"
                    defaultValue={zuordnungen.filter((z) => z.bogen === bogen.value && z.kategorie === kategorie.value).map((z) => z.schlagwort).join(", ")} />
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={laeuft}>{laeuft ? "Speichert …" : "Zuordnung speichern"}</Button>
        <Rueckmeldung zustand={zustand} />
      </div>
    </form>
  );
}
