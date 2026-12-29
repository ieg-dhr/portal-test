---
layout: page
title: Hilfe
permalink: /hilfe/
description: "Suchbegriffe, Personen und Orte aus der GND, Zeitleiste, Filter, doppelte Treffer und Export: So funktioniert die Quellensuche."
---

# Hilfe zur Suche

<div class="toc-rail" markdown="1">
<nav class="toc" aria-labelledby="toc-title" markdown="1">
<p id="toc-title">Inhalt</p>

* Inhalt
{:toc}
</nav>
</div>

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

Europeana sucht wie DataCite in der Suchsprache Solr: alle eingegebenen Wörter, `"…"` als Phrase, `*` am Wortende, `AND`, `OR` und `NOT`. Doppelpunkte und Klammern entfernt die Seite.

DataCite (Forschungsdaten) sucht nach allen eingegebenen Wörtern; `"…"` bildet eine Phrase, `*` kürzt am Wortende, `AND`, `OR` und `NOT` verknüpfen. Klammern, Doppelpunkte und andere Sonderzeichen entfernt die Seite, weil die Schnittstelle sie mit einem Fehler beantwortet.

Die Sozinianischen Briefwechsel finden alle eingegebenen Wörter, auch als Wortteil (`Komet` findet auch „Kometen“), ohne auf Groß- und Kleinschreibung zu achten; `Muenster` findet auch „Münster“. Wörter unter drei Buchstaben und sehr häufige Wörter wie „von“ oder „und“ sucht die Edition nicht. Anführungszeichen, `*` und `AND`, `OR`, `NOT` wirken dort nicht. Gesucht wird in Brieftexten, Regesten und Registern; die Briefe sind oft lateinisch oder in alter Schreibweise, Regesten und Register deutsch.

correspSearch (Briefe aus Editionen) kennt keine Suchwörter, sondern nur Personen und Orte aus Normdaten. Der Abschnitt sucht deshalb erst, wenn ein GND-Datensatz gewählt ist (siehe unten); ohne ihn schlägt er Personen zum Suchtext vor, zu denen es Briefe gibt.

Im Zeitungsportal wird nur im Volltext gesucht. Die OCR historischer Drucke ist fehlerhaft; Trunkierung und Schreibvarianten (z. B. `Thür*` und `Tür*`) erhöhen die Trefferzahl.

## Personen und Orte aus der GND

