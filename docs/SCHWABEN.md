# Betrieb für Schwaben

Die Anwendung verwaltet einen gemeinsamen öffentlichen Kalender. Jede Fortbildung
hat genau einen Ausschreibungsbezirk. BdBs (`ADMIN`) und Schulämter (`SCHULAMT`) sehen
nur ihre zugeordneten Bezirke. Referentinnen und Referenten können nur für die
an ihrem Referenteneintrag zugeordneten Bezirke ausschreiben. Die RvS (`RVS`)
hat den Gesamtzugriff und verwaltet Bezirke sowie BdB-Zuständigkeiten.

## Migration des bisherigen UAMM-Bestands

Die Migration `20260922090000_bezirke` legt den festen Legacy-Bezirk
`00000000-0000-4000-8000-000000000001` mit dem Namen
„Memmingen-Unterallgäu“ an. Bestehende Fortbildungen, Referenten,
Registrierungslinks sowie ADMIN- und damalige REDAKTEUR-Konten werden diesem Bezirk
zugeordnet. Die Pflichtschlagworte aus dem bisherigen Schulamtsprofil werden übernommen;
ohne gespeichertes Profil gelten `UAMM` und `Medienteam-UAMM` als Ausgangswerte.

Als einmaliger Bootstrap wird das älteste aktive ADMIN-Konto zur RvS
hochgestuft. Weitere ADMIN-Konten bleiben BdBs. Vor dem Einspielen sollte
geprüft werden, ob dieses älteste Konto tatsächlich die RvS-Verantwortung
übernehmen soll; bei abweichendem Bedarf ist die Rolle nach der Migration in
der Datenbank gezielt zu korrigieren. Der Seed-Zugang wird ebenfalls als RvS
angelegt.

Die Migration `20260930160000_redaktion_zu_bdb` führt bestehende Redaktionskonten
in die BdB-Rolle (`ADMIN`) über. Bezirkszuordnungen, Kontostatus und MFA-Daten
bleiben erhalten; bestehende Sitzungen enden und erfordern eine neue Anmeldung.

## Rolle Schulamt

Neben RvS, BdB (`ADMIN`) und Referent gibt es die Rolle `SCHULAMT`. Sie ist wie
der BdB an Bezirke gebunden und sieht und verwaltet dort alles: Fortbildungen
aller Referenten des Schulamts einschließlich der BdB- und RefNetz-Angebote,
Freigaben, Nachbereitung, Orte, Kontaktadresse und Berichte. MFA ist Pflicht.
Auf Teilnahmebescheinigungen unterschreiben die BdBs des Bezirks; nur wo es
keinen aktiven BdB gibt, unterschreibt das Schulamt. Unter **Unterschriften**
hinterlegt jedes BdB- und Schulamtskonto seine eigene Unterschrift.

Die RvS lädt Schulamtskonten unter **Bezirke, BdBs & Schulämter** ein und wählt
dabei die Rolle. Sie kann ein Konto dort auch zwischen BdB und Schulamt
umstellen; laufende Sitzungen enden dabei. Beim Hochstufen eines Referenten
wählt sie ebenfalls BdB oder Schulamt.

Ein Schulamt legt seine Referentinnen und Referenten selbst an und verwaltet
deren Zugang ohne die RvS: Zugangslink erzeugen, Passwort zurücksetzen, Zugang
entziehen. Weil ein Zugangslink die Kontrolle über das ganze Konto gibt, gilt
das nur für reine Referentenkonten, die ausschließlich den eigenen Bezirken des
Schulamts zugeordnet sind. Für Personen, die auch für ein anderes Schulamt
arbeiten, bleibt die RvS zuständig. Die Schaltfläche erscheint nur bei Personen,
für die das Schulamt zuständig ist. Wer einen Zugangslink öffnet, kann sich als
die Person anmelden; der Link gehört deshalb nur an die Person selbst. Jede
Erzeugung wird protokolliert. BdBs nutzen weiterhin den Registrierungslink.

## Schulamtsstatistik

