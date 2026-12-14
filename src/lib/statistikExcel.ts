import ExcelJS from "exceljs";

import { formatDatum, formatDatumZeit } from "@/lib/datetime";
import { STATISTIK_HINWEISE, type Schulamtsstatistik } from "@/lib/statistik";
import { DAUERKLASSEN, STATISTIK_BOEGEN, statistikKategorieLabel } from "@/constants/statistik";

const GRAU = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD9D9D9" } } as const;
const LINIE = { style: "thin", color: { argb: "FF000000" } } as const;
const RAHMEN = { top: LINIE, left: LINIE, bottom: LINIE, right: LINIE };

/** Wie auf dem Papierbogen: leere Zelle statt 0, außer in Summenzeilen. */
function oderLeer(wert: number): number | null {
  return wert === 0 ? null : wert;
}

function sichereZelle(wert: string): string {
  return /^[=+\-@\t\r]/.test(wert) ? `'${wert}` : wert;
}

/**
 * Excel-Mappe im Aufbau der Bögen der Regierung von Schwaben: je ein Blatt für
 * den Bogen der Schulämter, die allgemeine Übersicht, die SchiLf und die
 * Inklusionsliste, dazu die Einzelnachweise. Dieselbe Datenbasis wie die Seite.
 */
export function erstelleStatistikmappe(statistik: Schulamtsstatistik, schulamtName: string, bezirkName: (id: string) => string) {
  const mappe = new ExcelJS.Workbook();
  mappe.creator = `Fortbildungsportal · ${schulamtName}`;
  mappe.created = statistik.jetzt;

  function blatt(name: string, breiten: number[]) {
    const neu = mappe.addWorksheet(name, { pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    neu.columns = breiten.map((width) => ({ width }));
    return neu;
  }
  /** Titelblock; `grau` markiert die Zeilen, die auf dem Papierbogen hinterlegt sind. */
  function kopf(ziel: ExcelJS.Worksheet, zeilen: Array<{ text: string; grau?: boolean }>, spalten: number) {
    for (const { text, grau } of zeilen) {
      const zeile = ziel.addRow([sichereZelle(text)]);
      zeile.font = { bold: true, size: 12 };
      if (grau) for (let spalte = 1; spalte <= spalten; spalte++) zeile.getCell(spalte).fill = GRAU;
    }
    ziel.addRow([]);
  }
  function tabelle(ziel: ExcelJS.Worksheet, ueberschriften: string[], zeilen: Array<Array<string | number | null>>, summenzeile = true) {
    const kopfzeile = ziel.addRow(ueberschriften);
    kopfzeile.height = 32;
    kopfzeile.eachCell({ includeEmpty: true }, (zelle) => { zelle.fill = GRAU; zelle.font = { bold: true }; zelle.border = RAHMEN; zelle.alignment = { horizontal: "center", vertical: "middle", wrapText: true }; });
    zeilen.forEach((werte, index) => {
      const zeile = ziel.addRow(werte);
      const istSumme = summenzeile && index === zeilen.length - 1;
      for (let spalte = 1; spalte <= ueberschriften.length; spalte++) {
        const zelle = zeile.getCell(spalte);
        zelle.border = RAHMEN;
        zelle.alignment = { vertical: "middle", wrapText: spalte === 1, horizontal: typeof zelle.value === "number" ? "right" : "left" };
        if (typeof zelle.value === "number" && !Number.isInteger(zelle.value)) zelle.numFmt = "#,##0.0";
        if (istSumme) { zelle.fill = GRAU; zelle.font = { bold: true }; }
      }
    });
  }
  const dauerSpalten = DAUERKLASSEN.map((klasse) => klasse.label);

  // --- Bogen der Staatlichen Schulämter ---
  const lfb = blatt("SSA_gesamt", [34, 10, 10, 10, 10, 10, 10, 10, 13, 13]);
  kopf(lfb, [{ text: "Regierung von Schwaben" }, { text: `Lehrerfortbildung ${statistik.jahr}`, grau: true }, { text: "Fortbildungsveranstaltungen der Staatlichen Schulämter", grau: true }, { text: `Schulamt: ${schulamtName}` }], 10);
  tabelle(lfb, ["", ...dauerSpalten, "Teiln. gesamt", "Kurseinheiten"], [
    ...statistik.lfb.zeilen.map((zeile) => [zeile.label, ...DAUERKLASSEN.map((klasse) => oderLeer(zeile.klassen[klasse.value])), oderLeer(zeile.teilnehmer), oderLeer(zeile.kurseinheiten)]),
    ["Gesamt", ...DAUERKLASSEN.map((klasse) => statistik.lfb.gesamt.klassen[klasse.value]), statistik.lfb.gesamt.teilnehmer, statistik.lfb.gesamt.kurseinheiten],
  ]);

  // --- Allgemeine Übersicht ---
  const uebersicht = blatt("LFB_gesamt", [38, 10, 10, 10, 10, 10, 10, 10, 13, 13]);
  kopf(uebersicht, [{ text: `Lehrerfortbildung ${statistik.jahr}`, grau: true }, { text: "Allgemeine Übersicht", grau: true }], 10);
  tabelle(uebersicht, [sichereZelle(schulamtName), ...dauerSpalten, "Teiln. ges.", "Kurseinheiten"], [
    ["Lokale Fortbildung / Zahl der Veranstaltungen", ...DAUERKLASSEN.map((klasse) => oderLeer(statistik.uebersicht.veranstaltungen[klasse.value])), null, null],
    ["Lokale Fortbildung / Zahl der Teilnehmer", ...DAUERKLASSEN.map((klasse) => oderLeer(statistik.uebersicht.teilnehmer[klasse.value])), statistik.uebersicht.teilnehmerGesamt, statistik.uebersicht.kurseinheiten],
  ], false);

  // --- Schulinterne Lehrerfortbildung ---
  const schilf = blatt("SchiLF", [44, 16, 16, 18, 16, 16, 16]);
  kopf(schilf, [{ text: "Regierung von Schwaben" }, { text: `Lehrerfortbildung ${statistik.jahr}`, grau: true }, { text: "Schulinterne Lehrerfortbildung", grau: true }, { text: `Schulamt: ${schulamtName}` }], 7);
  const schilfZeile = (zeile: Schulamtsstatistik["schilf"]["gesamt"], summe: boolean) => {
    const wert = summe ? (zahl: number) => zahl : oderLeer;
    return [zeile.label, wert(zeile.halbtaegig), wert(zeile.ganztaegig), wert(zeile.mehrtaegig), wert(zeile.wochenende), wert(zeile.teilnehmer), wert(zeile.kurseinheiten)];
  };
  tabelle(schilf, ["", "halbtägig (z. B. an einem Nachmittag)", "ganztägig (z. B. Samstag, Buß- und Bettag)", "mehrtägig (z. B. an mehreren Nachmittagen zu einer Thematik)", "davon am Wochenende", "Teilnehmer insgesamt", "Kurseinheiten"], [
    ...statistik.schilf.zeilen.map((zeile) => schilfZeile(zeile, false)),
    schilfZeile(statistik.schilf.gesamt, true),
  ]);

  // --- Inklusion ---
  const inklusion = blatt("Inklusion", [9, 13, 60, 36, 16]);
  kopf(inklusion, [{ text: `Regierung von Schwaben ${statistik.jahr}` }, { text: `Schulamt: ${schulamtName}` }, { text: "Veranstaltungsdaten lokale Fortbildungen zum Thema „Inklusion“" }], 5);
  tabelle(inklusion, ["Lfd. Nr.", "Datum", "Thema", "Ort", "Teilnehmerzahl"], [
    ...statistik.inklusion.zeilen.map((zeile, index) => [index + 1, zeile.datum ? formatDatum(zeile.datum) : "", sichereZelle(zeile.thema), sichereZelle(zeile.ort), zeile.teilnehmer]),
    ["", "", "", "Teilnehmer gesamt:", statistik.inklusion.teilnehmer],
  ]);
  inklusion.eachRow((zeile) => { zeile.getCell(3).alignment = { ...zeile.getCell(3).alignment, wrapText: true }; });

  // --- Einzelnachweise ---
  const nachweis = mappe.addWorksheet("Einzelnachweise", { views: [{ state: "frozen", ySplit: 1 }] });
  nachweis.columns = [
    { header: "Herkunft", key: "herkunft", width: 12 }, { header: "Schulamt", key: "schulamt", width: 28 },
    { header: "Bogen", key: "bogen", width: 20 }, { header: "Zeile", key: "zeile", width: 34 },
    { header: "Datum", key: "datum", width: 13 }, { header: "Thema", key: "thema", width: 55 }, { header: "Ort", key: "ort", width: 34 },
    { header: "Anzahl", key: "anzahl", width: 9 }, { header: "Tage je Veranstaltung", key: "tage", width: 12 },
    { header: "Teilnehmende", key: "teilnehmer", width: 14 }, { header: "Kurseinheiten", key: "kurseinheiten", width: 14 },
    { header: "Inklusion", key: "inklusion", width: 11 }, { header: "Hinweis", key: "hinweis", width: 34 },
  ];
  for (const eintrag of statistik.posten) {
    nachweis.addRow({
      herkunft: eintrag.herkunft === "PORTAL" ? "Portal" : "Nachtrag", schulamt: sichereZelle(bezirkName(eintrag.bezirkId)),
      bogen: STATISTIK_BOEGEN.find((bogen) => bogen.value === eintrag.bogen)!.kurz,
      zeile: eintrag.kategorie ? statistikKategorieLabel(eintrag.bogen, eintrag.kategorie) : "",
      datum: eintrag.datum ? formatDatum(eintrag.datum) : "", thema: sichereZelle(eintrag.thema), ort: sichereZelle(eintrag.ort),
      anzahl: eintrag.anzahl, tage: eintrag.tage, teilnehmer: eintrag.teilnehmer, kurseinheiten: eintrag.kurseinheiten,
      inklusion: eintrag.inklusion ? "ja" : "",
      hinweis: [
        eintrag.alsDubletteAusgelassen ? "FIBS-Entwurf doppelt zu gepflegtem Eintrag, zählt nicht" : "",
        eintrag.moeglicheDublette ? "vermutlich doppelt erfasst" : "",
        eintrag.dauerPruefen ? "Dauer geschätzt, bitte prüfen" : "",
        eintrag.kategorie === null ? "ohne Zeile, nicht in den Bögen" : "", eintrag.teilnehmer === null ? "Teilnehmerzahl offen" : "",
      ].filter(Boolean).join("; "),
    });
  }
  nachweis.getRow(1).font = { bold: true };
  nachweis.getRow(1).fill = GRAU;
  nachweis.autoFilter = { from: "A1", to: { row: 1, column: nachweis.columnCount } };

  // --- Berechnungsgrundlage ---
  const hinweise = mappe.addWorksheet("Hinweise");
  hinweise.columns = [{ width: 130 }];
  hinweise.addRow([`Stand: ${formatDatumZeit(statistik.jetzt)} Uhr (Europe/Berlin)`]).font = { bold: true };
  if (statistik.offen.ohneKategorie) hinweise.addRow([`Achtung: ${statistik.offen.ohneKategorie} Veranstaltung(en) ohne Zeile fehlen in den Bögen.`]);
  if (statistik.offen.dauerPruefen) hinweise.addRow([`Achtung: Bei ${statistik.offen.dauerPruefen} Veranstaltung(en) ist die Dauer aus Beginn und Ende geschätzt (über fünf Tage).`]);
  if (statistik.offen.moeglicheDubletten) hinweise.addRow([`Achtung: ${statistik.offen.moeglicheDubletten} Veranstaltung(en) sind vermutlich doppelt erfasst.`]);
  if (statistik.offen.ausgelasseneDubletten) hinweise.addRow([`${statistik.offen.ausgelasseneDubletten} FIBS-Entwurf/Entwürfe zählen nicht, weil dieselbe Veranstaltung von Hand gepflegt ist.`]);
  if (statistik.offen.ohneTeilnehmer) hinweise.addRow([`Achtung: ${statistik.offen.ohneTeilnehmer} Veranstaltung(en) ohne Teilnehmerzahl zählen mit 0 Teilnehmenden.`]);
  hinweise.addRow([]);
  for (const hinweis of STATISTIK_HINWEISE) hinweise.addRow([hinweis]).alignment = { wrapText: true, vertical: "top" };

  return mappe;
}
