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
| Kalliope-Verbund | SRU-Schnittstelle (CQL, MODS) | nein, aber Proxy nötig | ja, nach Entstehungszeit |
| Deutsches Zeitungsportal | Solr-Index `newspaper-issues` | nein | ja, nach Erscheinungsdatum |
| Culture Knowledge Graph | SPARQL-Endpunkt von NFDI4Culture | nein | ja, nach Anfangsjahr der Datierung |
| Rijksmuseum | Search API, PID-Resolver, IIIF | nein | nur Jahr, Jahrzehnt oder Jahrhundert |
| Europäische Friedensverträge | Datendatei des Portals (`data.json`) | nein, aber Proxy nötig | ja, nach Vertragsdatum |
| Europäische Geschichte Online | Suchseite des Portals | nein | nein |
| Dutch Atlantic Sources | MCP-Server des Projekts | nein, aber Proxy nötig | nur in den Transkriptionen |

## Gemeinsame Eingrenzungen

„Suchen in“, „nur mit Digitalisat“ und ein gewählter GND-Datensatz gelten für alle Quellen. Die Seite übersetzt sie in die Möglichkeiten der jeweiligen Schnittstelle:

| Quelle | Titel | Person | Ort | nur mit Digitalisat | GND-Datensatz |
|---|---|---|---|---|---|
| DDB | Titel | beteiligte Personen und Körperschaften | Ortsangaben | ja | GND-Nummer und Namensformen |
| Archivportal-D | wie DDB | wie DDB | wie DDB | ja | wie DDB |
| Kalliope | Titel | Personen und Körperschaften | Entstehungsort | nicht möglich | GND-Nummer als Verfasser oder Adressat; Orte über Namensformen |
| Zeitungsportal | Titel der Zeitung | Volltext | Volltext | immer digitalisiert | Namensformen im Volltext |
| Culture KG | Bezeichnung | Bezeichnung | Bezeichnung | mit Abbildung | Namensformen in der Bezeichnung |
| Rijksmuseum | Titel | Künstler:in und dargestellte Person | überall | mit Abbildung | bis zu drei Namensformen |
| Friedensverträge | Vertragstitel | Vertragspartner | Vertragsort | mit Digitalisat | GND-Nummer und Namensformen |
| EGO | Titel | Volltext | Volltext | alles online | Familienname bzw. Ortsname im Volltext |
| Dutch Atlantic Sources | Beschreibungen der Dokumente | Transkriptionen | Transkriptionen | immer gescannt | Familienname bzw. Ortsnamen |

Die Namensformen eines GND-Datensatzes kommen von lobid-gnd. Verwendet werden nur Formen in lateinischer Schrift, je nach Quelle in der Reihenfolge der GND („Stuyvesant, Petrus“), in natürlicher Reihenfolge („Petrus Stuyvesant“) oder beides. Die DDB verknüpft viele Datensätze selbst mit der GND (Felder `affiliate_fct_normdata` und `place_fct_normdata`); dort findet die GND-Nummer auch Objekte mit abweichender Namensschreibung. Dasselbe gilt für Vertragspartner und Orte der Friedensverträge. In den Transkriptionen von Dutch Atlantic Sources stehen Personen meist nur mit Familiennamen; gesucht wird deshalb danach, auf Wunsch mit allen Schreibweisen (Option „Schreibweisen“).

## Deutsche Digitale Bibliothek

Durchsucht wird der Gesamtbestand der DDB über `https://api.deutsche-digitale-bibliothek.de/2/search/index/search/select`. Die API ist seit Version 2 ohne API-Schlüssel nutzbar und erlaubt Abfragen aus dem Browser. Die Suchanfrage wird unverändert an Solr übergeben; Operatoren wie `AND`, `OR`, `NOT`, Phrasen in Anführungszeichen und Trunkierung mit `*` funktionieren.

Angezeigt werden Titel, Objektart, Datierung, beteiligte Personen, Orte und die liefernde Einrichtung. Vorschaubilder kommen vom IIIF-Server der DDB. Facetten: Sparte, Medientyp und Einrichtung.