Unter **Berichte & Katalog → Schulamtsstatistik** entsteht die Jahresmeldung der
Lehrerfortbildung an die Regierung je Kalenderjahr (nicht Schuljahr) in vier
Teilen: Bogen „Fortbildungsveranstaltungen der Staatlichen Schulämter“,
„Allgemeine Übersicht“, Bogen „Schulinterne Lehrerfortbildung“ und die Liste
der lokalen Fortbildungen zum Thema Inklusion. RvS, BdB und Schulamt dürfen
ansehen und pflegen, BdB und Schulamt nur für ihre Bezirke. Der Excel-Export
folgt dem Aufbau der Bögen der Regierung.

- **Was zählt:** beendete RLFB (Bogen der Schulämter) und SchiLf mit Beginn im
  Kalenderjahr, sofern freigegeben oder archiviert. Aus FIBS übernommene
  Entwürfe zählen ebenfalls, weil sie in FIBS bereits ausgeschrieben waren.
  Abgesagte Veranstaltungen und ALP-Lehrgänge zählen nicht.
- **Zeile:** Entweder ausdrücklich an der Veranstaltung gewählt oder aus ihren
  Schlagworten abgeleitet. Jedes Schulamt ordnet dazu auf der Statistikseite
  eigene Schlagworte den Zeilen zu. Passen die Schlagworte zu mehreren Zeilen,
  wird nicht geraten: Die Veranstaltung bleibt ohne Zeile und ist als
  mehrdeutig markiert. Veranstaltungen ohne Zeile fehlen in den Bögen und
  werden als offen ausgewiesen.
- **Dauer:** am selben Tag bis fünf Stunden ein Halbtag, sonst ein Tag; über
  mehrere Tage die Zahl der Kalendertage. Je Veranstaltung in halben Tagen
  überschreibbar, etwa 1,5 für drei Nachmittage. Geschätzte Dauern über fünf
  Tagen (typisch: Reihe mit freien Tagen dazwischen) werden zur Prüfung
  angezeigt. Halbe Tage stehen im Bogen in der nächsten vollen Spalte.
- **SchiLf „mehrtägig“:** jede Veranstaltung an mehreren Kalendertagen und jeder
  Nachtrag mit „an mehreren Terminen“, auch wenn alles zusammen nur einen Tag
  ergibt. „Davon am Wochenende“ zählt Veranstaltungen mit Beginn Samstag oder
  Sonntag.
- **Dubletten:** Gleiches Schulamt, gleicher Bogen, gleicher Tag und gleicher
  (oder enthaltener) Titel gelten als dieselbe Veranstaltung. Ist eine davon
  von Hand gepflegt, zählt nur diese; der FIBS-Entwurf bleibt sichtbar, zählt
  aber nicht. Zwei gepflegte Einträge werden nur markiert.
- **Kurseinheiten:** Teilnehmende × Tage, ein Halbtag zählt 0,5 (Vorgabe
  „Berechnung der Kurseinheiten“). Ohne Teilnehmerzahl zählt eine Veranstaltung
  mit 0 und wird als offen ausgewiesen.
- **Nachträge:** von Hand gepflegte Zeilen für Veranstaltungen außerhalb des
  Portals, etwa von Schulen gemeldete SchiLf. Gleich lange Veranstaltungen
  einer Zeile lassen sich zusammenfassen.

Die Migration `20261214120000_schulamt_statistik` ergänzt drei optionale Felder
an der Fortbildung sowie die Tabellen `StatistikSchlagwort` und
`StatistikNachtrag`. Für Memmingen-Unterallgäu hinterlegt sie die sechs in FIBS
vergebenen Schlagworte (`SchwerpunktthemenUAMM`, `SchulpädagogikUAMM`,
`Fachdidaktik GS UAMM`, `Fachdidaktik MS UAMM`,
`Lehrgänge für besondere Dienstaufgaben UAMM`, `Sonstige Veranstaltungen UAMM`)
als Zuordnung und markiert sie für die FIBS-Suche. Der FIBS-Import sucht die
Statistik-Schlagworte des Zielbezirks zuerst und hängt jedem Lehrgang alle
Schlagworte an, über die er gefunden wurde. Weil die FIBS-Suche eine
Volltextsuche ist, kann ein Lehrgang unter zwei Zeilen-Schlagworten auftauchen;
dann entscheidet das Schulamt in der Statistik. Je Lauf werden bis zu 300
Lehrgänge übernommen; mehr Treffer meldet die Vorschau ausdrücklich. Teilnehmerzahlen liefert FIBS nicht mit; sie werden auf
der Statistikseite nachgetragen.

