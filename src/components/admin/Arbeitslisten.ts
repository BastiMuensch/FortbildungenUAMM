import { BookOpen, ClipboardCheck, FilePenLine, Inbox, Send } from "lucide-react";

import { darfFreigeben, type Rolle } from "@/constants/fortbildung";
import { einreichungenUrl } from "@/lib/adminNavigation";

export type Arbeitsansicht = "alle" | "entwuerfe" | "eingereicht" | "freigaben" | "fibs" | "nachbereitung";

interface Arbeitsliste {
  id: Arbeitsansicht;
  label: string;
  href: string;
  icon: typeof BookOpen;
}

/** Reihenfolge und Ziele gelten sowohl für die Arbeitsleiste als auch für die Aufgabenübersicht. */
export function arbeitslisten(rolle: Rolle): Arbeitsliste[] {
  const verwaltung = darfFreigeben(rolle);
  const listen: Arbeitsliste[] = [
    { id: "alle", label: "Alle Fortbildungen", href: "/admin/fortbildungen", icon: BookOpen },
    { id: "entwuerfe", label: "Entwürfe", href: "/admin/fortbildungen?ansicht=entwuerfe", icon: FilePenLine },
    { id: verwaltung ? "freigaben" : "eingereicht", label: verwaltung ? "Freigaben" : "Eingereicht", href: einreichungenUrl(rolle, {}), icon: Inbox },
  ];
  if (verwaltung) listen.push({ id: "fibs", label: "FIBS offen", href: "/admin/fortbildungen?ansicht=fibs", icon: Send });
  listen.push({ id: "nachbereitung", label: "Nachbereitung", href: "/admin/nachbereitung", icon: ClipboardCheck });
  return listen;
}
