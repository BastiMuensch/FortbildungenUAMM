"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

const BESCHRIFTUNG: Record<string, string> = {
  ENTWURF: "Als Entwurf speichern",
  EINGEREICHT: "Zur Freigabe einreichen",
  VEROEFFENTLICHT: "Fortbildung veröffentlichen",
  ABGESAGT: "Als abgesagt speichern",
  ARCHIVIERT: "Fortbildung archivieren",
};

export function Speichern({ bisher, status, formularId, ausstehend, intern = false, direktAlsEntwurf = false }: {
  bisher?: string;
  status: string;
  formularId?: string;
  ausstehend?: boolean;
  intern?: boolean;
  direktAlsEntwurf?: boolean;
}) {
  const { pending } = useFormStatus();
  const speichert = pending || ausstehend;
  let beschriftung = BESCHRIFTUNG[status] ?? "Speichern";
  if (status === "VEROEFFENTLICHT" && intern) beschriftung = "SchiLf intern freigeben";
  if (bisher === status) beschriftung = "Änderungen speichern";
  if (bisher === "EINGEREICHT" && status === "ENTWURF") beschriftung = "Einreichung zurückziehen";

  return (
    <Button type="submit" form={formularId} disabled={speichert}
      variant={direktAlsEntwurf ? "outline" : "default"}
      name={direktAlsEntwurf ? "speicherart" : undefined}
      value={direktAlsEntwurf ? "entwurf" : undefined}>
      {speichert ? "Wird gespeichert …" : beschriftung}
    </Button>
  );
}