Die Migration `20261214130000_statistik_mehrere_termine` ergänzt an Nachträgen
das Kennzeichen „an mehreren Terminen“.

Aus dem Portal fallen Veranstaltungen nach Ablauf der Aufbewahrungsfrist
(400 Tage nach Schuljahresende). Die Excel-Bögen eines abgeschlossenen Jahres
deshalb ablegen.

## Quicklinks auf der Startseite

Die Startseite zeigt Themen und Fächer als Quicklinks
(`src/constants/themenzugriffe.ts`). Jeder Link setzt den Filter `thema`, der
nur Titel, Kurztitel, Fach und freie Schlagworte durchsucht, nicht Beschreibung
oder Ort. Abkürzungen wie DaZ und HSU werden mit exakter Schreibweise gesucht,
Digitalisierung trifft zusätzlich jede Fortbildung mit DigCompEdu-Kompetenz.
Pflicht-Schlagworte zählen nicht. Ein Quicklink erscheint nur, wenn es dazu
kommende Fortbildungen gibt; gezählt wird mit einer Abfrage.

`npm run test:schulamt:db` prüft Rolle, Zugangsverwaltung und Statistikpflege
gegen die isolierte Testdatenbank und läuft in der CI.

## Einladungen

Die RvS weist BdBs einen oder mehrere Bezirke zu. BdBs erstellen die
Registrierungslinks für jeweils einen ihrer Bezirke. Ein Registrierungslink
ordnet neue Referenten diesem Bezirk zu; ein bestehendes Konto erhält bei einer
weiteren Einladung eine zusätzliche Bezirkszuordnung statt eines zweiten
Kontos.

Persönliche BdB-Einladungslinks sind unter **Bezirke und BdBs** beim jeweiligen
Konto für die RvS erneut anzeigbar und kopierbar. Sie gelten 14 Tage und können
einmal eingelöst werden. Die Übersicht zeigt offene, verwendete, abgelaufene und
deaktivierte Links. Ein ausdrücklich neu erzeugter Link ersetzt den bisherigen
offenen Link dieses Kontos.

Die Migration `20260922150000_bdb_einladungslinks` ergänzt eine optionale Spalte;
bereits versendete Links bleiben unverändert gültig. Ihre bisherigen Prüfwerte
lassen sich nicht zurück in Links umwandeln. Wer einen solchen Link erneut
anzeigen möchte, muss einmal einen neuen erzeugen. Neue BdB-Token werden zusätzlich
mit AES-256-GCM verschlüsselt gespeichert und nach dem Einlösen aus dieser Spalte
entfernt. Der Schlüssel wird mit eigenem Kontext aus `JWT_SECRET` abgeleitet.
Ein Wechsel dieses Geheimnisses verhindert die erneute Anzeige bisheriger Links,
ändert aber nicht deren Gültigkeit. Die Prüfung erfolgt weiterhin über den Hash.

## Gemeinsamer Auftritt und bestehende Funktionen

Jedes aktive Schulamt hat zusätzlich eine öffentliche Startseite unter seinem
Kürzel, beispielsweise `/gz` für Günzburg und `/uamm` für Memmingen-Unterallgäu.
Die RvS pflegt das eindeutige Kürzel unter **Bezirke und BdBs**. Bereits vorhandene
Bezirke erhalten durch `20260922160000_schulamts_kuerzel` eine Adresse aus ihrem Namen.
Ein geändertes Kürzel ersetzt die bisherige Adresse; bereits geteilte Links sollten
deshalb bei einer Änderung angepasst werden.

