# FIBS-Vorbefüller

Die lokale Browser-Erweiterung befüllt den geöffneten FIBS-Schritt mit den kopierten Fortbildungsdaten. Unterstützt sind Rahmendaten, Schularten, Verschlagwortung und DigCompEdu. Du meldest dich wie gewohnt an und prüfst und speicherst jeden Schritt direkt in FIBS.

## Installation

- **Firefox** — `about:debugging#/runtime/this-firefox` öffnen, „Temporäres Add-on laden“ wählen und die Datei `manifest.json` in diesem Ordner auswählen. Nach einem Neustart von Firefox erneut laden.
- **Chrome oder Edge** — `chrome://extensions` beziehungsweise `edge://extensions` öffnen, den Entwicklermodus einschalten, „Entpackte Erweiterung laden“ wählen und diesen Ordner auswählen.

## Verwendung

1. In der Fortbildungsverwaltung als Administration eine veröffentlichte, noch anstehende RLFB- oder ALP-Fortbildung mit offenem FIBS-Eintrag öffnen und **Für FIBS kopieren** wählen. Die Vorlage enthält den zuletzt gespeicherten Stand.
2. Im [FIBS-Anbieterportal](https://fibs-verwaltung.alp.dillingen.de/) anmelden und **Lehrgänge → Lehrgangsverwaltung → Lehrgang erfassen** öffnen.
3. Im FIBS-Tab die Erweiterung öffnen und die kopierten Daten einfügen. Unter **Angaben zum Lehrgang prüfen und ergänzen** lassen sich Organisationseinheit, Lehrgangsnummer, Fremd-ID, Link, Organisationsform, Sichtbarkeit, Bewerbungsende und die vier Bewerbungs- und Zulassungsoptionen einstellen. Leere Zusatzfelder und „FIBS-Vorgabe“ übernehmen den aktuellen Stand im FIBS-Formular.
4. **Geöffneten Schritt vorbefüllen** wählen. Bei abweichenden Rahmendaten oder einer abweichenden Niveaustufe kann man das Ersetzen ausdrücklich aktivieren. Bei einem abweichenden Lehrgangstitel bricht der Vorbefüller ab. Das Ergebnis prüfen und in FIBS selbst speichern.
5. Für **Schularten**, **Verschlagwortung** und **DigCompEdu** den jeweiligen FIBS-Schritt öffnen, dieselben kopierten Daten erneut einfügen und erneut vorbefüllen. Zielgruppen für die Verschlagwortung lassen sich vorher im Erweiterungsfenster auswählen oder zeilenweise eingeben.

Bei den Schularten wird „Schulartübergreifend“ als alleinige Angabe zu „Alle Schularten“. Die Sammelangabe „Berufliche Schule“ wird zur Prüfung angezeigt, falls FIBS sie in einzelne Schularten unterteilt. Bei der Verschlagwortung werden **BdBLG** und **RefNetzDiBi** in **BdB** ergänzt. Fach, Schlagworte und ausgewählte Zielgruppen werden nur bei einem eindeutigen Treffer in der jeweiligen FIBS-Auswahl gesetzt. Fehlende Begriffe erscheinen im Ergebnis. Bei DigCompEdu werden die Niveaustufe und eindeutig gefundene Teilkompetenzen anhand ihrer Codes ergänzt.

Der Vorbefüller überträgt Beschreibungstext mit Absätzen, Beginn und Ende in Berliner Ortszeit sowie Kurztitel und Platzanzahl. Die Fortbildungs-ID ist als Fremd-ID vorbelegt. Bei konfigurierter App-Adresse wird die öffentliche Ausschreibungs-URL vorgeschlagen. RLFB und ALP werden als **Fortbildung** übernommen. Als Veranstaltungsformat wird **Online - eSession** oder **Präsenz** ausgewählt. Auswahllisten werden bei einem eindeutigen Treffer befüllt. Felder, die man noch prüfen oder ergänzen muss, zeigt der Vorbefüller an.

Die Erweiterung verarbeitet die eingefügten Daten lokal und benötigt nur Zugriff auf den aktiven Tab beim Aufruf. Die Zuordnung orientiert sich an der [ALP-Anleitung zum Lehrgangsassistenten](https://moodle-files.alp.dillingen.de/LFO_BS/fibs-lehrgangsverwaltung/kapitel5.html).
