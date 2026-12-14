"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { BarChart3, CalendarDays, ExternalLink, Files, LayoutDashboard, LogOut, Menu, Settings, Users, X, type LucideIcon } from "lucide-react";

import { logout } from "@/actions/auth";
import { Marke } from "@/components/Marke";
import { darfFreigeben, rolleLabel, type Rolle } from "@/constants/fortbildung";
import { adminBereichUrl, aktivesMenueziel, leseAdminKontext } from "@/lib/adminNavigation";
import { fortbildungsZusatz } from "@/lib/marke";
import { arbeitslisten } from "./Arbeitslisten";
import { cn } from "@/lib/utils";

interface Eintrag {
  href: string;
  label: string;
  icon: LucideIcon;
}

/** Die Jahresmeldung an die Regierung ist für Schulämter Kernaufgabe und steht deshalb direkt im Menü. */
function planung(rolle: Rolle): Eintrag[] {
  return [
    { href: "/admin", label: "Übersicht", icon: LayoutDashboard },
    { href: "/admin/kalender", label: "Kalender", icon: CalendarDays },
    { href: "/admin/katalog", label: "Berichte & Katalog", icon: Files },
    ...(darfFreigeben(rolle) ? [{ href: "/admin/statistik", label: "Schulamtsstatistik", icon: BarChart3 }] : []),
  ];
}

const ORGANISATION: Eintrag[] = [
  { href: "/admin/personen", label: "Personen & Zugänge", icon: Users },
  { href: "/admin/verwaltung", label: "Verwaltung", icon: Settings },
];

