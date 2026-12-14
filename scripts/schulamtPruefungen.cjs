/* eslint-disable @typescript-eslint/no-require-imports -- Isolierter Next-Kontext für die Schulamtsrolle mit echter Testdatenbank. */
const assert = require("node:assert/strict");
const Module = require("node:module");
if (!process.env.DATABASE_URL?.startsWith("postgresql://bezirketest@127.0.0.1:54329/fortbildungen_test")) {
  throw new Error("Nur die isolierte Testdatenbank ist zulässig.");
}
process.env.JWT_SECRET ||= "schulamt-test-geheimnis-mit-mindestens-zweiunddreissig-zeichen";
process.env.APP_BASE_URL ||= "http://localhost:3000";
const cookies = new Map();
const original = Module._load;
Module._load = function (name, ...args) {
  if (name === "server-only") return {};
  if (name === "next/headers") return {
    cookies: async () => ({ get: (k) => cookies.has(k) ? { value: cookies.get(k) } : undefined, set: (k, v) => cookies.set(k, v), delete: (k) => cookies.delete(k) }),
    headers: async () => new Headers(),
  };
  if (name === "next/cache") return { revalidatePath() {} };
  return original.call(this, name, ...args);
};
require("tsx/cjs");
const { prisma } = require("../src/lib/prisma");
const { getSessionUser, setSessionCookie, signToken, requireRole } = require("../src/lib/auth");
const { fortbildungBezirksScope, bezirkScope, referentScope } = require("../src/lib/berechtigungsScope");
const { istPrivilegierteRolle } = require("../src/lib/mfa");
const { darfFreigeben } = require("../src/constants/fortbildung");
const { ladeBdbsMitEinladung } = require("../src/lib/bdbVerwaltung");
const { speichereBdb, erzeugeBdbZugangslink } = require("../src/actions/bezirke");
const { richteZugangEin, neuerZugangslink, zugangEntziehen } = require("../src/actions/zugang");
const { speichereReferent } = require("../src/actions/stammdaten");
const { speichereStatistikAngaben, speichereStatistikNachtrag, loescheStatistikNachtrag, speichereStatistikSchlagworte } = require("../src/actions/statistik");
const { ladeStatistik } = require("../src/lib/statistikDaten");

const prefix = `schulamt-test-${Date.now()}`;
const userIds = [];
const bezirkIds = [];
const referentIds = [];
const fortbildungIds = [];
let ortId;
const anmelden = async (konto, mfa = true) => setSessionCookie(await signToken(konto.id, konto.sessionVersion, mfa));
const formular = (werte) => {
  const daten = new FormData();
  for (const [name, wert] of Object.entries(werte)) for (const einzeln of [].concat(wert)) daten.append(name, einzeln);
  return daten;
};

