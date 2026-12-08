---
layout: page
title: Quellen
permalink: /quellen/
---

# Quellen und Schnittstellen

Die Quellensuche hat keinen eigenen Server und keinen eigenen Index. Jede Suche wird in Ihrem Browser in mehrere Anfragen an die öffentlichen Schnittstellen der Portale übersetzt; die Ergebnisse kommen direkt von dort. Was eine Quelle nicht anbietet, kann die Seite deshalb auch nicht anzeigen.

| Quelle | Schnittstelle | Schlüssel nötig | Zeitraumfilter |
|---|---|---|---|
| Deutsche Digitale Bibliothek | Solr-Index `search`, API Version 2 | nein | ja |
| Archivportal-D | derselbe Index, Sparte Archiv | nein | ja |
| Deutsches Zeitungsportal | Solr-Index `newspaper-issues` | nein | ja, nach Erscheinungsdatum |
| Culture Knowledge Graph | SPARQL-Endpunkt von NFDI4Culture | nein | nein |
| Rijksmuseum | Search API, PID-Resolver, IIIF | nein | nur Jahr, Jahrzehnt oder Jahrhundert |
| Europäische Friedensverträge | Datendatei des Portals (`data.json`) | nein, aber Proxy nötig | ja, nach Vertragsdatum |
| Dutch Atlantic Sources | MCP-Server des Projekts | nein, aber Proxy nötig | nur in den Transkriptionen |

## Gemeinsame Eingrenzungen

„Suchen in“, „nur mit Digitalisat“ und ein gewählter GND-Datensatz gelten für alle Quellen. Die Seite übersetzt sie in die Möglichkeiten der jeweiligen Schnittstelle:

| Quelle | Titel | Person | Ort | nur mit Digitalisat | GND-Datensatz |
|---|---|---|---|---|---|
| DDB | Titel | beteiligte Personen und Körperschaften | Ortsangaben | ja | GND-Nummer und Namensformen |
| Archivportal-D | wie DDB | wie DDB | wie DDB | ja | wie DDB |
| Zeitungsportal | Titel der Zeitung | Volltext | Volltext | immer digitalisiert | Namensformen im Volltext |
| Culture KG | Bezeichnung | Bezeichnung | Bezeichnung | mit Abbildung | Namensformen in der Bezeichnung |
| Rijksmuseum | Titel | Künstler:in und dargestellte Person | überall | mit Abbildung | bis zu drei Namensformen |
| Friedensverträge | Vertragstitel | Vertragspartner | Vertragsort | mit Digitalisat | GND-Nummer und Namensformen |
| Dutch Atlantic Sources | Beschreibungen der Dokumente | Transkriptionen | Transkriptionen | immer gescannt | Familienname bzw. Ortsnamen |

Die Namensformen eines GND-Datensatzes kommen von lobid-gnd. Verwendet werden nur Formen in lateinischer Schrift, je nach Quelle in der Reihenfolge der GND („Stuyvesant, Petrus“), in natürlicher Reihenfolge („Petrus Stuyvesant“) oder beides. Die DDB verknüpft viele Datensätze selbst mit der GND (Felder `affiliate_fct_normdata` und `place_fct_normdata`); dort findet die GND-Nummer auch Objekte mit abweichender Namensschreibung. Dasselbe gilt für Vertragspartner und Orte der Friedensverträge. In den Transkriptionen von Dutch Atlantic Sources stehen Personen meist nur mit Familiennamen; gesucht wird deshalb danach, auf Wunsch mit allen Schreibweisen (Option „Schreibweisen“).

## Deutsche Digitale Bibliothek

Durchsucht wird der Gesamtbestand der DDB über `https://api.deutsche-digitale-bibliothek.de/2/search/index/search/select`. Die API ist seit Version 2 ohne API-Schlüssel nutzbar und erlaubt Abfragen aus dem Browser. Die Suchanfrage wird unverändert an Solr übergeben; Operatoren wie `AND`, `OR`, `NOT`, Phrasen in Anführungszeichen und Trunkierung mit `*` funktionieren.

