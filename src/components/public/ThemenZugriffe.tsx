import Link from "next/link";

import { THEMENZUGRIFFE, passtZuThema } from "@/constants/themenzugriffe";
import { baueUrl } from "@/lib/filter";
import { bereichsPfad, type OeffentlicherBezirk } from "@/lib/oeffentlicherBereich";
import { prisma } from "@/lib/prisma";
import { oeffentlicheFortbildungWhere } from "@/lib/queries";

/**
 * Quicklinks zu Themen und Fächern auf der Startseite.
 *
 * Jeder Link öffnet die Liste mit dem Filter `thema`, der dieselbe Regel
 * anwendet wie die Zählung hier. Angezeigt wird ein Eintrag nur, wenn es dazu
 * gerade mindestens eine kommende Fortbildung gibt — ein Quicklink ins Leere
 * wäre schlechter als keiner.
 *
 * Gezählt wird mit EINER schlanken Abfrage über die kommenden, öffentlich
 * sichtbaren Fortbildungen; der Abgleich je Quicklink läuft im Speicher.
 */
export async function ThemenZugriffe({ bezirk }: { bezirk?: OeffentlicherBezirk }) {
  const listenPfad = `${bereichsPfad(bezirk)}/fortbildungen`;
  const kommende = await prisma.fortbildung.findMany({
    where: { AND: [oeffentlicheFortbildungWhere(bezirk?.id), { ende: { gte: new Date() } }] },
    select: {
      titel: true, kurztitel: true, fach: true,
      schlagworte: { where: { schlagwort: { istPflicht: false } }, select: { schlagwort: { select: { name: true } } } },
      _count: { select: { kompetenzen: true } },
    },
  });
  const treffer = kommende.map(({ schlagworte, _count, ...rest }) => ({
    ...rest,
    schlagworte: schlagworte.map(({ schlagwort }) => schlagwort.name),
    hatDigComp: _count.kompetenzen > 0,
  }));

  const mitAnzahl = THEMENZUGRIFFE
    .map((zugriff) => ({ ...zugriff, anzahl: treffer.filter((fortbildung) => passtZuThema(fortbildung, zugriff)).length }))
    .filter(({ anzahl }) => anzahl > 0);
  const gruppen = [
    { titel: "Themen", eintraege: mitAnzahl.filter(({ gruppe }) => gruppe === "THEMA") },
    { titel: "Fächer", eintraege: mitAnzahl.filter(({ gruppe }) => gruppe === "FACH") },
  ].filter(({ eintraege }) => eintraege.length > 0);
  if (gruppen.length === 0) return null;

  return (
    <nav aria-label="Schnell finden nach Thema oder Fach" className="space-y-2">
      {gruppen.map(({ titel, eintraege }) => (
        <div key={titel} className="flex flex-wrap items-center gap-2">
          <span className="etikett w-16 shrink-0 text-muted-foreground">{titel}</span>
          <ul className="contents">
            {eintraege.map(({ label, schluessel, anzahl }) => (
              <li key={schluessel}>
                <Link
                  href={baueUrl(listenPfad, {}, { thema: schluessel })}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-input bg-card px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  {label}
                  <span className="text-xs font-normal text-muted-foreground" aria-hidden>{anzahl}</span>
                  <span className="sr-only">, {anzahl} {anzahl === 1 ? "kommende Fortbildung" : "kommende Fortbildungen"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
