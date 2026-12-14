# Fortbildungsübersicht für bayerische Regionen

Web-Anwendung zur Erfassung, Bewerbung und Darstellung von Lehrerfortbildungen.
Jedes Schulamt betreibt eine eigene Installation mit eigener Datenbank und
eigenen Zugängen. Name, Region, Zielgruppe und Pflicht-Schlagworte werden im
Installationsassistenten eingerichtet. Die Anwendung orientiert sich an der
Feldlogik von FIBS sowie am Kompetenzrahmen DigCompEdu Bavaria.

**Wichtig zum Zuschnitt:** Die Anwendung verwaltet das Fortbildungs*angebot*.
Die verbindliche Anmeldung für RLFB und ALP läuft weiterhin über **FIBS**;
bei SchiLf wird die Teilnahme üblicherweise schulintern organisiert und die
Veranstaltung erst nach dem Termin in FIBS nachgetragen. Es werden keine
personenbezogenen Daten von teilnehmenden Lehrkräften gespeichert.

## Was die Anwendung kann

Fortbildungen sind nach den drei bayerischen Ebenen gegliedert: **SchiLf**
(schulintern), **RLFB** (regional, über FIBS ausgeschrieben) und **ALP**
(zentral, Dillingen). Diese Gliederung zieht sich durch Farbgebung, Filter
und Berichte.

**Für Lehrkräfte** (öffentlich, ohne Anmeldung):

- Übersicht der kommenden Fortbildungen
- Monatskalender mit bayerischen Ferien und Feiertagen
- Suche über Titel, Beschreibung, Fach, Ort und Schlagworte — mehrere Wörter
  werden UND-verknüpft, jedes darf in einem anderen Feld stehen
- **Schnellzugriffe** für die häufigsten Fragen: nächste 4 Wochen, Online,
  Grundschule, Mittelschule, noch dieses Schuljahr
- Filter nach Schulart, Format, Organisationsform, Schlagwort,
  DigCompEdu-Kompetenzbereich und Niveaustufe — gesetzte Filter stehen als
  einzeln entfernbare Chips über der Liste
- **Leerzustand mit Auswegen**: Statt „kein Treffer" wird gezeigt, welcher
  einzelne Filter im Weg steht und was sein Wegfall brächte
- Detailseiten mit passendem Teilnahmehinweis: FIBS-Anmeldung für RLFB/ALP,
  schulinterne Organisation bei SchiLf