(async () => {
  try {
    for (const name of ["A", "B"]) bezirkIds.push((await prisma.bezirk.create({ data: { name: `${prefix}-${name}` } })).id);
    const [A, B] = bezirkIds;
    const konto = async (name, role, bezirke) => {
      const neu = await prisma.user.create({ data: {
        email: `${prefix}-${name}@test.invalid`, name, role, passwordHash: "x",
        mfaAktiviertAm: role === "REFERENT" ? null : new Date("2026-09-01T12:00:00Z"),
        bezirke: { connect: bezirke.map((id) => ({ id })) },
      } });
      userIds.push(neu.id);
      return neu;
    };
    const rvs = await konto("regierung", "RVS", []);
    const bdb = await konto("bdb", "ADMIN", [A]);

    // --- Die RvS lädt ein Schulamtskonto ein ---
    await anmelden(rvs);
    const einladung = formular({ email: `${prefix}-schulamt@test.invalid`, name: "Schulamt A", aktiv: "on", rolle: "SCHULAMT", bezirkIds: [A] });
    assert.equal((await speichereBdb(null, {}, einladung)).erfolg, true);
    let schulamt = await prisma.user.findUniqueOrThrow({ where: { email: `${prefix}-schulamt@test.invalid` } });
    userIds.push(schulamt.id);
    assert.equal(schulamt.role, "SCHULAMT");
    assert.equal(await prisma.zugangstoken.count({ where: { userId: schulamt.id, zweck: "EINLADUNG" } }), 1);
    assert.ok((await speichereBdb(null, {}, formular({ email: `${prefix}-x@test.invalid`, name: "Falsche Rolle", aktiv: "on", rolle: "RVS", bezirkIds: [A] }))).fehler?._,
      "Über die Einladung entsteht kein Regierungskonto");
    assert.equal(await prisma.user.count({ where: { email: `${prefix}-x@test.invalid` } }), 0);
    // Die RvS kann zwischen BdB und Schulamt wechseln; der Wechsel beendet Sitzungen.
    const versionVorher = schulamt.sessionVersion;
    assert.equal((await speichereBdb(schulamt.id, {}, formular({ email: schulamt.email, name: "Schulamt A", aktiv: "on", rolle: "ADMIN", bezirkIds: [A] }))).erfolg, true);
    schulamt = await prisma.user.findUniqueOrThrow({ where: { id: schulamt.id } });
    assert.equal(schulamt.role, "ADMIN");
    assert.ok(schulamt.sessionVersion > versionVorher);
    // Ohne Rollenfeld bleibt die bisherige Rolle; RVS ist nie wählbar.
    assert.equal((await speichereBdb(schulamt.id, {}, formular({ email: schulamt.email, name: "Schulamt A", aktiv: "on", rolle: "SCHULAMT", bezirkIds: [A] }))).erfolg, true);
    assert.equal((await speichereBdb(schulamt.id, {}, formular({ email: schulamt.email, name: "Schulamt A", aktiv: "on", bezirkIds: [A] }))).erfolg, true);
    assert.ok((await speichereBdb(schulamt.id, {}, formular({ email: schulamt.email, name: "Schulamt A", aktiv: "on", rolle: "RVS", bezirkIds: [A] }))).fehler?._);
    schulamt = await prisma.user.findUniqueOrThrow({ where: { id: schulamt.id } });
    assert.equal(schulamt.role, "SCHULAMT");
    assert.equal((await erzeugeBdbZugangslink(schulamt.id)).erfolg, true);
    assert.equal((await ladeBdbsMitEinladung()).find((eintrag) => eintrag.id === schulamt.id)?.role, "SCHULAMT");
    await prisma.user.update({ where: { id: schulamt.id }, data: { passwordHash: "x", mfaAktiviertAm: new Date("2026-09-01T12:00:00Z") } });
    schulamt = await prisma.user.findUniqueOrThrow({ where: { id: schulamt.id } });

    // --- Sitzung, MFA und Bereich ---
    assert.equal(istPrivilegierteRolle("SCHULAMT"), true);
    assert.equal(darfFreigeben("SCHULAMT"), true);
    await anmelden(schulamt, false);
    assert.equal(await getSessionUser(), null, "Schulamtskonten brauchen MFA");
    await anmelden(schulamt);
    const sitzung = await requireRole("SCHULAMT");
    assert.deepEqual(sitzung.bezirkIds, [A]);
    assert.deepEqual(fortbildungBezirksScope(sitzung), { bezirkId: { in: [A] } });
    assert.deepEqual(bezirkScope(sitzung), { id: { in: [A] } });
    assert.deepEqual(referentScope(sitzung), { bezirke: { some: { id: { in: [A] } } } });
    await assert.rejects(requireRole("RVS"));
    await assert.rejects(requireRole("ADMIN"), "Schulamt ist kein BdB");

    // --- Eigene Referenten anlegen und deren Zugang selbst verwalten ---
    const neuerReferent = (nachname, bezirke, extra = {}) => prisma.referent.create({ data: {
      vorname: "Test", nachname: `${prefix}-${nachname}`, email: `${prefix}-${nachname}@test.invalid`,
      bezirke: { connect: bezirke.map((id) => ({ id })) }, ...extra,
    } }).then((referent) => { referentIds.push(referent.id); return referent; });
    assert.equal((await speichereReferent(null, {}, formular({ vorname: "Eigene", nachname: `${prefix}-eigen`, email: `${prefix}-eigen@test.invalid`, bezirkId: [A] }))).erfolg, true);
    const eigen = await prisma.referent.findFirstOrThrow({ where: { nachname: `${prefix}-eigen` } });
    referentIds.push(eigen.id);
    assert.ok((await speichereReferent(null, {}, formular({ vorname: "Fremd", nachname: `${prefix}-nein`, bezirkId: [B] }))).fehler?._, "Kein Referent für ein fremdes Schulamt");

    const geteilt = await neuerReferent("geteilt", [A, B]);
    const fremd = await neuerReferent("fremd", [B]);
    const eingerichtet = await richteZugangEin(eigen.id, {}, new FormData());
    assert.equal(eingerichtet.erfolg, true);
    assert.match(eingerichtet.link, /zugang/);
    const eigenesKonto = await prisma.user.findUniqueOrThrow({ where: { email: `${prefix}-eigen@test.invalid` } });
    userIds.push(eigenesKonto.id);
    assert.equal(eigenesKonto.role, "REFERENT");
    assert.equal((await neuerZugangslink(eigenesKonto.id, {}, new FormData())).erfolg, true);
    for (const referent of [geteilt, fremd]) {
      assert.ok((await richteZugangEin(referent.id, {}, new FormData())).fehler?._, "Zugänge außerhalb des eigenen Schulamts bleiben bei der RvS");
      assert.equal(await prisma.user.count({ where: { email: referent.email } }), 0);
    }
    // Ein Reset-Link für ein Verwaltungskonto wäre eine Kontoübernahme.
    for (const ziel of [bdb, rvs, schulamt]) {
      assert.ok((await neuerZugangslink(ziel.id, {}, new FormData())).fehler?._);
      await assert.rejects(zugangEntziehen(ziel.id));
    }
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: bdb.id } })).isActive, true);
    // Wird ein eigener Referent später auch woanders zugeordnet, endet die Zuständigkeit.
    await prisma.referent.update({ where: { id: eigen.id }, data: { bezirke: { connect: [{ id: B }] } } });
    assert.ok((await neuerZugangslink(eigenesKonto.id, {}, new FormData())).fehler?._);
    await assert.rejects(zugangEntziehen(eigenesKonto.id));
    await prisma.referent.update({ where: { id: eigen.id }, data: { bezirke: { disconnect: [{ id: B }] } } });
    await zugangEntziehen(eigenesKonto.id);
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: eigenesKonto.id } })).isActive, false);

    await anmelden(bdb);
    assert.ok((await richteZugangEin(eigen.id, {}, new FormData())).fehler?._, "BdBs nutzen weiterhin den Registrierungslink");
    await anmelden(rvs);
    assert.equal((await richteZugangEin(geteilt.id, {}, new FormData())).erfolg, true, "Die RvS bleibt für geteilte Referenten zuständig");
    userIds.push((await prisma.user.findUniqueOrThrow({ where: { email: geteilt.email } })).id);

    // --- Statistik ---
    ortId = (await prisma.veranstaltungsort.create({ data: { name: `${prefix}-Ort` } })).id;
    const fortbildung = async (name, bezirkId, extra = {}) => {
      const neu = await prisma.fortbildung.create({ data: {
        slug: `${prefix}-${name}`, titel: `${prefix} ${name}`, beschreibungHtml: "", beschreibungText: "",
        organisationsform: "REGIONAL", maxTn: 20, format: "PRAESENZ", status: "VEROEFFENTLICHT",
        beginn: new Date("2026-03-10T13:00:00Z"), ende: new Date("2026-03-10T16:00:00Z"),
        veranstaltungsortId: ortId, schularten: ["GRUNDSCHULE"], bezirkId, ...extra,
      } });
      fortbildungIds.push(neu.id);
      return neu;
    };
    const inA = await fortbildung("a", A);
    const inB = await fortbildung("b", B, { tnTatsaechlich: 99, statistikKategorie: "SONSTIGE" });
    const mitSchlagwort = await fortbildung("schlagwort", A, { tnTatsaechlich: 12, quelle: "FIBS_IMPORT", status: "ENTWURF" });
    const schilf = await fortbildung("schilf", A, { organisationsform: "SCHILF", tnTatsaechlich: 10 });
    const kuenftig = await fortbildung("kuenftig", A, { beginn: new Date("2099-03-10T13:00:00Z"), ende: new Date("2099-03-10T16:00:00Z") });

    await anmelden(schulamt);
    const sitzungSchulamt = await requireRole("SCHULAMT");
    const begriff = `${prefix} Fachdidaktik GS`;
    assert.equal((await speichereStatistikSchlagworte(A, {}, formular({ "LFB:FACHDIDAKTIK_GS": `${begriff},  ${begriff.toUpperCase()}`, "SCHILF:NEUE_MEDIEN": `${prefix} Medien` }))).erfolg, true);
    assert.equal(await prisma.statistikSchlagwort.count({ where: { bezirkId: A } }), 2, "gleiche Begriffe werden zusammengeführt");
    const schlagwort = await prisma.schlagwort.findFirstOrThrow({ where: { name: begriff } });
    assert.equal(schlagwort.fuerFibsImport, false, "Über die FIBS-Suche entscheidet weiter die RvS");
    await prisma.fortbildungSchlagwort.create({ data: { fortbildungId: mitSchlagwort.id, schlagwortId: schlagwort.id } });
    assert.ok((await speichereStatistikSchlagworte(A, {}, formular({ "LFB:FACHDIDAKTIK_GS": begriff, "LFB:SONSTIGE": begriff }))).fehler?._, "ein Schlagwort, eine Zeile");
    assert.ok((await speichereStatistikSchlagworte(B, {}, formular({ "LFB:SONSTIGE": "fremd" }))).fehler?._);
    assert.equal(await prisma.statistikSchlagwort.count({ where: { bezirkId: A } }), 2);

    assert.equal((await speichereStatistikAngaben(inA.id, {}, formular({ kategorie: "SCHULPAEDAGOGIK", tage: "1", teilnehmer: "42", inklusion: "on" }))).erfolg, true);
    const gespeichert = await prisma.fortbildung.findUniqueOrThrow({ where: { id: inA.id } });
    assert.deepEqual([gespeichert.statistikKategorie, gespeichert.statistikTage, gespeichert.inklusion, gespeichert.tnTatsaechlich, gespeichert.tnGemeldetVonId],
      ["SCHULPAEDAGOGIK", 1, true, 42, schulamt.id]);
    assert.ok((await speichereStatistikAngaben(inA.id, {}, formular({ kategorie: "NEUE_MEDIEN", tage: "", teilnehmer: "" }))).fehler?.kategorie, "SchiLf-Zeile passt nicht zu RLFB");
    assert.ok((await speichereStatistikAngaben(inA.id, {}, formular({ kategorie: "", tage: "0,7", teilnehmer: "" }))).fehler?.tage);
    assert.ok((await speichereStatistikAngaben(inA.id, {}, formular({ kategorie: "", tage: "0", teilnehmer: "" }))).fehler?.tage);
    assert.equal((await speichereStatistikAngaben(inA.id, {}, formular({ kategorie: "SCHULPAEDAGOGIK", tage: "1,5", inklusion: "on", teilnehmer: "" }))).erfolg, true, "drei Nachmittage = 1,5 Tage");
    assert.equal((await prisma.fortbildung.findUniqueOrThrow({ where: { id: inA.id } })).statistikTage, 1.5);
    assert.equal((await speichereStatistikAngaben(inA.id, {}, formular({ kategorie: "SCHULPAEDAGOGIK", tage: "1", inklusion: "on", teilnehmer: "" }))).erfolg, true);
    assert.ok((await speichereStatistikAngaben(inB.id, {}, formular({ kategorie: "SONSTIGE", tage: "", teilnehmer: "1" }))).fehler?._, "fremdes Schulamt");
    assert.equal((await prisma.fortbildung.findUniqueOrThrow({ where: { id: inB.id } })).tnTatsaechlich, 99);
    assert.ok((await speichereStatistikAngaben(kuenftig.id, {}, formular({ kategorie: "SONSTIGE", tage: "", teilnehmer: "5" }))).fehler?.teilnehmer, "keine Teilnehmerzahl vor dem Termin");
    assert.equal((await speichereStatistikAngaben(schilf.id, {}, formular({ kategorie: "NEUE_MEDIEN", tage: "", teilnehmer: "" }))).erfolg, true);
    assert.equal((await prisma.fortbildung.findUniqueOrThrow({ where: { id: schilf.id } })).tnTatsaechlich, 10, "leeres Feld lässt die Meldung unverändert");

    const nachtrag = { bezirkId: A, jahr: "2026", bogen: "SCHILF", kategorie: "FACHDIDAKTIK_GS", tage: "0,5", anzahl: "56", teilnehmer: "741", davonWochenende: "", datum: "", thema: "", ort: "", bemerkung: "" };
    assert.equal((await speichereStatistikNachtrag(null, {}, formular(nachtrag))).erfolg, true);
    const angelegt = await prisma.statistikNachtrag.findFirstOrThrow({ where: { bezirkId: A, jahr: 2026 } });
    assert.ok((await speichereStatistikNachtrag(null, {}, formular({ ...nachtrag, bezirkId: B }))).fehler?.bezirkId);
    assert.ok((await speichereStatistikNachtrag(null, {}, formular({ ...nachtrag, kategorie: "SCHWERPUNKT" }))).fehler?.kategorie);
    assert.ok((await speichereStatistikNachtrag(null, {}, formular({ ...nachtrag, davonWochenende: "57" }))).fehler?.davonWochenende);
    assert.ok((await speichereStatistikNachtrag(null, {}, formular({ ...nachtrag, datum: "2025-12-31" }))).fehler?.datum);
    assert.ok((await speichereStatistikNachtrag(null, {}, formular({ ...nachtrag, datum: "2026-02-30" }))).fehler?.datum);
    assert.equal((await speichereStatistikNachtrag(angelegt.id, {}, formular({ ...nachtrag, datum: "2026-12-31", thema: "Sammelmeldung der Schulen" }))).erfolg, true);
    assert.equal((await prisma.statistikNachtrag.findUniqueOrThrow({ where: { id: angelegt.id } })).datum.toISOString(), "2026-12-31T00:00:00.000Z");
    assert.equal((await speichereStatistikNachtrag(angelegt.id, {}, formular({ ...nachtrag, datum: "2026-12-31", thema: "Sammelmeldung der Schulen", mehrereTermine: "on" }))).erfolg, true);
    assert.equal((await prisma.statistikNachtrag.findUniqueOrThrow({ where: { id: angelegt.id } })).mehrereTermine, true);
    assert.equal((await speichereStatistikNachtrag(angelegt.id, {}, formular({ ...nachtrag, datum: "2026-12-31", thema: "Sammelmeldung der Schulen" }))).erfolg, true);
    const fremderNachtrag = await prisma.statistikNachtrag.create({ data: { bezirkId: B, jahr: 2026, bogen: "LFB", kategorie: "SONSTIGE", tage: 1, teilnehmer: 500 } });
    assert.ok((await speichereStatistikNachtrag(fremderNachtrag.id, {}, formular(nachtrag))).fehler?._, "fremder Nachtrag lässt sich nicht in den eigenen Bezirk ziehen");
    await assert.rejects(loescheStatistikNachtrag(fremderNachtrag.id));
    assert.equal((await prisma.statistikNachtrag.findUniqueOrThrow({ where: { id: fremderNachtrag.id } })).bezirkId, B);

    const { statistik, bezirke } = await ladeStatistik(sitzungSchulamt, 2026);
    assert.deepEqual(bezirke.map((bezirk) => bezirk.id), [A]);
    const zeile = (kategorie) => statistik.lfb.zeilen.find((eintrag) => eintrag.kategorie === kategorie);
    assert.equal(zeile("SCHULPAEDAGOGIK").klassen.T1, 1);
    assert.equal(zeile("SCHULPAEDAGOGIK").kurseinheiten, 42);
    assert.equal(zeile("FACHDIDAKTIK_GS").klassen.HALB, 1, "FIBS-Entwurf über sein Schlagwort zugeordnet");
    assert.equal(zeile("FACHDIDAKTIK_GS").kurseinheiten, 6);
    assert.equal(statistik.lfb.gesamt.teilnehmer, 54, "ohne das fremde Schulamt");
    assert.equal(statistik.schilf.zeilen.find((eintrag) => eintrag.kategorie === "FACHDIDAKTIK_GS").halbtaegig, 56);
    assert.equal(statistik.schilf.gesamt.teilnehmer, 751);
    assert.deepEqual(statistik.inklusion.zeilen.map((eintrag) => eintrag.id), [inA.id]);
    assert.equal((await ladeStatistik(sitzungSchulamt, 2026, B)).statistik.posten.length, 0, "ein fremder Bezirk in der Adresse erweitert nichts");
    assert.equal((await ladeStatistik(sitzungSchulamt, 2025)).statistik.posten.length, 0);

    await anmelden(rvs);
    assert.equal((await ladeStatistik(await requireRole("RVS"), 2026, B)).statistik.lfb.gesamt.teilnehmer, 599);
    await loescheStatistikNachtrag(fremderNachtrag.id);

    await anmelden(await prisma.user.findUniqueOrThrow({ where: { email: geteilt.email } }));
    for (const ergebnis of [
      await speichereStatistikAngaben(inA.id, {}, formular({ kategorie: "", tage: "", teilnehmer: "1" })),
      await speichereStatistikNachtrag(null, {}, formular(nachtrag)),
      await speichereStatistikSchlagworte(A, {}, formular({})),
    ]) assert.ok(ergebnis.fehler?._, "Referenten pflegen keine Statistik");
    await assert.rejects(loescheStatistikNachtrag(angelegt.id));

    console.log("Schulamt: Einladung, MFA, Bezirksbereich, eigene Referentenzugänge, Statistikpflege, Nachträge, Schlagwort-Zuordnung und fremde Bezirke geprüft.");
  } finally {
    await prisma.statistikNachtrag.deleteMany({ where: { bezirkId: { in: bezirkIds } } });
    await prisma.fortbildung.deleteMany({ where: { id: { in: fortbildungIds } } });
    await prisma.schlagwort.deleteMany({ where: { name: { startsWith: prefix } } });
    if (ortId) await prisma.veranstaltungsort.deleteMany({ where: { id: ortId } });
    await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.referent.deleteMany({ where: { OR: [{ id: { in: referentIds } }, { nachname: { startsWith: prefix } }] } });
    await prisma.user.deleteMany({ where: { OR: [{ id: { in: userIds } }, { email: { startsWith: prefix } }] } });
    await prisma.bezirk.deleteMany({ where: { id: { in: bezirkIds } } });
    await prisma.$disconnect();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
