"use client";

import { useFormStatus } from "react-dom";
import { Globe2 } from "lucide-react";

import { fibsStatusSetzen } from "@/actions/freigabe";
import { formatDatumZeit } from "@/lib/datetime";
import { Button } from "@/components/ui/button";

export interface FibsEintrag {
  id: string;
  status: string;
  inFibs: boolean;
  organisationsform: string;
  fibsUrl: string | null;
  darfBestaetigen: boolean;
  bescheinigungenVersandt: boolean;
  eingetragenAm: Date | null;
  eingetragenVon: string | null;
}

function eintragsHinweis(eintrag: FibsEintrag) {
  const istSchilf = eintrag.organisationsform === "SCHILF";
  if (eintrag.inFibs) {
    const wann = eintrag.eingetragenAm ? ` am ${formatDatumZeit(eintrag.eingetragenAm)}` : "";
    const wer = eintrag.eingetragenVon ? ` von ${eintrag.eingetragenVon}` : "";
    const linkFehlt = !istSchilf && !eintrag.fibsUrl && eintrag.status === "VEROEFFENTLICHT";
    return `Eintrag bestätigt${wann}${wer}.${linkFehlt ? " Der Anmeldelink fehlt noch." : ""}`;
  }
  if (eintrag.status === "ENTWURF" || eintrag.status === "EINGEREICHT") {
    return "Nach der Veröffentlichung kann die Administration den Eintrag in FIBS bestätigen.";
  }
  if (eintrag.status !== "VEROEFFENTLICHT") return "Für diese Fortbildung ist kein FIBS-Eintrag bestätigt.";
  if (istSchilf) return "Der FIBS-Nachtrag für diese SchiLf ist noch offen. Er erfolgt üblicherweise nach dem Termin.";
  return eintrag.fibsUrl
    ? "Der Anmeldelink ist hinterlegt. Die Bestätigung des Eintrags in FIBS steht noch aus."
    : "Der Eintrag in FIBS ist noch offen.";
}

export function FibsSchalter({ aenderungenOffen = false, ...eintrag }: FibsEintrag & { aenderungenOffen?: boolean }) {
  const umschaltbar = eintrag.darfBestaetigen && eintrag.status === "VEROEFFENTLICHT" &&
    (!eintrag.inFibs || !eintrag.bescheinigungenVersandt);
  return (
    <section aria-label="Bestätigung des FIBS-Eintrags" className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b pb-4 pt-1">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-primary">
        <Globe2 className="size-5" aria-hidden />
      </span>
      <div className="min-w-[10rem] flex-1">
        <h2 className="font-semibold">FIBS-Eintrag</h2>
        <p role="status" className="mt-0.5 text-sm text-muted-foreground">
          {umschaltbar && aenderungenOffen
            ? "Speichern Sie die Änderungen, bevor Sie den FIBS-Eintrag bearbeiten."
            : eintragsHinweis(eintrag)}
        </p>
      </div>
      {umschaltbar && (
        <form action={fibsStatusSetzen.bind(null, eintrag.id, !eintrag.inFibs)}>
          <Schalter inFibs={eintrag.inFibs} gesperrt={aenderungenOffen} />
        </form>
      )}
    </section>
  );
}

function Schalter({ inFibs, gesperrt }: { inFibs: boolean; gesperrt: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="outline" disabled={gesperrt || pending}>
      {pending ? "Wird gespeichert …" : inFibs ? "Bestätigung zurücknehmen" : "Eintrag bestätigen"}
    </Button>
  );
}
