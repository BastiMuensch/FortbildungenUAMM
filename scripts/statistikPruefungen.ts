import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import {
  berechneTage, dauerklasse, schilfSpalte, titelGleich, ermittleKategorie, erstelleStatistik, jahresZeitraum, leseStatistikJahr, zaehltFuerStatistik,
  type SchlagwortZuordnung, type StatistikNachtragZeile, type StatistikTermin,
} from "../src/lib/statistik";
import { readFileSync } from "node:fs";
import { erstelleStatistikmappe } from "../src/lib/statistikExcel";
import { sammleLehrgaenge, sortiereSuchbegriffe } from "../src/lib/fibs/importer";
import { schlagwortSchluessel } from "../src/lib/schlagwort";
import { bogenFuerOrganisationsform, istStatistikKategorie } from "../src/constants/statistik";

const jetzt = new Date("2027-01-15T12:00:00Z");
const A = "bezirk-a";
const B = "bezirk-b";

function termin(id: string, aenderungen: Partial<StatistikTermin> = {}): StatistikTermin {
  return {
    id, titel: `Termin ${id}`, beginn: new Date("2026-03-10T13:00:00Z"), ende: new Date("2026-03-10T16:00:00Z"),
    status: "VEROEFFENTLICHT", quelle: "MANUELL", organisationsform: "REGIONAL", tnTatsaechlich: 30,
    statistikKategorie: "SCHWERPUNKT", statistikTage: null, inklusion: false, bezirkId: A, ort: "Schule", schlagworte: [],
    ...aenderungen,
  };
}
function nachtrag(id: string, aenderungen: Partial<StatistikNachtragZeile> = {}): StatistikNachtragZeile {
  return {
    id, bezirkId: A, bogen: "SCHILF", kategorie: "NEUE_MEDIEN", tage: 0.5, anzahl: 1, teilnehmer: 10,
    davonWochenende: 0, inklusion: false, mehrereTermine: false, datum: null, thema: null, ort: null, bemerkung: null, ...aenderungen,
  };
}
const zuordnungen: SchlagwortZuordnung[] = [
  { bezirkId: A, bogen: "LFB", kategorie: "FACHDIDAKTIK_GS", normalisiert: schlagwortSchluessel("Fachdidaktik GS UAMM") },
  { bezirkId: A, bogen: "LFB", kategorie: "SCHULPAEDAGOGIK", normalisiert: schlagwortSchluessel("SchulpädagogikUAMM") },
  { bezirkId: B, bogen: "LFB", kategorie: "SONSTIGE", normalisiert: schlagwortSchluessel("Fachdidaktik GS UAMM") },
];
const statistik = (termine: StatistikTermin[], nachtraege: StatistikNachtragZeile[] = []) =>
  erstelleStatistik({ jahr: 2026, termine, nachtraege, zuordnungen, jetzt });

