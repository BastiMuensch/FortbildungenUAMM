import { NextResponse, type NextRequest } from "next/server";

import { auditLog } from "@/lib/audit";
import { VERWALTUNG, getSessionUser } from "@/lib/auth";
import { ladeBezirksUeberschrift } from "@/lib/bezirke";
import { leseStatistikJahr } from "@/lib/statistik";
import { ladeStatistik } from "@/lib/statistikDaten";
import { erstelleStatistikmappe } from "@/lib/statistikExcel";

export const dynamic = "force-dynamic";

/** Excel-Bögen der Schulamtsstatistik; Rolle und Bezirk werden hier selbst geprüft. */
export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Nicht angemeldet." }, { status: 401 });
  if (!VERWALTUNG.includes(user.role)) return NextResponse.json({ error: "Keine Berechtigung." }, { status: 403 });

  let jahr;
  try {
    jahr = leseStatistikJahr(request.nextUrl.searchParams.get("jahr") ?? undefined);
  } catch (fehler) {
    return NextResponse.json({ error: (fehler as Error).message }, { status: 400 });
  }
  const bezirkId = request.nextUrl.searchParams.get("bezirk")?.trim() || undefined;

  const { statistik, bezirke } = await ladeStatistik(user, jahr, bezirkId);
  // Ein einzelnes Schulamt steht mit seinem Namen im Bogen, sonst der Bereich.
  const schulamtName = bezirke.length === 1 ? bezirke[0].name : await ladeBezirksUeberschrift(user, bezirkId);
  const namen = new Map(bezirke.map((bezirk) => [bezirk.id, bezirk.name]));
  const mappe = erstelleStatistikmappe(statistik, schulamtName, (id) => namen.get(id) ?? "");
  const puffer = await mappe.xlsx.writeBuffer();

  await auditLog({ userId: user.id, aktion: "UPDATE", entitaet: "Export", details: { art: "Schulamtsstatistik", jahr, anzahl: statistik.posten.length } });
  return new NextResponse(puffer as ArrayBuffer, { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename="schulamtsstatistik-${jahr}.xlsx"`,
    "Cache-Control": "no-store",
  } });
}
