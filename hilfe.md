---
layout: page
title: Hilfe
permalink: /hilfe/
---

# Hilfe zur Suche

## Suchbegriffe

Die Anfrage wird an jede Quelle in deren eigener Suchsprache weitergegeben. Darum verhalten sich dieselben Eingaben nicht überall gleich.

| Eingabe | Archivportal-D, DDB, Zeitungsportal | Culture Knowledge Graph | Friedensverträge | Rijksmuseum |
|---|---|---|---|---|
| `Lola Montez` | beide Wörter | beide Zeichenfolgen in der Bezeichnung | beide Zeichenfolgen | ganze Wörter im gewählten Feld |
| `"Lola Montez"` | Phrase | Phrase | Phrase | wie ohne Anführungszeichen |
| `Kolonial*` | Trunkierung | findet „Kolonial“ auch innerhalb von Wörtern | findet auch Wortteile, der Stern wird ignoriert | keine Trunkierung, der Stern wird ignoriert |
| `Bismarck NOT Otto` | Ausschluss | Ausschluss | Ausschluss, auch `-Otto` | nicht unterstützt |
| `Lola OR Montez` | eines der Wörter | wird wie beide Wörter behandelt | nicht unterstützt | nicht unterstützt |
| `title:Goethe` | Suche in einem Solr-Feld | nicht unterstützt | nicht unterstützt | nicht unterstützt |

In den Friedensverträgen zeigt `*` allein alle Verträge; zusammen mit Zeitraum und Facetten lässt sich der Bestand so auch ohne Suchbegriff durchsehen.

Kalliope versteht die Suchsprache CQL: Mehrere Wörter müssen alle vorkommen, `"Martin Luther"` ist eine Phrase, `*` trunkiert, `OR` und `NOT` verknüpfen. Eigene Anfragen mit Indizes wie `ead.genre=="Brief" AND Luther` werden unverändert weitergegeben.

RADAR4Memory sucht nach allen eingegebenen Wörtern. `AND`, `OR` und `NOT` beantwortet die Suche mit einem Fehler; die Seite entfernt sie deshalb und weist darauf hin. Phrasen in Anführungszeichen und ein vorangestelltes Minus wirken dort nicht.

Die Religionsfrieden (EuReD) verstehen die Suchsprache Lucene: Mehrere Wörter müssen alle vorkommen, `"Augsburger Religionsfrieden"` ist eine Phrase, `Religionsfried*` kürzt am Wortende, `AND`, `OR` und `NOT` (auch `-Wort`) verknüpfen. Ein `*` am Wortanfang, Klammern und andere Sonderzeichen versteht die Schnittstelle nicht; die Seite entfernt sie und weist darauf hin. Gesucht wird im Volltext der Einleitungen und edierten Texte.

EGO sucht nach allen eingegebenen Wörtern, `*` kürzt am Wortende. Anführungszeichen, Klammern und `AND`, `OR`, `NOT` wirken dort nicht verlässlich; die Seite entfernt sie. Umlaute sollten ausgeschrieben werden (`Münster`, nicht `Muenster`).

Im Zeitungsportal wird nur im Volltext gesucht. Die OCR historischer Drucke ist fehlerhaft; Trunkierung und Schreibvarianten (z. B. `Thür*` und `Tür*`) erhöhen die Trefferzahl.

## Personen und Orte aus der GND

