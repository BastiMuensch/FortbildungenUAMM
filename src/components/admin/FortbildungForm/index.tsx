"use client";

import { useActionState, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BookOpen, Check, ChevronDown, CircleDot } from "lucide-react";
import { FibsSchalter, type FibsEintrag } from "../FibsSchalter";

import { saveFortbildung } from "@/actions/fortbildung";
import { istInterneSchilf } from "@/constants/fortbildung";
import { aktuelleTerminfehler, fehlerTab, type FormularState } from "@/lib/validation/fortbildung";
import { FehlerUebersicht } from "./FehlerUebersicht";
import { Speichern } from "./Speichern";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import {
  BeschreibungFelder,
  DigCompFelder,
  EckdatenFelder,
  ReferentenFelder,
  StatusUndFibsFelder,
  ZielgruppeFelder,
} from "./Abschnitte";
import { useFortbildungState } from "./state";
import { BeschreibungUebersicht, DigCompUebersicht } from "./Uebersicht";
import type {
  FortbildungWerte,
  BezirkOption,
  KompetenzBereichOption,
  OrtOption,
  ReferentOption,
} from "./types";

const TABS = [
  { id: "uebersicht", label: "Übersicht" },
  { id: "eckdaten", label: "Eckdaten" },
  { id: "beschreibung", label: "Beschreibung" },
  { id: "zielgruppe", label: "Zielgruppe" },
  { id: "digcomp", label: "DigCompEdu" },
  { id: "referenten", label: "Referenten" },
] as const;

/**
 * Bearbeiten einer bestehenden Fortbildung.
 *
 * Hier bewusst Reiter statt Schritte: Wer etwas ändern will, springt gezielt
 * zu einem Abschnitt und will nicht durch sechs Schritte geführt werden. Das
 * schrittweise Anlegen übernimmt der Wizard (siehe Wizard.tsx), beide nutzen
 * dieselben Feldgruppen.
 */
interface FormularProps {
  fortbildung: FortbildungWerte;
  orte: OrtOption[];
  kompetenzBereiche: KompetenzBereichOption[];
  referenten: ReferentOption[];
  schlagwortVorschlaege: string[];
  bezirke: BezirkOption[];
  darfVeroeffentlichen: boolean;
  rueckkehrUrl?: string;
  zugriffUeberReferentId?: string;
  fibsEintrag: FibsEintrag;
  speichermeldung?: string;
  freigabeHinweis?: ReactNode;
}

export function FortbildungForm(props: FormularProps) {
  // Neue Serverdaten (z. B. nach der FIBS-Bestätigung) nur in ein
  // unverändertes Formular übernehmen. Offene Eingaben behalten ihre Version.
  const [festgehaltenerStand, standFesthalten] = useState<string | null>(null);
  return (
    <Bearbeitungsformular
      key={festgehaltenerStand ?? props.fortbildung.bearbeitungsstand}
      {...props}
      standFesthalten={standFesthalten}
    />
  );
}

