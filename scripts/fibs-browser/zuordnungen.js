// executeScript überträgt die Funktion ohne Bindungen aus dem Erweiterungsfenster.
export async function fuelleZuordnungen(daten, ersetzen, ursprung) {
  if (location.origin !== ursprung) return { fehler: "Bitte das FIBS-Anbieterportal öffnen." };

  const normalisiere = (text) => text.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");
  const warteAufDarstellung = () => new Promise((weiter) => requestAnimationFrame(() => requestAnimationFrame(weiter)));
  const sichtbar = (element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility === "visible" &&
    !element.closest("[hidden],[inert],[aria-hidden=true]");
  const bedienbar = (element) => sichtbar(element) && !element.closest(":disabled,[aria-disabled=true],.is-disabled");
  const eindeutig = (elemente) => elemente.length === 1 ? elemente[0] : null;
  const ohneBedienhinweise = (element) => {
    const kopie = element.cloneNode(true);
    kopie.querySelectorAll("button,input,select,[aria-hidden=true]").forEach((kind) => kind.remove());
    return kopie.textContent;
  };
  const istName = (text, name) => normalisiere(text).replace(/[:*\s]+$/, "") === normalisiere(name);
  const gleicherWert = (text, wert) => normalisiere(text) === normalisiere(wert);
  function beschriftungen(feld) {
    const referenzen = (feld.getAttribute("aria-labelledby") ?? "").split(/\s+/);
    const texte = referenzen.map((id) => document.getElementById(id)).filter(Boolean).map(ohneBedienhinweise);
    const benachbart = feld.nextSibling?.nodeType === Node.TEXT_NODE ? feld.nextSibling.textContent : "";
    return [feld.getAttribute("aria-label") ?? "", ...texte, ...Array.from(feld.labels ?? [], ohneBedienhinweise), benachbart];
  }
  function findeKastchen(pruefeBeschriftung) {
    return Array.from(document.querySelectorAll("input[type=checkbox]")).filter((feld) =>
      sichtbar(feld) && beschriftungen(feld).some(pruefeBeschriftung));
  }
  function findeAuswahl(name, mehrfach) {
    const selektor = mehrfach ? ".choices,select[multiple]" : "select:not([multiple])";
    const auswahl = (element) => (mehrfach ? element.closest(".choices") : null) ?? element;
    const treffer = new Set();
    for (const feld of document.querySelectorAll(`${selektor},input`)) {
      const element = auswahl(feld);
      if (element.matches(selektor) && sichtbar(element) && beschriftungen(feld).some((text) => istName(text, name))) {
        treffer.add(element);
      }
    }
    for (const feld of document.querySelectorAll(selektor)) {
      const label = feld.previousElementSibling;
      if (label?.matches("label,legend,.form-label,span,p,div") && sichtbar(label) &&
          istName(ohneBedienhinweise(label), name) && sichtbar(feld)) {
        treffer.add(auswahl(feld));
      }
    }
    return eindeutig([...treffer]);
  }

  const alleSchularten = eindeutig(findeKastchen((text) => /^alle schularten(?:\s*\(|\s*[:*]*$)/.test(normalisiere(text))));
  const schulartenSeite = alleSchularten && ["Grundschule", "Mittelschule"].every((name) => findeKastchen((text) => istName(text, name)).length === 1);
  const kategorien = Object.fromEntries(["BdB", "Fach", "Schlagworte", "Zielgruppe"].map((name) => [name, findeAuswahl(name, true)]));
  const schlagwortSeite = Object.values(kategorien).filter(Boolean).length >= 3;
  const niveaufeld = findeAuswahl("Niveaustufe", false);

  function findeKbReiter(nummer) {
    return eindeutig(Array.from(document.querySelectorAll("[role=tab],.nav-tabs a,.nav-tabs button,[data-bs-toggle=tab],[data-toggle=tab]"))
      .filter((element) => bedienbar(element) && istName(element.textContent, `KB ${nummer}`) && (
        (element.tagName === "BUTTON" && element.type === "button") ||
        (element.tagName === "A" && (element.getAttribute("href")?.startsWith("#") || !element.hasAttribute("href"))) ||
        (element.matches("[role=tab]:not(a,button,input)") && element.hasAttribute("aria-controls"))
      )));
  }
  const digCompSeite = niveaufeld && findeKbReiter(1) && findeKbReiter(2);
  const seiten = [schulartenSeite ? "Schularten" : null, schlagwortSeite ? "Verschlagwortung" : null, digCompSeite ? "DigCompEdu" : null].filter(Boolean);
  if (seiten.length === 0) return null;
  if (seiten.length > 1) return { fehler: "Der geöffnete FIBS-Schritt ließ sich nicht eindeutig erkennen." };

  const ergebnis = { schritt: seiten[0], eingetragen: [], vorhanden: [], manuell: [] };
  const liste = (werte) => [...new Map((werte ?? []).map((wert) => [normalisiere(wert), wert.trim()])).values()].filter(Boolean);

  function hakeAn(feld, name) {
    if (feld?.checked) ergebnis.vorhanden.push(name);
    else if (!feld || !bedienbar(feld)) ergebnis.manuell.push(name);
    else {
      feld.click();
      if (feld.checked && feld.isConnected) ergebnis.eingetragen.push(name);
      else ergebnis.manuell.push(name);
    }
  }
  function aendereAuswahl(feld) {
    feld.dispatchEvent(new Event("input", { bubbles: true }));
    feld.dispatchEvent(new Event("change", { bubbles: true }));
  }

  if (schulartenSeite) {
    const schularten = liste(daten.schularten);
    if (!schularten.length) return { fehler: "Die Vorlage enthält keine Schularten. Bitte die Fortbildungsdaten neu kopieren." };
    if (schularten.length === 1 && istName(schularten[0], "Schulartübergreifend")) {
      hakeAn(alleSchularten, "Alle Schularten");
    } else if (alleSchularten.checked) {
      ergebnis.manuell.push("„Alle Schularten“ ist bereits ausgewählt. Bitte die Auswahl prüfen");
    } else {
      for (const name of schularten) {
        const feld = eindeutig(findeKastchen((text) => istName(text, name)));
        hakeAn(feld, name);
      }
    }
    return ergebnis;
  }

  async function setzeKategorie(name, werte) {
    const bezeichnung = (wert) => `${name} – ${wert}`;
    for (const wert of liste(werte)) {
      const feld = kategorien[name];
      if (!feld || !bedienbar(feld)) {
        ergebnis.manuell.push(bezeichnung(wert));
        continue;
      }
      if (feld.matches("select[multiple]")) {
        const option = eindeutig(Array.from(feld.options).filter((option) => gleicherWert(option.label, wert)));
        if (option?.selected) ergebnis.vorhanden.push(bezeichnung(wert));
        else if (!option || option.matches(":disabled,[hidden]")) ergebnis.manuell.push(bezeichnung(wert));
        else {
          option.selected = true;
          aendereAuswahl(feld);
          (option.selected && feld.isConnected ? ergebnis.eingetragen : ergebnis.manuell).push(bezeichnung(wert));
        }
        continue;
      }

      const istAusgewaehlt = () => Array.from(feld.querySelectorAll("select option:checked,.choices__list--multiple [data-item]"))
        .some((eintrag) => gleicherWert(eintrag.label ?? ohneBedienhinweise(eintrag), wert));
      if (istAusgewaehlt()) {
        ergebnis.vorhanden.push(bezeichnung(wert));
        continue;
      }
      const eingabe = feld.querySelector(".choices__input--cloned");
      const dropdown = feld.querySelector(".choices__list--dropdown");
      if (!dropdown || !eingabe || !bedienbar(eingabe)) {
        ergebnis.manuell.push(bezeichnung(wert));
        continue;
      }
      if (!sichtbar(dropdown)) {
        eingabe.click();
        await warteAufDarstellung();
      }
      const findeOptionen = () => Array.from(dropdown.querySelectorAll("[data-choice-selectable]:not(.add-choice,[data-choice-disabled])"))
        .filter((option) => bedienbar(option) && gleicherWert(ohneBedienhinweise(option), wert));
      let optionen = findeOptionen();
      const suche = !optionen.length && sichtbar(dropdown) && !eingabe.value;
      function sucheNach(text) {
        eingabe.value = text;
        eingabe.dispatchEvent(new Event("input", { bubbles: true }));
        eingabe.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true }));
      }
      if (suche) {
        sucheNach(wert);
        await warteAufDarstellung();
        optionen = findeOptionen();
      }
      const option = eindeutig(optionen);
      if (option) {
        option.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
        if (!istAusgewaehlt() && option.isConnected) option.click();
        await warteAufDarstellung();
      }
      if (suche && eingabe.value === wert) sucheNach("");
      (istAusgewaehlt() ? ergebnis.eingetragen : ergebnis.manuell).push(bezeichnung(wert));
    }
  }

  if (schlagwortSeite) {
    await setzeKategorie("BdB", ["BdBLG", "RefNetzDiBi"]);
    await setzeKategorie("Fach", daten.fach ? [daten.fach] : []);
    await setzeKategorie("Schlagworte", daten.schlagworte);
    await setzeKategorie("Zielgruppe", daten.zielgruppen);
    return ergebnis;
  }

  if (daten.niveaustufe) {
    const option = eindeutig(Array.from(niveaufeld.options).filter((eintrag) => gleicherWert(eintrag.label, daten.niveaustufe)));
    if (option?.selected) ergebnis.vorhanden.push(daten.niveaustufe);
    else if (!option || !bedienbar(niveaufeld) || option.matches(":disabled,[hidden]") ||
        (!ersetzen && niveaufeld.value && !/^bitte (wählen|auswählen)\b/.test(normalisiere(niveaufeld.selectedOptions[0].label)))) ergebnis.manuell.push(daten.niveaustufe);
    else {
      niveaufeld.value = option.value;
      aendereAuswahl(niveaufeld);
      (option.selected && niveaufeld.isConnected ? ergebnis.eingetragen : ergebnis.manuell).push(daten.niveaustufe);
    }
  }
  const codes = liste(daten.kompetenzCodes).sort();
  for (const code of codes.filter((code) => !/^[1-6]\.\d+$/.test(code))) ergebnis.manuell.push(`DigCompEdu – ${code}`);
  for (const nummer of [1, 2, 3, 4, 5, 6]) {
    const teilkompetenzen = codes.filter((code) => code.startsWith(`${nummer}.`) && /^[1-6]\.\d+$/.test(code));
    if (!teilkompetenzen.length) continue;
    const findeCode = (code) => eindeutig(findeKastchen((text) => normalisiere(text).match(/^([1-6]\.\d+)(?:[\s:–*-]|$)/)?.[1] === code));
    const reiter = findeKbReiter(nummer);
    if (reiter && !teilkompetenzen.some(findeCode)) {
      reiter.click();
      await warteAufDarstellung();
    }
    for (const code of teilkompetenzen) hakeAn(findeCode(code), `DigCompEdu – ${code}`);
  }
  if (!daten.niveaustufe && !codes.length) return { fehler: "Die Vorlage enthält keine Niveaustufe oder DigCompEdu-Kompetenzen." };
  return ergebnis;
}
