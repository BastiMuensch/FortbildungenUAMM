import { istVerwaltungsRolle } from "@/constants/fortbildung";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";

import { prisma } from "@/lib/prisma";
import { fortbildungScope, requireRole } from "@/lib/auth";
import { TeilnehmerMeldung } from "@/components/admin/TeilnehmerMeldung";
import { aktuellesSchuljahr } from "@/lib/datetime";
import { leseFilter, type SuchParameter } from "@/lib/filter";
import { parseSchuljahr, schuljahrWhere } from "@/lib/schuljahr";
import { FortbildungsNavigation } from "@/components/admin/FortbildungsNavigation";
import { adminBereichUrl } from "@/lib/adminNavigation";

/**
 * Arbeitsbereich für die Nachbereitung vergangener Fortbildungen.
 *
 * Die Komponente übernimmt die Rollenprüfung selbst, damit sie sowohl als
 * eigenständige Seite als auch im Admin-Dashboard sicher verwendet werden kann.
 */
export async function NachbereitungsBereich({
  eingebettet = false,
  params = {},
}: {
  eingebettet?: boolean;
  params?: SuchParameter;
}) {
  const user = await requireRole("RVS", "ADMIN", "SCHULAMT", "REFERENT");
  const istAdmin = istVerwaltungsRolle(user.role);
  const schuljahrParam = Array.isArray(params.schuljahr) ? params.schuljahr[0] : params.schuljahr;
  const laufendes = aktuellesSchuljahr();
  const schuljahr = schuljahrParam === "alle" ? null : parseSchuljahr(schuljahrParam) ?? parseSchuljahr(laufendes)!;
  const schuljahrText = schuljahr ? `${schuljahr}/${schuljahr + 1}` : "alle Schuljahre";
  const filter = leseFilter(params);
  const bezirkFilter = filter.bezirk ? { bezirkId: filter.bezirk } : {};
  const rueckkehrUrl = adminBereichUrl("/admin/nachbereitung", params);

  const jetzt = new Date();

  // Referent:innen sehen ausschließlich eigene beziehungsweise zugeordnete
  // SchiLf. Die Administration bearbeitet dagegen alle Veranstaltungen.
  const bereich = istAdmin
    ? fortbildungScope(user)
    : {
        AND: [fortbildungScope(user), { organisationsform: "SCHILF" }],
      };

  const vergangen = {
    AND: [
      bereich,
      bezirkFilter,
      ...(schuljahr ? [schuljahrWhere(schuljahr)] : []),
      { ende: { lt: jetzt } },
      // Nur tatsächlich veröffentlichte oder inzwischen archivierte Termine
      // werden nachbereitet. Entwürfe und abgesagte Veranstaltungen gehören
      // nicht in diesen Arbeitsbereich.
      { status: { in: ["VEROEFFENTLICHT", "ARCHIVIERT"] } },
    ],
  };

  const [offen, gemeldet] = await Promise.all([
    prisma.fortbildung.findMany({
      where: {
        AND: [
          vergangen,
          istAdmin
            ? {
                OR: [
                  { tnTatsaechlich: null },
                  // SchiLf werden üblicherweise erst nach dem Termin in FIBS
                  // nachgetragen. Dieser Nachtrag gehört deshalb ausdrücklich
                  // zur administrativen Nachbereitung.
                  { organisationsform: "SCHILF", inFibs: false },
                  { teilnahmebestaetigungenReferentenVersandtAm: null },
                  { teilnahmebestaetigungenTeilnehmendeVersandtAm: null },
                ],
              }
            : { tnTatsaechlich: null },
        ],
      },
      orderBy: { beginn: "desc" },
      select: auswahl,
    }),
    prisma.fortbildung.findMany({
      where: {
        AND: [
          vergangen,
          istAdmin
            ? {
                tnTatsaechlich: { not: null },
                teilnahmebestaetigungenReferentenVersandtAm: { not: null },
                teilnahmebestaetigungenTeilnehmendeVersandtAm: { not: null },
                OR: [
                  { organisationsform: { not: "SCHILF" } },
                  { inFibs: true },
                ],
              }
            : { tnTatsaechlich: { not: null } },
        ],
      },
      orderBy: { beginn: "desc" },
      take: 50,
      select: auswahl,
    }),
  ]);

  return (
    <section
      className={eingebettet ? "space-y-5 rounded-2xl border bg-card p-4 shadow-sm sm:p-5" : "max-w-4xl space-y-8"}
      aria-labelledby="nachbereitung-titel"
    >
      <div>
        {eingebettet ? (
          <h2 id="nachbereitung-titel" className="text-lg font-semibold tracking-tight">
            Nachbereitung
          </h2>
        ) : (
          <h1 id="nachbereitung-titel" className="text-2xl font-semibold tracking-tight">
            Nachbereitung
          </h1>
        )}
        <p
          className={
            eingebettet
              ? "mt-1 text-sm text-muted-foreground text-pretty"
              : "mt-1 max-w-2xl text-sm text-muted-foreground text-pretty"
          }
        >
          {eingebettet
            ? "Teilnehmerzahlen nachtragen, die tatsächliche Dauer korrigieren und, als Administration, SchiLf in FIBS nachtragen sowie den Versand der Teilnahmebestätigungen bestätigen."
            : "Nach der Veranstaltung können Sie hier die tatsächliche Teilnehmerzahl melden und die Dauer korrigieren. Bei SchiLf trägt die Administration anschließend die Veranstaltung in FIBS nach. Danach bestätigt sie getrennt den Versand der Teilnahmebestätigungen für Referent:innen und Teilnehmende."}
          {user.role === "REFERENT"
            ? " Sie können ausschließlich für Ihre eigenen oder zugeordneten SchiLf Teilnehmerzahlen nachtragen. Die Dauer anderer eigener oder zugeordneter Fortbildungen ändern Sie direkt in der jeweiligen Fortbildung."
            : ""}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">Angezeigt: {schuljahrText}.</p>
      </div>

      {!eingebettet ? <FortbildungsNavigation params={params} aktiveAnsicht="nachbereitung" user={user} /> : null}

      <section aria-labelledby="nachbereitung-offen">
        {eingebettet ? (
          <h3 id="nachbereitung-offen" className="mb-3 text-sm font-semibold">
            Offen in der Nachbereitung{" "}
            <span className="font-normal text-muted-foreground">({offen.length})</span>
          </h3>
        ) : (
          <h2 id="nachbereitung-offen" className="mb-3 text-sm font-semibold">
            Offen in der Nachbereitung{" "}
            <span className="font-normal text-muted-foreground">({offen.length})</span>
          </h2>
        )}

        {offen.length === 0 ? (
          <div className="rounded-2xl border border-l-4 border-l-primary bg-card py-14 text-center shadow-sm">
            <CheckCircle2
              className="mx-auto mb-3 size-7 text-muted-foreground/60"
              aria-hidden
            />
            <p className="font-medium">Alles erledigt.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {istAdmin
                ? "Für keine vergangene Veranstaltung fehlt eine Teilnehmerzahl, ein SchiLf-Nachtrag in FIBS oder eine Versandbestätigung."
                : "Für keine Ihrer vergangenen SchiLf fehlt eine Teilnehmerzahl."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {offen.map((fortbildung) => (
              <TeilnehmerMeldung
                key={fortbildung.id}
                fortbildung={fortbildung}
                darfBestaetigungen={istAdmin}
                rueckkehrUrl={rueckkehrUrl}
              />
            ))}
          </div>
        )}
      </section>

      {gemeldet.length > 0 ? (
        <section aria-labelledby="nachbereitung-abgeschlossen">
          {eingebettet ? (
            <h3 id="nachbereitung-abgeschlossen" className="mb-3 text-sm font-semibold">
              Abgeschlossen{" "}
              <span className="font-normal text-muted-foreground">({gemeldet.length})</span>
            </h3>
          ) : (
            <h2 id="nachbereitung-abgeschlossen" className="mb-3 text-sm font-semibold">
              Abgeschlossen{" "}
              <span className="font-normal text-muted-foreground">({gemeldet.length})</span>
            </h2>
          )}

          <div className="space-y-3">
            {gemeldet.map((fortbildung) => (
              <TeilnehmerMeldung
                key={fortbildung.id}
                fortbildung={fortbildung}
                darfBestaetigungen={istAdmin}
                rueckkehrUrl={rueckkehrUrl}
              />
            ))}
          </div>
        </section>
      ) : null}

      <p className="text-xs text-muted-foreground">
        Angezeigt werden vergangene Veranstaltungen aus {schuljahrText}.
        Weitere Daten lassen sich über die{" "}
        <Link href={adminBereichUrl("/admin/fortbildungen", params)} className="underline underline-offset-4">
          Fortbildungsliste
        </Link>{" "}
        aufrufen.
      </p>
    </section>
  );
}

const auswahl = {
  id: true,
  titel: true,
  organisationsform: true,
  format: true,
  beginn: true,
  ende: true,
  dauerKorrigiertAm: true,
  endeVorKorrektur: true,
  maxTn: true,
  inFibs: true,
  fibsEingetragenAm: true,
  tnTatsaechlich: true,
  tnBemerkung: true,
  tnGemeldetAm: true,
  veranstaltungsort: { select: { name: true, istOnline: true } },
  tnGemeldetVon: { select: { name: true, email: true } },
  teilnahmebestaetigungenReferentenVersandtAm: true,
  teilnahmebestaetigungenReferentenVersandtVon: { select: { name: true, email: true } },
  teilnahmebestaetigungenTeilnehmendeVersandtAm: true,
  teilnahmebestaetigungenTeilnehmendeVersandtVon: { select: { name: true, email: true } },
} as const;