function Bearbeitungsformular({
  fortbildung, orte, kompetenzBereiche, referenten, schlagwortVorschlaege, bezirke,
  darfVeroeffentlichen, rueckkehrUrl, zugriffUeberReferentId, fibsEintrag,
  speichermeldung, freigabeHinweis, standFesthalten,
}: FormularProps & { standFesthalten: (stand: string | null) => void }) {
  const formularId = useId();
  const details = useRef<HTMLDetailsElement>(null);
  const action = saveFortbildung.bind(null, fortbildung.id);
  const [state, formAction, ausstehend] = useActionState<FormularState, FormData>(action, {});
  const [tab, setTab] = useState<string>("uebersicht");
  const [digCompBearbeiten, setDigCompBearbeiten] = useState(false);
  const [bearbeitungsstand] = useState(fortbildung.bearbeitungsstand);

  const zustand = useFortbildungState(fortbildung, orte, bezirke.length === 1 ? bezirke[0]!.id : "");
  const feldwerte = JSON.stringify([
    zustand.bezirkId, zustand.titel, zustand.kurztitel, zustand.maxTn, zustand.fach,
    zustand.fibsLehrgangsnummer, zustand.fibsUrl, zustand.format, zustand.ortId,
    zustand.organisationsform, zustand.schilfOeffentlich, zustand.status, zustand.niveaustufe, zustand.beschreibung,
    zustand.schularten, zustand.schlagworte, zustand.kompetenzen, zustand.referenten,
    zustand.beginn, zustand.ende,
  ]);
  const [anfangswerte] = useState(feldwerte);
  const ungespeichert = feldwerte !== anfangswerte;
  useLayoutEffect(() => {
    standFesthalten(ungespeichert ? bearbeitungsstand : null);
  }, [standFesthalten, ungespeichert, bearbeitungsstand]);

  const pflichtSchlagworte = bezirke.find((b) => b.id === zustand.bezirkId)?.pflichtSchlagworte ?? [];
  const passendeReferenten = referenten.filter((r) => r.bezirkIds.includes(zustand.bezirkId));

  const { beginn, ende } = zustand;
  const fehler = useMemo(() => aktuelleTerminfehler(state, { beginn, ende }), [state, beginn, ende]);

  /** Reiter, in denen mindestens ein Fehler steckt. */
  const fehlerhafteTabs = useMemo(() => {
    const menge = new Set<string>();
    for (const feld of Object.keys(fehler)) {
      const zielTab = fehlerTab(feld);
      if (zielTab) menge.add(zielTab);
    }
    return menge;
  }, [fehler]);

  const gemeinsam = { zustand, fehler, fortbildung };
  const zugriffEntfaellt = Boolean(zugriffUeberReferentId && !zustand.referenten.includes(zugriffUeberReferentId));
  const digCompUebersicht = {
    niveaustufe: zustand.niveaustufe,
    ausgewaehlt: zustand.kompetenzen,
    bereiche: kompetenzBereiche,
    fehler,
    onBearbeiten: () => {
      setDigCompBearbeiten(true);
      setTab("digcomp");
    },
  };

  return (
    <div className="space-y-3">
      <FehlerUebersicht fehler={fehler} onAbschnitt={(abschnitt, feld) => {
        if (abschnitt === "status-fibs") {
          document.getElementById(`fortbildung-${feld}`)?.focus();
        } else {
          if (details.current) details.current.open = true;
          if (abschnitt === "digcomp") setDigCompBearbeiten(true);
          setTab(abschnitt);
          requestAnimationFrame(() => details.current?.querySelector<HTMLElement>('[role="tabpanel"]:not([hidden])')?.focus());
        }
      }} />

      <StatusUndFibsFelder {...gemeinsam} formularId={formularId} speichert={ausstehend} darfVeroeffentlichen={darfVeroeffentlichen}>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-b-xl border-t bg-muted/35 px-4 py-3.5 sm:px-6">
          <div className="min-w-0">
            <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              {ungespeichert ? <CircleDot className="size-4 shrink-0 text-ferien" aria-hidden /> : <Check className="size-4 shrink-0 text-primary" aria-hidden />}
              {ungespeichert ? "Ungespeicherte Änderungen" : speichermeldung ?? "Alle Änderungen gespeichert"}
            </p>
            {zugriffEntfaellt && (
              <p className="mt-1 max-w-md text-sm text-destructive">
                Wenn Sie ohne Ihre eigene Zuordnung speichern, endet Ihr Zugriff auf diese Fortbildung.
              </p>
            )}
          </div>
          <Speichern formularId={formularId} ausstehend={ausstehend} bisher={fortbildung.status} status={zustand.status} intern={istInterneSchilf(zustand)} />
        </div>
      </StatusUndFibsFelder>

      <FibsSchalter {...fibsEintrag} aenderungenOffen={ungespeichert || ausstehend} />

      <form id={formularId} action={formAction} noValidate>
        <input type="hidden" name="status" value={zustand.status} />
        <input type="hidden" name="bearbeitungsstand" value={bearbeitungsstand} />
        {/* Werte aus dem State, die kein sichtbares Formularfeld haben. */}
        <input type="hidden" name="beschreibungHtml" value={zustand.beschreibung} />
        <input type="hidden" name="niveaustufe" value={zustand.niveaustufe} />
        {/* Die Auswahl wird auch ohne geöffneten Kompetenzeditor mitgesendet. */}
        {zustand.kompetenzen.map((code) => (
          <input key={code} type="hidden" name="kompetenzen" value={code} />
        ))}
        {rueckkehrUrl ? <input type="hidden" name="rueckkehr" value={rueckkehrUrl} /> : null}

        <details ref={details} className="group/details min-w-0">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-sm py-2 font-medium focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
            <BookOpen className="size-5 shrink-0 text-primary" aria-hidden />
            Veranstaltungsdetails
            <ChevronDown className="ml-auto size-4 shrink-0 text-muted-foreground group-open/details:rotate-180" aria-hidden />
          </summary>
          <div inert={ausstehend} className="mt-2 min-w-0 rounded-xl border bg-card p-4 sm:p-6">
            <Tabs value={tab} onValueChange={(wert) => setTab(String(wert))}>
              <TabsList className="w-full justify-start overflow-x-auto">
                {TABS.map(({ id, label }) => (
                  <TabsTrigger key={id} value={id}>
                    {label}
                    {fehlerhafteTabs.has(id) ? (
                      <span
                        aria-label="enthält Fehler"
                        className="ml-1 size-1.5 bg-destructive"
                      />
                    ) : null}
                  </TabsTrigger>
                ))}
              </TabsList>

              <TabsContent value="uebersicht" className="space-y-6 pt-6">
                <BeschreibungUebersicht
                  beschreibung={zustand.beschreibung}
                  onBearbeiten={() => setTab("beschreibung")}
                />
                <DigCompUebersicht {...digCompUebersicht} />
              </TabsContent>

              <TabsContent value="eckdaten" keepMounted className="pt-6">
                <EckdatenFelder {...gemeinsam} bezirke={bezirke} />
              </TabsContent>

              <TabsContent value="beschreibung" keepMounted className="pt-6">
                <BeschreibungFelder {...gemeinsam} />
              </TabsContent>

              <TabsContent value="zielgruppe" keepMounted className="pt-6">
                <ZielgruppeFelder
                  {...gemeinsam}
                  schlagwortVorschlaege={schlagwortVorschlaege}
                  pflichtSchlagworte={pflichtSchlagworte}
                />
              </TabsContent>

              <TabsContent value="digcomp" keepMounted className="pt-6">
                {digCompBearbeiten ? (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="font-semibold">DigCompEdu Bavaria bearbeiten</h2>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setDigCompBearbeiten(false)}
                      >
                        Auswahl anzeigen
                      </Button>
                    </div>
                    <DigCompFelder {...gemeinsam} kompetenzBereiche={kompetenzBereiche} />
                    <p className="text-xs text-muted-foreground">
                      Ihre Auswahl wird mit „Änderungen speichern“ gespeichert.
                    </p>
                  </div>
                ) : (
                  <DigCompUebersicht {...digCompUebersicht} />
                )}
              </TabsContent>

              <TabsContent value="referenten" keepMounted className="pt-6">
                <ReferentenFelder {...gemeinsam} referenten={passendeReferenten} />
              </TabsContent>
            </Tabs>
            {ungespeichert && (
              <a href="#status-fibs" className="mt-5 inline-block text-sm font-medium text-primary underline underline-offset-4">
                Zum Speichern
              </a>
            )}
          </div>
        </details>
      </form>

      {freigabeHinweis && (
        <fieldset disabled={ungespeichert || ausstehend} className="min-w-0">
          {freigabeHinweis}
          {ungespeichert && darfVeroeffentlichen && fortbildung.status === "EINGEREICHT" && (
            <p className="mt-2 text-sm text-muted-foreground">Speichern Sie offene Änderungen vor der Freigabe oder Zurückweisung.</p>
          )}
        </fieldset>
      )}
    </div>
  );
}
