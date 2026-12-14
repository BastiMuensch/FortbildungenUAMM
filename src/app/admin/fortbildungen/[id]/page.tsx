import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Clock3,
  MapPin,
  ChevronLeft,
  Copy,
  ExternalLink,
  History,
  Printer,
  Undo2,
} from "lucide-react";

import { prisma } from "@/lib/prisma";
import { ERFASSER, fortbildungScope, requireRole } from "@/lib/auth";
import { ladeFormularDaten } from "@/lib/formularDaten";
import { duplizieren } from "@/actions/fortbildung";
import { FortbildungForm } from "@/components/admin/FortbildungForm";
import { LoeschenKnopf } from "@/components/admin/LoeschenKnopf";
import { Button } from "@/components/ui/button";
import {
  STATUS_FUER_REFERENTEN,
  darfFreigeben,
  istInterneSchilf,
  organisationsformLabel, istVerwaltungsRolle, ERFASSER_ROLLEN,
} from "@/constants/fortbildung";
import { formatDatumZeit, formatZeitraum } from "@/lib/datetime";
import { StatusKennzeichen } from "@/components/admin/Kennzeichen";
import { Freigabestand } from "@/components/admin/Freigabestand";
import { FibsSchalter, type FibsEintrag } from "@/components/admin/FibsSchalter";
import { FibsDatenKopieren } from "@/components/admin/FibsDatenKopieren";
import { FreigabeLeiste } from "@/components/admin/FreigabeLeiste";
import { Aenderungsverlauf } from "@/components/admin/Aenderungsverlauf";
import { DauerKorrektur } from "@/components/admin/DauerKorrektur";
import { ZeitAenderungsHinweis } from "@/components/admin/ZeitAenderungsHinweis";
import { aktivesMenueziel, einreichungenUrl, erlaubteAdminRueckkehr } from "@/lib/adminNavigation";
import { schuljahrBezeichnung } from "@/lib/schuljahr";
import type { SuchParameter } from "@/lib/filter";
import { TeilnahmebescheinigungDruck } from "@/components/admin/TeilnahmebescheinigungDruck";
import { istBescheinigungVerfuegbar } from "@/lib/teilnahmebescheinigung";
import { erstelleFibsVorlage } from "@/lib/fibs/vorlage";
import { oeffentlicheFortbildungWhere } from "@/lib/queries";

export const metadata = { title: "Fortbildung bearbeiten" };

const RUECKTITEL: Record<string, string> = {
  "/admin": "Zur Übersicht",
  "/admin/freigaben": "Zur Freigabeliste",
  "/admin/fortbildungen?ansicht=eingereicht": "Zu den eingereichten Fortbildungen",
  "/admin/fortbildungen?ansicht=entwuerfe": "Zu den Entwürfen",
  "/admin/fortbildungen?ansicht=fibs": "Zu den offenen FIBS-Ausschreibungen",
  "/admin/nachbereitung": "Zur Nachbereitung",
  "/admin/kalender": "Zum Kalender",
  "/admin/katalog": "Zum Katalog",
  "/admin/auswertung": "Zur Auswertung",
};