export function Seitenleiste({
  name,
  rolle,
  schulamtName,
  schulamtsStartseiten,
}: {
  name: string;
  rolle: Rolle;
  schulamtName: string;
  schulamtsStartseiten: Array<{ name: string; kuerzel: string }>;
}) {
  const [offen, setOffen] = useState(false);
  const [mobil, setMobil] = useState(false);
  const ausloeserRef = useRef<HTMLButtonElement>(null);
  const schliessenRef = useRef<HTMLButtonElement>(null);
  const navigationRef = useRef<HTMLElement>(null);
  const suchparameter = useSearchParams();
  const navigationsParameter = useMemo(() => leseAdminKontext(suchparameter), [suchparameter]);
  const pfad = usePathname();
  const aktiv = aktivesMenueziel(pfad, suchparameter, rolle);
  const gruppen = [
    { titel: "Fortbildungen", punkte: arbeitslisten(rolle) },
    { titel: "Planung & Berichte", punkte: planung(rolle) },
    ...(darfFreigeben(rolle) ? [{ titel: "Organisation", punkte: ORGANISATION }] : []),
  ];
  const startseiteHref = adminBereichUrl("/admin", navigationsParameter);
  const oeffentlicherBereich = schulamtsStartseiten.length === 1 ? schulamtsStartseiten[0] : null;

  const schliesseNavigation = useCallback(() => {
    setOffen(false);
    window.requestAnimationFrame(() => ausloeserRef.current?.focus());
  }, []);

  useEffect(() => {
    const abfrage = window.matchMedia("(width < 48rem)");
    const aktualisieren = () => {
      setMobil(abfrage.matches);
      if (!abfrage.matches) setOffen(false);
    };
    aktualisieren();
    abfrage.addEventListener("change", aktualisieren);
    return () => abfrage.removeEventListener("change", aktualisieren);
  }, []);

  useEffect(() => {
    if (!mobil || !offen) return;

    const vorherigerOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const beiTaste = (ereignis: KeyboardEvent) => {
      if (ereignis.key === "Escape") {
        ereignis.preventDefault();
        schliesseNavigation();
        return;
      }
      if (ereignis.key !== "Tab") return;

      const fokusierbare = Array.from(
        navigationRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((element) => element.tabIndex >= 0 && element.getClientRects().length > 0);
      const erstes = fokusierbare[0];
      const letztes = fokusierbare.at(-1);
      if (!erstes || !letztes) return;
      if (ereignis.shiftKey && document.activeElement === erstes) {
        ereignis.preventDefault();
        letztes.focus();
      } else if (!ereignis.shiftKey && document.activeElement === letztes) {
        ereignis.preventDefault();
        erstes.focus();
      }
    };

    document.addEventListener("keydown", beiTaste);
    window.requestAnimationFrame(() => schliessenRef.current?.focus());
    return () => {
      document.removeEventListener("keydown", beiTaste);
      document.body.style.overflow = vorherigerOverflow;
    };
  }, [mobil, offen, schliesseNavigation]);

  return (
    <>
      <a href="#hauptinhalt" className="sr-only fixed left-4 top-4 z-[60] rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only">
        Zum Inhalt springen
      </a>

      <div className="sticky top-0 z-40 flex min-h-16 items-center gap-3 border-b border-sidebar-border bg-sidebar px-4 py-2 text-sidebar-foreground md:hidden">
        <button ref={ausloeserRef} type="button" onClick={() => setOffen(true)} aria-label="Arbeitsleiste öffnen" aria-controls="admin-navigation" aria-expanded={offen} className="flex size-11 shrink-0 items-center justify-center rounded-md border border-sidebar-border hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-sidebar-ring">
          <Menu className="size-5" aria-hidden />
        </button>
        <Wortmarke href={startseiteHref} zusatz={fortbildungsZusatz(schulamtName)} />
      </div>

      {offen ? <button type="button" tabIndex={-1} aria-label="Arbeitsleiste schließen" onClick={schliesseNavigation} className="fixed inset-0 z-40 bg-black/35 md:hidden" /> : null}

      <nav
        id="admin-navigation"
        ref={navigationRef}
        aria-label="Arbeitsleiste"
        aria-hidden={mobil && !offen ? true : undefined}
        inert={mobil && !offen ? true : undefined}
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 max-w-[calc(100vw-2rem)] shrink-0 flex-col overflow-y-auto overscroll-contain bg-sidebar text-sidebar-foreground shadow-xl transition-transform duration-200 motion-reduce:transition-none md:sticky md:top-0 md:h-dvh md:w-56 md:translate-x-0 md:shadow-none xl:w-60",
          offen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex min-h-16 shrink-0 items-center justify-between gap-2 border-b border-sidebar-border px-4 py-2">
          <Wortmarke href={startseiteHref} zusatz={fortbildungsZusatz(schulamtName)} onNavigate={() => setOffen(false)} />
          <button ref={schliessenRef} type="button" onClick={schliesseNavigation} aria-label="Arbeitsleiste schließen" className="grid size-11 shrink-0 place-items-center rounded-md hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-sidebar-ring md:hidden">
            <X className="size-5" aria-hidden />
          </button>
        </div>

        <div className="flex-1 px-3">
          {gruppen.map(({ titel, punkte }) => (
            <section key={titel} aria-label={titel} className="border-b border-sidebar-border py-3 last:border-b-0">
              <h2 className="mb-1.5 px-2.5 text-xs font-semibold tracking-wide text-sidebar-primary">{titel}</h2>
              <ul className="space-y-0.5">
                {punkte.map(({ href, label, icon: Icon }) => (
                  <li key={href}>
                    <Link
                      href={adminBereichUrl(href, navigationsParameter)}
                      onClick={() => setOffen(false)}
                      aria-current={href === aktiv ? (pfad.startsWith("/admin/fortbildungen/") ? "location" : "page") : undefined}
                      className={cn(punktKlasse, href === aktiv && "bg-sidebar-accent font-semibold text-sidebar-accent-foreground")}
                    >
                      <Icon aria-hidden className="size-4 shrink-0" />
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <div className="shrink-0 space-y-0.5 border-t border-sidebar-border px-3 py-2">
          <Link href={oeffentlicherBereich ? `/${oeffentlicherBereich.kuerzel}` : "/"} onClick={() => setOffen(false)} className={punktKlasse}>
            <ExternalLink className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 break-words">{oeffentlicherBereich ? `Öffentlich · ${oeffentlicherBereich.name}` : "Öffentlicher Bereich"}</span>
          </Link>
          <Link href="/admin/konto" aria-current={pfad === "/admin/konto" ? "page" : undefined} onClick={() => setOffen(false)} className={cn(punktKlasse, pfad === "/admin/konto" && "bg-sidebar-accent")}>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sidebar-accent text-xs font-semibold">{initialen(name)}</span>
            <span className="min-w-0"><span className="block truncate font-medium">{name}</span><span className="block text-xs text-sidebar-primary">{rolleLabel(rolle)}</span></span>
          </Link>
          <form action={logout}>
            <button type="submit" className={punktKlasse}>
              <LogOut className="size-4 shrink-0" aria-hidden /> Abmelden
            </button>
          </form>
        </div>
      </nav>
    </>
  );
}

const punktKlasse = "zeile flex min-h-11 w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm leading-snug hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-sidebar-ring md:min-h-9 pointer-coarse:min-h-11";

function Wortmarke({ href, zusatz, onNavigate }: { href: string; zusatz: string; onNavigate?: () => void }) {
  return <Link href={href} onClick={onNavigate} className="min-w-0 rounded-sm focus-visible:outline-2 focus-visible:outline-sidebar-ring"><Marke kompakt aufDunkel zusatz={zusatz} className="max-w-[11.5rem]" /></Link>;
}

function initialen(name: string): string {
  const teile = name.trim().split(/\s+/).filter(Boolean);
  if (teile.length === 0) return "?";
  if (teile.length === 1) return teile[0]!.slice(0, 2).toUpperCase();
  return (teile[0]![0]! + teile[teile.length - 1]![0]!).toUpperCase();
}