Beim Tippen ab drei Zeichen schlägt die Seite Personen, Orte und Körperschaften aus der Gemeinsamen Normdatei (GND) vor, abgefragt über [lobid-gnd](https://lobid.org/gnd) des hbz. Ein Vorschlag wird per Klick oder mit Pfeiltasten und Eingabetaste übernommen; Escape schließt die Liste. Dann sucht jede Quelle nach allen Namensformen des Datensatzes in lateinischer Schrift, das Archivportal-D, die DDB, die Friedensverträge und Kalliope zusätzlich nach der GND-Nummer. Für Petrus Stuyvesant etwa findet die Suche so auch „Peter“ und „Pieter Stuyvesant“.

Bekannte Personen erscheinen schneller, wenn Vor- und Nachname eingegeben werden (`Martin Luther` statt `Luther`). Steht unter „Suchen in“ Person oder Ort, schlägt die Seite nur Personen bzw. nur Orte vor. Den Bezug zur GND hebt „GND-Bezug entfernen“ auf, ebenso jede Änderung am Suchtext. Wie jede Quelle die Namensformen verwendet, steht auf der Seite [Quellen]({{ '/quellen/' | relative_url }}#gemeinsame-eingrenzungen).

## Eingrenzen

Die Einstellungen unter „Eingrenzen“ gelten für alle Quellen gleichzeitig. Jede Quelle setzt sie so um, wie es ihre Schnittstelle erlaubt; wo das nicht geht, sagt der Abschnitt der Quelle es ausdrücklich.

- **Suchen in** beschränkt die Suche auf Titel, Personen oder Orte. Quellen ohne ein solches Feld suchen überall.
- **nur mit Digitalisat** zeigt nur Treffer mit Abbildung oder Scan.

## Zeitleiste

Auf der Startseite zeigt die Zeitleiste den Gesamtbestand der ausgewählten Quellen je Jahrzehnt (Archivportal-D, Culture Knowledge Graph, DDB, EGO, Friedensverträge, Kalliope, Religionsfrieden, Rijksmuseum und Zeitungsportal), in dieser alphabetischen Reihenfolge. EGO erscheint dort erst, wenn es ausgewählt ist. Ein Zeitraum, der dort gewählt wird, gilt für die nächste Suche und steht danach auch in den Feldern „von“ und „bis“. Diese Zahlen werden nicht bei jedem Aufruf gezählt, sondern stammen aus einer gespeicherten Zählung (Stand {{ site.data.bestand.stand }}).

Über den Ergebnissen zeigt die Zeitleiste für Archivportal-D, Culture Knowledge Graph, DDB, EGO, Friedensverträge, Religionsfrieden und Zeitungsportal je eine Spur, ebenfalls alphabetisch, mit der Verteilung der Treffer über die Zeit. Jede Spur hat ihren eigenen Maßstab; die Höhe der Balken zeigt also die Verteilung innerhalb einer Quelle, nicht den Vergleich zwischen den Quellen. EGO zählt nach Jahrzehnten, und ein Beitrag zählt in jedem Jahrzehnt, das er behandelt; die Spur ist deshalb flacher und erscheint etwas später, weil EGO je Abschnitt eigens gefragt wird. Die genauen Zahlen erscheinen unter der Zeitleiste, wenn der Mauszeiger über einem Abschnitt steht. „Zahlen je Quelle“ klappt eine Tabelle auf: Treffer mit Jahresangabe, davon außerhalb der Ansicht, und Treffer ohne Jahresangabe. Quellen ohne Treffer haben keine Spur.

- Ziehen über die Zeitleiste setzt einen Zeitraum, ein Klick wählt einen einzelnen Abschnitt. Die Suche wird dann für alle Quellen mit Zeitraumfilter neu ausgeführt.
- „Auf Zeitraum vergrößern“ zeigt den gewählten Zeitraum in feineren Schritten, bis hinunter zu einzelnen Jahren. „Gesamte Zeitspanne zeigen“ kehrt zur Übersicht zurück.
- „Zeitraum aufheben“ entfernt den Filter wieder.
- Mit der Tastatur: Zeitleiste mit der Tabulatortaste auswählen, Pfeiltasten wählen einen Abschnitt, Umschalttaste und Pfeiltaste erweitern die Auswahl, die Eingabetaste übernimmt sie.

Treffer ohne Jahresangabe tauchen in der Zeitleiste nicht auf; ihre Zahl steht in der Zeile unter der Zeitleiste. Ein gesetzter Zeitraum schließt sie aus der Trefferliste aus.

## Zeitraum

Der Zeitraum gilt für das Archivportal-D, den Culture Knowledge Graph (nach dem Anfangsjahr der Datierung), die DDB, die Friedensverträge, Kalliope (nach Entstehungszeit), die Religionsfrieden (nach dem Datum der Regelung) und das Zeitungsportal. EGO filtert nach den Jahrzehnten, die ein Eintrag behandelt; der Zeitraum wird dafür auf ganze Jahrzehnte erweitert. Beim Rijksmuseum wird er nur übernommen, wenn er genau ein Jahr, ein Jahrzehnt oder ein Jahrhundert umfasst. RADAR4Memory kennt keinen Zeitraum; der Abschnitt weist darauf hin.

## Filter und Optionen

Unter der Überschrift jeder Quelle stehen Facetten wie Sparte, Zeitung oder Datenfeed. Ein Klick filtert nur diese Quelle; die anderen bleiben unverändert. Aktive Filter erscheinen hervorgehoben und lassen sich mit einem Klick wieder entfernen. Ein neuer Suchbegriff setzt alle Filter zurück; eine Änderung nur am Zeitraum behält sie bei.

## Quellen auswählen

Die Kästchen unter dem Suchfeld schalten Quellen ein und aus, „alle“ und „keine“ alle auf einmal. Nach einer Suche wirkt das sofort: Eine abgewählte Quelle verschwindet, eine hinzugenommene wird nachgeladen, die übrigen Ergebnisse bleiben stehen. Auf schmalen Bildschirmen stehen die Eingrenzungen nach einer Suche hinter der Zeile „Eingrenzen“, die sie zusammenfasst; ein Tipp darauf klappt sie auf.

## Eine Quelle allein ansehen

Ein Klick auf eine Quelle unter „Treffer je Quelle“ zeigt nur deren Abschnitt; ein zweiter Klick oder „Alle Quellen zeigen“ zeigt wieder alle. Die übrigen Quellen werden dabei nicht neu abgefragt. Quellen ohne Treffer erscheinen nicht als eigener Abschnitt, sondern in einer Zeile am Ende („Keine Treffer in …“); auch von dort lässt sich ihr Abschnitt mit den Einstellungen der Quelle öffnen. In der Zeitleiste fehlen sie ebenfalls.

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
| `quellen` | Auswahl der Quellen | `quellen=ddb,zp` |
| `f` | Facettenfilter: Quelle, Feld, Wert | <code>f=ddb&#124;sector_fct&#124;sec_06</code> |
| `o` | Option einer Quelle: Quelle, Option, Wert | <code>o=friver&#124;sort&#124;date_asc</code> |
| `feld` | Suchen in: `title`, `person` oder `place` | `feld=person` |
| `digital` | nur mit Digitalisat | `digital=1` |
| `gnd` | GND-Nummer einer Person oder eines Orts | `gnd=118757660` |
| `nur` | nur diese Quelle zeigen (die anderen werden trotzdem durchsucht) | `nur=kalliope` |

Kürzel der Quellen: `apd` (Archivportal-D), `ckg` (Culture Knowledge Graph), `ddb` (Deutsche Digitale Bibliothek), `ego` (EGO), `eured` (Religionsfrieden), `friver` (Friedensverträge), `kalliope` (Kalliope), `r4m` (RADAR4Memory), `rijks` (Rijksmuseum), `zp` (Zeitungsportal).
