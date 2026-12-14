import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { UmfeldTermin } from "@/actions/terminumfeld";
import { ebeneKlassen, organisationsformKurz, statusLabel } from "@/constants/fortbildung";
import { fortbildungsDetailUrl } from "@/lib/adminNavigation";
import { formatZeitraum } from "@/lib/datetime";
import { cn } from "@/lib/utils";

type Termin = Omit<UmfeldTermin, "beginn" | "ende"> & { beginn: Date; ende: Date };

export function Planungstermine({ termine, rueckkehr }: { termine: Termin[]; rueckkehr: string }) {
  if (!termine.length) {
    return <p className="rounded-xl border border-dashed bg-card p-5 text-sm text-muted-foreground">Für diese Auswahl ist kein Termin geplant.</p>;
  }

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {termine.map((termin) => (
        <article key={termin.id} className={cn("min-w-0 rounded-lg border border-l-4 bg-card p-4", ebeneKlassen(termin.organisationsform).kante)}>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="zahl">{formatZeitraum(termin.beginn, termin.ende)}</span>
            <span>{termin.ortName ?? "Ort noch offen"}</span>
            <span>{organisationsformKurz(termin.organisationsform)}</span>
            <span className="font-semibold">{statusLabel(termin.status)}</span>
          </div>
          <h3 className="mt-2 font-semibold break-words">
            {termin.istEigener ? (
              <Link href={fortbildungsDetailUrl(termin.id, rueckkehr)} className="inline-flex items-baseline gap-2 text-primary underline-offset-4 hover:underline">
                <span>{termin.titel}</span><ArrowRight className="size-4 shrink-0 self-center" aria-hidden />
              </Link>
            ) : termin.titel}
          </h3>
          {termin.beschreibung ? (
            <details className="mt-2 text-sm text-muted-foreground">
              <summary className="w-fit cursor-pointer py-1 hover:text-foreground">Beschreibung</summary>
              <p className="mt-2 whitespace-pre-line break-words">{termin.beschreibung}</p>
            </details>
          ) : null}
        </article>
      ))}
    </div>
  );
}
