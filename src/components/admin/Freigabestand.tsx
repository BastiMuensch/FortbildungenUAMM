import { statusLabel } from "@/constants/fortbildung";
import { formatDatum } from "@/lib/datetime";
import { cn } from "@/lib/utils";

/** Die Markierung folgt dem gespeicherten Status. Einreichungsdaten können bei Importen oder direkter Freigabe fehlen. */
export function Freigabestand({ status, createdAt, eingereichtAm, freigegebenAm }: {
  status: string;
  createdAt: Date;
  eingereichtAm: Date | null;
  freigegebenAm: Date | null;
}) {
  const regulaer = ["ENTWURF", "EINGEREICHT", "VEROEFFENTLICHT"].includes(status);
  const schritte = [
    { status: "ENTWURF", titel: status === "ENTWURF" ? "Entwurf" : "Erfasst", datum: createdAt },
    { status: "EINGEREICHT", titel: "Eingereicht", datum: eingereichtAm },
    { status: "VEROEFFENTLICHT", titel: statusLabel("VEROEFFENTLICHT"), datum: freigegebenAm },
  ];
  if (!regulaer) schritte.push({ status, titel: statusLabel(status), datum: null });
  return (
    <ol aria-label="Gespeicherter Freigabestand" className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] gap-3 border-y py-3">
      {schritte.filter((schritt) => regulaer || schritt.datum || schritt.status === status).map((schritt) => {
        const aktuell = schritt.status === status;
        const hinweis = schritt.datum ? formatDatum(schritt.datum)
          : schritt.status === "EINGEREICHT" && status === "VEROEFFENTLICHT" ? "Ohne Einreichungsvermerk" : "Ausstehend";
        return (
          <li key={schritt.status} aria-current={aktuell ? "step" : undefined}
            className={cn("flex items-start gap-2 text-sm leading-tight", aktuell ? "font-semibold text-primary" : "text-muted-foreground")}>
            <span aria-hidden className={cn("mt-1 size-2.5 shrink-0 rounded-full border border-current",
              aktuell ? "bg-primary ring-2 ring-primary/15" : schritt.datum && "bg-current")} />
            <span>{schritt.titel}
              <span className="mt-1 block text-xs font-normal text-muted-foreground">{aktuell ? "Aktueller Stand" : hinweis}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
