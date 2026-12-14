import Link from "next/link";
import { redirect } from "next/navigation";
import { CheckCircle2, Clock, Globe, MapPin } from "lucide-react";

import { prisma } from "@/lib/prisma";
import { ERFASSER, requireRole, fortbildungScope } from "@/lib/auth";
import { aktuellesSchuljahr, formatDatumZeit, formatZeitraum } from "@/lib/datetime";
import { parseSchuljahr, schuljahrWhere } from "@/lib/schuljahr";
import { leseFilter, type SuchParameter } from "@/lib/filter";
import {
  darfFreigeben,
  formatLabel,
  istInterneSchilf,
  niveaustufeLabel,
  organisationsformKurz,
  schulartLabel,
} from "@/constants/fortbildung";
import { FreigabeLeiste } from "@/components/admin/FreigabeLeiste";
import { FortbildungsNavigation } from "@/components/admin/FortbildungsNavigation";
import { adminBereichUrl, einreichungenUrl } from "@/lib/adminNavigation";

/**
 * Alle zur administrativen Prüfung eingereichten Fortbildungen.
 *
 * Der Bereich kann als eigene Seite oder als Arbeitsbereich im Dashboard
 * dargestellt werden. Die Rollenprüfung gehört bewusst auch hierher, damit
 * die Komponente nicht versehentlich außerhalb eines geschützten Kontexts
 * verwendet werden kann.
 */