Der Zeitraumfilter nutzt die Felder `begin_time` und `end_time` des Index. Gefunden werden Objekte, deren Laufzeit den Zeitraum berührt; Objekte ohne Datierung fallen bei gesetztem Zeitraum heraus.

## Archivportal-D

Das Archivportal-D ist das Archiv-Teilportal der DDB. Die Seite fragt denselben Index ab, beschränkt auf die Sparte Archiv (`sector_fct:sec_01`), und verlinkt die Treffer auf die Objektseiten des Archivportals. Zusätzlich angezeigt werden Signatur und Gliederungskontext (Bestand, Klassifikation). Sind DDB und Archivportal-D gleichzeitig ausgewählt, schließt die DDB-Abfrage die Sparte Archiv aus (`fq={!tag=dup}-sector_fct:sec_01`), damit keine Archivalie zweimal erscheint. Dieselbe Anfrage zählt die ausgeblendeten Treffer mit (`facet.query={!ex=dup key=hidden}sector_fct:sec_01`); die Zahl steht im Abschnitt DDB. Die Option „Archivgut auch hier zeigen“ hebt den Ausschluss auf, ebenso ein Filter auf eine Sparte der DDB. Die Zeitleiste der Startseite zieht dafür den Bestand des Archivportals-D vom Bestand der DDB ab.

## Kalliope-Verbund

