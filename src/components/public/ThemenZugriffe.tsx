import Link from "next/link";

import { FACH_ZUGRIFFE, THEMEN_ZUGRIFFE, type Themenzugriff } from "@/constants/themenzugriffe";
import { baueUrl, filterZuWhere, leseFilter } from "@/lib/filter";
import { bereichsPfad, type OeffentlicherBezirk } from "@/lib/oeffentlicherBereich";
import { prisma } from "@/lib/prisma";
import { oeffentlicheFortbildungWhere } from "@/lib/queries";

/**
 * Quicklinks zu Themen und Fächern auf der Startseite.
 *
 * Jeder Link öffnet die Liste mit derselben Suche, die man auch von Hand
 * eintippen könnte. Angezeigt wird ein Eintrag nur, wenn es dazu gerade
 * mindestens eine kommende Fortbildung gibt — ein Quicklink ins Leere wäre
 * schlechter als keiner.
 */
export async function ThemenZugriffe({ bezirk }: { bezirk?: OeffentlicherBezirk }) {
  const listenPfad = `${bereichsPfad(bezirk)}/fortbildungen`;
  const sichtbar = oeffentlicheFortbildungWhere(bezirk?.id);
  const kuenftig = { ende: { gte: new Date() } };

  const zaehle = (zugriffe: Themenzugriff[]) =>
    Promise.all(
      zugriffe.map(async (zugriff) => ({
        ...zugriff,
        anzahl: await prisma.fortbildung.count({
          where: { AND: [sichtbar, filterZuWhere(leseFilter({ q: zugriff.suche })), kuenftig] },
        }),
      })),
    );

  const [themen, faecher] = await Promise.all([zaehle(THEMEN_ZUGRIFFE), zaehle(FACH_ZUGRIFFE)]);
  const gruppen = [
    { titel: "Themen", eintraege: themen.filter(({ anzahl }) => anzahl > 0) },
    { titel: "Fächer", eintraege: faecher.filter(({ anzahl }) => anzahl > 0) },
  ].filter(({ eintraege }) => eintraege.length > 0);
  if (gruppen.length === 0) return null;

  return (
    <nav aria-label="Schnell finden nach Thema oder Fach" className="space-y-2">
      {gruppen.map(({ titel, eintraege }) => (
        <div key={titel} className="flex flex-wrap items-center gap-2">
          <span className="etikett w-16 shrink-0 text-muted-foreground">{titel}</span>
          <ul className="contents">
            {eintraege.map(({ label, suche, anzahl }) => (
              <li key={suche}>
                <Link
                  href={baueUrl(listenPfad, {}, { q: suche })}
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
