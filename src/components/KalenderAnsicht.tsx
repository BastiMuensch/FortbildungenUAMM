import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  berlinIsoDatum, formatDatumLang, formatDatumsSpanne, formatMonatJahr,
  isoKalenderwoche, kalenderMonat, verschiebeKalendertag, WOCHENTAGE_KURZ,
} from "@/lib/datetime";
import { FERIEN_GEPFLEGT_BIS, ferienStatus } from "@/lib/ferien";
import { kalenderUrl, type KalenderAuswahl } from "@/lib/kalenderAnsicht";
import type { SuchParameter } from "@/lib/filter";
import { cn } from "@/lib/utils";

export function KalenderAnsicht({
  auswahl, pfad, params, nachTag, titel, aktion, kinder, planung = false,
}: {
  auswahl: KalenderAuswahl;
  pfad: string;
  params: SuchParameter;
  nachTag: Map<string, number>;
  titel: string;
  aktion?: ReactNode;
  kinder: ReactNode;
  planung?: boolean;
}) {
  const { modi, zeitraum } = beschriftungen(auswahl);
  const { modus, bezug, tag, montag, monat, monatIso, heute, tage } = auswahl;
  const woche = modus === "woche";
  const ausgewaehlt = tag && berlinIsoDatum(tag);
  const url = (datum?: Date, tag?: Date) => kalenderUrl(pfad, params, modus, datum, tag);
  const verschieben = (richtung: number) => woche
    ? verschiebeKalendertag(montag, 7 * richtung)
    : kalenderMonat(monat, richtung);

  return (
    <div className="space-y-5">
      <section aria-label={titel} className="rounded-2xl bg-[#142f48] px-3 py-5 text-[#fbfbf2] sm:px-7 sm:py-6">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p className="text-sm font-semibold text-[#e2ee95]">{titel}</p>
          <nav aria-label="Kalenderansicht" className="flex gap-1">
            {modi.map(({ wert, label }) => (
              <Link
                key={wert}
                href={kalenderUrl(pfad, params, wert, tag ?? bezug, tag)}
                aria-current={wert === modus ? "page" : undefined}
                className="inline-flex min-h-11 items-center rounded-md px-3 text-sm font-medium hover:bg-white/10 aria-[current=page]:bg-[#e2ee95] aria-[current=page]:text-[#142f48]"
              >
                {label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="mb-4 mt-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[clamp(1.7rem,5vw,3.55rem)] font-semibold leading-tight tracking-tight">{zeitraum}</h1>
            {woche ? <p className="mt-1 text-xs text-[#e2ee95]">KW {isoKalenderwoche(montag)}</p> : null}
          </div>
          <nav aria-label="Zeitraum wechseln" className="flex items-center gap-1">
            <Link aria-label={woche ? "Vorherige Woche" : "Vorheriger Monat"} href={url(verschieben(-1))}
              className="grid size-11 place-items-center rounded-lg border border-white/40 hover:bg-white/10">
              <ChevronLeft className="size-5" aria-hidden />
            </Link>
            <Link href={url()} className="inline-flex min-h-11 items-center rounded-lg border border-white/40 px-3 text-sm hover:bg-white/10">Heute</Link>
            <Link aria-label={woche ? "Nächste Woche" : "Nächster Monat"} href={url(verschieben(1))}
              className="grid size-11 place-items-center rounded-lg border border-white/40 hover:bg-white/10">
              <ChevronRight className="size-5" aria-hidden />
            </Link>
          </nav>
        </div>

        <div className="grid grid-cols-7 gap-1 border-t border-white/30 pt-2 text-center" aria-label="Tage auswählen">
          {WOCHENTAGE_KURZ.map((name) => <span key={name} className="py-1 text-xs text-white/85">{name}</span>)}
          {tage.map((datum) => {
            const iso = berlinIsoDatum(datum);
            const anzahl = nachTag.get(iso) ?? 0;
            const imZeitraum = woche || iso.startsWith(monatIso);
            const ferien = ferienStatus(datum);
            const schulfreierTag = ferien.art === "ferien" || ferien.art === "feiertag";
            const aktiv = iso === ausgewaehlt;
            const bezeichnung = [formatDatumLang(datum), `${anzahl} ${anzahl === 1 ? "Termin" : "Termine"}`, schulfreierTag ? ferien.label : null].filter(Boolean).join(" · ");

            return imZeitraum ? (
              <Link
                key={iso}
                href={url(bezug, aktiv ? undefined : datum)}
                prefetch={false}
                scroll={false}
                aria-label={bezeichnung}
                aria-current={aktiv ? "true" : iso === heute ? "date" : undefined}
                title={bezeichnung}
                className={cn(
                  "flex min-h-11 flex-col items-center justify-center gap-0.5 rounded px-0.5 py-1 hover:bg-white/20 sm:min-h-12",
                  woche && "sm:min-h-[4.5rem]",
                  anzahl > 0 && "bg-white/10",
                  schulfreierTag && "bg-[#677aa0]/40",
                  iso === heute && "ring-1 ring-inset ring-[#e2ee95]",
                  aktiv && "bg-[#e2ee95] font-semibold text-[#142f48] hover:bg-[#e2ee95]",
                )}
              >
                <span className={cn("zahl leading-none", woche ? "text-lg sm:text-2xl" : "text-sm")}>{Number(iso.slice(-2))}</span>
                <span aria-hidden className={cn("min-h-3 text-[10px] leading-none", !aktiv && "text-[#e2ee95]",
                  planung && anzahl > 1 && !aktiv && "text-[#ffbe99]")}>
                  {anzahl > 0 ? (planung ? `${anzahl}×` : "●") : schulfreierTag ? "–" : null}
                </span>
              </Link>
            ) : <span aria-hidden key={iso} className="grid place-items-center text-xs text-white/55">{Number(iso.slice(-2))}</span>;
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/85">
          {planung ? <span>2× oder mehr · mehrere Termine am selben Tag</span> : <span><span className="text-[#e2ee95]" aria-hidden>● </span>Tag mit Fortbildung</span>}
          <span><span aria-hidden>– </span>Schulferien und Feiertage</span>
        </div>
      </section>

      <section aria-labelledby="termine" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 id="termine" className="text-xl font-semibold tracking-tight">
            {tag ? formatDatumLang(tag) : woche ? "Fortbildungen dieser Woche" : "Fortbildungen dieses Monats"}
          </h2>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {tag ? <Link href={url(bezug)} scroll={false} className="py-2 text-sm font-medium text-primary underline-offset-4 hover:underline">
              {woche ? "Ganze Woche" : "Ganzer Monat"}
            </Link> : null}
            {aktion}
          </div>
        </div>
        {tag ? <SchulfreierTag datum={tag} /> : null}
        {kinder}
      </section>
      <p className="text-xs text-muted-foreground">Bayerische Ferientermine gepflegt bis {FERIEN_GEPFLEGT_BIS.split("-").reverse().join(".")}</p>
    </div>
  );
}

function beschriftungen(auswahl: KalenderAuswahl) {
  const modi = [{ wert: "woche", label: "Woche" }, { wert: "monat", label: "Monat" }] as const;
  const zeitraum = auswahl.modus === "woche"
    ? formatDatumsSpanne(auswahl.montag, auswahl.sonntag)
    : formatMonatJahr(auswahl.monat);
  return { modi, zeitraum };
}

function SchulfreierTag({ datum }: { datum: Date }) {
  const ferien = ferienStatus(datum);
  return ferien.art === "ferien" || ferien.art === "feiertag"
    ? <p className="text-sm font-medium text-muted-foreground">{ferien.label}</p>
    : null;
}
