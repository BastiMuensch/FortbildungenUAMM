import Link from "next/link";
import { CalendarPlus, ChevronDown, FileSpreadsheet, FileText, SearchX } from "lucide-react";

import { prisma } from "@/lib/prisma";
import { ERFASSER, fortbildungScope, requireRole } from "@/lib/auth";
import { ladeBezirke } from "@/lib/bezirke";
import { darfFreigeben } from "@/constants/fortbildung";
import { baueUrl, filterZuWhere, leseFilter, type SuchParameter } from "@/lib/filter";
import { Button } from "@/components/ui/button";
import { AdminFilterLeiste } from "@/components/admin/AdminFilterLeiste";
import { FortbildungTabelle } from "@/components/admin/FortbildungTabelle";
import { FortbildungsNavigation } from "@/components/admin/FortbildungsNavigation";
import { adminBereichUrl, adminSchuljahr } from "@/lib/adminNavigation";

export const metadata = { title: "Fortbildungen" };
export const dynamic = "force-dynamic";

const ANSICHTEN = {
  alle: { titel: "Alle Fortbildungen", beschreibung: "Angebot, Bearbeitungsstand und Planung in einer Liste.", filter: {} },
  entwuerfe: { titel: "Entwürfe", beschreibung: "Fortbildungen, die noch vorbereitet werden.", filter: { status: "ENTWURF" } },
  eingereicht: { titel: "Eingereichte Fortbildungen", beschreibung: "Diese Fortbildungen warten auf Freigabe. Zur Überarbeitung zurückgegebene Fortbildungen finden Sie unter Entwürfe.", filter: { status: "EINGEREICHT" } },
  fibs: { titel: "FIBS offen", beschreibung: "Offene Ausschreibungen für RLFB und ALP.", filter: { status: "VEROEFFENTLICHT", fibs: "offen-ausschreibung" } },
};

const SEITENGROESSE = 300;