Startseite, Kennzahlen, Suche, Kalender, Detailseiten und Kalender-Abo bleiben im
gewählten Schulamt. Filter zurücksetzen hebt diese Zuordnung nicht auf. Die
normale Adresse `/` zeigt weiterhin das gemeinsame Schwaben-Angebot. Ein sichtbarer
Link führt aus jedem Schulamtsbereich dorthin zurück. Unbekannte oder deaktivierte
Schulämter liefern eine Nicht-gefunden-Seite.

BdBs finden die Startseiten ihrer aktiven, zugeordneten
Schulämter im Menü unter **Schulamts-Startseiten**; bei mehreren Zuständigkeiten
erscheinen mehrere Links. Die RvS sieht dort alle aktiven Schulämter.

Name, Region und öffentliche Texte werden von der RvS unter Einrichtung für die
gemeinsame Plattform angepasst. Die zusätzliche Migration
`20260922140000_schwaben_auftritt` ersetzt unveränderte UAMM-Standardwerte im
gespeicherten Profil durch den Schwaben-Auftritt. Individuell angepasste Felder,
Rechtstexte, Pflichtschlagworte und Kalenderkennungen bleiben erhalten.
Auch ohne gespeichertes Profil zeigt der öffentliche Auftritt Schwaben.
Pflichtschlagworte werden je Bezirk unter Bezirke und BdBs gepflegt.

Die öffentliche Übersicht und der Monatskalender zeigen veröffentlichte Angebote
aller Bezirke und können nach Bezirk gefiltert werden. Der interne Planungskalender
behält die dokumentierte Ausnahme für Zeit, Ort, Titel und Beschreibung fremder
Termine; Kontaktangaben und fremde Verwaltungsseiten sind darüber nicht erreichbar.
Globale Rechtstexte, Systemeinstellungen und FIBS-Import verwaltet die RvS.
Beim Import ist ein Zielbezirk ausdrücklich auszuwählen.

## Kontakt und Fortbildungsanfragen

Unter **Verwaltung → Kontakt & Anfragen** pflegen BdBs die öffentliche dienstliche
E-Mail-Adresse ihrer aktiven Bezirke; die RvS kann alle aktiven Bezirke verwalten.
Die Adresse wird ausdrücklich je Bezirk hinterlegt. Anmeldeadressen und interne
Referentenkontakte werden nicht automatisch übernommen. Ein leeres Feld entfernt
die öffentliche Kontaktadresse.

Auf der Bezirksstartseite führt **Kontakt & Anfragen** zum Kontaktbereich.
**Kontakt aufnehmen** und **Fortbildung anfragen** öffnen das eigene
E-Mail-Programm. Die Fortbildungsanfrage enthält eine Vorlage für Thema, Schule,
Zielgruppe, Zeitraum, Format und Rückkontakt. Erst im E-Mail-Programm wird die
Nachricht versendet; im Portal werden keine Anfragen gespeichert.

Die Migration `20261028120000_bezirkskontakt` ergänzt das optionale Feld
`Bezirk.kontaktEmail`. Nach dem Einspielen müssen die gewünschten öffentlichen
Adressen hinterlegt werden. Ohne Adresse zeigt die Bezirksseite einen Hinweis.

### Update und anschließende Einrichtung

1. Den neuen Anwendungsstand bereitstellen. Beim Start des aktualisierten
   Docker-Images führt der vorhandene Startbefehl die Migrationen automatisch
   aus. Bei einem Betrieb ohne Docker vor dem Start `npm run db:deploy`,
   `npm run db:generate` und `npm run build` ausführen.
2. Als zuständiger BdB oder RvS **Verwaltung → Kontakt & Anfragen** öffnen.
3. Die gewünschte öffentliche dienstliche Adresse für jeden Bezirk eintragen
   und **Kontaktadresse speichern** wählen. Die Adressen werden manuell
   gepflegt; es gibt keine automatische Vorbelegung.
