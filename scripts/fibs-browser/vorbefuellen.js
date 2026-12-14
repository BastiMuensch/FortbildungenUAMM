export function liesVorlage(text) {
  if (text.length > 350_000) return null;
  try {
    const daten = JSON.parse(text);
    if (daten?.typ !== "Fortbildungsdaten für FIBS" || daten.version !== 1) return null;

    const schluessel = ["titel", "kurztitel", "beschreibung", "beginn", "ende", "veranstaltungsort", "ortsname", "format", "organisationsform"];
    if (!schluessel.every((name) => typeof daten[name] === "string") || !daten.titel.trim()) return null;
    const zeitstempel = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
    if (!zeitstempel.test(daten.beginn) || !zeitstempel.test(daten.ende) ||
        !Number.isSafeInteger(daten.maxTn) || daten.maxTn < 1) return null;

    const zusatzfelder = ["lehrgangsnummer", "fremdId", "url", "fach", "niveaustufe"].filter((name) => typeof daten[name] === "string");
    const listen = ["schularten", "schlagworte", "kompetenzCodes"].map((name) =>
      [name, Array.isArray(daten[name]) ? daten[name].filter((wert) => typeof wert === "string") : []]);
    return { ...Object.fromEntries([...schluessel, ...zusatzfelder].map((name) => [name, daten[name]])),
      ...Object.fromEntries(listen), maxTn: daten.maxTn };
  } catch {
    return null;
  }
}