export default async function FortbildungenSeite({
  searchParams,
}: {
  searchParams: Promise<SuchParameter>;
}) {
  const user = await requireRole(...ERFASSER);
  const params = await searchParams;
  const schuljahrRoh = Array.isArray(params.schuljahr) ? params.schuljahr[0] : params.schuljahr;
  const schuljahr = adminSchuljahr(schuljahrRoh);
  const ansichtParam = Array.isArray(params.ansicht) ? params.ansicht[0] : params.ansicht;
  const ansicht = ansichtParam === "entwuerfe" || ansichtParam === "eingereicht" || ansichtParam === "fibs" ? ansichtParam : "alle";
  const { titel, beschreibung, filter: ansichtFilter } = ANSICHTEN[ansicht];
  const listenParams = { ...params, schuljahr, ...ansichtFilter };
  const istAdmin = darfFreigeben(user.role);
  const where = { AND: [fortbildungScope(user), filterZuWhere(leseFilter(listenParams))] };
  const seiteRoh = Number(Array.isArray(params.seite) ? params.seite[0] : params.seite);
  const seite = Number.isSafeInteger(seiteRoh) && seiteRoh > 0 && seiteRoh * SEITENGROESSE <= 2_147_483_647 ? seiteRoh : 1;
  const ueberspringen = (seite - 1) * SEITENGROESSE;

  const [treffer, schlagworte, bezirke] = await Promise.all([
    prisma.fortbildung.findMany({
      where,
      orderBy: ansicht === "eingereicht"
        ? [{ eingereichtAm: { sort: "desc", nulls: "last" } }, { id: "asc" }]
        : [{ beginn: "asc" }, { titel: "asc" }, { id: "asc" }],
      skip: ueberspringen,
      take: SEITENGROESSE + 1,
      select: {
        id: true,
        slug: true,
        titel: true,
        kurztitel: true,
        organisationsform: true,
        schilfOeffentlich: true,
        format: true,
        beginn: true,
        ende: true,
        dauerKorrigiertAm: true,
        endeVorKorrektur: true,
        maxTn: true,
        tnTatsaechlich: true,
        status: true,
        freigabeNotiz: true,
        inFibs: true,
        fibsLehrgangsnummer: true,
        quelle: true,
        bezirk: { select: { name: true } },
        veranstaltungsort: { select: { name: true, ort: true, istOnline: true } },
        referenten: { select: { referent: { select: { vorname: true, nachname: true } } } },
      },
    }),
    prisma.schlagwort.findMany({ orderBy: { name: "asc" }, select: { name: true } }),
    ladeBezirke(user),
  ]);
  const fortbildungen = treffer.slice(0, SEITENGROESSE);
  const weitereSeite = treffer.length > SEITENGROESSE;
  const rueckkehrUrl = baueUrl("/admin/fortbildungen", params, { zuordnung: undefined });
  const nurAufListe = { ansicht: undefined, seite: undefined, reiter: undefined, zuordnung: undefined };
  const excelExportUrl = baueUrl("/api/admin/export", listenParams, nurAufListe);
  const pdfExportUrl = baueUrl("/api/admin/export/pdf", listenParams, nurAufListe);

  return (
    <div className="space-y-6">
      {params.zuordnung === "beendet" ? (
        <p role="status" className="rounded-md bg-primary/10 px-4 py-3 text-sm text-primary">
          Die Änderungen wurden gespeichert. Mit dem Ende Ihrer Zuordnung entfällt der Zugriff auf diese Fortbildung.
        </p>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="etikett text-primary">Arbeitsbereich</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Fortbildungen</h1>
          <p className="mt-2 text-sm text-muted-foreground">{beschreibung}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button nativeButton={false} render={<Link href={adminBereichUrl("/admin/fortbildungen/neu", params)}><CalendarPlus className="size-4" aria-hidden />Neue Fortbildung</Link>} />
          <details className="group relative">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md border border-input bg-background px-3 text-sm font-medium shadow-xs transition-colors hover:bg-accent [&::-webkit-details-marker]:hidden">
              Export<ChevronDown className="size-3.5 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <div className="absolute right-0 z-10 mt-2 grid min-w-48 gap-1 rounded-xl border bg-popover p-1.5 text-sm shadow-lg">
              <a className="flex min-h-10 items-center gap-2 rounded-lg px-2.5 py-2 hover:bg-accent" href={excelExportUrl}><FileSpreadsheet className="size-4" aria-hidden />Excel exportieren</a>
              <a className="flex min-h-10 items-center gap-2 rounded-lg px-2.5 py-2 hover:bg-accent" href={pdfExportUrl}><FileText className="size-4" aria-hidden />PDF-Bericht</a>
            </div>
          </details>
        </div>
      </div>

      <FortbildungsNavigation params={params} aktiveAnsicht={ansicht} user={user} />
      <AdminFilterLeiste
        params={params}
        schlagworte={schlagworte.map((schlagwort) => schlagwort.name)}
        bezirke={bezirke}
        zeigeBezirk={false}
        ohne={Object.keys(ansichtFilter)}
      />

      <section aria-labelledby="listen-ueberschrift">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 id="listen-ueberschrift" className="text-lg font-semibold tracking-tight">{titel}</h2>
          <p className="text-sm text-muted-foreground">
            {(seite > 1 || weitereSeite) && fortbildungen.length > 0
              ? `Treffer ${ueberspringen + 1}–${ueberspringen + fortbildungen.length}`
              : `${fortbildungen.length} Treffer`}
          </p>
        </div>
        {fortbildungen.length === 0 ? (
          <div className="border border-dashed bg-card py-14 text-center">
            <SearchX className="mx-auto mb-3 size-6 text-muted-foreground" aria-hidden />
            <p className="font-medium">Keine Fortbildung gefunden.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {ansicht === "eingereicht" ? "In dieser Auswahl wartet keine Fortbildung auf Freigabe." : "Prüfen Sie die gewählten Filter."}
            </p>
          </div>
        ) : (
          <FortbildungTabelle fortbildungen={fortbildungen} zeigeZeitAenderungen={istAdmin} rueckkehrUrl={rueckkehrUrl} />
        )}
      </section>
      {seite > 1 || weitereSeite ? (
        <nav aria-label="Ergebnisseiten" className="flex items-center gap-4 text-sm">
          {seite > 1 ? <Link className="text-primary underline" href={baueUrl("/admin/fortbildungen", params, { seite: seite === 2 ? undefined : String(seite - 1) })}>Vorherige Seite</Link> : null}
          <span>Seite {seite}</span>
          {weitereSeite ? <Link className="text-primary underline" href={baueUrl("/admin/fortbildungen", params, { seite: String(seite + 1) })}>Nächste Seite</Link> : null}
        </nav>
      ) : null}
    </div>
  );
}
