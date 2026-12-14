import "server-only";

import type { Fortbildung, Veranstaltungsort } from "@prisma/client";
import { formatLabel, niveaustufeLabel, organisationsformKurz, schulartLabel } from "@/constants/fortbildung";
import { leseBeschreibungsAbsaetze } from "@/lib/beschreibungPdf";
import { toDatetimeLocalValue } from "@/lib/datetime";

type VorlageFortbildung = Pick<Fortbildung,
  "status" | "inFibs" | "organisationsform" | "format" | "titel" | "kurztitel" |
  "beschreibungHtml" | "beginn" | "ende" | "maxTn" | "id" | "slug" | "fibsLehrgangsnummer" |
  "schularten" | "fach" | "niveaustufe"
> & {
  veranstaltungsort: Pick<Veranstaltungsort, "name" | "ort" | "strasse">;
  schlagworte: { schlagwort: { name: string } }[];
  kompetenzen: { kompetenzCode: string }[];
};

function ausschreibungsUrl(slug: string) {
  try {
    const basis = new URL(process.env.APP_BASE_URL ?? "");
    if (!["https:", "http:"].includes(basis.protocol) || basis.username || basis.password) return "";
    const pfad = basis.pathname.replace(/\/+$/, "");
    return new URL(`${pfad}/fortbildungen/${encodeURIComponent(slug)}`, basis.origin).href;
  } catch {
    return "";
  }
}

export function erstelleFibsVorlage(fortbildung: VorlageFortbildung, jetzt = new Date()) {
  if (fortbildung.status !== "VEROEFFENTLICHT" || fortbildung.inFibs || fortbildung.ende < jetzt ||
      !["REGIONAL", "ALP"].includes(fortbildung.organisationsform)) return null;

  const { name, ort, strasse } = fortbildung.veranstaltungsort;
  const beschreibung = leseBeschreibungsAbsaetze(fortbildung.beschreibungHtml)
    .map(({ teile, listenzeichen }) => `${listenzeichen ? `${listenzeichen} ` : ""}${teile.map((teil) => teil.text).join("")}`)
    .join("\n\n");

  return JSON.stringify({
    typ: "Fortbildungsdaten für FIBS",
    version: 1,
    titel: fortbildung.titel,
    kurztitel: fortbildung.kurztitel ?? "",
    beschreibung,
    lehrgangsnummer: fortbildung.fibsLehrgangsnummer ?? "",
    fremdId: fortbildung.id,
    url: ausschreibungsUrl(fortbildung.slug),
    beginn: toDatetimeLocalValue(fortbildung.beginn),
    ende: toDatetimeLocalValue(fortbildung.ende),
    maxTn: fortbildung.maxTn,
    veranstaltungsort: [name, strasse, ort].filter(Boolean).join(", "),
    ortsname: name,
    format: formatLabel(fortbildung.format),
    organisationsform: organisationsformKurz(fortbildung.organisationsform),
    schularten: fortbildung.schularten.map(schulartLabel),
    fach: fortbildung.fach ?? "",
    schlagworte: fortbildung.schlagworte.map(({ schlagwort }) => schlagwort.name),
    niveaustufe: fortbildung.niveaustufe ? niveaustufeLabel(fortbildung.niveaustufe) : "",
    kompetenzCodes: fortbildung.kompetenzen.map(({ kompetenzCode }) => kompetenzCode),
  }, null, 2);
}
