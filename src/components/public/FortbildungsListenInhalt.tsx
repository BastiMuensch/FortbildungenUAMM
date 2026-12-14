import { bereichsPfad, type OeffentlicherBezirk } from "@/lib/oeffentlicherBereich";
import Link from "next/link";
import { CalendarDays } from "lucide-react";

import { prisma } from "@/lib/prisma";
import {
  anzahlAktiverFilter,
  baueUrl,
  beschreibeFilter,
  filterZuWhere,
  leseFilter,
  ohneFilter,
  type SuchParameter,
} from "@/lib/filter";
import { fortbildungKachelSelect, oeffentlicheFortbildungWhere } from "@/lib/queries";
import { aktuellesSchuljahr, berlinIsoDatum } from "@/lib/datetime";
import { MonatsGruppen } from "@/components/public/MonatsGruppen";
import { OeffentlicheFilterLeiste } from "@/components/public/OeffentlicheFilterLeiste";
import {
  Schnellzugriffe,
  type Schnellzugriff,
} from "@/components/public/Schnellzugriffe";
import { LeerZustand, type Ausweg } from "@/components/public/LeerZustand";

export async function FortbildungsListenInhalt({
  searchParams, bezirk,
}: {
  searchParams: Promise<SuchParameter>;
  bezirk?: OeffentlicherBezirk;
}) {
  const basis = bereichsPfad(bezirk);
  const params = { ...await searchParams };
  // Das Schulamt kommt verbindlich aus dem Pfad, nicht aus veränderbaren Filtern.
  if (bezirk) delete params.bezirk;
  const filter = leseFilter(params);

  // Nur "vergangene anzeigen" schaltet zurückliegende Termine frei — sonst
  // sieht man die Liste, die einen interessiert: die kommenden.
  const zeigeVergangene = params.vergangene === "1";
  const nurKuenftige = { ende: { gte: new Date() } };

  const [fortbildungen, schlagworte, bereiche, bezirke] = await Promise.all([
    prisma.fortbildung.findMany({
      where: {
        AND: [
          oeffentlicheFortbildungWhere(bezirk?.id),
          filterZuWhere(filter),
          zeigeVergangene ? {} : nurKuenftige,
        ],
      },
      orderBy: { beginn: zeigeVergangene ? "desc" : "asc" },
      take: 200,
      select: { ...fortbildungKachelSelect, maxTn: true },
    }),

    prisma.schlagwort.findMany({
      where: { fortbildungen: { some: { fortbildung: oeffentlicheFortbildungWhere(bezirk?.id) } } },
      orderBy: { name: "asc" },
      select: { name: true },
    }),

    prisma.digCompKompetenz.findMany({
      where: { parentCode: null, aktiv: true },
      orderBy: { sortOrder: "asc" },
      select: { code: true, titel: true },
    }),

    prisma.bezirk.findMany({
      where: { aktiv: true, ...(bezirk ? { id: bezirk.id } : {}) },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const gefiltert = anzahlAktiverFilter(filter) > 0 || zeigeVergangene;
  const aktiveFilter = beschreibeFilter(params, bereiche, bezirke);

  // --- Schnellzugriffe ----------------------------------------------------
  // Die Datumsgrenzen werden hier auf dem Server gebildet: Im Browser
  // gerechnet ergäben sie beim ersten Rendern einen anderen Wert als auf dem
  // Server und React würde die Abweichung melden.
  const heute = new Date();
  const schnellzugriffe: Schnellzugriff[] = [
    {
      id: "bald",
      label: "Nächste 4 Wochen",
      werte: {
        von: berlinIsoDatum(heute),
        bis: berlinIsoDatum(new Date(heute.getTime() + 28 * 24 * 60 * 60 * 1000)),
      },
    },
    { id: "online", label: "Online", werte: { format: "ESESSION" } },
    { id: "gs", label: "Grundschule", werte: { schulart: "GRUNDSCHULE" } },
    { id: "ms", label: "Mittelschule", werte: { schulart: "MITTELSCHULE" } },
    {
      id: "schuljahr",
      label: "Noch dieses Schuljahr",
      werte: { schuljahr: aktuellesSchuljahr(heute) },
    },
  ];

  // --- Auswege für den Leerzustand ---------------------------------------
  // Nur wenn wirklich nichts gefunden wurde: dann eine Zählung je gesetztem
  // Filter, um zu zeigen, welcher einzelne im Weg steht.
  let auswege: Ausweg[] = [];

  if (fortbildungen.length === 0) {
    const zaehle = (suchparameter: SuchParameter, mitVergangenen: boolean) =>
      prisma.fortbildung.count({
        where: {
          AND: [
            oeffentlicheFortbildungWhere(bezirk?.id),
            filterZuWhere(leseFilter(suchparameter)),
            mitVergangenen ? {} : nurKuenftige,
          ],
        },
      });

    // Für jeden gesetzten Filter: was brächte sein Wegfall?
    const wegfall = await Promise.all(
      aktiveFilter.map(async (chip) => {
        const rest = ohneFilter(params, chip.param);
        return {
          schluessel: chip.param,
          vorsatz: "ohne",
          hervorhebung: `${chip.art}: ${chip.wert}`,
          treffer: await zaehle(
            rest,
            chip.param === "vergangene" ? false : zeigeVergangene,
          ),
          href: baueUrl(`${basis}/fortbildungen`, rest, {}),
        };
      }),
    );

    // Und der umgekehrte Weg: den Zeitraum aufmachen. Wer nichts findet, sucht
    // oft nach etwas, das gerade erst gelaufen ist.
    const rueckblick: Ausweg[] = [];
    if (!zeigeVergangene) {
      const treffer = await zaehle(params, true);
      if (treffer > 0) {
        rueckblick.push({
          schluessel: "vergangene",
          vorsatz: "",
          hervorhebung: "auch vergangene Termine anzeigen",
          treffer,
          href: baueUrl(`${basis}/fortbildungen`, params, { vergangene: "1" }),
        });
      }
    }

    auswege = [...wegfall, ...rueckblick]
      .filter((a) => a.treffer > 0)
      .sort((a, b) => b.treffer - a.treffer);
  }

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4 rounded-2xl bg-[#142f48] px-5 py-6 text-[#fbfbf2] sm:px-7">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Alle Fortbildungen</h1>
          <p className="mt-2 text-sm text-white/85">
          {fortbildungen.length === 0
            ? "Kein Treffer"
            : `${fortbildungen.length} ${fortbildungen.length === 1 ? "Angebot" : "Angebote"}`}
          {gefiltert ? " für die gewählte Auswahl" : ""}
          {zeigeVergangene ? ", inklusive vergangener Termine" : ""}
          </p>
        </div>
        <Link href={baueUrl(basis || "/", params, { ansicht: "woche" })}
          className="inline-flex min-h-11 items-center gap-2 rounded-md border border-white/40 px-3 text-sm font-medium hover:bg-white/10">
          <CalendarDays className="size-4" aria-hidden /> Im Kalender ansehen
        </Link>
      </header>

      <Schnellzugriffe
        params={params}
        zugriffe={schnellzugriffe}
        aktiveFilter={aktiveFilter}
      />

      <OeffentlicheFilterLeiste
        festerBezirk={bezirk?.name}
        params={params}
        schlagworte={schlagworte.map((s) => s.name)}
        kompetenzbereiche={bereiche}
        bezirke={bezirke}
      />

      {fortbildungen.length === 0 ? (
        <LeerZustand
          auswege={auswege}
          alleZuruecksetzen={`${basis}/fortbildungen`}
          gefiltert={gefiltert}
        />
      ) : (
        <div className="pt-2">
          <MonatsGruppen basisPfad={basis} fortbildungen={fortbildungen} rueckkehr={baueUrl(`${basis}/fortbildungen`, params, {})} />
        </div>
      )}
    </div>
  );
}