export async function FreigabenBereich({
  eingebettet = false,
  params = {},
}: {
  eingebettet?: boolean;
  params?: SuchParameter;
}) {
  const user = await requireRole(...ERFASSER);
  if (!darfFreigeben(user.role)) redirect(einreichungenUrl(user.role, params));
  const schuljahrParam = Array.isArray(params.schuljahr) ? params.schuljahr[0] : params.schuljahr;
  const laufendes = aktuellesSchuljahr();
  const schuljahr = schuljahrParam === "alle" ? null : parseSchuljahr(schuljahrParam) ?? parseSchuljahr(laufendes)!;
  const schuljahrText = schuljahr ? `${schuljahr}/${schuljahr + 1}` : "alle Schuljahre";
  const scope = fortbildungScope(user);
  const filter = leseFilter(params);
  const bezirkFilter = filter.bezirk ? { bezirkId: filter.bezirk } : {};
  const rueckkehrUrl = adminBereichUrl("/admin/freigaben", params);

  const eingereicht = await prisma.fortbildung.findMany({
    where: { status: "EINGEREICHT", AND: [scope, bezirkFilter, ...(schuljahr ? [schuljahrWhere(schuljahr)] : [])] },
    // Am längsten wartende zuerst — niemand soll übersehen werden.
    orderBy: [{ eingereichtAm: "asc" }, { beginn: "asc" }],
    select: {
      id: true,
      titel: true,
      beschreibungText: true,
      organisationsform: true,
      schilfOeffentlich: true,
      format: true,
      beginn: true,
      ende: true,
      maxTn: true,
      schularten: true,
      niveaustufe: true,
      eingereichtAm: true,
      fibsLehrgangsnummer: true,
      veranstaltungsort: { select: { name: true, istOnline: true } },
      ersteller: { select: { name: true, email: true } },
      referenten: {
        select: { referent: { select: { vorname: true, nachname: true } } },
      },
      _count: { select: { kompetenzen: true } },
    },
  });

  const einleitung = eingebettet
    ? "Zur Prüfung eingereichte Fortbildungen direkt bearbeiten."
    : "Die Administration prüft und genehmigt eingereichte Fortbildungen. SchiLfs bleiben bei der Freigabe standardmäßig intern.";

  return (
    <section
      aria-labelledby="freigaben-ueberschrift"
      className={
        eingebettet
          ? "space-y-5 rounded-2xl border border-l-4 border-l-primary bg-card p-5 shadow-sm sm:p-6"
          : "max-w-4xl space-y-6"
      }
    >
      <div>
        {eingebettet ? (
          <h2
            id="freigaben-ueberschrift"
            className="text-xl font-semibold tracking-tight"
          >
            Freigaben
          </h2>
        ) : (
          <h1
            id="freigaben-ueberschrift"
            className="text-2xl font-semibold tracking-tight"
          >
            Freigaben
          </h1>
        )}
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground text-pretty">
          {einleitung}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">Angezeigt: {schuljahrText}.</p>
      </div>

      {!eingebettet ? <FortbildungsNavigation params={params} aktiveAnsicht="freigaben" user={user} /> : null}

      {eingereicht.length === 0 ? (
          <div className="rounded-2xl border border-l-4 border-l-primary bg-card py-16 text-center shadow-sm">
          <CheckCircle2
            className="mx-auto mb-3 size-7 text-muted-foreground/60"
            aria-hidden
          />
          <p className="font-medium">Keine offenen Freigaben in dieser Auswahl.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Freigegebene Veranstaltungen finden Sie unter „Alle Fortbildungen“, zurückgegebene unter „Entwürfe“.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {eingereicht.map((f) => (
            <article
              key={f.id}
              className="rounded-2xl border border-l-4 border-l-ferien bg-card p-5 shadow-sm"
            >
              <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-secondary px-2 py-1 font-medium">
                  {organisationsformKurz(f.organisationsform)}
                </span>
                <span className="text-muted-foreground">
                  {formatLabel(f.format)}
                </span>
                <span className="flex items-center gap-1 text-muted-foreground">
                  {f.veranstaltungsort.istOnline ? (
                    <Globe className="size-3" aria-hidden />
                  ) : (
                    <MapPin className="size-3" aria-hidden />
                  )}
                  {f.veranstaltungsort.name}
                </span>
                {f.eingereichtAm ? (
                  <span className="ml-auto flex items-center gap-1 text-muted-foreground">
                    <Clock className="size-3" aria-hidden />
                    eingereicht am {formatDatumZeit(f.eingereichtAm)}
                  </span>
                ) : null}
              </div>

              {eingebettet ? (
                <h3 className="font-semibold tracking-tight">
                  <Link
                    href={`/admin/fortbildungen/${f.id}?zurueck=${encodeURIComponent(rueckkehrUrl)}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {f.titel}
                  </Link>
                </h3>
              ) : (
                <h2 className="font-semibold tracking-tight">
                  <Link
                    href={`/admin/fortbildungen/${f.id}?zurueck=${encodeURIComponent(rueckkehrUrl)}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {f.titel}
                  </Link>
                </h2>
              )}

              <p className="mt-1 text-sm text-muted-foreground zahl">
                {formatZeitraum(f.beginn, f.ende)} · {f.maxTn} Plätze
              </p>

              <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">
                {f.beschreibungText}
              </p>

              <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                <Angabe
                  label="Eingereicht von"
                  wert={f.ersteller?.name ?? f.ersteller?.email ?? "—"}
                />
                <Angabe
                  label="Leitung"
                  wert={
                    f.referenten
                      .map((r) => `${r.referent.vorname} ${r.referent.nachname}`)
                      .join(", ") || "—"
                  }
                />
                <Angabe
                  label="Zielgruppe"
                  wert={f.schularten.map(schulartLabel).join(", ")}
                />
                <Angabe
                  label="DigCompEdu"
                  wert={`${f.niveaustufe ? niveaustufeLabel(f.niveaustufe) : "ohne Niveaustufe"} · ${f._count.kompetenzen} Kompetenz(en)`}
                />
              </dl>

              <FreigabeLeiste
                id={f.id}
                titel={f.titel}
                intern={istInterneSchilf(f)}
                lehrgangsnummer={f.fibsLehrgangsnummer}
                bearbeitenUrl={`/admin/fortbildungen/${f.id}?zurueck=${encodeURIComponent(rueckkehrUrl)}`}
              />
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function Angabe({ label, wert }: { label: string; wert: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-pretty">{wert}</dd>
    </div>
  );
}