async function pruefe() {
  // --- Dauer ---
  assert.equal(berechneTage(new Date("2026-03-10T13:00:00Z"), new Date("2026-03-10T16:00:00Z")), 0.5);
  assert.equal(berechneTage(new Date("2026-03-10T08:00:00Z"), new Date("2026-03-10T13:00:00Z")), 0.5, "genau fünf Stunden sind ein Halbtag");
  assert.equal(berechneTage(new Date("2026-03-10T08:00:00Z"), new Date("2026-03-10T15:00:00Z")), 1);
  assert.equal(berechneTage(new Date("2026-03-10T08:00:00Z"), new Date("2026-03-11T15:00:00Z")), 2);
  assert.equal(berechneTage(new Date("2026-03-09T08:00:00Z"), new Date("2026-03-15T15:00:00Z")), 7);
  // 23:30 Berliner Zeit bis 00:30 am Folgetag: zwei Kalendertage trotz einer Stunde.
  assert.equal(berechneTage(new Date("2026-03-10T22:30:00Z"), new Date("2026-03-10T23:30:00Z")), 2);
  // Über die Zeitumstellung am 29.03.2026 hinweg bleibt es bei Kalendertagen.
  assert.equal(berechneTage(new Date("2026-03-28T08:00:00Z"), new Date("2026-03-30T14:00:00Z")), 3);
  assert.deepEqual([0.5, 1, 1.5, 2, 5, 5.5, 6, 30].map(dauerklasse), ["HALB", "T1", "T2", "T2", "T5", "MEHR", "MEHR", "MEHR"]);

  // --- Jahr ---
  assert.deepEqual(jahresZeitraum(2026), { start: new Date("2025-12-31T23:00:00Z"), ende: new Date("2026-12-31T23:00:00Z") });
  assert.equal(leseStatistikJahr(undefined, new Date("2026-12-31T23:30:00Z")), 2027, "Silvester 00:30 Berliner Zeit gehört zum neuen Jahr");
  assert.equal(leseStatistikJahr(["2025", "2026"]), 2025);
  assert.throws(() => leseStatistikJahr("26"), /Jahr/);
  assert.throws(() => leseStatistikJahr("1999"), /Jahr/);

  // --- Was zählt ---
  const basis = { ende: new Date("2026-03-10T16:00:00Z") };
  assert.equal(zaehltFuerStatistik({ ...basis, status: "VEROEFFENTLICHT", quelle: "MANUELL" }, jetzt), true);
  assert.equal(zaehltFuerStatistik({ ...basis, status: "ARCHIVIERT", quelle: "MANUELL" }, jetzt), true);
  assert.equal(zaehltFuerStatistik({ ...basis, status: "ENTWURF", quelle: "FIBS_IMPORT" }, jetzt), true);
  assert.equal(zaehltFuerStatistik({ ...basis, status: "ENTWURF", quelle: "MANUELL" }, jetzt), false);
  assert.equal(zaehltFuerStatistik({ ...basis, status: "EINGEREICHT", quelle: "FIBS_IMPORT" }, jetzt), false);
  assert.equal(zaehltFuerStatistik({ ...basis, status: "ABGESAGT", quelle: "FIBS_IMPORT" }, jetzt), false);
  assert.equal(zaehltFuerStatistik({ ende: jetzt, status: "VEROEFFENTLICHT", quelle: "MANUELL" }, jetzt), false, "noch nicht beendet");
  assert.equal(bogenFuerOrganisationsform("ALP"), null);

  // --- Zeile: Auswahl vor Schlagwort, Schlagwort je Bezirk ---
  const mitSchlagwort = termin("s", { statistikKategorie: null, schlagworte: ["UAMM", "fachdidaktik  gs uamm"] });
  assert.deepEqual(ermittleKategorie(mitSchlagwort, "LFB", zuordnungen), { kategorie: "FACHDIDAKTIK_GS", ausSchlagwort: true, mehrdeutig: false });
  assert.deepEqual(ermittleKategorie({ ...mitSchlagwort, bezirkId: B }, "LFB", zuordnungen), { kategorie: "SONSTIGE", ausSchlagwort: true, mehrdeutig: false });
  assert.deepEqual(ermittleKategorie({ ...mitSchlagwort, statistikKategorie: "DIENSTAUFGABEN" }, "LFB", zuordnungen), { kategorie: "DIENSTAUFGABEN", ausSchlagwort: false, mehrdeutig: false });
  assert.deepEqual(ermittleKategorie(mitSchlagwort, "SCHILF", zuordnungen), { kategorie: null, ausSchlagwort: false, mehrdeutig: false }, "LFB-Schlagworte gelten nicht für den SchiLf-Bogen");
  // Fand die FIBS-Volltextsuche einen Lehrgang unter zwei Zeilen-Schlagworten, wird nicht geraten.
  assert.deepEqual(ermittleKategorie({ ...mitSchlagwort, schlagworte: ["Fachdidaktik GS UAMM", "SchulpädagogikUAMM"] }, "LFB", zuordnungen),
    { kategorie: null, ausSchlagwort: false, mehrdeutig: true });
  // Eine Zeile des falschen Bogens (nach geänderter Organisationsform) wird ignoriert.
  assert.equal(ermittleKategorie({ ...mitSchlagwort, schlagworte: [], statistikKategorie: "NEUE_MEDIEN" }, "LFB", zuordnungen).kategorie, null);
  assert.equal(istStatistikKategorie("SCHILF", "FACHDIDAKTIK_GS") && istStatistikKategorie("LFB", "FACHDIDAKTIK_GS"), true);

  // --- Kurseinheiten nach dem Beispielblatt der Regierung ---
  const ke = (eintraege: Array<[number, number]>) => statistik(eintraege.map(([tage, tn], index) => termin(`ke-${index}`, { statistikTage: tage, tnTatsaechlich: tn }))).lfb.gesamt;
  assert.equal(ke([[0.5, 30]]).kurseinheiten, 15);
  assert.equal(ke([[0.5, 30], [0.5, 27]]).kurseinheiten, 28.5);
  assert.equal(ke([[1, 29], [1, 34]]).kurseinheiten, 63);
  assert.equal(ke([[2, 24], [2, 23]]).kurseinheiten, 94);
  assert.equal(ke([[3, 35], [3, 36]]).kurseinheiten, 213);
  assert.equal(ke([[4, 29], [4, 29]]).kurseinheiten, 232);
  assert.equal(ke([[5, 25], [5, 26]]).kurseinheiten, 255);
  const lang = ke([[6, 19], [7, 24]]);
  assert.equal(lang.kurseinheiten, 282, "über fünf Tage zählt die tatsächliche Dauer");
  assert.equal(lang.klassen.MEHR, 2);
  assert.equal(lang.teilnehmer, 43);

  // --- Bögen ---
  const gemischt = statistik([
    termin("halb", { tnTatsaechlich: 20 }),
    termin("tag", { statistikKategorie: null, schlagworte: ["SchulpädagogikUAMM"], beginn: new Date("2026-05-09T07:00:00Z"), ende: new Date("2026-05-09T15:00:00Z"), tnTatsaechlich: 42, inklusion: true }),
    termin("ohne-zeile", { statistikKategorie: null, tnTatsaechlich: 99 }),
    termin("ohne-tn", { tnTatsaechlich: null, inklusion: true }),
    termin("null-tn", { tnTatsaechlich: 0 }),
    termin("abgesagt", { status: "ABGESAGT", tnTatsaechlich: 500 }),
    termin("entwurf", { status: "ENTWURF", tnTatsaechlich: 500 }),
    termin("fibs-entwurf", { status: "ENTWURF", quelle: "FIBS_IMPORT", statistikKategorie: "SONSTIGE", tnTatsaechlich: 8 }),
    termin("zukunft", { ende: new Date("2027-02-01T10:00:00Z"), tnTatsaechlich: 500 }),
    termin("alp", { organisationsform: "ALP", tnTatsaechlich: 500 }),
    termin("schilf-sa", { organisationsform: "SCHILF", statistikKategorie: "SCHULENTWICKLUNG", beginn: new Date("2026-05-09T07:00:00Z"), ende: new Date("2026-05-09T15:00:00Z"), tnTatsaechlich: 25 }),
    termin("schilf-mehr", { organisationsform: "SCHILF", statistikKategorie: "SCHULENTWICKLUNG", statistikTage: 3, tnTatsaechlich: 10 }),
  ], [
    nachtrag("sammel", { kategorie: "FACHDIDAKTIK_GS", anzahl: 56, teilnehmer: 741 }),
    nachtrag("wochenende", { kategorie: "SONSTIGES", tage: 2, anzahl: 4, teilnehmer: 60, davonWochenende: 9 }),
    nachtrag("lfb-inklusion", { bogen: "LFB", kategorie: "SCHWERPUNKT", tage: 0.5, teilnehmer: 14, inklusion: true, datum: new Date("2026-03-27T00:00:00Z"), thema: "Bindung", ort: "Landratsamt" }),
    nachtrag("unbekannt", { bogen: "ALT", teilnehmer: 999 }),
    nachtrag("falsche-zeile", { kategorie: "GIBT_ES_NICHT", teilnehmer: 999 }),
  ]);
  const zeile = (kategorie: string) => gemischt.lfb.zeilen.find((eintrag) => eintrag.kategorie === kategorie)!;
  assert.equal(zeile("SCHWERPUNKT").klassen.HALB, 4, "halb, ohne-tn, null-tn und der Nachtrag");
  assert.equal(zeile("SCHWERPUNKT").teilnehmer, 34);
  assert.equal(zeile("SCHWERPUNKT").kurseinheiten, 17);
  assert.equal(zeile("SCHULPAEDAGOGIK").klassen.T1, 1);
  assert.equal(zeile("SCHULPAEDAGOGIK").kurseinheiten, 42);
  assert.equal(zeile("SONSTIGE").klassen.HALB, 1, "aus FIBS übernommener Entwurf zählt");
  assert.deepEqual(gemischt.lfb.gesamt.klassen, { HALB: 5, T1: 1, T2: 0, T3: 0, T4: 0, T5: 0, MEHR: 0 });
  assert.equal(gemischt.lfb.gesamt.teilnehmer, 84);
  assert.equal(gemischt.lfb.gesamt.kurseinheiten, 63);
  assert.deepEqual(gemischt.uebersicht.veranstaltungen, gemischt.lfb.gesamt.klassen);
  assert.equal(gemischt.uebersicht.teilnehmer.HALB, 42);
  assert.equal(gemischt.uebersicht.teilnehmer.T1, 42);
  assert.equal(gemischt.uebersicht.teilnehmerGesamt, 84);
  assert.deepEqual(gemischt.offen, { ohneKategorie: 1, mehrdeutig: 0, ohneTeilnehmer: 1, dauerPruefen: 0, moeglicheDubletten: 0, ausgelasseneDubletten: 0 });

  const schilf = (kategorie: string) => gemischt.schilf.zeilen.find((eintrag) => eintrag.kategorie === kategorie)!;
  assert.deepEqual({ ...schilf("SCHULENTWICKLUNG"), label: "" }, { kategorie: "SCHULENTWICKLUNG", label: "", halbtaegig: 0, ganztaegig: 1, mehrtaegig: 1, wochenende: 1, teilnehmer: 35, kurseinheiten: 55 });
  assert.equal(schilf("FACHDIDAKTIK_GS").halbtaegig, 56);
  assert.equal(schilf("FACHDIDAKTIK_GS").kurseinheiten, 370.5, "wie im Bogen 2025: 741 Teilnehmende an Halbtagen");
  assert.equal(schilf("SONSTIGES").wochenende, 4, "nie mehr am Wochenende als Veranstaltungen");
  assert.equal(schilf("NEUE_MEDIEN").teilnehmer, 0, "Nachtrag mit unbekanntem Bogen zählt nicht");
  assert.equal(gemischt.schilf.gesamt.teilnehmer, 35 + 741 + 60);
  assert.equal(gemischt.schilf.gesamt.kurseinheiten, 55 + 370.5 + 120);

  assert.deepEqual(gemischt.inklusion.zeilen.map((eintrag) => eintrag.id), ["ohne-tn", "lfb-inklusion", "tag"], "nach Datum sortiert");
  assert.equal(gemischt.inklusion.teilnehmer, 56);

  // --- Reihen aus mehreren Nachmittagen ---
  assert.equal(schilfSpalte(0.5, false), "halbtaegig");
  assert.equal(schilfSpalte(1, false), "ganztaegig");
  assert.equal(schilfSpalte(1, true), "mehrtaegig", "zwei Nachmittage sind mehrtägig, nicht ganztägig");
  assert.equal(schilfSpalte(2, false), "mehrtaegig");
  const reihe = { organisationsform: "SCHILF", statistikKategorie: "SCHULENTWICKLUNG", beginn: new Date("2026-03-02T13:00:00Z"), ende: new Date("2026-04-13T16:00:00Z"), tnTatsaechlich: 20 };
  const geschaetzt = statistik([termin("reihe", reihe)]);
  assert.equal(geschaetzt.offen.dauerPruefen, 1, "sechs Wochen zwischen erstem und letztem Nachmittag fallen auf");
  const korrigiert = statistik([termin("reihe", { ...reihe, statistikTage: 1.5 })]);
  const reiheZeile = korrigiert.schilf.zeilen.find((eintrag) => eintrag.kategorie === "SCHULENTWICKLUNG")!;
  assert.equal(korrigiert.offen.dauerPruefen, 0);
  assert.equal(reiheZeile.mehrtaegig, 1);
  assert.equal(reiheZeile.kurseinheiten, 30, "drei Nachmittage × 20 Teilnehmende");
  const zweiNachmittage = statistik([], [nachtrag("zwei", { tage: 1, mehrereTermine: true, teilnehmer: 12 })]);
  assert.equal(zweiNachmittage.schilf.zeilen.find((eintrag) => eintrag.kategorie === "NEUE_MEDIEN")!.mehrtaegig, 1);

  // --- Dubletten zwischen Handeintrag und FIBS-Entwurf ---
  const doppelt = statistik([
    termin("hand", { titel: "Lesen macht stark – Leseförderung in der Grundschule" }),
    termin("fibs", { titel: "Lesen macht stark: Leseförderung in der Grundschule", status: "ENTWURF", quelle: "FIBS_IMPORT", beginn: new Date("2026-03-10T13:30:00Z") }),
    termin("andere", { titel: "Ganz anderes Thema" }),
  ]);
  assert.equal(doppelt.offen.ausgelasseneDubletten, 1);
  assert.equal(doppelt.offen.moeglicheDubletten, 0);
  assert.equal(doppelt.lfb.gesamt.klassen.HALB, 2, "der FIBS-Entwurf zählt nicht doppelt");
  const zweiHand = statistik([termin("h1", { titel: "Gleicher Titel" }), termin("h2", { titel: "Gleicher Titel" })]);
  assert.equal(zweiHand.offen.moeglicheDubletten, 2, "zwei Handeinträge werden nur markiert");
  assert.equal(zweiHand.lfb.gesamt.klassen.HALB, 2);
  assert.equal(titelGleich("Kurz", "Kurz und mehr"), false, "kurze Titel stecken zu leicht in anderen");

  // --- FIBS-Abgleich: Fundbegriffe ---
  assert.deepEqual(
    sortiereSuchbegriffe(["Fachdidaktik GS UAMM", "Medienteam-UAMM", "SchwerpunktthemenUAMM", "UAMM"],
      new Set([schlagwortSchluessel("SchwerpunktthemenUAMM"), schlagwortSchluessel("Fachdidaktik GS UAMM")])),
    ["Fachdidaktik GS UAMM", "SchwerpunktthemenUAMM", "Medienteam-UAMM", "UAMM"],
    "Statistik-Schlagworte werden vor Pflicht-Schlagworten wie Medienteam-UAMM gesucht");
  const fixture = readFileSync("src/lib/fibs/fixtures/suchergebnis.html", "utf8");
  const gesammelt = await sammleLehrgaenge(["Medienteam-UAMM", "SchwerpunktthemenUAMM"], 300, async () => fixture, false);
  assert.equal(gesammelt.abgeschnitten, false);
  assert.ok(gesammelt.treffer.length > 1);
  for (const { begriffe } of gesammelt.treffer) {
    assert.deepEqual(begriffe, ["Medienteam-UAMM", "SchwerpunktthemenUAMM"], "jeder Lehrgang behält alle Fundbegriffe, nicht nur den ersten");
  }
  const gekappt = await sammleLehrgaenge(["A", "B"], 1, async () => fixture, false);
  assert.equal(gekappt.treffer.length, 1);
  assert.equal(gekappt.abgeschnitten, true, "eine gekappte Trefferliste wird gemeldet");
  assert.deepEqual(gekappt.treffer[0]!.begriffe, ["A", "B"]);

  // Leere Statistik bleibt eine vollständige, mit Nullen gefüllte Struktur.
  const leer = statistik([]);
  assert.equal(leer.lfb.zeilen.length, 6);
  assert.equal(leer.schilf.zeilen.length, 9);
  assert.equal(leer.lfb.gesamt.kurseinheiten, 0);

  // --- Excel-Rundlauf ---
  const mappe = erstelleStatistikmappe(gemischt, "=Schulamt A", (id) => (id === A ? "Schulamt A" : ""));
  const geladen = new ExcelJS.Workbook();
  await geladen.xlsx.load(await mappe.xlsx.writeBuffer());
  assert.deepEqual(geladen.worksheets.map((blatt) => blatt.name), ["SSA_gesamt", "LFB_gesamt", "SchiLF", "Inklusion", "Einzelnachweise", "Hinweise"]);
  const ssa = geladen.getWorksheet("SSA_gesamt")!;
  assert.equal(ssa.getCell("A2").value, "Lehrerfortbildung 2026");
  assert.equal(ssa.getCell("A4").value, "Schulamt: =Schulamt A");
  assert.equal(ssa.getCell("A7").value, "Schwerpunktthemen");
  assert.equal(ssa.getCell("B7").value, 4);
  assert.equal(ssa.getCell("C7").value, null, "leere Zelle statt 0");
  assert.equal(ssa.getCell("I7").value, 34);
  assert.equal(ssa.getCell("J7").value, 17);
  assert.equal(ssa.getCell("A13").value, "Gesamt");
  assert.equal(ssa.getCell("D13").value, 0, "Summenzeile zeigt die 0");
  assert.equal(ssa.getCell("J13").value, 63);
  assert.equal(geladen.getWorksheet("LFB_gesamt")!.getCell("A4").value, "'=Schulamt A");
  assert.equal(geladen.getWorksheet("LFB_gesamt")!.getCell("I6").value, 84);
  assert.equal(geladen.getWorksheet("SchiLF")!.getCell("G8").value, 370.5);
  assert.equal(geladen.getWorksheet("Inklusion")!.getCell("E9").value, 56);
  assert.equal(geladen.getWorksheet("Einzelnachweise")!.rowCount, gemischt.posten.length + 1);

  console.log("Schulamtsstatistik: Dauer, Jahresgrenzen, Zählregeln, Schlagwort-Zuordnung, Kurseinheiten laut Regierungsbeispiel, Reihen, Dubletten, FIBS-Fundbegriffe, Bögen, Nachträge und Excel-Rundlauf bestanden.");
}

pruefe().catch((fehler) => { console.error(fehler); process.exitCode = 1; });