Beim Tippen ab drei Zeichen schlägt die Seite Personen, Orte und Körperschaften aus der Gemeinsamen Normdatei (GND) vor, abgefragt über [lobid-gnd](https://lobid.org/gnd) des hbz. Ein Vorschlag wird per Klick oder mit Pfeiltasten und Eingabetaste übernommen; Escape schließt die Liste. Dann sucht jede Quelle nach allen Namensformen des Datensatzes in lateinischer Schrift, das Archivportal-D, die DDB, die Friedensverträge und Kalliope zusätzlich nach der GND-Nummer. Für Petrus Stuyvesant etwa findet die Suche so auch „Peter“ und „Pieter Stuyvesant“. correspSearch sucht nur über den GND-Datensatz: bei Personen über die GND-Nummer, bei Orten über deren Verknüpfung mit GeoNames. Die Sozinianischen Briefwechsel zeigen bei Personen die Briefe von und an die Person (über die GND-Nummer bei Absender:in und Empfänger:in) und die Einträge, in denen einer ihrer Familiennamen vorkommt; mit dem Feld „Person“ nur die Briefe von und an sie.

Ohne gewählten Datensatz bietet der Abschnitt correspSearch bis zu vier Personen aus der GND zum Suchtext an, zu denen correspSearch Briefe kennt, mit der Zahl der Briefe. Ein Klick auf eine davon wählt sie wie ein Vorschlag unter dem Suchfeld, für alle Quellen. Im Abschnitt lässt sich dann einstellen, ob Briefe von und an die Person, nur von ihr oder nur an sie erscheinen, und aus welcher Art von Edition (online, gedruckt oder beides).

Bekannte Personen erscheinen schneller, wenn Vor- und Nachname eingegeben werden (`Martin Luther` statt `Luther`). Steht unter „Suchen in“ Person oder Ort, schlägt die Seite nur Personen bzw. nur Orte vor. Den Bezug zur GND hebt „GND-Bezug entfernen“ auf, ebenso jede Änderung am Suchtext. Wie jede Quelle die Namensformen verwendet, steht auf der Seite [Quellen]({{ '/quellen/' | relative_url }}#gemeinsame-eingrenzungen).

## Eingrenzen

Die Einstellungen unter „Eingrenzen“ gelten für alle Quellen gleichzeitig. Jede Quelle setzt sie so um, wie es ihre Schnittstelle erlaubt; wo das nicht geht, sagt der Abschnitt der Quelle es ausdrücklich.

- **Suchen in** beschränkt die Suche auf Titel, Personen oder Orte. Quellen ohne ein solches Feld suchen überall.
- **nur mit Digitalisat** zeigt nur Treffer mit Abbildung oder Scan.

## Zeitleiste

Die Zeitleiste zeigt auf der Startseite alle Quellen, nach einer Suche die ausgewählten, jeweils eine Zeile, alphabetisch nach dem Namen der Quelle; RADAR4Memory und DataCite stehen wie überall auf der Seite als Gruppe „Forschungsdaten“ am Ende. Unter dem Namen steht, wonach die Quelle datiert: Anfangsdatum (Archivportal-D, DDB), Erscheinungsdatum (Zeitungsportal), Laufzeit (Kalliope), Briefdatum (correspSearch, Sozinianische Briefwechsel), Jahr der Datierung (Europeana), Entstehungszeit (Rijksmuseum), Vertrags- oder Regelungsdatum (Friedensverträge, Religionsfrieden), bei EGO die behandelte Zeit. Die Jahre bedeuten also nicht in jeder Zeile dasselbe.

Auf der Startseite zeigt jede Zeile den Bestand der Quelle je Jahrzehnt als Farbstreifen: je dunkler, desto mehr Material in dieser Quelle. Quellen, die unter „Quellen“ nicht angehakt sind, erscheinen blass. Die Farbe vergleicht nur innerhalb einer Quelle. Wie groß eine Quelle insgesamt ist, zeigt die Höhe ihrer Zeile in vier Stufen: eine dünne Linie bis 10.000 Objekte, dann bis 1 Million, bis 10 Millionen und darüber ein breites Band; so wirkt eine kleine Edition nicht so gewichtig wie ein großes Portal. Die genaue Zahl steht rechts, darunter der Kernzeitraum, in dem 90 Prozent der datierten Objekte liegen. Wird ein Zeitraum gewählt, in der Zeitleiste oder in den Feldern „von“ und „bis“, steht rechts stattdessen eine Schätzung, wie viel vom Bestand hineinfällt; so ist vor der Suche zu sehen, welche Quellen für diesen Zeitraum überhaupt in Frage kommen. Ein Zeitraum, der in der Zeitleiste gewählt wird, gilt für die nächste Suche und steht danach auch in den Feldern „von“ und „bis“. RADAR4Memory und DataCite haben keine historische Datierung; ihre Zeilen sind schraffiert. Diese Zahlen werden nicht bei jedem Aufruf gezählt, sondern stammen aus einer gespeicherten Zählung (Stand {{ site.data.bestand.stand }}). Dieselben Zahlen zeigt ein schmaler Streifen unten in jedem Quellenschalter (1450 bis heute; außerhalb eines eingetragenen Zeitraums blass); der Hinweis beim Zeigen auf einen Schalter nennt Umfang, Kernzeitraum und die Schätzung für den Zeitraum.

Nach einer Suche ist die Zeitleiste zunächst eingeklappt, damit die Treffer weiter oben stehen; „Zeitleiste zeigen“ klappt sie auf. Erst dann werden die Treffer je Zeitabschnitt gezählt, und sie bleibt für weitere Suchen offen, bis „Zeitleiste ausblenden“ sie wieder einklappt. Aufgeklappt zeigen Balken die Treffer je Zeitabschnitt, blass dahinter der Bestand der Quelle. Die erste Ansicht zählt in Jahrzehnten (bei sehr langen Zeiträumen in 50 oder 100 Jahren); feinere Schritte gibt es mit „Auf Zeitraum vergrößern“. Quellen ganz ohne Treffer stehen als schmale Zeile mit „keine Treffer“ an ihrem Platz. Hat eine Quelle nur außerhalb des gewählten Zeitraums Treffer, behält sie ihre volle Zeile mit den Balken und „keine im Zeitraum“; so ist zu sehen, ob sich ein größerer Zeitraum lohnt. So ist zu unterscheiden, ob eine Quelle in einem Abschnitt nichts zur Suche gefunden hat oder dort gar kein Material besitzt. Jede Zeile hat ihren eigenen Maßstab; die Höhe der Balken zeigt also die Verteilung innerhalb einer Quelle, nicht den Vergleich zwischen den Quellen. Rechts stehen die Trefferzahl in allen Jahren und ein kleiner Balken mit dem Anteil der Treffer, die eine Jahresangabe haben; ist ein Zeitraum gewählt, eine Schätzung, wie viele Treffer hineinfallen. Kalliope und das Rijksmuseum können ihre Treffer nicht je Zeitabschnitt zählen: Ihre Zeile ist schraffiert, mit dem Bestand dahinter und der Trefferzahl rechts. Quellen ohne Treffer zeigen „keine Treffer“. EGO zählt nach Jahrzehnten, und ein Beitrag zählt in jedem Jahrzehnt, das er behandelt; die Zeile ist deshalb flacher und füllt sich etwas später, weil EGO je Abschnitt eigens gefragt wird. Auch correspSearch wird je Zeitspanne eigens gefragt und füllt sich nach einigen Sekunden; in Abschnitten unter zehn Jahren sind die Briefe eines Jahrzehnts gleichmäßig verteilt. Ohne GND-Person oder -Ort steht dort „nur mit GND-Person oder -Ort“. Die genauen Zahlen erscheinen unter der Zeitleiste, wenn der Mauszeiger über einem Abschnitt steht. „Zahlen je Quelle“ klappt eine Tabelle auf: wonach datiert wird, Treffer mit Jahresangabe, davon außerhalb der Ansicht, und Treffer ohne Jahresangabe.

- Ziehen über die Zeitleiste setzt einen Zeitraum, ein Klick wählt einen einzelnen Abschnitt. Die Suche wird dann für alle Quellen mit Zeitraumfilter neu ausgeführt.
- „Auf Zeitraum vergrößern“ zeigt den gewählten Zeitraum in feineren Schritten, bis hinunter zu einzelnen Jahren. „Gesamte Zeitspanne zeigen“ kehrt zur Übersicht zurück.
- „Zeitraum aufheben“ entfernt den Filter wieder.
- Mit der Tastatur: Zeitleiste mit der Tabulatortaste auswählen, Pfeiltasten wählen einen Abschnitt, Umschalttaste und Pfeiltaste erweitern die Auswahl, die Eingabetaste übernimmt sie.

Treffer ohne Jahresangabe tauchen in den Balken nicht auf; ihren Anteil zeigt der kleine Balken rechts, ihre Zahl die Tabelle „Zahlen je Quelle“. Ein gesetzter Zeitraum schließt sie aus der Trefferliste aus.

## Zeitraum

Der Zeitraum gilt für das Archivportal-D, Europeana (nach dem Jahr der Datierung), correspSearch (nach dem Briefdatum; Briefe mit Zeitspanne, wenn sie ihn berühren), den Culture Knowledge Graph (nach dem Anfangsjahr der Datierung), die DDB, die Friedensverträge, Kalliope (nach Entstehungszeit), die Religionsfrieden (nach dem Datum der Regelung), die Sozinianischen Briefwechsel (nach dem Briefdatum, Beilagen nach dem Datum ihres Briefs; Einträge ohne Datum fallen heraus) und das Zeitungsportal. EGO filtert nach den Jahrzehnten, die ein Eintrag behandelt; der Zeitraum wird dafür auf ganze Jahrzehnte erweitert. Beim Rijksmuseum wird er nur übernommen, wenn er genau ein Jahr, ein Jahrzehnt oder ein Jahrhundert umfasst. RADAR4Memory und DataCite kennen keinen Zeitraum; die Abschnitte weisen darauf hin.

## Filter und Optionen

Unter der Überschrift jeder Quelle stehen Facetten wie Sparte, Zeitung oder Datenfeed. Auf schmalen Bildschirmen sind sie hinter „Filtern“ eingeklappt. Ein Klick filtert nur diese Quelle; die anderen bleiben unverändert. Aktive Filter erscheinen hervorgehoben und lassen sich mit einem Klick wieder entfernen. Ein neuer Suchbegriff setzt alle Filter zurück; eine Änderung nur am Zeitraum behält sie bei.

## Quellen auswählen

Die Kästchen unter dem Suchfeld schalten Quellen ein und aus, „alle“ und „keine“ alle auf einmal. Unter „Forschungsdaten“ stehen RADAR4Memory und DataCite: Sie liefern keine Quellen im engeren Sinn, sondern veröffentlichte Daten aus historischer Forschung, etwa Datenbanken, Register, Transkriptionen oder Interviews. In der Trefferübersicht und bei den Ergebnissen stehen sie ebenfalls als eigene Gruppe am Ende.

DataCite verzeichnet Forschungsdaten aller Fächer. Voreingestellt sind deshalb „Fach: Geschichte“ und „Art: Datensätze und Sammlungen“; beides lässt sich im Abschnitt umstellen, und ein Hinweis nennt, wie viele Einträge es ohne die Eingrenzung wären. Das Jahr bei einem Treffer ist das der Veröffentlichung; „behandelt 1520–1790“ steht dabei, wenn der Titel einen Zeitraum nennt. Datensätze aus RADAR4Memory blendet DataCite aus, solange RADAR4Memory mitsucht (siehe [Doppelte Treffer](#doppelte-treffer)). Nach einer Suche wirkt das sofort: Eine abgewählte Quelle verschwindet, eine hinzugenommene wird nachgeladen, die übrigen Ergebnisse bleiben stehen. Nach einer Suche stehen die Eingrenzungen hinter der Zeile „Eingrenzen“, die sie zusammenfasst, damit die Treffer gleich sichtbar sind; ein Klick darauf klappt sie auf.

## Eine Quelle allein ansehen

Ein Klick auf eine Quelle unter „Treffer je Quelle“ zeigt nur deren Abschnitt; ein zweiter Klick oder „Alle Quellen zeigen“ zeigt wieder alle. Die übrigen Quellen werden dabei nicht neu abgefragt. Quellen ohne Treffer erscheinen nicht als eigener Abschnitt, sondern in einer Zeile am Ende („Keine Treffer in …“); auch von dort lässt sich ihr Abschnitt mit den Einstellungen der Quelle öffnen. In der Zeitleiste behalten sie ihre Zeile mit „keine Treffer“.

## Doppelte Treffer {#doppelte-treffer}

Einige Quellen sind ineinander enthalten: Das Archivportal-D ist der Archivteil der DDB, die DDB gibt ihre Objekte an Europeana weiter, und die Datensätze aus RADAR4Memory erhalten ihre DOI über DataCite. Damit dasselbe Objekt nicht zweimal erscheint, gilt eine Regel: **Jedes Objekt steht dort, wo es der Einrichtung, die es liefert, am nächsten ist.**

<figure class="dup-chain" aria-labelledby="dup-chain-cap">
  <div class="dup-chain-grid">
    <span class="dup-from">Archive</span>
    <span class="dup-cell is-home" data-src="apd">Archivportal-D<span class="visually-hidden">: steht hier</span></span>
    <span class="dup-cell" data-src="ddb">DDB<span class="visually-hidden">: ausgeblendet, solange Archivportal-D mitsucht</span></span>
    <span class="dup-cell" data-src="europeana">Europeana<span class="visually-hidden">: ausgeblendet, solange die DDB mitsucht</span></span>
    <span class="dup-from">Bibliotheken, Museen, Mediatheken und andere Einrichtungen in Deutschland</span>
    <span class="dup-gap"></span>
    <span class="dup-cell is-home" data-src="ddb">DDB<span class="visually-hidden">: steht hier</span></span>
    <span class="dup-cell" data-src="europeana">Europeana<span class="visually-hidden">: ausgeblendet, solange die DDB mitsucht</span></span>
    <span class="dup-from">Einrichtungen in anderen Ländern</span>
    <span class="dup-gap"></span>
    <span class="dup-gap"></span>
    <span class="dup-cell is-home" data-src="europeana">Europeana<span class="visually-hidden">: steht hier</span></span>
  </div>
  <div class="dup-chain-grid is-data">
    <span class="dup-from">Forschungsdaten aus RADAR4Memory</span>
    <span class="dup-cell is-home" data-src="r4m">RADAR4Memory<span class="visually-hidden">: steht hier</span></span>
    <span class="dup-cell" data-src="datacite">DataCite<span class="visually-hidden">: ausgeblendet, solange RADAR4Memory mitsucht</span></span>
    <span class="dup-from">Forschungsdaten aus anderen Repositorien</span>
    <span class="dup-gap"></span>
    <span class="dup-cell is-home" data-src="datacite">DataCite<span class="visually-hidden">: steht hier</span></span>
  </div>
  <figcaption id="dup-chain-cap">
    <span class="dup-key"><span class="dup-cell is-home" aria-hidden="true"></span> Hier steht das Objekt.</span>
    <span class="dup-key"><span class="dup-cell" aria-hidden="true"></span> Hier ausgeblendet, solange die Quelle links davon mitsucht.</span>
  </figcaption>
</figure>

Sind zwei solche Quellen ausgewählt, blendet die rechte den gemeinsamen Teil aus. Das zeigt die Seite an drei Stellen:

- **Bei der Quellenauswahl** steht im Schalter ein Zusatz, etwa „DDB ohne Archivgut“ oder „Europeana ohne DDB-Objekte“. Er erscheint, sobald beide Quellen ausgewählt sind.
- **Unter „Treffer je Quelle“** verlängert sich der Balken schraffiert, in der Farbe der Quelle, unter der die ausgeblendeten Treffer stehen; darunter steht ihre Zahl, etwa „+ 6.509 unter DDB“. Ein Klick darauf springt zu dieser Quelle.
- **Im Abschnitt der Quelle** nennt unter der Trefferzahl ein Hinweis, wie viele Treffer ausgeblendet sind und wo sie stehen. „Hier auch zeigen“ nimmt sie in diese Quelle wieder auf; sie erscheinen dann doppelt, und „Wieder ausblenden“ macht das rückgängig. „Zum Abschnitt …“ springt zur anderen Quelle.

Ist nur eine der beiden Quellen ausgewählt, zeigt sie ihren ganzen Bestand. Auch ein Filter auf eine Sparte der DDB oder bei Europeana auf „geliefert über“ hebt das Ausblenden auf. Die Zeitleiste zählt jede Quelle so, wie sie gerade gezeigt wird, also ohne den ausgeblendeten Teil.

Ausgeblendet wird nur zwischen benachbarten Quellen: Europeana blendet aus, was über die DDB kommt, solange die DDB mitsucht. Archivgut, das über die DDB auch zu Europeana gelangt, kann daher doppelt erscheinen, wenn Archivportal-D und Europeana ohne die DDB suchen.

Nicht ausgeblendet werden Briefe aus den Sozinianischen Briefwechseln, die correspSearch ebenfalls verzeichnet (derzeit die Korrespondenz Stanisław Lubienieckis). Mit einer GND-Person können sie in beiden Abschnitten erscheinen: bei correspSearch nur mit Absender:in, Empfänger:in und Datum, bei den Sozinianischen Briefwechseln mit Textausschnitten.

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

Kürzel der Quellen: `apd` (Archivportal-D), `ckg` (Culture Knowledge Graph), `correspsearch` (correspSearch), `ddb` (Deutsche Digitale Bibliothek), `ego` (EGO), `eured` (Religionsfrieden), `europeana` (Europeana), `friver` (Friedensverträge), `kalliope` (Kalliope), `r4m` (RADAR4Memory), `rijks` (Rijksmuseum), `sozinianer` (Sozinianische Briefwechsel), `zp` (Zeitungsportal), `datacite` (DataCite).
