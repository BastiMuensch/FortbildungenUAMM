import { fuelleRahmendaten, liesVorlage } from "./vorbefuellen.js";
import { fuelleZuordnungen } from "./zuordnungen.js";
import { ZIELGRUPPEN } from "./zielgruppen.js";

const FIBS_URSPRUNG = "https://fibs-verwaltung.alp.dillingen.de";
const browserApi = globalThis.browser ?? globalThis.chrome;
const formular = document.querySelector("form");
const vorlage = document.querySelector("#vorlage");
const ersetzen = document.querySelector("#ersetzen");
const knopf = formular.querySelector("button");
const meldung = document.querySelector("#meldung");
const kopierfelder = ["lehrgangsnummer", "fremdId", "url"];
const zielgruppen = document.querySelector("#zielgruppen");
const zielgruppenVorschlag = document.querySelector("#zielgruppenVorschlag");
const leseZielgruppen = () => zielgruppen.value.split(/\r?\n/).map((text) => text.trim()).filter(Boolean);

zielgruppenVorschlag.append(...ZIELGRUPPEN.map((name) => new Option(name, name)));
zielgruppenVorschlag.addEventListener("change", () => {
  const name = zielgruppenVorschlag.value;
  if (name) zielgruppen.value = [...new Set([...leseZielgruppen(), name])].join("\n");
  zielgruppenVorschlag.value = "";
});

vorlage.addEventListener("input", () => {
  const daten = liesVorlage(vorlage.value);
  for (const name of kopierfelder) formular.elements.namedItem(name).value = daten?.[name] ?? "";
});

function zeigeMeldung(...zeilen) {
  meldung.replaceChildren(...zeilen.filter(Boolean).map((zeile) => {
    const absatz = document.createElement("p");
    absatz.textContent = zeile;
    return absatz;
  }));
}

formular.addEventListener("submit", async (ereignis) => {
  ereignis.preventDefault();
  const daten = liesVorlage(vorlage.value);
  if (!daten) {
    zeigeMeldung("Bitte die vollständigen Daten über „Für FIBS kopieren“ in der Fortbildungsverwaltung kopieren und hier einfügen.");
    return;
  }

  knopf.disabled = true;
  try {
    const [tab] = await browserApi.tabs.query({ active: true, currentWindow: true });
    if (tab?.id == null || !tab.url || new URL(tab.url).origin !== FIBS_URSPRUNG) {
      zeigeMeldung("Bitte zuerst den gewünschten Schritt im FIBS-Anbieterportal öffnen.");
      return;
    }
    const angaben = { ...daten, ...Object.fromEntries(new FormData(formular)), zielgruppen: leseZielgruppen() };
    async function fuelleSchritt(func) {
      const [eintrag] = await browserApi.scripting.executeScript({
        target: { tabId: tab.id },
        func,
        args: [angaben, ersetzen.checked, FIBS_URSPRUNG],
      });
      return eintrag?.result;
    }
    const zuordnungen = await fuelleSchritt(fuelleZuordnungen);
    const ergebnis = zuordnungen === null ? await fuelleSchritt(fuelleRahmendaten) : zuordnungen;
    if (!ergebnis) throw new Error("Kein Ergebnis aus dem FIBS-Tab");
    if (ergebnis.fehler) {
      zeigeMeldung(ergebnis.fehler);
      return;
    }
    zeigeMeldung(
      `${ergebnis.schritt ?? "Rahmendaten"} · ${daten.titel}`,
      !ergebnis.eingetragen.length && !ergebnis.vorhanden.length && !ergebnis.manuell.length && "Für diesen Schritt enthält die Vorlage keine Angaben.",
      ergebnis.eingetragen.length && `Vorbefüllt: ${ergebnis.eingetragen.join(", ")}.`,
      ergebnis.vorhanden.length && `Bereits passend: ${ergebnis.vorhanden.join(", ")}.`,
      ergebnis.manuell.length && `Bitte prüfen und gegebenenfalls ergänzen: ${ergebnis.manuell.join(", ")}.`,
      "Prüfe die Angaben und speichere anschließend selbst in FIBS.",
    );
  } catch {
    zeigeMeldung("Der FIBS-Tab ist gerade nicht erreichbar. Öffne den Assistenten und starte den Vorbefüller erneut.");
  } finally {
    knopf.disabled = false;
  }
});
