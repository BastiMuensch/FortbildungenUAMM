"use client";

import { useRef, useState } from "react";
import { ClipboardCopy } from "lucide-react";

import { Button } from "@/components/ui/button";

export function FibsDatenKopieren({ vorlage }: { vorlage: string }) {
  const feld = useRef<HTMLTextAreaElement>(null);
  const [meldung, setMeldung] = useState("");

  async function kopieren() {
    try {
      await navigator.clipboard.writeText(vorlage);
      if (feld.current) feld.current.hidden = true;
      setMeldung("Kopiert. Im FIBS-Vorbefüller einfügen.");
    } catch {
      if (feld.current) {
        feld.current.hidden = false;
        feld.current.focus();
        feld.current.select();
      }
      setMeldung("Markierte Daten mit Strg+C oder ⌘C kopieren.");
    }
  }

  return (
    <div>
      <Button type="button" variant="outline" size="sm" onClick={kopieren}>
        <ClipboardCopy className="size-3.5" aria-hidden />
        Für FIBS kopieren
      </Button>
      <textarea ref={feld} hidden readOnly value={vorlage} aria-label="Fortbildungsdaten für FIBS"
        className="mt-2 w-full rounded-md border bg-background p-2 text-sm" />
      <p role="status" className="text-xs text-muted-foreground">{meldung}</p>
    </div>
  );
}