Angezeigt werden Titel, Objektart, Datierung, beteiligte Personen, Orte und die liefernde Einrichtung. Vorschaubilder kommen vom IIIF-Server der DDB. Facetten: Sparte, Medientyp und Einrichtung.

Der Zeitraumfilter nutzt die Felder `begin_time` und `end_time` des Index. Gefunden werden Objekte, deren Laufzeit den Zeitraum berührt; Objekte ohne Datierung fallen bei gesetztem Zeitraum heraus.

## Archivportal-D

Das Archivportal-D ist das Archiv-Teilportal der DDB. Die Seite fragt denselben Index ab, beschränkt auf die Sparte Archiv (`sector_fct:sec_01`), und verlinkt die Treffer auf die Objektseiten des Archivportals. Zusätzlich angezeigt werden Signatur und Gliederungskontext (Bestand, Klassifikation). Sind DDB und Archivportal-D gleichzeitig ausgewählt, schließt die DDB-Abfrage die Sparte Archiv aus (`fq={!tag=dup}-sector_fct:sec_01`), damit keine Archivalie zweimal erscheint. Dieselbe Anfrage zählt die ausgeblendeten Treffer mit (`facet.query={!ex=dup key=hidden}sector_fct:sec_01`); die Zahl steht im Abschnitt DDB. Die Option „Archivgut auch hier zeigen“ hebt den Ausschluss auf, ebenso ein Filter auf eine Sparte der DDB. Die Zeitleiste der Startseite zieht dafür den Bestand des Archivportals-D vom Bestand der DDB ab.

## Deutsches Zeitungsportal

Gesucht wird im Volltext der Zeitungsseiten (`plainpagefulltext`) des Index `newspaper-issues`. Ein Treffer ist eine Seite; der Link öffnet die Ausgabe im Zeitungsportal auf dieser Seite. Das Zeitungsportal selbst zählt Ausgaben, deshalb nennt es meist etwas weniger Treffer als diese Seite. Die Textausschnitte mit hervorgehobenen Fundstellen stammen aus der OCR und enthalten deren Fehler, auch Zeichen wie das lange s (ſ). Die Treffer erscheinen nach Relevanz; eine Sortierung nach Datum bietet die Schnittstelle nicht an. Facetten: Zeitungstitel und Verbreitungsort.

## Culture Knowledge Graph

Der Culture Knowledge Graph von NFDI4Culture wird über den öffentlichen SPARQL-Endpunkt `https://nfdi4culture.de/sparql` abgefragt. Durchsucht werden die Bezeichnungen der Forschungsdaten-Objekte, die Einrichtungen über Datenfeeds liefern, etwa aus museum-digital, Bildindex der Kunst und Architektur oder Deutsche Inschriften Online. Alle Wörter der Anfrage müssen in der Bezeichnung vorkommen; Groß- und Kleinschreibung spielt keine Rolle.

Die Anzahl der Treffer und die Facette nach Datenfeed werden in einer zweiten Abfrage gezählt. Bei sehr häufigen Wörtern dauert das einige Sekunden. Über „SPARQL kopieren“ lässt sich die Abfrage übernehmen und im Endpunkt weiterbearbeiten.

## Rijksmuseum

