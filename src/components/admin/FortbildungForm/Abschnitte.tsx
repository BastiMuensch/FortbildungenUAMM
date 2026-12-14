"use client";

import { CalendarOff, CalendarRange, Link2 } from "lucide-react";

import {
  NIVEAUSTUFEN,
  ORGANISATIONSFORMEN,
  SCHULARTEN,
  STATUS,
  STATUS_FUER_REFERENTEN,
  VERANSTALTUNGSFORMATE,
  istInterneSchilf,
} from "@/constants/fortbildung";
import { cn } from "@/lib/utils";

import { StatusKennzeichen } from "@/components/admin/Kennzeichen";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { DigCompAccordion } from "./DigCompAccordion";
import { DatumZeitAuswahl } from "./DatumZeitAuswahl";
import { OrtAuswahl } from "./OrtAuswahl";
import { ReferentenPicker } from "./ReferentenPicker";
import { RichTextEditor } from "./RichTextEditor";
import { SchlagwortInput } from "./SchlagwortInput";
import { Terminumfeld } from "./Terminumfeld";
import type { FortbildungState } from "./state";
import type {
  FortbildungWerte,
  BezirkOption,
  KompetenzBereichOption,
  OrtOption,
  ReferentOption,
} from "./types";

/**
 * Gemeinsame Feldgruppen der Fortbildung.
 *
 * Wizard und Bearbeiten-Ansicht rendern dieselben Komponenten — nur die
 * Rahmung unterscheidet sich (Schritte gegenüber Reitern). Damit kann eine
 * Feldänderung nicht in einer der beiden Ansichten vergessen werden.
 */

interface GemeinsameProps {
  zustand: FortbildungState;
  fehler: Record<string, string>;
  fortbildung?: FortbildungWerte;
}

// ---------------------------------------------------------------------------