// executeScript überträgt die Funktion ohne Bindungen aus dem Erweiterungsfenster.
export async function fuelleRahmendaten(daten, ersetzen, ursprung) {
  if (location.origin !== ursprung) return { fehler: "Bitte das FIBS-Anbieterportal öffnen." };

  const normalisiere = (text) => text.toLowerCase().trim().replace(/\s*\([dtmjyh.:\s]+\)(?=[\s*:]*$)/g, "")
    .replace(/[\s*:]+$/g, "").replace(/\s+/g, " ");
  const ueberschriften = ["lehrgang erfassen", "neuen lehrgang erfassen", "lehrgang anlegen", "maßnahme erfassen"];
  const titelDerSeite = document.title.split(/\s[|–—-]\s|\s*:\s*/);
  for (const element of document.querySelectorAll("h1,h2,h3,h4,legend,[role=heading]")) {
    if (element.getClientRects().length) titelDerSeite.push(element.textContent);
  }
  const erkannteSeite = titelDerSeite.some((titel) => ueberschriften.includes(normalisiere(titel)));

  const selektor = "input, textarea, select, [contenteditable]:not([contenteditable=false])";
  function istBearbeitbar(feld) {
    return feld.getClientRects().length > 0 && feld.ownerDocument.defaultView.getComputedStyle(feld).visibility === "visible" &&
      !feld.matches(":disabled,[readonly],[aria-disabled=true],[aria-readonly=true]") &&
      !feld.closest("[inert],[aria-hidden=true]");
  }
  function beschriftungstext(element) {
    const kopie = element.cloneNode(true);
    for (const feld of kopie.querySelectorAll(`${selektor}, button, [aria-hidden=true]`)) feld.remove();
    return kopie.textContent;
  }
  function beschriftungen(feld) {
    const zuordnung = (feld.getAttribute("aria-labelledby") ?? "").split(/\s+/)
      .map((id) => document.getElementById(id)).filter(Boolean).map(beschriftungstext).join(" ");
    return [feld.getAttribute("aria-label") ?? "", zuordnung, ...Array.from(feld.labels ?? [], beschriftungstext)]
      .flatMap((text) => [text, text.split(/:\s/, 1)[0]]).map(normalisiere);
  }
  function findeFeld(bereich, namen, typen) {
    const treffer = Array.from(bereich.querySelectorAll(selektor)).filter((feld) =>
      istBearbeitbar(feld) && typen.includes(feld.isContentEditable ? "editor" : feld.type) &&
      beschriftungen(feld).some((label) => namen.includes(label)));
    return treffer.length === 1 ? treffer[0] : null;
  }

  const titelfeld = findeFeld(document, ["lehrgangstitel", "titel", "maßnahmentitel"], ["text", "textarea"]);
  const bereich = titelfeld?.form ?? titelfeld?.closest("form") ?? document;
  const abschnitte = Array.from(bereich.querySelectorAll("fieldset > legend"), (legende) => normalisiere(legende.textContent));
  if (!erkannteSeite && !["bezeichnung", "rahmendaten", "daten der ersten teilveranstaltung"].every((name) => abschnitte.includes(name))) {
    return { fehler: "Bitte in FIBS die Rahmendaten, die Schularten, die Verschlagwortung oder DigCompEdu öffnen." };
  }
  if (!titelfeld) return { fehler: "Das Titelfeld im FIBS-Assistenten wurde nicht eindeutig erkannt." };
  if (titelfeld.value.trim() && titelfeld.value.trim() !== daten.titel.trim()) {
    return { fehler: "Im Assistenten steht bereits ein anderer Titel. Bitte einen neuen Lehrgang öffnen." };
  }
  const finde = (namen, typen) => findeFeld(bereich, namen, typen);

  const eingetragen = [];
  const vorhanden = [];
  const manuell = [];
  const pruefungen = [];
  const wertVon = (feld) => feld.isContentEditable ? feld.innerText : feld.type === "checkbox" ? feld.checked : feld.value;

  function setze(label, felder, istVorbelegung = () => false) {
    if (felder.some(([feld, wert]) => !feld || wert === undefined ||
        (typeof wert === "string" && feld.maxLength >= 0 && wert.length > feld.maxLength) ||
        (!ersetzen && typeof wert === "string" && wertVon(feld).trim() && wertVon(feld) !== wert && !istVorbelegung(feld)))) {
      manuell.push(label);
      return;
    }

    const zuAendern = felder.filter(([feld, wert]) => wertVon(feld) !== wert);
    for (const [feld, wert] of zuAendern) {
      if (!feld.isConnected || !istBearbeitbar(feld)) break;
      if (feld.type === "checkbox") {
        feld.click();
        continue;
      }
      if (feld.isContentEditable) feld.innerText = wert;
      else Object.getOwnPropertyDescriptor(Object.getPrototypeOf(feld), "value").set.call(feld, wert);
      const { Event: FeldEreignis } = feld.ownerDocument.defaultView;
      feld.dispatchEvent(new FeldEreignis("input", { bubbles: true }));
      feld.dispatchEvent(new FeldEreignis("change", { bubbles: true }));
    }
    pruefungen.push({ label, felder, geaendert: zuAendern.length > 0 });
  }

  const istDatumsVorbelegung = (feld) => feld.value === feld.defaultValue || feld.value === feld.placeholder;
  const deutschesDatum = (datum) => datum.split("-").reverse().join(".");

  function setzeTermin(label, namensformen, datumNamen, zeitNamen, wert) {
    const [datum, zeit] = wert.split("T");
    const zeitfeld = finde(zeitNamen, ["time", "text"]);
    const kombiniert = finde(namensformen, zeitfeld ? ["datetime-local"] : ["datetime-local", "text"]);
    if (kombiniert) {
      const trennzeichen = /,\s*\d{1,2}:/.test(kombiniert.placeholder || kombiniert.value) ? ", " : " ";
      setze(label, [[kombiniert, kombiniert.type === "datetime-local" ? wert : `${deutschesDatum(datum)}${trennzeichen}${zeit}`]], istDatumsVorbelegung);
      return;
    }
    const datumsfeld = finde([...namensformen, ...datumNamen], ["date", "text"]);
    setze(label, [[datumsfeld, datumsfeld?.type === "date" ? datum : deutschesDatum(datum)], [zeitfeld, zeit]], istDatumsVorbelegung);
  }

  function setzeDatum(label, namen, datum) {
    if (!datum) return;
    const feld = finde(namen, ["date", "text"]);
    setze(label, [[feld, feld?.type === "date" ? datum : deutschesDatum(datum)]], istDatumsVorbelegung);
  }

  const istPlatzhalter = (option) => !option?.value || /^(bitte wählen|bitte auswählen|keine auswahl)\b/.test(normalisiere(option.label));
  function setzeAuswahl(label, feld, werte) {
    const suchwerte = werte.map(normalisiere);
    const optionen = Array.from(feld?.options ?? []).filter((option) =>
      !istPlatzhalter(option) && !option.matches(":disabled") && !option.hidden && suchwerte.includes(normalisiere(option.label)));
    const treffer = optionen.length === 1 ? optionen[0] : null;
    setze(label, [[feld, treffer?.value]], (auswahl) => istPlatzhalter(auswahl.selectedOptions[0]));
  }

  function setzeText(label, namen, wert, typen = ["text"]) {
    if (wert) setze(label, [[finde(namen, typen), wert]]);
  }

  function setzeBeschreibung(text) {
    if (!text) return;
    const namen = ["beschreibung", "lehrgangsbeschreibung", "maßnahmenbeschreibung", "inhalt des lehrgangs"];
    const sichtbaresFeld = finde(namen, ["textarea", "editor"]);
    if (sichtbaresFeld) {
      setze("Beschreibung", [[sichtbaresFeld, text]]);
      return;
    }

    const quellen = Array.from(bereich.querySelectorAll("textarea")).filter((feld) =>
      !istBearbeitbar(feld) && beschriftungen(feld).some((label) => namen.includes(label)));
    const quelle = quellen.length === 1 ? quellen[0] : null;
    const editorSelektor = ".k-editor,.k-editor-widget,.cke,.tox-tinymce,.ck-editor,.jqx-editor,.note-editor";
    const umgebungen = quelle ? [quelle.closest(editorSelektor),
      quelle.previousElementSibling?.closest(editorSelektor), quelle.nextElementSibling?.closest(editorSelektor),
      ...quelle.parentElement.querySelectorAll(editorSelektor)] : [];
    const editoren = new Set(umgebungen.filter(Boolean).flatMap((umgebung) =>
      Array.from(umgebung.querySelectorAll("[contenteditable],iframe")).filter(istBearbeitbar)
        .map((element) => element.matches("iframe") ? element.contentDocument?.body : element)
        .filter((element) => element?.isContentEditable)));
    const editor = editoren.size === 1 ? [...editoren][0] : null;
    const vorher = editor?.innerText;
    setze("Beschreibung", [[editor, text]]);
    if (editor && vorher !== text && editor.innerText === text) {
      // Das ausgeblendete Textfeld gehört zum Editor und trägt dessen Wert beim Speichern.
      quelle.value = editor.innerHTML;
      quelle.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }

  function setzeSchalter(label, namen, wert) {
    if (wert === "ja" || wert === "nein") setze(label, [[finde(namen, ["checkbox"]), wert === "ja"]]);
  }

  const organisationsfeld = finde(["organisationseinheit"], ["select-one", "number", "text"]);
  if (daten.organisationseinheit) {
    if (organisationsfeld?.type === "select-one") setzeAuswahl("Organisationseinheit", organisationsfeld, [daten.organisationseinheit]);
    else setze("Organisationseinheit", [[organisationsfeld, daten.organisationseinheit]]);
  }
  setzeText("Lehrgangsnr.", ["lehrgangsnr.", "lehrgangsnr", "lehrgangsnummer"], daten.lehrgangsnummer, ["text", "number"]);
  setze("Titel", [[titelfeld, daten.titel]]);
  setzeText("Kurztitel", ["lehrgangskurztitel", "kurztitel", "kurzbezeichnung"], daten.kurztitel, ["text", "textarea"]);
  setzeBeschreibung(daten.beschreibung);
  setzeText("Fremd-ID", ["fremd-id", "fremdid"], daten.fremdId);
  if (daten.url && !/^https?:\/\/[^\s]+$/i.test(daten.url)) manuell.push("URL");
  else setzeText("URL", ["url", "url des lehrgangs"], daten.url, ["text", "url"]);
  const organisationsform = daten.fibsOrganisationsform === "Dienstbesprechung" ? "Dienstbesprechung" : "Fortbildung";
  setzeAuswahl("Organisationsform", finde(["organisationsform"], ["select-one"]), [organisationsform]);
  const maxTnFeld = finde(["max. tn", "max tn", "maximale teilnehmerzahl", "maximale teilnehmendenzahl"], ["text", "number"]);
  setze("Max. TN", [[maxTnFeld, String(daten.maxTn)]], (feld) => feld.value === "0");
  setzeDatum("Sichtbar ab", ["sichtbar ab", "sichtbarkeitsdatum"], daten.sichtbarAb);
  setzeSchalter("Bewerbung möglich", ["bewerbung möglich", "einschreibung möglich"], daten.bewerbungMoeglich);
  if (daten.bewerbungMoeglich) await new Promise((aufloesen) => setTimeout(aufloesen, 0));
  setzeDatum("Bewerbungsende", ["bewerbungsende", "anmeldeschluss", "ende der einschreibung"], daten.bewerbungsende);
  setzeSchalter("Automatische Zulassung", ["automatische zulassung"], daten.automatischeZulassung);
  setzeSchalter("Bewerbungsbeschränkung", ["bewerbungsbeschränkung"], daten.bewerbungsbeschraenkung);
  setzeSchalter("Verpflichtende Begründung", ["verpflichtende begründung"], daten.verpflichtendeBegruendung);
  const formate = daten.format === "eSession" ? ["Online - eSession", "eSession", "Online", "Online-Fortbildung"] : [daten.format];
  setzeAuswahl("Veranstaltungsformat", finde(["veranstaltungsformat", "format"], ["select-one"]), formate);
  setzeTermin("Beginn", ["beginn", "veranstaltungsbeginn", "beginn der veranstaltung"], ["beginn datum", "datum beginn", "datum von"], ["beginn uhrzeit", "uhrzeit beginn", "uhrzeit von"], daten.beginn);
  setzeTermin("Ende", ["ende", "veranstaltungsende", "ende der veranstaltung"], ["ende datum", "datum ende", "datum bis"], ["ende uhrzeit", "uhrzeit ende", "uhrzeit bis"], daten.ende);

  // Das Veranstaltungsformat kann die Ortsliste neu aufbauen.
  await new Promise((aufloesen) => setTimeout(aufloesen, 0));
  const ortsfeld = finde(["veranstaltungsort", "lehrgangsort", "ort"], ["select-one", "text"]);
  if (ortsfeld?.type === "select-one") {
    setzeAuswahl("Veranstaltungsort", ortsfeld, [daten.veranstaltungsort, daten.ortsname]);
  } else {
    const freitext = ortsfeld && !ortsfeld.matches("[list],[role=combobox],[aria-autocomplete]");
    setze("Veranstaltungsort", [[freitext ? ortsfeld : null, daten.veranstaltungsort]]);
  }

  // Änderungen an der Oberfläche können Felder zurücksetzen oder neu rendern.
  await new Promise((aufloesen) => setTimeout(aufloesen, 0));
  for (const { label, felder, geaendert } of pruefungen) {
    const passt = felder.every(([feld, wert]) => feld.isConnected && wertVon(feld) === wert);
    (passt ? (geaendert ? eingetragen : vorhanden) : manuell).push(label);
  }
  return { eingetragen, vorhanden, manuell };
}
