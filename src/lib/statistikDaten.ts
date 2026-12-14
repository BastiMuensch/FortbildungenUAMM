import "server-only";

import { bezirkScope, fortbildungScope, type SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { erstelleStatistik, jahresZeitraum, type StatistikTermin } from "@/lib/statistik";

/**
 * Lädt alles, was die Schulamtsstatistik eines Kalenderjahres braucht.
 *
 * Der Bereich folgt denselben Regeln wie überall: BdB und Schulamt sehen nur
 * ihre Bezirke, die RvS alle. Ein übermittelter Bezirk grenzt nur ein — er
 * kann den erlaubten Bereich nie erweitern.
 */
export async function ladeStatistik(user: SessionUser, jahr: number, bezirkId?: string) {
  const { start, ende } = jahresZeitraum(jahr);
  const bezirke = await prisma.bezirk.findMany({
    where: { AND: [bezirkScope(user), ...(bezirkId ? [{ id: bezirkId }] : [])] },
    select: { id: true, name: true, aktiv: true },
    orderBy: { name: "asc" },
  });
  const bezirkIds = bezirke.map((bezirk) => bezirk.id);

  const [fortbildungen, nachtraege, zuordnungen] = await Promise.all([
    prisma.fortbildung.findMany({
      where: { AND: [
        fortbildungScope(user),
        { bezirkId: { in: bezirkIds } },
        { beginn: { gte: start, lt: ende } },
        { organisationsform: { in: ["REGIONAL", "SCHILF"] } },
        { status: { not: "ABGESAGT" } },
      ] },
      select: {
        id: true, titel: true, beginn: true, ende: true, status: true, quelle: true,
        organisationsform: true, tnTatsaechlich: true, statistikKategorie: true,
        statistikTage: true, inklusion: true, bezirkId: true,
        veranstaltungsort: { select: { name: true, ort: true } },
        schlagworte: { select: { schlagwort: { select: { name: true } } } },
      },
      orderBy: [{ beginn: "asc" }, { titel: "asc" }, { id: "asc" }],
    }),
    prisma.statistikNachtrag.findMany({
      where: { jahr, bezirkId: { in: bezirkIds } },
      orderBy: [{ bogen: "asc" }, { datum: "asc" }, { createdAt: "asc" }],
    }),
    prisma.statistikSchlagwort.findMany({
      where: { bezirkId: { in: bezirkIds } },
      orderBy: [{ bogen: "asc" }, { schlagwort: "asc" }],
    }),
  ]);

  const termine: StatistikTermin[] = fortbildungen.map(({ veranstaltungsort, schlagworte, ...rest }) => ({
    ...rest,
    ort: [veranstaltungsort.name, veranstaltungsort.ort].filter(Boolean).join(", "),
    schlagworte: schlagworte.map(({ schlagwort }) => schlagwort.name),
  }));

  return {
    bezirke,
    nachtraege,
    zuordnungen,
    statistik: erstelleStatistik({ jahr, termine, nachtraege, zuordnungen }),
  };
}
