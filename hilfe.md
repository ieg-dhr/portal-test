---
layout: page
title: Hilfe
permalink: /hilfe/
---

# Hilfe zur Suche

## Suchbegriffe

Die Anfrage wird an jede Quelle in deren eigener Suchsprache weitergegeben. Darum verhalten sich dieselben Eingaben nicht überall gleich.

| Eingabe | DDB, Archivportal-D, Zeitungsportal | Culture Knowledge Graph | Rijksmuseum | Friedensverträge |
|---|---|---|---|---|
| `Lola Montez` | beide Wörter | beide Zeichenfolgen in der Bezeichnung | ganze Wörter im gewählten Feld | beide Zeichenfolgen |
| `"Lola Montez"` | Phrase | Phrase | wie ohne Anführungszeichen | Phrase |
| `Kolonial*` | Trunkierung | findet „Kolonial“ auch innerhalb von Wörtern | keine Trunkierung, der Stern wird ignoriert | findet auch Wortteile, der Stern wird ignoriert |
| `Bismarck NOT Otto` | Ausschluss | Ausschluss | nicht unterstützt | Ausschluss, auch `-Otto` |
| `Lola OR Montez` | eines der Wörter | wird wie beide Wörter behandelt | nicht unterstützt | nicht unterstützt |
| `title:Goethe` | Suche in einem Solr-Feld | nicht unterstützt | nicht unterstützt | nicht unterstützt |

In den Friedensverträgen zeigt `*` allein alle Verträge; zusammen mit Zeitraum und Facetten lässt sich der Bestand so auch ohne Suchbegriff durchsehen.

Kalliope versteht die Suchsprache CQL: Mehrere Wörter müssen alle vorkommen, `"Martin Luther"` ist eine Phrase, `*` trunkiert, `OR` und `NOT` verknüpfen. Eigene Anfragen mit Indizes wie `ead.genre=="Brief" AND Luther` werden unverändert weitergegeben. EGO sucht nach allen eingegebenen Wörtern und trunkiert mit `*`; Phrasen kennt EGO nicht.

Dutch Atlantic Sources sucht in den Transkriptionen zunächst genau das eingegebene Wort und nennt darunter weitere Schreibweisen aus dem Bestand (z. B. `stuijvesant` zu `Stuyvesant`). Unter „Schreibweisen“ lassen sich alle bekannten Varianten oder ähnlich geschriebene Wörter einbeziehen.

Im Zeitungsportal wird nur im Volltext gesucht. Die OCR historischer Drucke ist fehlerhaft; Trunkierung und Schreibvarianten (z. B. `Thür*` und `Tür*`) erhöhen die Trefferzahl.

## Personen und Orte aus der GND

