import Link from "next/link";
import { ChevronLeft } from "lucide-react";

import { ERFASSER, requireRole } from "@/lib/auth";
import { darfFreigeben } from "@/constants/fortbildung";
import { ladeFormularDaten } from "@/lib/formularDaten";
import { FortbildungWizard } from "@/components/admin/FortbildungForm/Wizard";
import { adminBereichUrl, erlaubteAdminRueckkehr } from "@/lib/adminNavigation";
import type { SuchParameter } from "@/lib/filter";
import { formatDatum, formatDatumLang, leseKalendertag } from "@/lib/datetime";

export const metadata = { title: "Neue Fortbildung" };

export default async function NeueFortbildungPage({
  searchParams,
}: {
  searchParams: Promise<SuchParameter>;
}) {
  const user = await requireRole(...ERFASSER);
  const params = await searchParams;
  const daten = await ladeFormularDaten(user);
  const freigabeberechtigt = darfFreigeben(user.role);
  const rueckkehrUrl = erlaubteAdminRueckkehr(params.zurueck) ?? adminBereichUrl("/admin/fortbildungen", params);
  const ausKalender = rueckkehrUrl.split("?")[0] === "/admin/kalender";
  const tag = ausKalender && typeof params.tag === "string" ? leseKalendertag(params.tag) : undefined;
  const gewaehlterBezirk = typeof params.bezirk === "string" && daten.bezirke.some((bezirk) => bezirk.id === params.bezirk)
    ? params.bezirk : undefined;

  return (
    <div className="mx-auto max-w-4xl">
      <Link
        href={rueckkehrUrl}
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ChevronLeft className="size-4" aria-hidden />
        {ausKalender ? "Zum Planungskalender" : "Zur Fortbildungsliste"}
      </Link>

      <h1 className="mb-1 text-2xl font-semibold tracking-tight">Neue Fortbildung</h1>
      <p className="mb-5 text-sm text-muted-foreground">
        Mit vollständigen Eckdaten können Sie als Entwurf speichern. {freigabeberechtigt ? "Status und FIBS-Link finden Sie im letzten Schritt." : "Im letzten Schritt können Sie die Fortbildung zur Freigabe einreichen."}
      </p>
      {tag ? <p className="mb-5 rounded-lg border bg-secondary px-4 py-3 text-sm">Termin am <strong>{formatDatumLang(tag)}</strong>. Bitte ergänzen Sie die Uhrzeit bei Beginn und Ende.</p> : null}
      <FortbildungWizard
        {...daten}
        darfVeroeffentlichen={freigabeberechtigt}
        rueckkehrUrl={rueckkehrUrl}
        startDatum={tag && formatDatum(tag)}
        startBezirk={gewaehlterBezirk}
      />
    </div>
  );
}
