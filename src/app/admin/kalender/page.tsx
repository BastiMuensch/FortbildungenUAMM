import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { ladeTerminumfeld } from "@/actions/terminumfeld";
import { ERFASSER, requireRole } from "@/lib/auth";
import { berlinIsoDatum, formatMonatJahr } from "@/lib/datetime";
import { Planungskalender } from "@/components/admin/Planungskalender";
import { Button } from "@/components/ui/button";
import { baueUrl, type SuchParameter } from "@/lib/filter";
import { adminBereichUrl, fortbildungsDetailUrl } from "@/lib/adminNavigation";

export const metadata: Metadata = { title: "Planungskalender" };

export default async function PlanungskalenderSeite({
  searchParams,
}: {
  searchParams: Promise<SuchParameter>;
}) {
  const user = await requireRole(...ERFASSER);
  const params = await searchParams;
  const monat = Array.isArray(params.monat) ? params.monat[0] : params.monat;
  const { jahr, monatsIndex } = leseMonat(monat);
  const anker = new Date(Date.UTC(jahr, monatsIndex, 15, 12));

  // Bewusst über ladeTerminumfeld(): Dort ist die einzige projektweit
  // erlaubte Abfrage über fremde Veranstaltungen gekapselt.
  const { termine } = await ladeTerminumfeld({
    beginn: anker.toISOString(),
    ende: anker.toISOString(),
    ortId: null,
    referentIds: [],
    ausserId: null,
  });

  const rueckkehrUrl = adminBereichUrl(baueUrl("/admin/kalender", {}, { monat: monatsSchluessel(jahr, monatsIndex) }), params);
  const vorheriger = monatsSchluessel(jahr, monatsIndex - 1);
  const naechster = monatsSchluessel(jahr, monatsIndex + 1);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="etikett text-primary">Gemeinsam planen</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            {formatMonatJahr(anker)}
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Mehrere Termine an einem Tag werden hervorgehoben; Details zu
            Inhalt, Zeit und Ort stehen unter dem Kalender.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            nativeButton={false}
            variant="outline"
            size="sm"
            render={
              <Link
                href={baueUrl("/admin/kalender", params, { monat: vorheriger })}
                aria-label="Vorheriger Monat"
              >
                <ChevronLeft className="size-4" aria-hidden />
                Zurück
              </Link>
            }
          />
          <Button
            nativeButton={false}
            variant="outline"
            size="sm"
            render={<Link href={adminBereichUrl("/admin/kalender", params)}>Heute</Link>}
          />
          <Button
            nativeButton={false}
            variant="outline"
            size="sm"
            render={
              <Link
                href={baueUrl("/admin/kalender", params, { monat: naechster })}
                aria-label="Nächster Monat"
              >
                Weiter
                <ChevronRight className="size-4" aria-hidden />
              </Link>
            }
          />
        </div>
      </div>

      <Planungskalender
        jahr={jahr}
        monatsIndex={monatsIndex}
        termine={termine.map((termin) => ({ ...termin, detailUrl: fortbildungsDetailUrl(termin.id, rueckkehrUrl) }))}
        darfAlleOeffnen={user.role === "RVS"}
      />
    </div>
  );
}

/** "2026-09" aus der URL, sonst der laufende Berliner Monat. */
function leseMonat(wert: string | undefined): {
  jahr: number;
  monatsIndex: number;
} {
  const treffer = /^(\d{4})-(\d{2})$/.exec(wert ?? "");
  if (treffer) {
    const jahr = Number(treffer[1]);
    const monat = Number(treffer[2]);
    if (jahr >= 2000 && jahr <= 2100 && monat >= 1 && monat <= 12) {
      return { jahr, monatsIndex: monat - 1 };
    }
  }

  const [jahr, monat] = berlinIsoDatum(new Date()).split("-").map(Number);
  return { jahr: jahr!, monatsIndex: monat! - 1 };
}

function monatsSchluessel(jahr: number, monatsIndex: number): string {
  const datum = new Date(Date.UTC(jahr, monatsIndex, 1));
  return `${datum.getUTCFullYear()}-${String(datum.getUTCMonth() + 1).padStart(2, "0")}`;
}