export default async function FortbildungBearbeitenPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SuchParameter>;
}) {
  const user = await requireRole(...ERFASSER);
  const { id } = await params;
  const suchparameter = await searchParams;
  const gespeichert = Array.isArray(suchparameter.gespeichert) ? suchparameter.gespeichert[0] : suchparameter.gespeichert;
  const rueckkehrUrl = erlaubteAdminRueckkehr(suchparameter.zurueck);
  const bereich = fortbildungScope(user);

  const [fortbildung, daten, oeffentlicherEintrag] = await Promise.all([
    prisma.fortbildung.findFirst({
      // Referentinnen und Referenten dürfen nur eigene bzw. ihnen
      // zugeordnete Fortbildungen öffnen. Die Seitenprüfung ist zusätzlich
      // zu den Berechtigungsprüfungen in den Server Actions nötig.
      where: { id, AND: [bereich] },
      include: {
        schlagworte: { include: { schlagwort: { select: { name: true, istPflicht: true } } } },
        kompetenzen: { select: { kompetenzCode: true } },
        referenten: { select: { referentId: true } },
        fibsEingetragenVon: { select: { name: true, email: true } },
        freigegebenVon: { select: { name: true, email: true } },
        veranstaltungsort: { select: { name: true, ort: true, strasse: true } },
      },
    }),
    ladeFormularDaten(user),
    prisma.fortbildung.findFirst({
      where: { id, AND: [bereich, oeffentlicheFortbildungWhere()] },
      select: { id: true },
    }),
  ]);

  if (!fortbildung) notFound();

  const intern = istInterneSchilf(fortbildung);
  const freigabeberechtigt = darfFreigeben(user.role);
  const wartetAufFreigabe = fortbildung.status === "EINGEREICHT";
  const einreichungsliste = einreichungenUrl(user.role, {
    bezirk: fortbildung.bezirkId,
    schuljahr: schuljahrBezeichnung(fortbildung.schuljahr),
  });
  const zurListe = rueckkehrUrl ?? (wartetAufFreigabe ? einreichungsliste : "/admin/fortbildungen");
  const rueckziel = new URL(zurListe, "https://intern.invalid");
  const rueckbereich = rueckziel.pathname === "/admin/fortbildungen"
    ? aktivesMenueziel(rueckziel.pathname, rueckziel.searchParams, user.role)
    : rueckziel.pathname;
  const fibsVorlage = freigabeberechtigt ? erstelleFibsVorlage(fortbildung) : null;
  const darfInhaltBearbeiten =
    freigabeberechtigt ||
    STATUS_FUER_REFERENTEN.includes(fortbildung.status as never);

  const fibsEintrag: FibsEintrag = {
    id,
    status: fortbildung.status,
    organisationsform: fortbildung.organisationsform,
    fibsUrl: fortbildung.fibsUrl,
    inFibs: fortbildung.inFibs,
    darfBestaetigen: freigabeberechtigt,
    bescheinigungenVersandt: Boolean(fortbildung.teilnahmebestaetigungenReferentenVersandtAm || fortbildung.teilnahmebestaetigungenTeilnehmendeVersandtAm),
    eingetragenAm: freigabeberechtigt ? fortbildung.fibsEingetragenAm : null,
    eingetragenVon: freigabeberechtigt
      ? fortbildung.fibsEingetragenVon?.name ?? fortbildung.fibsEingetragenVon?.email ?? null
      : null,
  };
  const freigabeHinweis = (fortbildung.freigabeNotiz || wartetAufFreigabe) && (
    <div className="space-y-3">
      {fortbildung.freigabeNotiz ? (
        <div className="rounded-xl bg-ferien-weich px-4 py-3 text-sm text-ferien">
          <p className="flex items-start gap-2 font-medium">
            <Undo2 className="mt-0.5 size-4 shrink-0" aria-hidden />
            Von der Administration zurückgewiesen
          </p>
          <p className="mt-1 pl-6 text-pretty">{fortbildung.freigabeNotiz}</p>
        </div>
      ) : null}

      {wartetAufFreigabe ? (
        <div className="rounded-xl border bg-card p-5">
          <p className="text-sm font-medium">Zur Freigabe eingereicht</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {fortbildung.eingereichtAm
              ? `Eingereicht am ${formatDatumZeit(fortbildung.eingereichtAm)}.`
              : ""}{" "}
            Die Administration prüft die Angaben vor der Freigabe.
          </p>
          {freigabeberechtigt ? (
            <FreigabeLeiste id={fortbildung.id} titel={fortbildung.titel} intern={intern} lehrgangsnummer={fortbildung.fibsLehrgangsnummer} />
          ) : null}
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="mx-auto max-w-4xl">
      <Link
        href={zurListe}
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ChevronLeft className="size-4" aria-hidden />
        {RUECKTITEL[rueckbereich] ?? "Zu allen Fortbildungen"}
      </Link>

      <header className="mb-5">
        <div className="min-w-0">
          <p className="font-mono text-xs font-medium tracking-wide text-primary">
            {organisationsformLabel(fortbildung.organisationsform)} · Schuljahr {schuljahrBezeichnung(fortbildung.schuljahr)}
          </p>
          <h1 className="mt-1 mb-3 text-2xl leading-tight font-semibold tracking-tight break-words sm:text-4xl">
            {fortbildung.titel}
          </h1>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Clock3 className="size-4 shrink-0" aria-hidden />
              {formatZeitraum(fortbildung.beginn, fortbildung.ende)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-4 shrink-0" aria-hidden />
              {fortbildung.veranstaltungsort.name}
            </span>
          </div>
        </div>
      </header>
      <Freigabestand status={fortbildung.status} createdAt={fortbildung.createdAt}
        eingereichtAm={fortbildung.eingereichtAm} freigegebenAm={fortbildung.freigegebenAm} />

      {darfInhaltBearbeiten ? (
        <FortbildungForm
          key={`${id}:${gespeichert ?? ""}`}
          {...daten}
          darfVeroeffentlichen={freigabeberechtigt}
          rueckkehrUrl={zurListe}
          fibsEintrag={fibsEintrag}
          speichermeldung={gespeichert ? (wartetAufFreigabe ? "Gespeichert · wartet auf Freigabe" : "Änderungen gespeichert") : undefined}
          freigabeHinweis={freigabeHinweis}
          zugriffUeberReferentId={
            user.role === "REFERENT" && fortbildung.createdById !== user.id
              ? user.referentId ?? undefined
              : undefined
          }
          fortbildung={{
            id: fortbildung.id,
            bearbeitungsstand: fortbildung.updatedAt.toISOString(),
            bezirkId: fortbildung.bezirkId,
            titel: fortbildung.titel,
            kurztitel: fortbildung.kurztitel,
            beschreibungHtml: fortbildung.beschreibungHtml,
            organisationsform: fortbildung.organisationsform,
            schilfOeffentlich: fortbildung.schilfOeffentlich,
            maxTn: fortbildung.maxTn,
            format: fortbildung.format,
            beginn: fortbildung.beginn,
            ende: fortbildung.ende,
            veranstaltungsortId: fortbildung.veranstaltungsortId,
            schularten: fortbildung.schularten,
            fach: fortbildung.fach,
            niveaustufe: fortbildung.niveaustufe,
            fibsLehrgangsnummer: fortbildung.fibsLehrgangsnummer,
            fibsUrl: fortbildung.fibsUrl,
            status: fortbildung.status,
            kompetenzCodes: fortbildung.kompetenzen.map((k) => k.kompetenzCode),
            // Pflicht-Schlagworte zeigt das Formular selbst an, sie kommen nicht
            // in die frei bearbeitbare Liste.
            schlagwortNamen: fortbildung.schlagworte
              .filter((s) => !daten.bezirke.find((b) => b.id === fortbildung.bezirkId)?.pflichtSchlagworte.some((name) => name.toLocaleLowerCase("de-DE") === s.schlagwort.name.toLocaleLowerCase("de-DE")))
              .map((s) => s.schlagwort.name),
            referentIds: fortbildung.referenten.map((r) => r.referentId),
          }}
        />
      ) : (
        <div className="space-y-3">
          <StatusKennzeichen status={fortbildung.status} intern={intern} />
          <FibsSchalter {...fibsEintrag} />
          {freigabeHinweis}
          <div className="border-l-4 border-primary bg-primary/5 px-5 py-4">
            <p className="font-medium">Von der Administration freigegeben</p>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Freigegebene oder archivierte Fortbildungen können nur noch
              von der Administration vollständig geändert werden. Nach dem Termin
              können Sie unten die tatsächliche Dauer korrigieren. Die tatsächliche
              Teilnehmerzahl können Sie bei eigenen SchiLf weiterhin unter
              Nachbereitung melden.
            </p>
            <Button
              className="mt-4"
              nativeButton={false}
              variant="outline"
              render={<Link href={rueckkehrUrl?.startsWith("/admin/nachbereitung") ? rueckkehrUrl : "/admin/nachbereitung"}>Zur Nachbereitung</Link>}
            />
          </div>
        </div>
      )}

      <section aria-label="Weitere Aktionen zur Fortbildung" className="my-6 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {fibsVorlage ? <FibsDatenKopieren vorlage={fibsVorlage} /> : null}
          {oeffentlicherEintrag ? (
            <Button nativeButton={false}
              variant="outline"
              size="sm"
              render={<Link href={`/fortbildungen/${fortbildung.slug}`} target="_blank">
                  <ExternalLink className="size-3.5" aria-hidden />
                  Im Frontend ansehen
                </Link>
              }
            />
          ) : null}

          <Button
            nativeButton={false}
            variant="outline"
            size="sm"
            title="A4-Seite zum Ausdrucken und Aushängen"
            render={
              <a
                href={`/api/admin/fortbildungen/${fortbildung.id}/aushang`}
                target="_blank"
              >
                <Printer className="size-3.5" aria-hidden />
                Aushang
              </a>
            }
          />

          <form action={duplizieren.bind(null, fortbildung.id)}>
            <Button type="submit" variant="outline" size="sm">
              <Copy className="size-3.5" aria-hidden />
              Duplizieren
            </Button>
          </form>

          {istVerwaltungsRolle(user.role) ? (
            <LoeschenKnopf id={fortbildung.id} titel={fortbildung.titel} />
          ) : null}
        </div>
        <p className="text-sm text-muted-foreground">
          {fortbildung.quelle === "FIBS_IMPORT"
            ? "Aus FIBS importiert. Änderungen hier werden von einem erneuten Import nicht überschrieben."
            : "Manuell erfasst."}
          {fortbildung.freigegebenAm
            ? ` Freigegeben am ${formatDatumZeit(fortbildung.freigegebenAm)}${
                fortbildung.freigegebenVon
                  ? ` von ${fortbildung.freigegebenVon.name ?? fortbildung.freigegebenVon.email}`
                  : ""
              }.`
            : ""}
        </p>
      </section>

      {freigabeberechtigt && fortbildung.dauerKorrigiertAm ? (
        <div className="mb-6"><ZeitAenderungsHinweis fortbildung={fortbildung} /></div>
      ) : null}

      {ERFASSER_ROLLEN.includes(user.role) &&
      ["VEROEFFENTLICHT", "ARCHIVIERT"].includes(fortbildung.status) &&
      fortbildung.ende <= new Date() ? (
        <div className="mb-6">
          <DauerKorrektur id={id} beginn={fortbildung.beginn} ende={fortbildung.ende} />
        </div>
      ) : null}

      {istBescheinigungVerfuegbar(fortbildung) ? (
        <div className="mb-6">
          <TeilnahmebescheinigungDruck id={id} vorgeschlageneAnzahl={fortbildung.tnTatsaechlich ?? fortbildung.maxTn} />
        </div>
      ) : null}

      <section className="mt-12 border-t pt-6">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold">
          <History className="size-4 text-muted-foreground" aria-hidden />
          Änderungsverlauf
        </h2>
        <Aenderungsverlauf id={fortbildung.id} />
      </section>
    </div>
  );
}