- Kalender-Abo (ICS) unter `/api/ics`
- **Kontakt und Fortbildungsanfragen** auf den Bezirksseiten: E-Mail an den
  zuständigen BdB öffnen, bei Fortbildungsanfragen mit vorbereiteter Vorlage.
  Die öffentlichen Adressen werden unter **Verwaltung → Kontakt & Anfragen**
  je Bezirk manuell hinterlegt. [Einrichtung nach dem Update](docs/SCHWABEN.md#update-und-anschließende-einrichtung).

**Für das Medienteam** (Verwaltungsbereich unter `/admin`):

- **Wizard** zum Anlegen: sechs geprüfte Schritte, damit keine Angabe liegen
  bleibt. Bearbeitet wird danach in einer Reiteransicht
- **Terminabgleich** beim Planen: Monatskalender mit allen bereits geplanten
  Veranstaltungen und Warnung bei Überschneidungen (siehe unten)
- **Nachbereitung**: tatsächliche Teilnehmerzahl sowie getrennte,
  protokollierte FIBS-Versandbestätigungen für Referent:innen und Teilnehmende
- **Aushang** als A4-PDF zum Ausdrucken, mit QR-Code zur Detailseite
- **Teilnahmebescheinigungen für SchiLf** als A4-PDF mit optionalen BdB-Unterschriften.
  Unter **Verwaltung → Unterschriften** können BdBs ihr eigenes Unterschriftsbild
  und die RvS die Bilder aller BdBs hinterlegen, ersetzen oder entfernen
  (PNG/JPEG, bis 750 KB und 12 Megapixel). Die Bilder werden ohne Metadaten als
  PNG in der Datenbank gespeichert und sind Bestandteil des Vollbackups.
  Nur aktive, dem Veranstaltungsbezirk zugeordnete BdBs werden berücksichtigt.
  Zum Download berechtigte Referierende erhalten die Unterschriften im PDF;
  die Bildverwaltung bleibt BdBs und RvS vorbehalten. Ohne Bild bleibt die
  Unterschriftslinie frei. Änderungen gelten nur für neue Downloads.
  Es handelt sich um eingefügte Bild-Unterschriften ohne digitales Zertifikat.
- **Änderungsverlauf** je Fortbildung
- **Schuljahres-Umschalter** über Liste, Kennzahlen und Exporte
- Listenansicht als getrennte Arbeitstabellen für Entwürfe, Eingereicht,
  veröffentlichte FIBS-Ausschreibungen, den SchiLf-Sonderweg sowie
  archivierte/abgesagte Termine
- Duplizieren wiederkehrender Formate
- **Excel-Export** und **PDF-Bericht** (nach Ebenen gegliedert, mit Summen)
- Verwaltung von Referenten, Schlagworten und Veranstaltungsorten
- Vorbereiteter FIBS-Import mit Trockenlauf

**Rollen:**

| Rolle | Darf |
|---|---|
| `RVS` (Regierung) | bezirksübergreifende Verwaltung, BdB-Zugänge, Freigaben, FIBS-Import, Rechtstexte und Betriebsfunktionen; MFA verpflichtend |
| `ADMIN` (BdB) | Fortbildungen und Stammdaten in zugeordneten Bezirken verwalten, veröffentlichen und nachbereiten; MFA verpflichtend |
| `REFERENT` | **nur eigene** Fortbildungen anlegen und **zur Freigabe einreichen**, Teilnehmerzahlen nur für eigene oder zugeordnete SchiLf nachtragen |

Referenten benötigen keine MFA. Die frühere Rolle `REDAKTEUR` entfällt.
Beim Update werden solche Konten automatisch zu BdB-Konten; Bezirkszuordnungen,
Kontostatus und eingerichtete MFA bleiben erhalten. Betroffene Konten müssen
sich anschließend neu anmelden. Referentenkonten werden nicht umgestellt.

### Freigabe und FIBS-Status

Fortbildungen durchlaufen fünf Zustände:

```
Entwurf  →  Zur Freigabe eingereicht  →  Veröffentlicht  →  Archiviert
   ↑                    │                      │
   └── zurückgewiesen ──┘                  Abgesagt
```

Referent:innen kommen im Freigabeprozess nur bis **Eingereicht** —
veröffentlicht wird ausschließlich durch die Administration. Eine bereits
freigegebene Ausschreibung können sie nicht ohne neue administrative Prüfung
ändern. Referent:innen tragen die Teilnehmerzahl weiterhin bei eigenen oder
zugeordneten SchiLf selbst nach.

Unter `/admin/freigaben` liegt die Warteschlange, älteste zuerst. Freigeben
prüft dieselben Vollständigkeitsregeln wie das direkte Veröffentlichen — fehlt
etwas, fällt der Eintrag mit einer erklärenden Notiz auf Entwurf zurück.
Zurückweisen verlangt eine Begründung, die der einreichenden Person beim
Öffnen angezeigt wird.

**Der FIBS-Eintrag ist ein eigener Schritt.** Ob eine Fortbildung tatsächlich
in FIBS erfasst ist, steht im Feld `inFibs` — bewusst nicht aus der
Lehrgangsnummer abgeleitet, weil eine Nummer vorgemerkt sein kann, bevor der
Eintrag steht. Bei RLFB und ALP ist das der Ausschreibungsschritt vor der
Anmeldung. SchiLf werden dagegen in der Regel erst nach dem Termin im Rahmen
der Nachbereitung in FIBS dokumentiert.

- **in FIBS** — dort erfasst, mit Zeitpunkt und Person festgehalten
- **FIBS-Ausschreibung offen** — bei RLFB/ALP noch nicht für die Anmeldung
  eingetragen
- **FIBS-Nachtrag nach Termin/offen** — erwarteter beziehungsweise noch zu
  erledigender SchiLf-Schritt

Die Kennzeichen erscheinen in Liste, Detailansicht und beiden Exporten. Die
Kennzahl auf dem Dashboard zählt ausschließlich veröffentlichte RLFB-/ALP-
Angebote mit noch offener FIBS-Ausschreibung. SchiLf-Nachträge sind davon
getrennt und werden nach dem Termin in der Nachbereitung geführt.

### Aushang fürs Lehrerzimmer

Jede Fortbildung lässt sich als A4-Seite ausgeben (Knopf „Aushang" in der
Detailansicht): Titel, Termin, Ort, Beschreibung, Zielgruppe, Leitung und ein
QR-Code zur öffentlichen Detailseite. Öffnet sich im Browser und ist direkt
druckbar.

**Der QR-Code ist selbst erzeugt** (`src/lib/qr.ts`) — Byte-Modus,
Reed-Solomon, alle acht Masken durchgerechnet. Keine Laufzeit-Abhängigkeit;
gestaltet mit abgerundeten Modulen und Suchern in der Hausfarbe
(`src/lib/qrZeichnen.ts`). Die Fehlerkorrektur steht auf **H (rund 30 %)`,
damit das Logo in der Mitte nichts zerstört.

> Ein selbst gebauter QR-Encoder ohne Gegenprobe wäre fahrlässig — ein Fehler
> in der Reed-Solomon-Rechnung fällt sonst erst auf, wenn im Lehrerzimmer
> niemand scannen kann. `npm test` erzeugt deshalb echte Codes und liest sie
> mit `jsqr` (reine Entwicklungs-Abhängigkeit) zurück, inklusive Nachweis,
> dass die Logo-Aussparung die Lesbarkeit nicht kostet. Genau diese Prüfung
> hat während der Entwicklung zwei Fehler gefunden.

**Logo:** Der QR-Code enthält standardmäßig die weiter.bilden-Bildmarke
(Buch mit aufsteigendem Pfeil).
Ein eigenes `public/logo.png` (oder `.jpg`/`.jpeg`) hat Vorrang. Logo und
Schriften der Teilnahmebescheinigungen werden auch im Docker-Image mitgeführt.
Die gedruckte Portaladresse bleibt links vom QR-Code; der vollständige Link
steckt im QR-Code und im anklickbaren PDF-Link. Titel und Ortsangaben werden
vor dem Zeichnen vermessen und bei Bedarf kompakter gesetzt. Die Beschreibung
erscheint als Auszug, wenn der Platz auf einer A4-Seite nicht reicht.

`npm run test:aushang` prüft auch die gestalteten QR-Codes mit echtem Logo
gegen einen Decoder. Favicons (ICO, SVG, PNG und Apple-Touch-Icon) stehen
statisch im HTML-Kopf und werden unabhängig von der Datenbank ausgeliefert.

### Teilnahmebescheinigungen für SchiLf

In freigegebenen und archivierten SchiLf sowie in der Nachbereitung steht
„Teilnahmebescheinigungen“ bereit. Referierende dürfen nur ihre eigenen oder
zugeordneten Veranstaltungen innerhalb ihres Bezirksbereichs aufrufen; BdBs
bleiben auf ihre Bezirke beschränkt. Der PDF-Download prüft dies erneut.

Die Anzahl ist von 1 bis 100 frei wählbar. Vorgeschlagen wird die gemeldete
Teilnehmerzahl, sonst die geplante Platzzahl (höchstens 100). Die PDF enthält
bereits ein A4-Blatt pro Exemplar: alle Seiten mit **einer Kopie** drucken.
Die Vorbereitung ist auch vor dem Termin möglich; Namen werden vor Ort
handschriftlich eingetragen. Es werden keine Teilnehmernamen gespeichert.

Logo, Schrift, Veranstaltungsdaten und die Namen aller aktiven BdBs des
Veranstaltungsbezirks werden automatisch eingesetzt. Unter den Unterschriftslinien
stehen die BdB-Namen; digitale Unterschriften werden nicht hinterlegt. Fehlende
BdB-Namen oder Zuständigkeiten ergänzt die RvS unter „Bezirke und BdBs“.
Ohne vollständige BdB-Angaben wird keine Bescheinigung ausgegeben.
Referentennamen erscheinen wie beim Aushang nur mit gültiger Namensfreigabe.
Korrigierte Endzeiten werden beim nächsten Download direkt berücksichtigt.
Der FIBS-Versandvermerk wird durch einen Download nicht gesetzt.

Die lokalen PDF-Ressourcen und ihre Quellen/Lizenzen liegen unter
`src/assets/teilnahmebescheinigung/` und werden beim Build mit ausgeliefert.
Der Download benötigt keine neue Datenbankmigration und keine externen Abrufe.
Prüfung: `npm run test:bescheinigungen`.

### Änderungsverlauf

Am Ende jeder Detailseite steht, wer wann was gemacht hat: angelegt,
eingereicht, freigegeben, zurückgewiesen, FIBS-Eintrag gesetzt, Teilnehmerzahl
gemeldet. Die Daten stammen aus dem Protokoll, das ohnehin für die
Rechenschaftspflicht geschrieben wird (Art. 5 Abs. 2 DSGVO).

### Terminabgleich

Beim Anlegen und Bearbeiten zeigt das Formular unter den Datumsfeldern den
Monat mit allen bereits geplanten Veranstaltungen sowie die Termine des
gewählten Tages. Überschneidungen werden in zwei Stufen gemeldet:

| Stufe | Fall |
|---|---|
| **Konflikt** (rot) | Der Ort ist zur selben Zeit schon belegt |
| **Konflikt** (rot) | Eine gewählte Referentin oder ein Referent ist am selben Tag schon gebucht |
| **Hinweis** (gelb) | Am selben Tag läuft eine andere Veranstaltung — auch ohne Zeitüberschneidung, weil beide um dieselben Lehrkräfte konkurrieren |

Beides sind Warnungen, keine Sperren: Ein bewusst parallel angesetztes Angebot
für eine andere Schulart kann sinnvoll sein.

Der Abgleich liest bewusst **über alle Veranstaltungen hinweg**, auch über die
anderer Personen — sonst könnten Referenten nicht planen. Im internen
Planungskalender sind Datum, Uhrzeit, Ort, Titel und Beschreibung sichtbar;
persönliche Kontaktdaten werden dort nicht geladen. Der Sonderfall ist in
`src/actions/terminumfeld.ts` dokumentiert; ein Online-Ort (ViKo) kollidiert
nie, der lässt sich beliebig oft parallel belegen.

Für den Zugang gibt es zwei Wege: Bereits im Verzeichnis angelegte Personen
bekommen einen persönlichen, einmalig verwendbaren Einladungslink mit 14 Tagen
Laufzeit. Für neue Personen kann die Verwaltung einen allgemeinen Link erzeugen,
der 30 Tage gültig und wiederverwendbar ist. Darüber werden ausschließlich
Konten mit der Rolle `REFERENT` angelegt; selbst registrierte Namen sind nicht
automatisch öffentlich sichtbar. Klartext-Tokens liegen nie in der Datenbank,
und ein neu erzeugter allgemeiner Link ersetzt den bisherigen. Es ist bewusst
**kein Mailserver** eingerichtet, statt einen vorzutäuschen.

Danach steht unter `/admin/kalender` ein gemeinsamer Planungskalender zur
Verfügung: Alle relevanten Termine sind dort mit Datum, Uhrzeit, Ort, Titel und
Beschreibung sichtbar. Persönliche Kontaktdaten anderer Referenten werden
nicht angezeigt.

Vergangene, veröffentlichte oder archivierte Termine bleiben im internen
Fortbildungskatalog durchsuchbar. Die aktuelle Filterung lässt sich als
gestaltetes PDF oder als filter- und sortierbare Excel-Arbeitsmappe exportieren.
Referenten sehen und exportieren dabei nur ihre eigenen Termine.

Freie Schlagworte werden direkt im Fortbildungsformular mit Enter oder Komma
angelegt. Schon vorhandene Begriffe erscheinen beim Tippen als Vorschläge und
werden in einheitlicher Schreibweise wiederverwendet. Ein `#` ist nicht Teil
des Schlagworts: Abgerundete Chips mit Schlagwort-Symbol grenzen die Begriffe
klar voneinander ab, ohne Zeichen in Suche und Export mitzuschleppen.

Nach einem Termin erscheint er bis zu 400 Tage in der Nachbereitung. Die
Administration trägt Teilnehmerzahlen für alle Organisationsformen ein,
vermerkt dort den FIBS-Nachtrag einer SchiLf und bestätigt anschließend
getrennt den FIBS-Versand an Referent:innen und Teilnehmende.
Referent:innen sehen dort ausschließlich eigene oder zugeordnete SchiLf und
können deren Teilnehmerzahl nachtragen und die tatsächliche Endzeit korrigieren.

Unter `/admin/auswertung` steht eine Fortbildungsbilanz mit Schuljahres-,
Zeitraum-, Referenten-, Format- und Organisationsformfilter bereit. Sie zeigt
Veranstaltungen und Teilnahmen je Referent und Termin sowie Verteilungen nach
Monat, Fortbildungsart, Format und DigCompEdu-Niveaustufe. Die Regierung sieht
alle Bezirke, BdBs ihre zugeordneten Bezirke und Referenten ihren bestehenden
Zugriffsbereich. Derselbe Umfang gilt für den Excel-Auswertungsbogen; eine
Druckansicht ermöglicht auch das Speichern als PDF über den Browser.

Teilnahmen zählen nur beendete, veröffentlichte oder archivierte Termine mit
gemeldeter Teilnehmerzahl. Fehlende Meldungen bleiben unbekannt, gemeldete
Nullwerte zählen als Meldung. Auslastung und Durchschnitt verwenden nur
Termine mit Meldung. Gemeinsame Veranstaltungen erscheinen bei jedem
Referenten vollständig, in der Gesamtbilanz aber nur einmal. Deshalb sind
Referentenzeilen nicht addierbar. Es werden keine individuellen Teilnehmer
erfasst; eine Zahl unterschiedlicher Personen lässt sich daraus nicht ableiten.

## Technik

| Baustein | Wahl |
|---|---|
| Framework | Next.js 16 (App Router, React 19, TypeScript) |
| Styling | Tailwind CSS v4, shadcn-Komponenten auf `@base-ui/react` |
| Datenbank | PostgreSQL 16 über Prisma |
| Validierung | zod — ein Schema für Formular und Server Action |
| Mutationen | Server Actions (kein eigenes API-Backend) |
| Anmeldung | JWT im httpOnly-Cookie (`jose`), Passwort-Hash mit bcrypt |
| Rich-Text | Tiptap, serverseitig auf eine Element-Allowlist gefiltert |
| Export | ExcelJS (XLSX), eigener ICS-Feed |

> Dieses Projekt läuft auf einer Next.js-Fassung mit Abweichungen vom
> Trainingswissen gängiger Assistenten. Vor Änderungen an Next-spezifischem
> Code die lokale Dokumentation unter `node_modules/next/dist/docs/` lesen —
> siehe `AGENTS.md`. Bekannt: Die frühere `middleware.ts` heißt in Next 16
> **`proxy.ts`**.

## Einrichtung

Voraussetzung: Node.js 22+ und ein erreichbares PostgreSQL 16.

```bash
npm install
cp .env.example .env
```

In der `.env` mindestens setzen:

- `DATABASE_URL`
- `JWT_SECRET` — erzeugen mit `openssl rand -base64 48`
- `MFA_ENCRYPTION_KEY` — separat mit `openssl rand -base64 48` erzeugen und sichern
- `APP_BASE_URL` — die Adresse, unter der Nutzer die Anwendung aufrufen
- `SEED_ADMIN_EMAIL` und `SEED_ADMIN_PASSWORD`

Datenbank anlegen und befüllen:

```bash
createdb fortbildungen_uamm
npm run db:migrate
npm run db:seed
npm run dev
```

Die Anwendung läuft dann auf <http://localhost:3000>, der Verwaltungsbereich
unter `/admin` (Anmeldung mit den Seed-Zugangsdaten — **Passwort danach
ändern**).

### Nützliche Skripte

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklungsserver |
| `npm run build` | Produktionsbau |
| `npm run typecheck` | TypeScript prüfen |
| `npm run lint` | ESLint |
| `npm run db:migrate` | Migration erzeugen und anwenden |
| `npm run db:seed` | Stammdaten einspielen (idempotent) |
| `npm run db:studio` | Prisma Studio |

## Was vor dem Produktivbetrieb noch zu tun ist

1. **Veröffentlichungspflichten** — Niveaustufe, mindestens eine
   DigCompEdu-Kompetenz und mindestens ein Referent sind Pflicht, sobald eine
   Fortbildung veröffentlicht wird. Als **Entwurf** lässt sich jederzeit
   unvollständig zwischenspeichern; sonst ginge angefangene Arbeit verloren.
   Zu ändern in `VEROEFFENTLICHUNGS_PFLICHTEN`
   (`src/lib/validation/fortbildung.ts`).
2. **Impressum und Datenschutzerklärung** — Platzhalter. Unter `/admin/texte`
   durch die geprüften Fassungen ersetzen.
3. **Schulferien** — siehe unten.
4. **FIBS-Import** — siehe unten.

Neue Installationen starten mit einem Online-Veranstaltungsort. Das eigene
Schulverzeichnis wird im Installationsassistenten oder unter `/admin/orte`
importiert. Optional enthält `SCHULAMT_STARTPROFIL=uamm` beim allerersten Seed
die bisherige UAMM-Schulliste (Quelle und Stand in `prisma/seed-data/orte.ts`).

## Erstinstallation für ein anderes Schulamt

1. Eine eigene Installation mit eigener PostgreSQL-Datenbank bereitstellen.
   `.env.example` nach `.env` kopieren, Datenbankzugang, `JWT_SECRET`, `MFA_ENCRYPTION_KEY`,
   öffentliche `APP_BASE_URL` und das erste Administrationskonto setzen.
   `SCHULAMT_STARTPROFIL=neutral` beibehalten.
2. `npm run db:deploy` und `npm run db:seed` ausführen, die Anwendung bauen
   und starten. Der Assistent setzt eine erreichbare Datenbank und das
   Administrationskonto voraus; er erfragt keine Betriebsgeheimnisse im Browser.
3. Unter `/login` anmelden und im Konto die Zwei-Faktor-Authentifizierung
   einrichten. Wiederherstellungscodes sicher verwahren. Anschließend führt
   der erste Aufruf von `/admin` zum Installationsassistenten unter `/admin/einrichtung`.
4. **Schulamt:** amtliche Bezeichnung, Kurzname, Region, Überschrift und
   Pflicht-Schlagworte speichern. Zielgruppe und Angebotsregion erzeugen
   automatisch die Einleitung: „Suche für das neue Fortbildungsangebot für
   [Zielgruppe] in [Angebotsregion].“ Namen erscheinen auch in Navigation,
   Metadaten, Kalender und Exporten.
5. **Schulen:** CSV-Vorlage und KI-Arbeitsauftrag herunterladen, mit einem
   amtlichen Schulverzeichnis befüllen, Vorschau prüfen und übernehmen.
   Der Import kann übersprungen und später nachgeholt werden.
6. **Rechtstexte:** Impressum und Datenschutzerklärung durch die geprüften
   Fassungen des Schulamts ersetzen und jeweils speichern.
7. **Abschluss:** Angaben prüfen und die Einrichtung abschließen. Alle
   Einstellungen bleiben später unter „Einrichtung“ bearbeitbar. Der
   Assistent kann dort erneut geöffnet werden.

Ein eigenes Logo für PDF-Aushänge kann als `public/logo.png` oder
`public/logo.jpg` vor dem Image-Build hinterlegt werden. FIBS-Import und
Kontaktadresse werden weiterhin über die dokumentierten Betriebsvariablen
gesteuert. Pflicht-Schlagworte werden serverseitig ergänzt; neu als Pflicht
markierte Begriffe werden für die FIBS-Suche aktiviert. Entfernte Pflichtbegriffe
bleiben in historischen Veranstaltungen erhalten, verlieren aber ihre
Pflicht- und FIBS-Suchmarkierung. Weitere Suchbegriffe sind unter „Schlagworte“
pflegbar. Die Konfiguration liegt in `SystemSetting`; es ist keine neue
Datenbankmigration erforderlich.

**Bestehende UAMM-Installationen:** Ohne gespeichertes Schulamtsprofil gelten
die bisherigen Angaben mit dem aktualisierten Startseitentext. Bestehende
Installationen werden nicht in den Assistenten gezwungen. Wiederholtes Seeden
überschreibt weder gespeicherte Profile noch gepflegte Schuladressen und
fügt nachträglich keine UAMM-Schulen in andere Profile ein. Kalender-UIDs
bleiben stabil, auch wenn der Schulamtsname geändert wird.

### CSV-Schulimport

Die Vorlage liegt unter `public/vorlagen/schulen.csv`, der KI-Arbeitsauftrag
unter `public/vorlagen/schulen-ki-auftrag.md`. Die Vorlage enthält bewusst
keine Beispielschule, die versehentlich importiert werden könnte.

```csv
schulnummer;name;strasse;ort
```

`name` und `ort` sind Pflichtfelder, `schulnummer` und `strasse` optional.
`ort` enthält den Ortsnamen ohne Postleitzahl. Schulnummern sind Textwerte;
führende Nullen bleiben erhalten. Unterstützt werden UTF-8 (auch mit BOM),
Semikolon oder Komma, LF/CRLF und korrekt zitierte Feldinhalte. Grenze:
500 Schulen und 128 KB je Datei. Unbekannte Spalten, doppelte Schulen,
widersprüchliche Schulnummern und mehrdeutige Zuordnungen verhindern die
gesamte Übernahme; es gibt keinen stillen Teilimport.

Vorhandene Orte werden zuerst per Schulnummer, sonst über Name und Ort
zugeordnet. Leere optionale Felder löschen keine Angaben. Stillgelegte Orte
bleiben stillgelegt, fehlende CSV-Zeilen werden nicht gelöscht. Änderungen
gelten auch für verknüpfte Veranstaltungen; deren Anzahl erscheint in der
Vorschau. Die Übernahme prüft Datei und Bestand erneut und erfolgt in einer
Transaktion. Regierung und BdBs können importieren; Referenten
haben keinen Zugriff. Die Schulamtskonfiguration ist ausschließlich für
Administratoren zugänglich.

Vor der Vorschau ist das zuständige Schulamt auszuwählen. Regierung und BdBs
sehen ihre berechtigten aktiven Schulämter; beide Import-Aktionen prüfen diese
Berechtigung erneut. Die Auswahl ist Bestandteil der Vorschau-Prüfsumme.
Die Schule speichert ihre Zuordnung in `Veranstaltungsort.schulamtId` als
Relation zu `Bezirk`. Ein Import in ein anderes Schulamt wird als Konflikt
abgewiesen. Das gemeinsame Ortsverzeichnis zeigt die Schulamtszuordnung an;
beim einzelnen Anlegen ist ebenfalls eine Auswahl möglich.

Die Migrationen vom 09.11.2026 ergänzen das Feld und Augsburg-Land. Sie ordnen
nur die 52 bekannten UAMM-Schulen des ursprünglichen Seeds anhand von Name
und Ort zu und ergänzen 51 eindeutige Schulnummern. Andere Bestandsorte bleiben
zunächst ohne Schulamt. Bestehende Werte werden nicht überschrieben.
Der gemeinsame Altort „Grund- und Mittelschule Memmingerberg“ bleibt mit seinen
Fortbildungen erhalten; die amtliche Importdatei führt die beiden Schulen
unter getrennten Nummern. Es gibt keine automatische Aufteilung alter Termine.
`Fortbildung.veranstaltungsortId` und `Fortbildung.bezirkId` werden weder von
diesen Migrationen noch vom Schulimport verändert. Eine Schulamtszuordnung
der Schule ändert nicht den Ausschreibungsbezirk ihrer Veranstaltungen.

Importdateien mit Quellenhinweisen liegen unter
`outputs/schulimport-augsburg-land/` (64 Schulen) und
`outputs/schulimport-memmingen-unterallgaeu/` (53 Schulen).
Vor dem Start der neuen Version wie üblich `npm run db:deploy` und
`npm run db:generate` ausführen. Die Dateien anschließend mit dem jeweils
passenden Schulamt in der Vorschau prüfen und übernehmen.

`scripts/schulimportDatenbankPruefungen.cjs` prüft die echten Migrationen und
Server Actions einschließlich unveränderter Fortbildungsdaten. Der Test
akzeptiert ausschließlich eine leere Wegwerf-Datenbank `schulimport_test`
mit Benutzer `schulimporttest`, Port `54339` und Unix-Socket unter
`/tmp/schulimport-pruefung`. Aufruf mit
`DATABASE_URL='postgresql://schulimporttest@localhost:54339/schulimport_test?host=/tmp/schulimport-pruefung' npm run test:schulimport:db`.

## Bayerische Ferien und Feiertage

`src/lib/ferien.ts` enthält beides:

- **Feiertage** werden berechnet (Gaußsche Osterformel, davon abgeleitet
  Karfreitag, Ostermontag, Christi Himmelfahrt, Pfingstmontag, Fronleichnam;
  dazu die festen bayerischen Feiertage und der unterrichtsfreie Buß- und
  Bettag). Das gilt unbegrenzt in die Zukunft.
- **Schulferien** werden je Schuljahr behördlich festgelegt und sind daher
  **nicht** berechenbar. Gepflegt sind die Schuljahre **2025/2026** bis
  **2029/2030**, einschließlich der Sommerferien 2030 bis zum **09.09.2030**.
  Grundlage ist die amtliche Ferienordnung (BayMBl. 2022 Nr. 747), abgeglichen
  am 01.09.2026.

Fällt ein Termin in Ferien, auf einen Feiertag oder aufs Wochenende, zeigt das
Erfassungsformular direkt beim Eingeben eine Warnung — bewusst als Hinweis,
nicht als Sperre: Ein Studientag in den Ferien kann gewollt sein, ein
Zahlendreher im Datum nicht. Im Kalender sind Ferientage und Feiertage
farblich hinterlegt.

Liegt ein Datum jenseits des gepflegten Zeitraums, sagt die Anwendung das
ausdrücklich, statt stillschweigend „keine Ferien" anzunehmen.

**Zum Nachpflegen:** Sobald das Staatsministerium neue Termine veröffentlicht
(<https://www.km.bayern.de/termine/ferien-und-feiertage>), das Schuljahr in
`FERIEN_NACH_SCHULJAHR` in `src/lib/ferien.ts` ergänzen. Mehr ist nicht nötig —
Kalender, Warnung und Hinweistexte ziehen automatisch nach.

## DigCompEdu Bavaria

Der Seed unter `prisma/seed-data/digcomp.ts` enthält alle sechs amtlichen
Kompetenzbereiche und alle **22 Teilkompetenzen** samt Kurzbeschreibungen. Die
Bezeichnungen wurden am 01.09.2026 mit der offiziellen Fassung des Bayerischen
Staatsministeriums abgeglichen; es gibt keine vorläufigen Einträge mehr. Die
Niveaustufen entsprechen der FIBS-Gruppierung **I/II**, **III/IV** und
**V/VI**; ältere Einzelwerte III oder IV werden durch die Datenmigration in
III/IV zusammengeführt.

## Datum und Zeitzone

Alle Zeitpunkte liegen in PostgreSQL als `TIMESTAMPTZ(3)` vor und werden als
UTC-Zeitpunkte verarbeitet. Anzeige, Formulare, Dateinamen und Kalendertage
werden ausschließlich über `src/lib/datetime.ts` in `Europe/Berlin`
umgerechnet. Die Migration auf `TIMESTAMPTZ` interpretiert bestehende
`TIMESTAMP`-Werte ausdrücklich als UTC, damit sich vorhandene Termine nicht
verschieben.

## Ausschreibungen für FIBS vorbefüllen

Bei veröffentlichten RLFB- und ALP-Angeboten mit offener FIBS-Ausschreibung
steht der Administration auf der Detailseite **Für FIBS kopieren** zur
Verfügung. Der [lokale FIBS-Vorbefüller](scripts/fibs-browser/README.md) übernimmt
die Daten in den geöffneten FIBS-Schritt für Rahmendaten, Schularten,
Verschlagwortung oder DigCompEdu. Die Prüfung und das Speichern erfolgen in FIBS.

## FIBS-Import

Vorbereitet unter `src/lib/fibs/`, standardmäßig **abgeschaltet**
(`FIBS_IMPORT_ENABLED=false`).

Eine offizielle FIBS-Schnittstelle steht dem Schulamt nach eigener Anfrage
nicht zur Verfügung. Angeboten wird lediglich eine Einbettung per iframe. Die
Anwendung nutzt diese bewusst nicht: Ein iframe würde eine Verbindung zu einem
Drittdienst in das öffentliche Frontend bringen, die CSP und die zugesagte
Datensparsamkeit aufweichen und sich kaum in Suche, Filter und Freigabeworkflow
integrieren lassen. Deshalb bleibt FIBS das verbindliche Anmeldesystem und wird
von jeder Ausschreibung gezielt verlinkt.

So funktioniert es:

1. Unter `/admin/schlagworte` markieren, mit welchen Begriffen gesucht wird.
2. Unter `/admin/import` einen **Trockenlauf** starten. Die Vorschau zeigt, was
   angelegt oder aktualisiert würde — geschrieben wird nichts.
3. Erst das ausdrückliche Häkchen „Treffer wirklich übernehmen" schreibt
   (nur mit Administrationsrechten). Übernommene Lehrgänge landen als
   **Entwurf**, nicht direkt im Frontend.

Schutzregeln: Deduplizierung über die Lehrgangsnummer; ein Datensatz, den die
Verwaltung selbst angelegt hat (`quelle = MANUELL`), wird **nie** überschrieben;
jeder Lauf wird protokolliert.

> **Rechtlicher Hinweis.** Automatisiertes Auslesen von FIBS kann den
> Nutzungsbedingungen des Bayerischen Staatsministeriums bzw. der ALP Dillingen
> widersprechen. Vor dem Scharfschalten die Nutzungsbedingungen prüfen — die
> `robots.txt` prüft die Anwendung selbst und bricht bei einem Verbot ab.
> Besser als das Auslesen der Webseite ist eine offizielle Exportmöglichkeit;
> danach sollte bei der ALP gefragt werden. Die Architektur ist so geschnitten,
> dass dafür nur `src/lib/fibs/client.ts` und `parser.ts` getauscht werden.
>
> Solange der Import aus ist, arbeitet der Trockenlauf mit der Beispieldatei
> `src/lib/fibs/fixtures/suchergebnis.html`. Damit lässt sich die ganze Kette
> testen, ohne FIBS anzufassen.

## Datenschutz

Die Anwendung ist auf Datensparsamkeit ausgelegt:

- **Keine Teilnehmerdaten.** Die Anmeldung läuft für RLFB/ALP über FIBS;
  SchiLf-Teilnahmen werden schulintern organisiert und ebenfalls nicht in
  dieser Anwendung als Personenliste gespeichert.
- **Referentinnen und Referenten:** E-Mail-Adresse, Organisation und Notizen
  bleiben intern; Telefonnummern werden nicht mehr erfasst. Öffentlich erscheint
  nur der selbst freigegebene Name (`src/lib/namensfreigabe.ts`). Auch Konten,
  Sicherheitsnachweise und Veranstaltungszuordnungen enthalten personenbezogene Daten.
- **Keine Drittdienste.** Schriften werden selbst gehostet, es gibt kein
  Analytics, keine CDNs, keine eingebetteten Inhalte. Durchgesetzt über die
  Content-Security-Policy in `next.config.ts` (`default-src 'self'`).
- **Kein Cookie-Banner nötig** — es gibt nur ein technisch notwendiges
  Sitzungs-Cookie für den Verwaltungsbereich.
- **Löschkonzept** (`src/lib/retention.ts`): Nach 400 vollständigen Kalendertagen
  nach Schuljahresende endet der reguläre Zugriff auf Fortbildungsdaten. Die
  Löschung setzt eine bestätigte externe Archivübernahme voraus. Anwendungs-
  und FIBS-Importprotokolle werden nach 365 Tagen gelöscht. Läuft automatisch
  (`src/lib/scheduler.ts`); der letzte Lauf ist unter `/admin/texte` einsehbar.
- **Protokollierung** von Anlegen, Ändern, Löschen, Anmeldung und Import
  (Rechenschaftspflicht, Art. 5 Abs. 2 DSGVO) — bewusst ohne Kopie der Daten
  selbst.

Alternativ zum eingebauten Zeitgeber lässt sich der Löschlauf extern anstoßen:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://<host>/api/cron/cleanup
```

## Betrieb

### Fertiges Container-Image aus GitHub

Bei jedem Push auf `main` baut `.github/workflows/container.yml` ein
Multi-Arch-Image für AMD64 und ARM64 und veröffentlicht es unter:

```text
ghcr.io/bastimuensch/fortbildungenuamm:latest
```

Zusätzlich gibt es für jeden Stand ein unveränderliches Tag in der Form
`sha-<commit>`. Git-Tags wie `v1.2.3` erzeugen außerdem die Image-Tags `1.2.3`
und `1.2`.

Ist das GHCR-Paket privat, muss sich der Server einmal mit einem GitHub-Token
mit der Berechtigung `read:packages` anmelden:

```bash
echo "$GHCR_TOKEN" | docker login ghcr.io -u BastiMuensch --password-stdin
```

Für den Produktionsbetrieb genügt danach:

```bash
docker compose pull app db
docker compose up -d --no-build
docker compose ps
```

Die App wendet beim Start automatisch alle Prisma-Migrationen an. Das
PostgreSQL-Volume `pgdaten` bleibt beim Austausch des App-Containers erhalten.

Danach einmalig die Stammdaten und den ersten Admin aus der `.env` einspielen:

```bash
set -a
. ./.env
set +a

docker compose exec \
  -e "SEED_ADMIN_EMAIL=$SEED_ADMIN_EMAIL" \
  -e "SEED_ADMIN_PASSWORD=$SEED_ADMIN_PASSWORD" \
  -e "SEED_ADMIN_NAME=$SEED_ADMIN_NAME" \
  app npx prisma db seed

unset SEED_ADMIN_EMAIL SEED_ADMIN_PASSWORD SEED_ADMIN_NAME
```

Der App-Container hört intern weiterhin auf Port `3000`; Docker veröffentlicht
ihn standardmäßig unter `127.0.0.1:3001` auf dem Server. Ein auf demselben
Host laufender Reverse Proxy beziehungsweise Newt im Host-Netz erreicht ihn
unter `http://127.0.0.1:3001`. Ein Proxy in einem getrennten Container kann
über ein gemeinsames Docker-Netz `http://app:3000` verwenden.

Wenn Newt bisher die LAN-IP des Servers auf Port `3001` anspricht, in der `.env`
`APP_BIND_IP` auf diese LAN-IP setzen. Mit `APP_BIND_IP=0.0.0.0` bleibt die
Freigabe auf allen IPv4-Schnittstellen wie bei älteren Installationen erhalten.
Das Newt-Ziel bleibt dabei unverändert. Die Einstellung wird bei einem Git-Update
nicht überschrieben. Nach außen gehört ein Reverse Proxy mit TLS davor.
HSTS ist gesetzt, die Anwendung geht also von HTTPS aus.
In `APP_BASE_URL` muss die öffentlich sichtbare HTTPS-Adresse stehen,
nicht das interne Newt/Pangolin-Ziel. Docker Compose verlangt diesen Wert
ausdrücklich, damit Registrierungslinks nie unbemerkt auf `localhost` zeigen.

Sitzungscookies sind im Produktionscontainer standardmäßig nur über HTTPS
gültig (`SESSION_COOKIE_SECURE=true`). `APP_BASE_URL` bleibt die öffentliche
HTTPS-Adresse. Nach Änderungen der Umgebungswerte den App-Container neu erstellen:

```bash
docker compose up -d --no-build --force-recreate app
```

Vor dem Update bestehender Installationen den separaten `MFA_ENCRYPTION_KEY`
setzen und `APP_BIND_IP` passend zur bestehenden Proxy-Verbindung konfigurieren.
Die Inbetriebnahme von Archiv und verschlüsselter Datensicherung beschreibt
[die Betriebsanleitung](docs/datenschutz/INBETRIEBNAHME.md).

Die Portzuordnung ist direkt in `docker-compose.yml` hinterlegt. Eine lokale
`docker-compose.override.yml` ist für den Betrieb auf Port `3001` nicht nötig.
Mit den folgenden Befehlen lässt sich auf dem Server vor dem Start prüfen,
welche Konfiguration und Images Docker Compose tatsächlich verwendet:

```bash
docker compose config
docker compose config --images
```

Die Image-Liste muss `ghcr.io/bastimuensch/fortbildungenuamm:latest` und
`postgres:16-alpine` enthalten. Fehlt das App-Image, zuerst mit
`git pull --ff-only` sicherstellen, dass die aktuelle `docker-compose.yml` aus
diesem Repository verwendet wird.

Für ein späteres Update muss auf dem Server kein Node.js-Build mehr laufen:

```bash
git pull --ff-only
docker compose pull app db
docker compose up -d --no-build
docker compose ps
docker compose logs --tail=100 app
```

Soll das Image ausnahmsweise direkt auf dem Server gebaut werden, bleibt dies
weiterhin möglich:

```bash
docker compose up -d --build
```

## Lizenz

Noch nicht festgelegt.