Beim Tippen ab drei Zeichen schlägt die Seite Personen, Orte und Körperschaften aus der Gemeinsamen Normdatei (GND) vor, abgefragt über [lobid-gnd](https://lobid.org/gnd) des hbz. Ein Vorschlag wird per Klick oder mit Pfeiltasten und Eingabetaste übernommen; Escape schließt die Liste. Dann sucht jede Quelle nach allen Namensformen des Datensatzes in lateinischer Schrift, die DDB, das Archivportal-D und die Friedensverträge zusätzlich nach der GND-Nummer. Für Petrus Stuyvesant etwa findet die Suche so auch „Peter“ und „Pieter Stuyvesant“.

Bekannte Personen erscheinen schneller, wenn Vor- und Nachname eingegeben werden (`Martin Luther` statt `Luther`). Steht unter „Suchen in“ Person oder Ort, schlägt die Seite nur Personen bzw. nur Orte vor. Den Bezug zur GND hebt „GND-Bezug entfernen“ auf, ebenso jede Änderung am Suchtext. Wie jede Quelle die Namensformen verwendet, steht auf der Seite [Quellen]({{ '/quellen/' | relative_url }}#gemeinsame-eingrenzungen).

## Eingrenzen

Die Einstellungen unter „Eingrenzen“ gelten für alle Quellen gleichzeitig. Jede Quelle setzt sie so um, wie es ihre Schnittstelle erlaubt; wo das nicht geht, sagt der Abschnitt der Quelle es ausdrücklich.

- **Suchen in** beschränkt die Suche auf Titel, Personen oder Orte. Quellen ohne ein solches Feld suchen überall.
- **nur mit Digitalisat** zeigt nur Treffer mit Abbildung oder Scan.

## Zeitleiste

Auf der Startseite zeigt die Zeitleiste den Gesamtbestand von DDB, Archivportal-D, Kalliope, Zeitungsportal, Culture Knowledge Graph, Rijksmuseum und Friedensverträgen je Jahrzehnt. Ein Zeitraum, der dort gewählt wird, gilt für die nächste Suche und steht danach auch in den Feldern „von“ und „bis“. Diese Zahlen werden nicht bei jedem Aufruf gezählt, sondern stammen aus einer gespeicherten Zählung (Stand Dezember 2026).

Über den Ergebnissen zeigt die Zeitleiste für DDB, Archivportal-D, Zeitungsportal, Culture Knowledge Graph und Friedensverträge je eine Spur mit der Verteilung der Treffer über die Zeit. Jede Spur hat ihren eigenen Maßstab; die Höhe der Balken zeigt also die Verteilung innerhalb einer Quelle, nicht den Vergleich zwischen den Quellen. Die genauen Zahlen erscheinen unter der Zeitleiste, wenn der Mauszeiger über einem Abschnitt steht.

- Ziehen über die Zeitleiste setzt einen Zeitraum, ein Klick wählt einen einzelnen Abschnitt. Die Suche wird dann für alle Quellen mit Zeitraumfilter neu ausgeführt.
- „Auf Zeitraum vergrößern“ zeigt den gewählten Zeitraum in feineren Schritten, bis hinunter zu einzelnen Jahren. „Gesamte Zeitspanne zeigen“ kehrt zur Übersicht zurück.
- „Zeitraum aufheben“ entfernt den Filter wieder.
- Mit der Tastatur: Zeitleiste mit der Tabulatortaste auswählen, Pfeiltasten wählen einen Abschnitt, Umschalttaste und Pfeiltaste erweitern die Auswahl, die Eingabetaste übernimmt sie.

Treffer ohne Jahresangabe tauchen in der Zeitleiste nicht auf; ihre Zahl steht in der Zeile unter der Zeitleiste. Ein gesetzter Zeitraum schließt sie aus der Trefferliste aus.

## Zeitraum

Der Zeitraum gilt für die DDB, das Archivportal-D, Kalliope (nach Entstehungszeit), das Zeitungsportal, den Culture Knowledge Graph (nach dem Anfangsjahr der Datierung), die Friedensverträge und die Transkriptionen von Dutch Atlantic Sources. Beim Rijksmuseum wird er nur übernommen, wenn er genau ein Jahr, ein Jahrzehnt oder ein Jahrhundert umfasst. Für EGO wird er nicht angewendet; der Abschnitt weist darauf hin.

## Filter und Optionen

Unter der Überschrift jeder Quelle stehen Facetten wie Sparte, Zeitung oder Datenfeed. Ein Klick filtert nur diese Quelle; die anderen bleiben unverändert. Aktive Filter erscheinen hervorgehoben und lassen sich mit einem Klick wieder entfernen. Ein neuer Suchbegriff setzt alle Filter zurück; eine Änderung nur am Zeitraum behält sie bei.

## Quellen auswählen

Die Kästchen unter dem Suchfeld schalten Quellen ein und aus. Nach einer Suche wirkt das sofort: Eine abgewählte Quelle verschwindet, eine hinzugenommene wird nachgeladen, die übrigen Ergebnisse bleiben stehen.

Die DDB enthält auch das Archivgut des Archivportals-D. Sind beide Quellen ausgewählt, zeigt die DDB es nicht noch einmal: Archivalien stehen dann nur unter Archivportal-D, und der Abschnitt DDB nennt die Zahl der ausgeblendeten Treffer. Mit „Archivgut auch hier zeigen“ im Abschnitt DDB erscheinen sie dort wieder. Ohne Archivportal-D zeigt die DDB ihren ganzen Bestand. Die Zeitleiste zählt die DDB entsprechend ohne Archivgut.

## Ergebnisse weiterverwenden

„Geladene Treffer als CSV“ speichert alle bisher angezeigten Treffer aller Quellen in einer Tabelle (Semikolon-getrennt, UTF-8), die sich direkt in Excel oder LibreOffice öffnen lässt. Weitere Treffer laden Sie vorher mit „Weitere Treffer laden“.

„API-Anfrage“ öffnet die Rohdaten der jeweiligen Abfrage, bei den Friedensverträgen „Datendatei“ den gesamten Bestand. Das ist ein guter Ausgangspunkt, um eine Abfrage in Python oder R zu übernehmen.

## Suchen verlinken

Jede Suche hat eine eigene Adresse. Die Parameter lassen sich auch von Hand oder aus anderen Anwendungen setzen:

| Parameter | Bedeutung | Beispiel |
|---|---|---|
| `q` | Suchbegriff | `q=Lola+Montez` |
| `von`, `bis` | Zeitraum in Jahren | `von=1840&bis=1850` |
| `quellen` | Auswahl der Quellen: `ddb`, `apd`, `kalliope`, `zp`, `ckg`, `rijks`, `friver`, `ego`, `das` | `quellen=ddb,zp` |
| `f` | Facettenfilter: Quelle, Feld, Wert | <code>f=ddb&#124;sector_fct&#124;sec_06</code> |
| `o` | Option einer Quelle: Quelle, Option, Wert | <code>o=das&#124;fuzzy&#124;spelling</code> |
| `feld` | Suchen in: `title`, `person` oder `place` | `feld=person` |
| `digital` | nur mit Digitalisat | `digital=1` |
| `gnd` | GND-Nummer einer Person oder eines Orts | `gnd=118757660` |

Kürzel der Quellen: `ddb`, `apd`, `zp`, `ckg`, `rijks`, `friver`, `das`.
