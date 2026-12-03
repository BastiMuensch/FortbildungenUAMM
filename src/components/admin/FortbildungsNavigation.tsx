import Link from "next/link";
import type { SuchParameter } from "@/lib/filter";
import { adminBereichUrl, einreichungenUrl } from "@/lib/adminNavigation";
import type { SessionUser } from "@/lib/auth";
import type { Rolle } from "@/constants/fortbildung";
import { ladeFortbildungsAufgaben } from "@/lib/fortbildungsAufgaben";
import { arbeitslisten, type Arbeitsansicht } from "./Arbeitslisten";

/**
 * Gemeinsame Navigation für die Arbeitslisten. Die Ansicht steht bewusst in
 * der URL, damit eine Auswahl verlinkbar bleibt und beim Zurückkehren nicht
 * verloren geht.
 */
export async function FortbildungsNavigation({
  params,
  aktiveAnsicht,
  user,
}: {
  params: SuchParameter;
  aktiveAnsicht: Arbeitsansicht;
  user: SessionUser;
}) {
  const zahlen = await ladeFortbildungsAufgaben(user, params);
  return (
    <div className="max-w-4xl space-y-3">
      <nav aria-label="Arbeitslisten mit Anzahl der Fortbildungen" className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">Im gewählten Bezirk und Schuljahr</p>
        <ul className="flex flex-wrap gap-1.5">
          {arbeitslisten(user.role).map(({ id, label, href }) => (
            <li key={id}>
              <Link href={adminBereichUrl(href, params)} aria-current={id === aktiveAnsicht ? "page" : undefined}
                className="inline-flex min-h-9 items-center gap-2 rounded-md border bg-card px-2.5 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring aria-[current=page]:border-primary aria-[current=page]:bg-accent aria-[current=page]:font-medium aria-[current=page]:text-primary pointer-coarse:min-h-11">
                {label}
                <span className="zahl text-xs">{zahlen[id === "eingereicht" ? "freigaben" : id].toLocaleString("de-DE")}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <WeitereEinreichungen anzahl={zahlen.weitereEinreichungen} rolle={user.role} />
    </div>
  );
}

export function WeitereEinreichungen({ anzahl, rolle }: { anzahl: number; rolle: Rolle }) {
  if (anzahl === 0) return null;
  return (
    <p className="text-sm text-muted-foreground">
      {anzahl === 1 ? "Eine weitere Einreichung liegt" : `${anzahl} weitere Einreichungen liegen`} außerhalb der Auswahl für Bezirk und Schuljahr.{" "}
      <Link href={einreichungenUrl(rolle, { schuljahr: "alle" })} className="font-medium text-primary underline underline-offset-4">Alle Einreichungen anzeigen</Link>
    </p>
  );
}
