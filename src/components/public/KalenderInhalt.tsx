import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { KalenderAnsicht } from "@/components/KalenderAnsicht";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { prisma } from "@/lib/prisma";
import { fortbildungKachelSelect, oeffentlicheFortbildungWhere } from "@/lib/queries";
import { baueUrl, filterZuWhere, leseFilter, type SuchParameter } from "@/lib/filter";
import { kalenderAuswahl, kalenderBelegung, kalenderUrl } from "@/lib/kalenderAnsicht";
import { bereichsPfad, type OeffentlicherBezirk } from "@/lib/oeffentlicherBereich";
import { ladeSchulamt } from "@/lib/schulamt";
import { VERANSTALTUNGSFORMATE } from "@/constants/fortbildung";
import { FortbildungKarte } from "./FortbildungKarte";
import { Bezirkskontakt } from "./Bezirkskontakt";
import { ThemenZugriffe } from "./ThemenZugriffe";

export async function KalenderInhalt({
  searchParams, bezirk, startseite = false,
}: {
  searchParams: Promise<SuchParameter>;
  bezirk?: OeffentlicherBezirk;
  startseite?: boolean;
}) {
  const basis = bereichsPfad(bezirk);
  const pfad = startseite ? basis || "/" : `${basis}/kalender`;
  const params = { ...await searchParams };
  if (bezirk) delete params.bezirk;
  const filter = leseFilter(params);
  const auswahl = kalenderAuswahl(params, startseite ? "woche" : "monat");
  const eingrenzung = [oeffentlicheFortbildungWhere(bezirk?.id), filterZuWhere(filter)];
  const [termine, bezirke, schulamt] = await Promise.all([
    prisma.fortbildung.findMany({
      where: { AND: [...eingrenzung, { beginn: { lt: auswahl.bisOffen }, ende: { gte: auswahl.von } }] },
      orderBy: [{ beginn: "asc" }, { titel: "asc" }],
      select: { ...fortbildungKachelSelect, maxTn: true },
    }),
    bezirk ? [] : prisma.bezirk.findMany({
      where: { aktiv: true }, orderBy: { name: "asc" }, select: { id: true, name: true },
    }),
    ladeSchulamt(),
  ]);

  const { nachTag, sichtbar } = kalenderBelegung(auswahl, termine);
  const zurueck = kalenderUrl(pfad, params, auswahl.modus, auswahl.bezug, auswahl.tag);
  const { ansicht: _ansicht, datum: _datum, tag: _tag, monat: _monat, ...listenFilter } = params;
  const listenUrl = baueUrl(`${basis}/fortbildungen`, listenFilter, {});
  const naechster = !termine.length ? await prisma.fortbildung.findFirst({
    where: { AND: [...eingrenzung, { beginn: { gte: auswahl.bisOffen } }, { NOT: { status: "ABGESAGT" } }] },
    orderBy: { beginn: "asc" },
    select: { ...fortbildungKachelSelect, maxTn: true },
  }) : null;
  const naechsterZeitraum = naechster && kalenderUrl(pfad, params, auswahl.modus, naechster.beginn);

  return (
    <div className="space-y-5">
      <form method="get" action={pfad} aria-label="Fortbildungen im Kalender filtern"
        className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-end gap-2 rounded-xl border bg-card p-3 sm:flex sm:flex-wrap sm:gap-3 sm:p-4">
        {Object.entries({ ...params, ansicht: auswahl.modus }).map(([name, roh]) => {
          if (["q", "format", "bezirk", "tag"].includes(name)) return null;
          const wert = Array.isArray(roh) ? roh[0] : roh;
          return wert ? <input key={name} type="hidden" name={name} value={wert} /> : null;
        })}
        <label className="col-start-1 row-start-1 grid min-w-0 flex-1 gap-1 text-xs font-medium text-muted-foreground sm:min-w-48">
          Thema, Fach oder Ort
          <Input name="q" type="search" defaultValue={filter.q} key={filter.q ?? ""} maxLength={160} placeholder="z. B. Lesen" className="h-11 bg-background text-foreground" />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Format
          <select name="format" defaultValue={filter.format ?? ""} key={filter.format ?? ""} className="h-11 min-w-0 rounded-lg border border-input bg-background px-2 text-sm text-foreground">
            <option value="">Alle Formate</option>
            {VERANSTALTUNGSFORMATE.map(({ value, label }) => <option value={value} key={value}>{label}</option>)}
          </select>
        </label>
        {!bezirk ? (
          <label className="grid max-w-full gap-1 text-xs font-medium text-muted-foreground sm:max-w-56">
            Schulamtsbezirk
            <select name="bezirk" defaultValue={filter.bezirk ?? ""} key={filter.bezirk ?? ""} className="h-11 w-full min-w-0 rounded-lg border border-input bg-background px-2 text-sm text-foreground">
              <option value="">Alle Bezirke</option>
              {bezirke.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
            </select>
          </label>
        ) : null}
        <Button type="submit" className="col-start-2 row-start-1 h-11 justify-self-end px-3 sm:px-4"><Search className="size-4" aria-hidden /> Suchen</Button>
        {Object.values(filter).some(Boolean) ? (
          <Link href={kalenderUrl(pfad, {}, auswahl.modus, auswahl.bezug)} className="col-span-2 py-2 text-sm text-primary hover:underline">Filter zurücksetzen</Link>
        ) : null}
      </form>

      {startseite ? <ThemenZugriffe bezirk={bezirk} /> : null}

      <KalenderAnsicht
        auswahl={auswahl}
        pfad={pfad}
        params={params}
        nachTag={nachTag}
        titel={`Fortbildungen · ${bezirk?.name ?? schulamt.region}`}
        aktion={<Link href={listenUrl} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline">
          Alle Fortbildungen <ArrowRight className="size-4" aria-hidden />
        </Link>}
        kinder={sichtbar.length ? (
          <div className="grid gap-2">
            {sichtbar.map((fortbildung) => <FortbildungKarte key={fortbildung.id} fortbildung={fortbildung} maxTn={fortbildung.maxTn} basisPfad={basis} rueckkehr={zurueck} />)}
          </div>
        ) : (
          <div className="space-y-4">
            <p className="rounded-xl border border-dashed bg-card p-4 text-sm text-muted-foreground">{auswahl.tag ? "Für diesen Tag ist keine passende Fortbildung ausgeschrieben." : "Für diesen Zeitraum ist keine passende Fortbildung ausgeschrieben."}</p>
            {naechster && naechsterZeitraum ? (
              <div>
                <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3">
                  <h3 className="font-semibold">Nächster Termin</h3>
                  <Link href={naechsterZeitraum} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary hover:underline">
                    Im Kalender zeigen <ArrowRight className="size-4" aria-hidden />
                  </Link>
                </div>
                <FortbildungKarte fortbildung={naechster} maxTn={naechster.maxTn} basisPfad={basis} rueckkehr={zurueck} />
              </div>
            ) : null}
          </div>
        )}
      />
      {startseite && bezirk ? <Bezirkskontakt bezirk={bezirk} /> : null}
    </div>
  );
}