Der [Kalliope-Verbund](https://kalliope-verbund.info/) der Staatsbibliothek zu Berlin weist Nachlässe, Autographen und Verlagsarchive aus Bibliotheken, Archiven, Museen und Forschungseinrichtungen nach, vor allem Briefe. Abgefragt wird die SRU-Schnittstelle (`https://kalliope-verbund.info/sru`) mit der Suchsprache CQL; die Datensätze kommen im Format MODS 3.7.

Ein Treffer zeigt Titel, Gattung und Umfang, Entstehungszeit und -ort, Verfasser:in und Adressat:in, die besitzende Einrichtung mit Signatur und den Bestand, zu dem das Stück gehört (etwa einen Nachlass). Der Link öffnet den Eintrag im Kalliope-Katalog. Eingrenzungen nutzen die Indizes `ead.title` (Titel), `ead.pers` (Personen und Körperschaften), `ead.geog.origin` (Entstehungsort) und `ead.unitdate` (Entstehungszeit). Ein GND-Datensatz einer Person oder Körperschaft wird über `ead.creator.gnd` und `ead.addressee.gnd` gesucht; so erscheinen alle Briefe und Schriften von und an diese Person, unabhängig von der Schreibweise des Namens. Eigene CQL-Anfragen wie `ead.genre=="Brief" AND Luther` gibt die Seite unverändert weiter. Facetten und eine Zeitleiste gibt es nicht, weil die Schnittstelle keine Zählungen liefert.

Die SRU-Schnittstelle sendet keine CORS-Header. Die Seite fragt sie deshalb über den Proxy ab (Route `/kalliope/sru`); er lässt nur Suchanfragen durch, wiederholt sie einmal, wenn Kalliope nicht antwortet, und hält Antworten eine Stunde vor. Ohne Proxy verlinkt der Abschnitt auf die Suche im Katalog. Kalliope antwortet nicht immer gleich schnell; einzelne Anfragen dauern mehrere Sekunden.

## Deutsches Zeitungsportal

Gesucht wird im Volltext der Zeitungsseiten (`plainpagefulltext`) des Index `newspaper-issues`. Ein Treffer ist eine Seite; der Link öffnet die Ausgabe im Zeitungsportal auf dieser Seite. Das Zeitungsportal selbst zählt Ausgaben, deshalb nennt es meist etwas weniger Treffer als diese Seite. Die Textausschnitte mit hervorgehobenen Fundstellen stammen aus der OCR und enthalten deren Fehler, auch Zeichen wie das lange s (ſ). Die Treffer erscheinen nach Relevanz; eine Sortierung nach Datum bietet die Schnittstelle nicht an. Facetten: Zeitungstitel und Verbreitungsort.

## Culture Knowledge Graph

Der Culture Knowledge Graph von NFDI4Culture wird über den öffentlichen SPARQL-Endpunkt `https://nfdi4culture.de/sparql` abgefragt. Durchsucht werden die Bezeichnungen der Forschungsdaten-Objekte, die Einrichtungen über Datenfeeds liefern, etwa aus museum-digital, Bildindex der Kunst und Architektur oder Deutsche Inschriften Online. Alle Wörter der Anfrage müssen in der Bezeichnung vorkommen; Groß- und Kleinschreibung spielt keine Rolle.

Viele Objekte tragen eine Datierung (`cto:CTO_0001073`), allerdings als freien Text: „1530“, „1530-1540“, „April 12, 1530“, „ca. 800“ oder ISO-Intervalle. Als Jahr gilt die erste drei- oder vierstellige Zahl darin; das rechnet die SPARQL-Abfrage selbst aus. Danach richten sich der Zeitraumfilter und die Zeitleiste. Objekte ohne solche Zahl, etwa mit „19. century“, gelten als undatiert und fallen bei gesetztem Zeitraum heraus.

Die Anzahl der Treffer und die Facette nach Datenfeed werden in einer zweiten Abfrage gezählt. Bei sehr häufigen Wörtern dauert das einige Sekunden. Über „SPARQL kopieren“ lässt sich die Abfrage übernehmen und im Endpunkt weiterbearbeiten.

## Rijksmuseum

Die Search API des Rijksmuseums (`https://data.rijksmuseum.nl/search/collection`) liefert nur Kennungen. Jede Kennung wird anschließend über den PID-Resolver im Profil Dublin Core aufgelöst, Abbildungen kommen über IIIF. Dieselben Schnittstellen nutzt der MCP-Server [rijksmuseum-mcp-plus](https://github.com/kintopp/rijksmuseum-mcp-plus).

Die Search API kennt keine Freitextsuche über alle Felder. Standardmäßig fragt die Seite deshalb Titel, Künstler:in und Beschreibung getrennt ab und führt die Treffer zusammen; die Trefferzahl ist dann eine Untergrenze. Gesucht wird nach ganzen Wörtern, Trunkierung gibt es nicht. Die Erschließung ist überwiegend niederländisch, niederländische Begriffe wie `Nachtwacht` finden daher mehr. Den Zeitraum kann die Schnittstelle nur als einzelnes Jahr, Jahrzehnt (z. B. 1640 bis 1649) oder Jahrhundert (z. B. 1600 bis 1699) filtern.

## Europäische Friedensverträge

[Europäische Friedensverträge der Vormoderne in Daten](https://friedensvertraege.ieg-mainz.de/) (FriVer+) ist ein Angebot des IEG mit rund 1.800 Verträgen von 1450 bis 1789. Zu jedem Vertrag gibt es Datum, Vertragspartner, Orte, Sprache und Angaben zur Überlieferung, bei vielen auch Digitalisate, bei einigen Transkriptionen, Editionen und ein Regest.

Das Portal hat keine Such-API. Es lädt alle Verträge als eine Datei (`data.json`, rund 4 MB) und sucht im Browser. Die Quellensuche macht es genauso: Die Datei wird bei der ersten Suche einmal geladen, danach rechnen Suche, Facetten und Zeitleiste mit dieser Kopie und antworten sofort. Weil friedensvertraege.ieg-mainz.de für diese Datei keine Abfragen von anderen Websites erlaubt, kommt sie über den Proxy (Route `/friver/data.json`). Ohne Proxy verlinkt der Abschnitt auf die Suche im Portal.

Gesucht wird standardmäßig in Titel, Vertragspartnern und Orten, unter „Suchen in“ auf Wunsch auch in Regest, Überlieferung, Drucken und Literatur. Alle Wörter müssen vorkommen, auch als Wortteil (`Westfal` findet „Westfälisch“); Groß- und Kleinschreibung und Akzente spielen keine Rolle, `ue` findet auch `ü`. Ausgeschlossen wird mit `-Wort` oder `NOT Wort`, eine Wortgruppe steht in Anführungszeichen, `*` allein zeigt alle Verträge. Facetten: Vertragspartner, Ort, Sprache und was im Portal vorhanden ist (Digitalisat, Transkription, Edition). Sortiert wird nach Relevanz oder Datum. Der Link eines Treffers öffnet die Vertragsseite im Portal.

Die Abfrage aller Verträge lässt sich mit „Datendatei“ direkt laden, etwa für eigene Auswertungen in Python oder R.

## Europäische Geschichte Online

[EGO | Europäische Geschichte Online](https://www.ieg-ego.eu/) ist ein Angebot des IEG: wissenschaftliche Beiträge zur Geschichte Europas zwischen 1450 und 1950, deutsch und englisch, gegliedert in Threads, dazu Medien mit Bildern, Karten und Quellen und deren Herkunft. EGO hat keine offene Such-API, erlaubt aber Abfragen seiner Suchseite (`https://www.ieg-ego.eu/search`) aus dem Browser. Die Seite liest deren Trefferliste aus: zehn Treffer je Abfrage, bei Beiträgen mit Autor:in und Thread, bei Medien mit Urheber:in, Bildnachweis und dem Beitrag, in dem das Medium steht.

Unter „Inhalt“ lässt sich die Suche auf Beiträge beschränken, unter „Sprache“ auf deutsche oder englische Fassungen; sortiert wird nach Relevanz oder Datum. Mehrere Wörter müssen alle vorkommen, `*` trunkiert. Wortgruppen in Anführungszeichen kennt EGO nicht; die Anführungszeichen werden entfernt. Einen Zeitfilter bietet die Suchseite nicht. Weil die Seite das HTML der Suchseite ausliest, kann eine Umgestaltung von EGO die Anbindung unterbrechen; der Abschnitt meldet das dann.

## Dutch Atlantic Sources

[Dutch Atlantic Sources](https://dutchatlanticsources.com/en) erschließt transkribierte Quellen der Westindischen Compagnie und der niederländischen Atlantikwelt, vor allem aus dem Nationaal Archief und New Yorker Archiven. Abgefragt wird der öffentliche MCP-Server des Projekts (`https://mcp.dutchatlanticsources.com/mcp`, ohne Konto) mit den Werkzeugen `search_transcripts` (Volltext der Transkriptionen) und `search_metadata` (Personen, Orte und Dokumentbeschreibungen, auch für noch nicht transkribierte Dokumente). Welches Werkzeug gilt, wählt man im Abschnitt unter „Suchen in“.

In den Transkriptionen ist ein Treffer eine Fundstelle auf einer Seite; die Zahl in Klammern nennt die Dokumente. Der Ausschnitt zeigt den Text um die Fundstelle, der Link öffnet den Scan mit hervorgehobenem Suchwort. Unter „Schreibweisen“ lässt sich wählen, ob genau das eingegebene Wort gesucht wird, alle im Portal erfassten historischen Schreibweisen oder Wörter, die um einen oder zwei Buchstaben abweichen. Bei der genauen Suche nennt der Abschnitt weitere Schreibweisen aus dem Bestand mit der Zahl ihrer Seiten; ein Klick sucht nach dieser Schreibweise. Sortiert wird nach Relevanz oder Datum. In der Suche nach Personen, Orten und Dokumenten lässt sich die Liste nach diesen drei Arten filtern; einen Zeitfilter gibt es dort nicht.

Der MCP-Server beantwortet keine Anfragen aus Browsern. Die Seite spricht ihn deshalb über denselben Proxy an wie die Friedensverträge (Route `/das/mcp`); der Proxy lässt nur diese beiden Suchwerkzeuge zu. Ohne Proxy zeigt der Abschnitt Links in die Suche des Portals.

Die Parameter der Werkzeuge liest die Seite beim ersten Aufruf vom Server (`tools/list`) und richtet Trefferzahl pro Seite, Blättern und Zeitraum danach (`year_start`, `year_end`). „MCP-Aufruf kopieren“ liefert den genauen Aufruf, etwa zur Weiterverwendung in einem eigenen MCP-Client. Der Server erlaubt 90 Anfragen pro Minute und IP-Adresse; über den Proxy teilen sich alle Besucher:innen dieses Kontingent.

## Zeitleiste

Für DDB, Archivportal-D und Zeitungsportal zählt die Seite die Treffer je Zeitabschnitt mit Facettenabfragen (`facet.query`) an denselben Solr-Indizes. Gezählt wird nach Anfangsdatum (`begin_time`) bzw. Erscheinungsdatum (`publication_date`). Zuerst entsteht eine Übersicht in 50-Jahres-Schritten von 500 bis 2049; daraus wählt die Seite die Spanne, in der 96 Prozent der datierten Treffer liegen; Treffer außerhalb nennt die Zeile unter der Zeitleiste, und zählt dort feiner, je nach verfügbarer Breite in 1-, 2-, 5-, 10-, 25-, 50- oder 100-Jahres-Schritten. Die Zählung berücksichtigt die Facettenfilter der jeweiligen Quelle, nicht aber den gewählten Zeitraum, damit dieser sich wieder erweitern lässt. Für die Friedensverträge zählt die Seite selbst, nach dem Vertragsdatum. Für den Culture Knowledge Graph zählt eine einzige SPARQL-Abfrage die Treffer je Jahr; daraus bildet die Seite alle Abschnitte.

Kalliope, Rijksmuseum, Dutch Atlantic Sources und EGO fehlen in der Zeitleiste nach einer Suche. Kalliope und das Rijksmuseum könnten nur eine Zeitspanne je Anfrage zählen; eine Zeitleiste bräuchte 40 bis über 100 Anfragen pro Suche, bei Kalliope je einige Sekunden. Dutch Atlantic Sources erlaubt 90 Anfragen pro Minute für alle Besucher:innen zusammen, und die Treffer in EGO haben keine Datierung.

Die Zeitleiste der Startseite zeigt den Gesamtbestand je Jahrzehnt. Ihn bei jedem Aufruf zu zählen, würde die Schnittstellen bis zu 20 Sekunden beschäftigen. Die Zahlen liegen deshalb in `_data/bestand.json` (Stand Dezember 2026); erzeugt werden sie mit einer Bereichsfacette (`facet.range`) über `begin_time` für DDB und Archivportal-D, mit einer Facettenabfrage je Jahrzehnt für das Zeitungsportal, aus der Datendatei für die Friedensverträge, mit einer SPARQL-Abfrage für den Culture Knowledge Graph und mit je einer Zählanfrage pro Jahrzehnt für Kalliope (`ead.unitdate`) und das Rijksmuseum (`creationDate`, etwa `164*`). Kalliope und das Rijksmuseum erscheinen deshalb nur auf der Startseite. Bei Kalliope zählen Stücke mit einer Laufzeit, etwa Briefsammlungen, in jedem Jahrzehnt, das sie berühren; beim Culture Knowledge Graph zählen Objekte mit mehreren Datierungen mehrfach. Das Skript `tools/bestand.mjs` erneuert die Datei.

## Datenschutz

Die Seite setzt keine Cookies und bindet keine externen Schriften oder Skripte ein. Bei einer Suche schickt Ihr Browser die Suchanfrage direkt an die ausgewählten Portale; diese sehen dabei Ihre IP-Adresse, wie bei einem Besuch ihrer Websites. Die Datendatei der Friedensverträge und die Anfragen an Kalliope und Dutch Atlantic Sources laufen, sofern eingerichtet, über den Proxy der Betreiber:innen dieser Seite; die Suche in den Friedensverträgen selbst findet nur in Ihrem Browser statt. Der MCP-Server von Dutch Atlantic Sources protokolliert nach eigener Angabe Zeit, gekürzte IP-Adresse, Werkzeug und Suchbegriff und überschreibt diese Daten automatisch. Vorschaubilder werden von den Bildservern der Einrichtungen geladen. Für die Vorschläge aus der GND geht der eingegebene Text ab drei Zeichen an lobid-gnd des Hochschulbibliothekszentrums NRW (hbz).

## Nutzungsbedingungen

Die Metadaten der DDB-API stehen unter CC0; für Digitalisate gelten die Rechteangaben am Objekt. Anwendungen auf Basis der DDB-API sollen mit „Powered by Deutsche Digitale Bibliothek“ gekennzeichnet sein. Für die übrigen Quellen gelten deren Bedingungen.

## Über diese Seite

Idee und Konzept: {{ site.concept }}.