export function EckdatenFelder({
  bezirke,
  zustand,
  fehler,
  fortbildung,
}: GemeinsameProps & { bezirke: BezirkOption[] }) {
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <Feld className="md:col-span-2" label="Schulamtsbezirk" pflicht fehler={fehler.bezirkId}
        hinweis="Die Ausschreibung gehört zu diesem Bezirk und wird von dessen BdBs und Schulamt verwaltet.">
        {bezirke.length === 1 ? (
          <><input type="hidden" name="bezirkId" value={zustand.bezirkId} /><p className="text-sm">{bezirke[0]!.name}</p></>
        ) : (
          <select name="bezirkId" aria-label="Schulamtsbezirk" value={zustand.bezirkId} required
            aria-invalid={Boolean(fehler.bezirkId)}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            onChange={(e) => { zustand.setBezirkId(e.target.value); zustand.setReferenten([]); }}>
            <option value="">Bitte Bezirk wählen</option>
            {bezirke.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        )}
        {bezirke.length === 0 ? <p className="text-sm text-destructive">Kein aktiver Bezirk zugeordnet. Bitte wenden Sie sich an Ihr Schulamt oder Ihre BdBs.</p> : null}
      </Feld>
      <Feld
        className="md:col-span-2"
        label="Lehrgangstitel"
        pflicht
        fehler={fehler.titel}
      >
        <Input
          name="titel"
          value={zustand.titel}
          onChange={(e) => zustand.setTitel(e.target.value)}
          maxLength={200}
          required
          className="w-full"
          aria-invalid={Boolean(fehler.titel)}
        />
      </Feld>

      <Feld
        className="md:col-span-2"
        label="Lehrgangskurztitel"
        hinweis="Optional. Wird in Listen und im Kalender angezeigt, wenn der volle Titel zu lang ist."
        fehler={fehler.kurztitel}
      >
        <Input
          name="kurztitel"
          value={zustand.kurztitel}
          onChange={(e) => zustand.setKurztitel(e.target.value)}
          maxLength={100}
          className="w-full"
        />
      </Feld>

      <Feld
        label="Organisationsform"
        pflicht
        fehler={fehler.organisationsform}
        hinweis={
          ORGANISATIONSFORMEN.find((o) => o.value === zustand.organisationsform)
            ?.beschreibung
        }
      >
        <Select
          name="organisationsform"
          value={zustand.organisationsform}
          onValueChange={(wert) => zustand.setOrganisationsform(String(wert))}
          items={ORGANISATIONSFORMEN.map((o) => ({ value: o.value, label: o.label }))}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ORGANISATIONSFORMEN.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Feld>

      <Feld label="Maximale Teilnehmerzahl" pflicht fehler={fehler.maxTn}>
        <Input
          name="maxTn"
          type="number"
          min={1}
          max={1000}
          step={1}
          value={zustand.maxTn}
          onChange={(e) => zustand.setMaxTn(e.target.value)}
          required
          className="w-full"
          aria-invalid={Boolean(fehler.maxTn)}
        />
      </Feld>

      <Feld label="Veranstaltungsformat" pflicht fehler={fehler.format}>
        <Select
          name="format"
          value={zustand.format}
          onValueChange={(wert) => zustand.formatWechseln(String(wert))}
          items={VERANSTALTUNGSFORMATE.map((f) => ({ value: f.value, label: f.label }))}
        >
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {VERANSTALTUNGSFORMATE.map((f) => (
              <SelectItem key={f.value} value={f.value}>
                {f.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Feld>

      <Feld
        label="Veranstaltungsort"
        pflicht
        fehler={fehler.veranstaltungsortId}
        hinweis={
          zustand.format === "ESESSION"
            ? "Bei einer eSession ist der Ort automatisch ViKo (online)."
            : undefined
        }
      >
        <OrtAuswahl
          key={zustand.format}
          orte={zustand.passendeOrte}
          wert={zustand.ortId}
          onChange={zustand.setOrtId}
          ungueltig={Boolean(fehler.veranstaltungsortId)}
        />
      </Feld>

      <Feld label="Beginn" pflicht fehler={fehler.beginn} hinweis="Im Kalender auswählen oder TT.MM.JJJJ HH:MM eingeben.">
        <DatumZeitAuswahl
          name="beginn"
          label="Beginn"
          wert={zustand.beginn}
          onChange={zustand.beginnSetzen}
          ungueltig={Boolean(fehler.beginn)}
        />
      </Feld>

      <Feld label="Ende" pflicht fehler={fehler.ende} hinweis="Im Kalender auswählen oder TT.MM.JJJJ HH:MM eingeben.">
        <DatumZeitAuswahl
          name="ende"
          label="Ende"
          wert={zustand.ende}
          onChange={zustand.setEnde}
          ungueltig={Boolean(fehler.ende)}
        />
      </Feld>

      {zustand.terminHinweis ? (
        <div className="md:col-span-2">
          <TerminWarnung
            art={zustand.terminHinweis.art}
            text={zustand.terminHinweis.text}
          />
        </div>
      ) : null}

      <div className="md:col-span-2">
        <p className="mb-3 flex items-center gap-2 text-sm font-medium">
          <CalendarRange className="size-4 text-muted-foreground" aria-hidden />
          Was sonst an diesem Tag läuft
        </p>
        <Terminumfeld
          beginn={zustand.beginn}
          ende={zustand.ende}
          ortId={zustand.ortId}
          referentIds={zustand.referenten}
          eigeneId={fortbildung?.id}
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

export function StatusUndFibsFelder({
  zustand,
  fehler,
  darfVeroeffentlichen,
  fortbildung,
  formularId,
  speichert,
  children,
}: GemeinsameProps & { darfVeroeffentlichen: boolean; formularId?: string; speichert?: boolean; children?: React.ReactNode }) {
  const auswahl = darfVeroeffentlichen
    ? STATUS
    : STATUS.filter((s) => STATUS_FUER_REFERENTEN.includes(s.value));
  const intern = istInterneSchilf(zustand);
  const statusHilfe = intern && (zustand.status === "VEROEFFENTLICHT" || zustand.status === "ABGESAGT")
    ? "Die SchiLf ist nur im Verwaltungsbereich sichtbar."
    : STATUS.find((s) => s.value === zustand.status)?.beschreibung;

  return (
    <section id="status-fibs" aria-labelledby="status-fibs-titel" tabIndex={-1} className="scroll-mt-24 rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-5 sm:px-6">
        <h2 id="status-fibs-titel" className="text-xl font-semibold tracking-tight sm:text-2xl">Status und FIBS</h2>
        {fortbildung && (
          <span><span className="sr-only">Gespeicherter Status: </span><StatusKennzeichen status={fortbildung.status} intern={istInterneSchilf(fortbildung)} /></span>
        )}
      </div>
      <fieldset disabled={speichert} aria-labelledby="status-fibs-titel" className="grid min-w-0 items-start gap-5 p-4 pb-5 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)] sm:gap-6 sm:p-6">
        <div className="space-y-4">
          <Feld label="Fortbildungsstatus" feldId="fortbildung-status" fehler={fehler.status}>
            <Select
              value={zustand.status}
              onValueChange={(wert) => zustand.setStatus(String(wert))}
              items={auswahl.map((s) => ({ value: s.value, label: s.label }))}
            >
              <SelectTrigger id="fortbildung-status" className="w-full data-[size=default]:h-10" aria-describedby="fortbildung-status-hilfe" aria-invalid={Boolean(fehler.status)}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {auswahl.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <p id="fortbildung-status-hilfe" className="mt-2 text-sm text-muted-foreground">
              {statusHilfe}
            </p>
          </Feld>
          {zustand.organisationsform === "SCHILF" && darfVeroeffentlichen ? (
            <div className="space-y-1.5 border-t pt-4">
              <label className="flex items-start gap-2.5 text-sm font-medium">
                <Checkbox
                  form={formularId}
                  name="schilfOeffentlich"
                  value="true"
                  uncheckedValue="false"
                  checked={zustand.schilfOeffentlich}
                  onCheckedChange={zustand.setSchilfOeffentlich}
                  disabled={speichert}
                  aria-describedby="schilf-sichtbarkeit-hilfe"
                  className="mt-0.5"
                />
                Im öffentlichen Kalender anzeigen
              </label>
              <p id="schilf-sichtbarkeit-hilfe" className="pl-6 text-sm text-muted-foreground">
                Standardmäßig bleibt die SchiLf intern. Bei öffentlicher Freigabe erscheint sie auch in der Fortbildungsliste und im Kalenderfeed (ICS).
              </p>
            </div>
          ) : null}
        </div>

        <div className="min-w-0 space-y-4 sm:border-l sm:pl-6">
          <Feld label="FIBS-Link zur Anmeldung" feldId="fortbildung-fibsUrl" fehler={fehler.fibsUrl}>
            <div className="relative">
              <Link2 className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground" aria-hidden />
              <Input
                id="fortbildung-fibsUrl"
                form={formularId}
                name="fibsUrl"
                type="url"
                spellCheck={false}
                value={zustand.fibsUrl}
                onChange={(e) => zustand.setFibsUrl(e.target.value)}
                placeholder="https://fibs.alp.dillingen.de/…"
                className="h-10 pl-9"
                aria-invalid={Boolean(fehler.fibsUrl)}
              />
            </div>
          </Feld>
          <Feld label="FIBS-Lehrgangsnummer (optional)" feldId="fortbildung-fibsLehrgangsnummer" fehler={fehler.fibsLehrgangsnummer}>
            <Input
              id="fortbildung-fibsLehrgangsnummer"
              form={formularId}
              name="fibsLehrgangsnummer"
              maxLength={50}
              value={zustand.fibsLehrgangsnummer}
              onChange={(e) => zustand.setFibsLehrgangsnummer(e.target.value)}
              placeholder="z. B. E123-4/56/7"
              className="h-10"
              aria-invalid={Boolean(fehler.fibsLehrgangsnummer)}
            />
          </Feld>
        </div>
      </fieldset>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------------------

export function BeschreibungFelder({ zustand, fehler }: GemeinsameProps) {
  return (
    <Feld
      label="Lehrgangsbeschreibung"
      pflicht
      fehler={fehler.beschreibungHtml}
      hinweis="Dieser Text wird veröffentlicht. Bitte keine Referentennamen, persönlichen Kontaktdaten oder Signaturen eintragen. Die Namensanzeige wird separat nach der eigenen Zustimmung gesteuert."
    >
      <RichTextEditor
        wert={zustand.beschreibung}
        onChange={zustand.setBeschreibung}
        fehlerhaft={Boolean(fehler.beschreibungHtml)}
      />
    </Feld>
  );
}

// ---------------------------------------------------------------------------

export function ZielgruppeFelder({
  zustand,
  fehler,
  schlagwortVorschlaege,
  pflichtSchlagworte,
}: GemeinsameProps & { schlagwortVorschlaege: string[]; pflichtSchlagworte: string[] }) {
  return (
    <div className="space-y-6">
      <Feld label="Schularten" pflicht fehler={fehler.schularten}>
        <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
          {SCHULARTEN.map((schulart) => (
            <label
              key={schulart.value}
              className="flex items-center gap-2.5 px-2.5 py-1.5 transition-colors hover:bg-accent/50"
            >
              <Checkbox
                name="schularten"
                value={schulart.value}
                checked={zustand.schularten.includes(schulart.value)}
                onCheckedChange={(checked) =>
                  zustand.setSchularten(
                    checked
                      ? [...zustand.schularten, schulart.value]
                      : zustand.schularten.filter((s) => s !== schulart.value),
                  )
                }
              />
              <span className="text-sm">{schulart.label}</span>
            </label>
          ))}
        </div>
      </Feld>

      <Feld
        label="Fach"
        hinweis="Optional, z. B. Mathematik oder Deutsch."
        fehler={fehler.fach}
        className="max-w-sm"
      >
        <Input
          name="fach"
          value={zustand.fach}
          onChange={(e) => zustand.setFach(e.target.value)}
          maxLength={100}
          className="w-full"
        />
      </Feld>

      <Feld
        label="Schlagworte"
        fehler={fehler.schlagworte}
        hinweis={pflichtSchlagworte.length ? "Die Pflicht-Schlagworte des Schulamts werden immer mitgespeichert." : "Passende Begriffe erleichtern die Suche nach dieser Fortbildung."}
      >
        <SchlagwortInput
          pflicht={pflichtSchlagworte}
          werte={zustand.schlagworte}
          onChange={zustand.setSchlagworte}
          vorschlaege={schlagwortVorschlaege}
        />
      </Feld>
    </div>
  );
}

// ---------------------------------------------------------------------------

export function DigCompFelder({
  zustand,
  fehler,
  kompetenzBereiche,
}: GemeinsameProps & { kompetenzBereiche: KompetenzBereichOption[] }) {
  return (
    <div className="space-y-6">
      <Feld label="Niveaustufe" pflicht fehler={fehler.niveaustufe} className="max-w-xs">
        <Select
          value={zustand.niveaustufe}
          onValueChange={(wert) => zustand.setNiveaustufe(String(wert))}
          items={NIVEAUSTUFEN.map((n) => ({ value: n.value, label: n.label }))}
        >
          <SelectTrigger className="w-full" aria-invalid={Boolean(fehler.niveaustufe)}>
            <SelectValue placeholder="Bitte wählen" />
          </SelectTrigger>
          <SelectContent>
            {NIVEAUSTUFEN.map((n) => (
              <SelectItem key={n.value} value={n.value}>
                {n.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Feld>

      <Feld
        label="Kompetenzbereiche (DigCompEdu Bavaria)"
        pflicht
        fehler={fehler.kompetenzen}
        hinweis="Mehrfachauswahl. Lehrkräfte können im Frontend gezielt nach diesen Bereichen filtern."
      >
        <DigCompAccordion
          bereiche={kompetenzBereiche}
          ausgewaehlt={zustand.kompetenzen}
          onChange={zustand.setKompetenzen}
        />
      </Feld>
    </div>
  );
}

// ---------------------------------------------------------------------------

export function ReferentenFelder({
  zustand,
  fehler,
  referenten,
}: GemeinsameProps & { referenten: ReferentOption[] }) {
  return (
    <Feld
      label="Referentinnen und Referenten"
      pflicht
      fehler={fehler.referenten}
      hinweis="Im Frontend erscheinen nur Personen, die im Referentenverzeichnis zur Veröffentlichung freigegeben sind."
    >
      <ReferentenPicker
        referenten={referenten}
        ausgewaehlt={zustand.referenten}
        onChange={zustand.setReferenten}
      />
    </Feld>
  );
}

// ---------------------------------------------------------------------------
// Bausteine
// ---------------------------------------------------------------------------

export function Feld({
  label,
  feldId,
  pflicht,
  hinweis,
  fehler,
  className,
  children,
}: {
  label: string;
  feldId?: string;
  pflicht?: boolean;
  hinweis?: string;
  fehler?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={feldId} className="flex items-center gap-1">
        {label}
        {pflicht ? (
          <span className="text-destructive" aria-label="Pflichtfeld">
            *
          </span>
        ) : null}
      </Label>

      {children}

      {fehler ? (
        <p role="alert" className="text-sm text-destructive">
          {fehler}
        </p>
      ) : hinweis ? (
        <p className="text-xs text-muted-foreground">{hinweis}</p>
      ) : null}
    </div>
  );
}

/**
 * Hinweis auf Ferien, Feiertage und Wochenenden.
 *
 * Bewusst nur ein Hinweis, keine Sperre: Eine SchiLf am Buß- und Bettag oder
 * ein Studientag in den Ferien kann gewollt sein. Der häufigere Fall ist aber
 * der Tippfehler im Datum — und den fängt der Hinweis ab, bevor der Termin
 * veröffentlicht ist.
 */
export function TerminWarnung({ art, text }: { art: string; text: string }) {
  const dringend = art === "ferien" || art === "feiertag";

  return (
    <p
      className={cn(
        "flex items-start gap-2 px-4 py-3 text-sm",
        dringend ? "bg-ferien-weich text-ferien" : "bg-muted text-muted-foreground",
      )}
    >
      <CalendarOff className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        {text}
        {dringend ? (
          <span className="block text-xs opacity-80">
            Das ist nur ein Hinweis — falls der Termin so gewollt ist, einfach
            weiter ausfüllen.
          </span>
        ) : null}
      </span>
    </p>
  );
}

export function ortLabel(ort: OrtOption): string {
  return ort.ort && !ort.name.includes(ort.ort) ? `${ort.name}, ${ort.ort}` : ort.name;
}
