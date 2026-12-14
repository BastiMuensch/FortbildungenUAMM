import { formatDatum } from "@/lib/datetime";
import { statistikZahl, type Schulamtsstatistik } from "@/lib/statistik";
import { DAUERKLASSEN } from "@/constants/statistik";

/** Leere Zellen wie auf dem Papierbogen: eine 0 steht nur in der Summenzeile. */
function zelle(wert: number): string {
  return wert === 0 ? "" : statistikZahl(wert);
}

const rahmen = "overflow-x-auto rounded-xl border bg-card print:overflow-visible";

/** Bogen „Fortbildungsveranstaltungen der Staatlichen Schulämter“. */
export function LfbBogen({ statistik }: { statistik: Schulamtsstatistik }) {
  const { zeilen, gesamt } = statistik.lfb;
  return (
    <div className={rahmen}>
      <table className="auswertung-tabelle min-w-[52rem] w-full text-sm">
        <caption className="sr-only">Fortbildungsveranstaltungen der Staatlichen Schulämter {statistik.jahr}</caption>
        <thead><tr>
          <th scope="col" className="text-left">Bereich</th>
          {DAUERKLASSEN.map((klasse) => <th key={klasse.value} scope="col" className="whitespace-nowrap">{klasse.label}</th>)}
          <th scope="col" className="whitespace-nowrap">Teiln. gesamt</th>
          <th scope="col" className="whitespace-nowrap">Kurseinheiten</th>
        </tr></thead>
        <tbody>
          {zeilen.map((zeile) => <tr key={zeile.kategorie}>
            <th scope="row" className="text-left font-medium">{zeile.label}</th>
            {DAUERKLASSEN.map((klasse) => <td key={klasse.value}>{zelle(zeile.klassen[klasse.value])}</td>)}
            <td>{zelle(zeile.teilnehmer)}</td><td>{zelle(zeile.kurseinheiten)}</td>
          </tr>)}
          <tr className="bg-muted/50 font-semibold">
            <th scope="row" className="text-left">Gesamt</th>
            {DAUERKLASSEN.map((klasse) => <td key={klasse.value}>{statistikZahl(gesamt.klassen[klasse.value])}</td>)}
            <td>{statistikZahl(gesamt.teilnehmer)}</td><td>{statistikZahl(gesamt.kurseinheiten)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** Bogen „Allgemeine Übersicht“: lokale Fortbildung nur nach Dauer. */
export function UebersichtsBogen({ statistik }: { statistik: Schulamtsstatistik }) {
  const { veranstaltungen, teilnehmer, teilnehmerGesamt, kurseinheiten } = statistik.uebersicht;
  return (
    <div className={rahmen}>
      <table className="auswertung-tabelle min-w-[52rem] w-full text-sm">
        <caption className="sr-only">Allgemeine Übersicht {statistik.jahr}</caption>
        <thead><tr>
          <th scope="col" className="text-left">Lokale Fortbildung</th>
          {DAUERKLASSEN.map((klasse) => <th key={klasse.value} scope="col" className="whitespace-nowrap">{klasse.label}</th>)}
          <th scope="col" className="whitespace-nowrap">Teiln. ges.</th>
          <th scope="col" className="whitespace-nowrap">Kurseinheiten</th>
        </tr></thead>
        <tbody>
          <tr>
            <th scope="row" className="text-left font-medium">Zahl der Veranstaltungen</th>
            {DAUERKLASSEN.map((klasse) => <td key={klasse.value}>{zelle(veranstaltungen[klasse.value])}</td>)}
            <td /><td />
          </tr>
          <tr>
            <th scope="row" className="text-left font-medium">Zahl der Teilnehmer</th>
            {DAUERKLASSEN.map((klasse) => <td key={klasse.value}>{zelle(teilnehmer[klasse.value])}</td>)}
            <td className="font-semibold">{statistikZahl(teilnehmerGesamt)}</td><td className="font-semibold">{statistikZahl(kurseinheiten)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** Bogen „Schulinterne Lehrerfortbildung“. */
export function SchilfBogen({ statistik }: { statistik: Schulamtsstatistik }) {
  const { zeilen, gesamt } = statistik.schilf;
  return (
    <div className={rahmen}>
      <table className="auswertung-tabelle min-w-[52rem] w-full text-sm">
        <caption className="sr-only">Schulinterne Lehrerfortbildung {statistik.jahr}</caption>
        <thead><tr>
          <th scope="col" className="text-left">Bereich</th>
          <th scope="col">halbtägig</th><th scope="col">ganztägig</th><th scope="col">mehrtägig</th>
          <th scope="col" className="whitespace-nowrap">davon am Wochenende</th>
          <th scope="col" className="whitespace-nowrap">Teilnehmer insgesamt</th>
          <th scope="col">Kurseinheiten</th>
        </tr></thead>
        <tbody>
          {zeilen.map((zeile) => <tr key={zeile.kategorie}>
            <th scope="row" className="text-left font-medium">{zeile.label}</th>
            <td>{zelle(zeile.halbtaegig)}</td><td>{zelle(zeile.ganztaegig)}</td><td>{zelle(zeile.mehrtaegig)}</td>
            <td>{zelle(zeile.wochenende)}</td><td>{zelle(zeile.teilnehmer)}</td><td>{zelle(zeile.kurseinheiten)}</td>
          </tr>)}
          <tr className="bg-muted/50 font-semibold">
            <th scope="row" className="text-left">Gesamt</th>
            <td>{statistikZahl(gesamt.halbtaegig)}</td><td>{statistikZahl(gesamt.ganztaegig)}</td><td>{statistikZahl(gesamt.mehrtaegig)}</td>
            <td>{statistikZahl(gesamt.wochenende)}</td><td>{statistikZahl(gesamt.teilnehmer)}</td><td>{statistikZahl(gesamt.kurseinheiten)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** Liste „Veranstaltungsdaten lokale Fortbildungen zum Thema Inklusion“. */
export function InklusionsListe({ statistik }: { statistik: Schulamtsstatistik }) {
  const { zeilen, teilnehmer } = statistik.inklusion;
  if (zeilen.length === 0) {
    return <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">Für {statistik.jahr} ist keine lokale Fortbildung als Inklusionsveranstaltung gekennzeichnet.</p>;
  }
  return (
    <div className={rahmen}>
      <table className="auswertung-tabelle min-w-[44rem] w-full text-sm">
        <caption className="sr-only">Lokale Fortbildungen zum Thema Inklusion {statistik.jahr}</caption>
        <thead><tr>
          <th scope="col">Lfd. Nr.</th><th scope="col" className="text-left">Datum</th><th scope="col" className="text-left">Thema</th>
          <th scope="col" className="text-left">Ort</th><th scope="col">Teilnehmerzahl</th>
        </tr></thead>
        <tbody>
          {zeilen.map((zeile, index) => <tr key={`${zeile.herkunft}-${zeile.id}`}>
            <td>{index + 1}</td>
            <td className="text-left whitespace-nowrap">{zeile.datum ? formatDatum(zeile.datum) : "—"}</td>
            <td className="text-left">{zeile.thema || "—"}{zeile.anzahl > 1 ? ` (${zeile.anzahl} Veranstaltungen)` : ""}</td>
            <td className="text-left">{zeile.ort || "—"}</td>
            <td>{zeile.teilnehmer === null ? <span className="font-semibold text-amber-800">offen</span> : statistikZahl(zeile.teilnehmer)}</td>
          </tr>)}
          <tr className="bg-muted/50 font-semibold"><th scope="row" colSpan={4} className="text-left">Teilnehmer gesamt</th><td>{statistikZahl(teilnehmer)}</td></tr>
        </tbody>
      </table>
    </div>
  );
}
