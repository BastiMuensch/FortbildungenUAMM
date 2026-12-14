import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { ladeTerminumfeld } from "@/actions/terminumfeld";
import { ERFASSER, requireRole } from "@/lib/auth";
import { KalenderAnsicht } from "@/components/KalenderAnsicht";
import { Planungstermine } from "@/components/admin/Planungstermine";
import { Button } from "@/components/ui/button";
import { baueUrl, type SuchParameter } from "@/lib/filter";
import { kalenderAuswahl, kalenderBelegung, kalenderUrl } from "@/lib/kalenderAnsicht";
import { berlinIsoDatum, verschiebeKalendertag } from "@/lib/datetime";
import { adminBereichUrl } from "@/lib/adminNavigation";

export const metadata: Metadata = { title: "Planungskalender" };

export default async function PlanungskalenderSeite({
  searchParams,
}: {
  searchParams: Promise<SuchParameter>;
}) {
  await requireRole(...ERFASSER);
  const params = await searchParams;
  const pfad = "/admin/kalender";
  const auswahl = kalenderAuswahl(params, "woche");
  const anker = auswahl.modus === "woche" ? verschiebeKalendertag(auswahl.montag, 3) : auswahl.monat;

  // Die bezirksübergreifende Planungsabfrage bleibt in ladeTerminumfeld gekapselt.
  const { termine } = await ladeTerminumfeld({
    beginn: anker.toISOString(),
    ende: anker.toISOString(),
    ortId: null,
    referentIds: [],
    ausserId: null,
  });
  const imZeitraum = termine.map((termin) => ({
    ...termin, beginn: new Date(termin.beginn), ende: new Date(termin.ende),
  })).filter((termin) => termin.beginn < auswahl.bisOffen && termin.ende >= auswahl.von);
  const { nachTag, sichtbar } = kalenderBelegung(auswahl, imZeitraum);
  const rueckkehr = kalenderUrl(pfad, params, auswahl.modus, auswahl.bezug, auswahl.tag);
  const neu = adminBereichUrl(baueUrl("/admin/fortbildungen/neu", {}, {
    zurueck: rueckkehr, tag: auswahl.tag && berlinIsoDatum(auswahl.tag),
  }), params);

  return (
    <KalenderAnsicht
      auswahl={auswahl}
      pfad={pfad}
      params={params}
      nachTag={nachTag}
      titel="Planungskalender"
      planung
      aktion={<Button nativeButton={false} render={<Link href={neu}><Plus className="size-4" aria-hidden /> Neue Fortbildung</Link>} />}
      kinder={<Planungstermine termine={sichtbar} rueckkehr={rueckkehr} />}
    />
  );
}
