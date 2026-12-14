import Link from "next/link";
import { FileSpreadsheet, TriangleAlert } from "lucide-react";

import { bezirkScope, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { adminBereichUrl, fortbildungsDetailUrl } from "@/lib/adminNavigation";
import { ladeBezirksUeberschrift } from "@/lib/bezirke";
import { berlinIsoDatum, formatDatum, formatDatumZeit } from "@/lib/datetime";
import type { SuchParameter } from "@/lib/filter";
import { STATISTIK_HINWEISE, leseStatistikJahr, statistikZahl } from "@/lib/statistik";
import { ladeStatistik } from "@/lib/statistikDaten";
import { STATISTIK_BOEGEN, type StatistikBogen } from "@/constants/statistik";
import { AuswertungDrucken } from "@/components/admin/AuswertungDrucken";
import { BerichteNavigation } from "@/components/admin/BerichteNavigation";
import { InklusionsListe, LfbBogen, SchilfBogen, UebersichtsBogen } from "@/components/admin/StatistikBoegen";
import { StatistikNachtraege, StatistikSchlagworte, StatistikVeranstaltungen } from "@/components/admin/StatistikPflege";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Schulamtsstatistik" };
export const dynamic = "force-dynamic";

export default async function StatistikSeite({ searchParams }: { searchParams: Promise<SuchParameter> }) {
  const user = await requireRole("RVS", "ADMIN", "SCHULAMT");
  const params = await searchParams;
  const bezirkId = (Array.isArray(params.bezirk) ? params.bezirk[0] : params.bezirk)?.trim() || undefined;

  let jahr;
  try {
    jahr = leseStatistikJahr(params.jahr);
  } catch (fehler) {
    return <div className="space-y-4"><BerichteNavigation aktiveSeite="statistik" rolle={user.role} params={params} /><h1 className="text-3xl font-semibold">Schulamtsstatistik</h1><p role="alert">{(fehler as Error).message}</p><Link className="underline" href={adminBereichUrl("/admin/statistik", { bezirk: params.bezirk })}>Zum laufenden Jahr</Link></div>;
  }

  const [{ statistik, bezirke, nachtraege, zuordnungen }, alleBezirke, ueberschrift] = await Promise.all([
    ladeStatistik(user, jahr, bezirkId),
    // Für die Auswahl genügen die Bezirke; die Statistik muss dafür nicht ein zweites Mal rechnen.
    prisma.bezirk.findMany({ where: bezirkScope(user), select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ladeBezirksUeberschrift(user, bezirkId),
  ]);
  const bezirkName = new Map(alleBezirke.map((bezirk) => [bezirk.id, bezirk.name]));
  const mehrereBezirke = bezirke.length > 1;
  const aktuellesJahr = Number(berlinIsoDatum(statistik.jetzt).slice(0, 4));
  const jahre = [...new Set([aktuellesJahr + 1, aktuellesJahr, aktuellesJahr - 1, aktuellesJahr - 2, jahr])].sort((a, b) => b - a);
  const kontext = new URLSearchParams({ jahr: String(jahr), ...(bezirkId ? { bezirk: bezirkId } : {}) });
  const rueckkehrUrl = `/admin/statistik?${kontext}`;
  const eingabeKlasse = "mt-1 block h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  const veranstaltungen = statistik.posten.filter((eintrag) => eintrag.herkunft === "PORTAL").map((eintrag) => ({
    id: eintrag.id,
    titel: eintrag.thema,
    datum: eintrag.datum ? formatDatum(eintrag.datum) : "",
    ort: eintrag.ort,
    detailUrl: fortbildungsDetailUrl(eintrag.id, rueckkehrUrl),
    bogen: eintrag.bogen,
    bezirkName: mehrereBezirke ? bezirkName.get(eintrag.bezirkId) ?? null : null,
    kategorieGesetzt: eintrag.kategorieAusSchlagwort ? "" : eintrag.kategorie ?? "",
    kategorieAutomatisch: eintrag.kategorieAusSchlagwort ? eintrag.kategorie : null,
    tageGesetzt: eintrag.tageBerechnet ? null : eintrag.tage,
    tageBerechnet: eintrag.tage,
    inklusion: eintrag.inklusion,
    teilnehmer: eintrag.teilnehmer,
    dauerPruefen: eintrag.dauerPruefen,
    kategorieMehrdeutig: eintrag.kategorieMehrdeutig,
    moeglicheDublette: eintrag.moeglicheDublette,
    alsDubletteAusgelassen: eintrag.alsDubletteAusgelassen,
    ausFibs: eintrag.ausFibs,
  }));
  const pflegbareBezirke = bezirke.filter((bezirk) => bezirk.aktiv).map(({ id, name }) => ({ id, name }));

  return <div className="auswertung space-y-8">
    <BerichteNavigation aktiveSeite="statistik" rolle={user.role} params={params} />
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="etikett text-primary">{ueberschrift} · Kalenderjahr {jahr}</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Schulamtsstatistik</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Jahresmeldung der Lehrerfortbildung an die Regierung von Schwaben, berechnet aus den Veranstaltungen im Portal und Ihren Nachträgen. Stand: {formatDatumZeit(statistik.jetzt)} Uhr.</p>
      </div>
      <div className="flex flex-wrap gap-2 print:hidden">
        <AuswertungDrucken />
        <Button nativeButton={false} render={<a href={`/api/admin/export/statistik?${kontext}`}><FileSpreadsheet className="size-4" aria-hidden />Excel-Bögen</a>} />
      </div>
    </div>

    <form action="/admin/statistik" method="get" className="rounded-2xl border bg-card p-4 print:hidden" aria-label="Jahr und Schulamt wählen">
      <div className="flex flex-wrap items-end gap-4">
        <label className="text-sm font-medium">Kalenderjahr<select name="jahr" defaultValue={jahr} className={eingabeKlasse}>{jahre.map((eintrag) => <option key={eintrag} value={eintrag}>{eintrag}</option>)}</select></label>
        {alleBezirke.length > 1 ? <label className="text-sm font-medium">Schulamt<select name="bezirk" defaultValue={bezirkId ?? ""} className={eingabeKlasse}><option value="">{user.role === "RVS" ? "Alle Schulämter (Summe)" : "Alle zugeordneten Schulämter (Summe)"}</option>{alleBezirke.map((bezirk) => <option key={bezirk.id} value={bezirk.id}>{bezirk.name}</option>)}</select></label> : null}
        <Button type="submit">Anzeigen</Button>
      </div>
    </form>

    {statistik.offen.ohneKategorie || statistik.offen.ohneTeilnehmer || statistik.offen.dauerPruefen || statistik.offen.moeglicheDubletten || statistik.offen.ausgelasseneDubletten ? (
      <div role="status" className="flex items-start gap-3 rounded-xl border border-amber-600/40 bg-amber-50 p-4 text-sm text-amber-950 print:hidden">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        <div className="space-y-1">
          {statistik.offen.ohneKategorie ? <p><strong>{statistik.offen.ohneKategorie} Veranstaltung{statistik.offen.ohneKategorie === 1 ? "" : "en"} ohne Zeile</strong> fehlen in den Bögen, bis sie zugeordnet sind.{statistik.offen.mehrdeutig ? ` Bei ${statistik.offen.mehrdeutig} davon passen die Schlagworte zu mehreren Zeilen; bitte die Zeile von Hand wählen.` : ""}</p> : null}
          {statistik.offen.ohneTeilnehmer ? <p><strong>{statistik.offen.ohneTeilnehmer} Veranstaltung{statistik.offen.ohneTeilnehmer === 1 ? "" : "en"} ohne Teilnehmerzahl</strong> zählen bisher mit 0 Teilnehmenden.</p> : null}
          {statistik.offen.dauerPruefen ? <p><strong>{statistik.offen.dauerPruefen} Veranstaltung{statistik.offen.dauerPruefen === 1 ? "" : "en"} mit geschätzter Dauer über fünf Tagen:</strong> Bei Reihen mit freien Tagen dazwischen bitte die tatsächliche Dauer eintragen.</p> : null}
          {statistik.offen.moeglicheDubletten ? <p><strong>{statistik.offen.moeglicheDubletten} Veranstaltung{statistik.offen.moeglicheDubletten === 1 ? "" : "en"} vermutlich doppelt erfasst</strong> (gleicher Tag, gleicher Titel). Bitte prüfen und den überzähligen Eintrag absagen oder löschen.</p> : null}
          {statistik.offen.ausgelasseneDubletten ? <p>{statistik.offen.ausgelasseneDubletten} aus FIBS übernommene{statistik.offen.ausgelasseneDubletten === 1 ? "r Entwurf zählt" : " Entwürfe zählen"} nicht, weil dieselbe Veranstaltung schon von Hand gepflegt ist.</p> : null}
          <p><a href="#veranstaltungen" className="underline underline-offset-4">Zu den Veranstaltungen</a></p>
        </div>
      </div>
    ) : null}

    <Abschnitt id="lfb" titel="Fortbildungsveranstaltungen der Staatlichen Schulämter" text="Regionale Lehrerfortbildung (RLFB) nach Bereich und Dauer."><LfbBogen statistik={statistik} /></Abschnitt>
    <Abschnitt id="uebersicht" titel="Allgemeine Übersicht" text="Dieselben Veranstaltungen, nur nach Dauer."><UebersichtsBogen statistik={statistik} /></Abschnitt>
    <Abschnitt id="schilf" titel="Schulinterne Lehrerfortbildung" text="SchiLf nach Bereich. Was Schulen außerhalb des Portals melden, tragen Sie unten als Nachtrag ein."><SchilfBogen statistik={statistik} /></Abschnitt>
    <Abschnitt id="inklusion" titel="Lokale Fortbildungen zum Thema Inklusion" text="Alle als Inklusionsveranstaltung gekennzeichneten lokalen Fortbildungen."><InklusionsListe statistik={statistik} /></Abschnitt>

    <section id="veranstaltungen" className="scroll-mt-6 space-y-3 print:hidden">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">Veranstaltungen aus dem Portal</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{statistikZahl(veranstaltungen.filter((v) => !v.alsDubletteAusgelassen).length)} gezählte Veranstaltungen. Zeile und Dauer werden vorgeschlagen und lassen sich hier überschreiben; die Teilnehmerzahl gilt zugleich als Meldung in der Nachbereitung.</p>
      </div>
      <StatistikVeranstaltungen veranstaltungen={veranstaltungen} />
    </section>

    <section id="nachtraege" className="scroll-mt-6 space-y-3 print:hidden">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">Nachträge</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Für Veranstaltungen, die nicht im Portal stehen, etwa von Schulen gemeldete SchiLf. Gleich lange Veranstaltungen einer Zeile lassen sich in einem Nachtrag zusammenfassen.</p>
      </div>
      <StatistikNachtraege jahr={jahr} bezirke={pflegbareBezirke} nachtraege={nachtraege.map((nachtrag) => ({
        id: nachtrag.id, bezirkId: nachtrag.bezirkId, bezirkName: bezirkName.get(nachtrag.bezirkId) ?? "",
        bogen: (STATISTIK_BOEGEN.some((bogen) => bogen.value === nachtrag.bogen) ? nachtrag.bogen : "LFB") as StatistikBogen,
        kategorie: nachtrag.kategorie, tage: nachtrag.tage, anzahl: nachtrag.anzahl, teilnehmer: nachtrag.teilnehmer,
        davonWochenende: nachtrag.davonWochenende, inklusion: nachtrag.inklusion, mehrereTermine: nachtrag.mehrereTermine,
        // Reines Datum aus der Datenbank: Der UTC-Tag ist der Kalendertag.
        datum: nachtrag.datum ? nachtrag.datum.toISOString().slice(0, 10) : "",
        thema: nachtrag.thema ?? "", ort: nachtrag.ort ?? "", bemerkung: nachtrag.bemerkung ?? "",
      }))} />
    </section>

    <section id="schlagworte" className="scroll-mt-6 space-y-3 print:hidden">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">Schlagworte den Zeilen zuordnen</h2>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Trägt eine Veranstaltung eines dieser Schlagworte, landet sie automatisch in der zugehörigen Zeile, zum Beispiel nach dem Abgleich mit FIBS. Jedes Schulamt pflegt seine eigenen Begriffe.</p>
      </div>
      {pflegbareBezirke.map((bezirk) => (
        <details key={bezirk.id} className="rounded-xl border bg-card p-5" open={pflegbareBezirke.length === 1 && !zuordnungen.length}>
          <summary className="cursor-pointer font-medium">{bezirk.name} <span className="font-normal text-muted-foreground">· {zuordnungen.filter((z) => z.bezirkId === bezirk.id).length} Schlagworte zugeordnet</span></summary>
          <div className="mt-4"><StatistikSchlagworte bezirk={bezirk} zuordnungen={zuordnungen.filter((z) => z.bezirkId === bezirk.id)} /></div>
        </details>
      ))}
    </section>

    <section className="rounded-xl border bg-muted/30 p-5"><h2 className="text-sm font-semibold">So werden die Zahlen berechnet</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted-foreground">{STATISTIK_HINWEISE.map((hinweis) => <li key={hinweis}>{hinweis}</li>)}</ul></section>
  </div>;
}

function Abschnitt({ id, titel, text, children }: { id: string; titel: string; text: string; children: React.ReactNode }) {
  return <section id={id} className="scroll-mt-6 space-y-3">
    <div><h2 className="text-lg font-semibold tracking-tight">{titel}</h2><p className="mt-1 text-sm text-muted-foreground">{text}</p></div>
    {children}
  </section>;
}
