import { bereichsPfad, bereichsKalenderAbo, type OeffentlicherBezirk } from "@/lib/oeffentlicherBereich";
import { ladeSchulamt } from "@/lib/schulamt";
import Link from "next/link";
import { CalendarDays, ListFilter, LogIn } from "lucide-react";
import { Marke } from "@/components/Marke";
import { fortbildungsZusatz } from "@/lib/marke";

export async function OeffentlicherRahmen({
  children, bezirk,
}: {
  children: React.ReactNode;
  bezirk?: OeffentlicherBezirk;
}) {
  const schulamt = await ladeSchulamt();
  const basis = bereichsPfad(bezirk);
  const navigation = [
    { href: basis || "/", label: "Kalender", icon: CalendarDays },
    { href: `${basis}/fortbildungen`, label: "Fortbildungen", icon: ListFilter },
    { href: "/login", label: "Verwaltung", icon: LogIn },
  ];
  return (
    <div className="flex min-h-full flex-col overflow-x-clip">
      <a
        href="#inhalt"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Zum Inhalt springen
      </a>

      <header className="sticky top-0 z-40 border-b border-border/80 bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 px-4 sm:flex-nowrap">
          <Link
            href={basis || "/"}
            aria-label={bezirk ? `${bezirk.name} – Startseite` : "weiter.bilden – Startseite"}
            className="flex min-w-0 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Marke
              kompakt
              zusatz={bezirk ? `Fortbildungen · ${bezirk.name}` : fortbildungsZusatz(schulamt.kurzname)}
              className="max-w-[12rem]"
            />
          </Link>

          <nav aria-label="Hauptmenü" className="flex flex-wrap items-stretch">
            {navigation.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:px-3"
              >
                <Icon className="hidden size-4 sm:block" aria-hidden />
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <main id="inhalt" className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 sm:py-8">
        {bezirk ? <p className="mb-5 text-sm text-muted-foreground">Schulamtsbezirk {bezirk.name} · <Link href="/" className="underline underline-offset-4 hover:text-foreground">Alle Angebote in Schwaben</Link></p> : null}
        {children}
      </main>

      <footer className="mt-16 border-t border-border bg-card/60">
        <div className="mx-auto flex max-w-6xl flex-wrap items-start gap-x-8 gap-y-4 px-4 py-8 text-sm">
          <p className="text-muted-foreground">
            {schulamt.name}
          </p>

          <nav className="ml-auto flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
            {bezirk ? <Link href={`${basis}#kontakt`} className="hover:text-foreground">Kontakt &amp; Anfragen</Link> : null}
            <Link href="/impressum" className="hover:text-foreground">
              Impressum
            </Link>
            <Link href="/datenschutz" className="hover:text-foreground">
              Datenschutz
            </Link>
            <a href={bereichsKalenderAbo(bezirk)} className="hover:text-foreground">
              Kalender-Abo
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