Die Search API des Rijksmuseums (`https://data.rijksmuseum.nl/search/collection`) liefert nur Kennungen. Jede Kennung wird anschließend über den PID-Resolver im Profil Dublin Core aufgelöst, Abbildungen kommen über IIIF. Dieselben Schnittstellen nutzt der MCP-Server [rijksmuseum-mcp-plus](https://github.com/kintopp/rijksmuseum-mcp-plus).

Die Search API kennt keine Freitextsuche über alle Felder. Standardmäßig fragt die Seite deshalb Titel, Künstler:in und Beschreibung getrennt ab und führt die Treffer zusammen; die Trefferzahl ist dann eine Untergrenze. Gesucht wird nach ganzen Wörtern, Trunkierung gibt es nicht. Die Erschließung ist überwiegend niederländisch, niederländische Begriffe wie `Nachtwacht` finden daher mehr. Den Zeitraum kann die Schnittstelle nur als einzelnes Jahr, Jahrzehnt (z. B. 1640 bis 1649) oder Jahrhundert (z. B. 1600 bis 1699) filtern.

## Europäische Friedensverträge

[Europäische Friedensverträge der Vormoderne in Daten](https://friedensvertraege.ieg-mainz.de/) (FriVer+) ist ein Angebot des IEG mit rund 1.800 Verträgen von 1450 bis 1789. Zu jedem Vertrag gibt es Datum, Vertragspartner, Orte, Sprache und Angaben zur Überlieferung, bei vielen auch Digitalisate, bei einigen Transkriptionen, Editionen und ein Regest.

Das Portal hat keine Such-API. Es lädt alle Verträge als eine Datei (`data.json`, rund 4 MB) und sucht im Browser. Die Quellensuche macht es genauso: Die Datei wird bei der ersten Suche einmal geladen, danach rechnen Suche, Facetten und Zeitleiste mit dieser Kopie und antworten sofort. Weil friedensvertraege.ieg-mainz.de für diese Datei keine Abfragen von anderen Websites erlaubt, kommt sie über den Proxy (Route `/friver/data.json`). Ohne Proxy verlinkt der Abschnitt auf die Suche im Portal.

Gesucht wird standardmäßig in Titel, Vertragspartnern und Orten, unter „Suchen in“ auf Wunsch auch in Regest, Überlieferung, Drucken und Literatur. Alle Wörter müssen vorkommen, auch als Wortteil (`Westfal` findet „Westfälisch“); Groß- und Kleinschreibung und Akzente spielen keine Rolle, `ue` findet auch `ü`. Ausgeschlossen wird mit `-Wort` oder `NOT Wort`, eine Wortgruppe steht in Anführungszeichen, `*` allein zeigt alle Verträge. Facetten: Vertragspartner, Ort, Sprache und was im Portal vorhanden ist (Digitalisat, Transkription, Edition). Sortiert wird nach Relevanz oder Datum. Der Link eines Treffers öffnet die Vertragsseite im Portal.

Die Abfrage aller Verträge lässt sich mit „Datendatei“ direkt laden, etwa für eigene Auswertungen in Python oder R.

## Dutch Atlantic Sources

[Dutch Atlantic Sources](https://dutchatlanticsources.com/en) erschließt transkribierte Quellen der Westindischen Compagnie und der niederländischen Atlantikwelt, vor allem aus dem Nationaal Archief und New Yorker Archiven. Abgefragt wird der öffentliche MCP-Server des Projekts (`https://mcp.dutchatlanticsources.com/mcp`, ohne Konto) mit den Werkzeugen `search_transcripts` (Volltext der Transkriptionen) und `search_metadata` (Personen, Orte und Dokumentbeschreibungen, auch für noch nicht transkribierte Dokumente). Welches Werkzeug gilt, wählt man im Abschnitt unter „Suchen in“.

In den Transkriptionen ist ein Treffer eine Fundstelle auf einer Seite; die Zahl in Klammern nennt die Dokumente. Der Ausschnitt zeigt den Text um die Fundstelle, der Link öffnet den Scan mit hervorgehobenem Suchwort. Unter „Schreibweisen“ lässt sich wählen, ob genau das eingegebene Wort gesucht wird, alle im Portal erfassten historischen Schreibweisen oder Wörter, die um einen oder zwei Buchstaben abweichen. Bei der genauen Suche nennt der Abschnitt weitere Schreibweisen aus dem Bestand mit der Zahl ihrer Seiten; ein Klick sucht nach dieser Schreibweise. Sortiert wird nach Relevanz oder Datum. In der Suche nach Personen, Orten und Dokumenten lässt sich die Liste nach diesen drei Arten filtern; einen Zeitfilter gibt es dort nicht.

Der MCP-Server beantwortet keine Anfragen aus Browsern. Die Seite spricht ihn deshalb über denselben Proxy an wie die Friedensverträge (Route `/das/mcp`); der Proxy lässt nur diese beiden Suchwerkzeuge zu. Ohne Proxy zeigt der Abschnitt Links in die Suche des Portals.

Die Parameter der Werkzeuge liest die Seite beim ersten Aufruf vom Server (`tools/list`) und richtet Trefferzahl pro Seite, Blättern und Zeitraum danach (`year_start`, `year_end`). „MCP-Aufruf kopieren“ liefert den genauen Aufruf, etwa zur Weiterverwendung in einem eigenen MCP-Client. Der Server erlaubt 90 Anfragen pro Minute und IP-Adresse; über den Proxy teilen sich alle Besucher:innen dieses Kontingent.

## Zeitleiste

Für DDB, Archivportal-D und Zeitungsportal zählt die Seite die Treffer je Zeitabschnitt mit Facettenabfragen (`facet.query`) an denselben Solr-Indizes. Gezählt wird nach Anfangsdatum (`begin_time`) bzw. Erscheinungsdatum (`publication_date`). Zuerst entsteht eine Übersicht in 50-Jahres-Schritten von 500 bis 2049; daraus wählt die Seite die Spanne, in der 96 Prozent der datierten Treffer liegen; Treffer außerhalb nennt die Zeile unter der Zeitleiste, und zählt dort feiner, je nach verfügbarer Breite in 1-, 2-, 5-, 10-, 25-, 50- oder 100-Jahres-Schritten. Die Zählung berücksichtigt die Facettenfilter der jeweiligen Quelle, nicht aber den gewählten Zeitraum, damit dieser sich wieder erweitern lässt. Für die Friedensverträge zählt die Seite selbst, nach dem Vertragsdatum.

Die Zeitleiste der Startseite zeigt den Gesamtbestand je Jahrzehnt. Ihn bei jedem Aufruf zu zählen, würde die Schnittstellen bis zu 20 Sekunden beschäftigen. Die Zahlen liegen deshalb in `_data/bestand.json` (Stand Dezember 2026); erzeugt werden sie mit einer Bereichsfacette (`facet.range`) über `begin_time` für DDB und Archivportal-D, mit einer Facettenabfrage je Jahrzehnt für das Zeitungsportal und aus der Datendatei für die Friedensverträge. Das Skript `tools/bestand.mjs` erneuert die Datei.

## Datenschutz

Die Seite setzt keine Cookies und bindet keine externen Schriften oder Skripte ein. Bei einer Suche schickt Ihr Browser die Suchanfrage direkt an die ausgewählten Portale; diese sehen dabei Ihre IP-Adresse, wie bei einem Besuch ihrer Websites. Die Datendatei der Friedensverträge und die Anfragen an Dutch Atlantic Sources laufen, sofern eingerichtet, über den Proxy der Betreiber:innen dieser Seite; die Suche in den Friedensverträgen selbst findet nur in Ihrem Browser statt. Der MCP-Server von Dutch Atlantic Sources protokolliert nach eigener Angabe Zeit, gekürzte IP-Adresse, Werkzeug und Suchbegriff und überschreibt diese Daten automatisch. Vorschaubilder werden von den Bildservern der Einrichtungen geladen. Für die Vorschläge aus der GND geht der eingegebene Text ab drei Zeichen an lobid-gnd des Hochschulbibliothekszentrums NRW (hbz).

## Nutzungsbedingungen

Die Metadaten der DDB-API stehen unter CC0; für Digitalisate gelten die Rechteangaben am Objekt. Anwendungen auf Basis der DDB-API sollen mit „Powered by Deutsche Digitale Bibliothek“ gekennzeichnet sein. Für die übrigen Quellen gelten deren Bedingungen.

## Über diese Seite

Idee und Konzept: {{ site.concept }}.