4. Über **Öffentliche Bezirksseite ansehen** die Anzeige kontrollieren.
   **Fortbildung anfragen** muss im eigenen E-Mail-Programm einen Entwurf mit
   dem richtigen Empfänger, dem Bezirksnamen und den vorbereiteten Angaben
   öffnen. Für diese Prüfung muss keine Nachricht versendet werden.

Für diese Funktion werden weder ein SMTP-Zugang noch zusätzliche Umgebungswerte
benötigt. Die Kontaktmigration ergänzt nur eine optionale Spalte. Bei älteren
Installationen können zusätzlich andere, bereits vorhandene Migrationen
ausstehen; dafür gelten die bestehenden Update- und Sicherungshinweise.

## Katalog, Berichte und Schulen

Fortbildungskatalog, Auswertung und sämtliche zugehörigen Excel-/PDF-Exporte
berücksichtigen die Bezirksrechte auch bei direkt aufgerufenen Download-URLs.
BdBs erhalten nur die zugeordneten Schulämter, Referenten zusätzlich nur ihre
eigenen Veranstaltungen. Die RvS sieht ohne Bezirksfilter alles und kann einzelne
Schulämter auswählen. Berichte nennen den Bereich und das Schulamt der Einträge;
der PDF-Bericht gliedert nach Schulamt, die Excel-Auswertung enthält bei mehreren
Schulämtern eine zusätzliche Kennzahlenübersicht.

Unter **Veranstaltungsorte → Schulen per CSV importieren** stehen die leere
`public/vorlagen/schulen.csv` und die bearbeitbare, kopierbare Promptvorlage
`public/vorlagen/schulen-ki-auftrag.md` bereit. Je Schulamt eine Datei aus einem
amtlichen Verzeichnis erstellen, die Vorschau prüfen und erst dann übernehmen.
Die vier Spalten sind `schulnummer;name;strasse;ort`; Name und Ort sind Pflicht.
Schulnummern bleiben Text, damit führende Nullen erhalten bleiben.

Der Schulimport pflegt das gemeinsame Ortsverzeichnis. Die CSV selbst weist keine
Fortbildungen oder Konten einem Bezirk zu. Vorhandene Orte werden anhand von
Schulnummer beziehungsweise Name und Ort zugeordnet; leere optionale Angaben
löschen nichts, und fehlende Schulen werden nicht entfernt.

## Prüfungen und Inbetriebnahme

`npm test`, `npm run typecheck`, `npm run lint` und `npm run build` prüfen die Anwendung.
Zusätzlich prüfen `scripts/bezirkeIntegrationPruefungen.ts` und
`scripts/bezirkeActionsPruefungen.cjs`, `scripts/bezirkeExportPruefungen.cjs`
und `scripts/bdbEinladungsPruefungen.cjs`
die Rechte mit einer isolierten lokalen
PostgreSQL-Testdatenbank auf Port 54329. Diese Tests sind nicht Teil der normalen
Testkette und verweigern den Zugriff auf andere Datenbanken.

`scripts/schulamtsSeitenPruefungen.cjs` prüft die öffentlichen Schulamtsseiten
gegen einen lokalen Testserver auf Port 3019 mit derselben isolierten Datenbank,
einschließlich fremder Filter, Detailadressen, Kalender-Abos und Kontaktlinks.
`npm run test:bezirkskontakt` prüft mit derselben isolierten Testdatenbank Rollen,
MFA, Bezirksrechte, Adressvalidierung, Veröffentlichung und Entfernen sowie die
E-Mail-Vorlagen. Dieser Test läuft auch in der CI.

Zur Inbetriebnahme die reguläre Prisma-Migration und Client-Generierung ausführen
(`npm run db:deploy`, `npm run db:generate`), anschließend den Dienst neu starten.
Die RvS legt weitere Bezirke an und lädt deren BdBs ein. Bestehende Daten bleiben
im bisherigen Bezirk; die Anpassung wurde nicht automatisch produktiv eingespielt.
