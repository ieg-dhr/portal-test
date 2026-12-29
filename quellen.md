---
layout: page
title: Quellen
permalink: /quellen/
description: "Welche Portale die Quellensuche abfragt, über welche Schnittstellen das geschieht und was sich bei jeder Quelle eingrenzen lässt."
---

# Quellen und Schnittstellen

Die Quellensuche hat keinen eigenen Server und keinen eigenen Index. Jede Suche wird in Ihrem Browser in mehrere Anfragen an die öffentlichen Schnittstellen der Portale übersetzt; die Ergebnisse kommen direkt von dort. Was eine Quelle nicht anbietet, kann die Seite deshalb auch nicht anzeigen.

| Quelle | Schnittstelle | Schlüssel nötig | Zeitraumfilter |
|---|---|---|---|
| Archivportal-D | Solr-Index `search` der DDB, Sparte Archiv | nein | ja |
| correspSearch | API 2.0 (TEI-JSON), nur mit GND-Person oder -Ort | nein | ja, nach Briefdatum |
| Culture Knowledge Graph | SPARQL-Endpunkt von NFDI4Culture | nein | ja, nach Anfangsjahr der Datierung |
| Deutsche Digitale Bibliothek | Solr-Index `search`, API Version 2 | nein | ja |
| Deutsches Zeitungsportal | Solr-Index `newspaper-issues` | nein | ja, nach Erscheinungsdatum |
| EGO | Suchseite des Portals (HTML) | nein | ja, nach Jahrzehnten |
| Europeana | Search API (JSON) | ja, liegt im Proxy | ja, nach Jahr der Datierung |
| Europäische Friedensverträge | Datendatei des Portals (`data.json`) | nein, aber Proxy nötig | ja, nach Vertragsdatum |
| Europäische Religionsfrieden Digital | REST-Schnittstelle von wdbplus (XML) | nein | ja, nach dem Datum der Regelung |
| Kalliope-Verbund | SRU-Schnittstelle (CQL, MODS) | nein, aber Proxy nötig | ja, nach Entstehungszeit |
| Rijksmuseum | Search API, PID-Resolver, IIIF | nein | nur Jahr, Jahrzehnt oder Jahrhundert |
| Sozinianische Briefwechsel | GraphQL-Schnittstelle der Edition (JSON) | nein, aber Proxy nötig | ja, nach Briefdatum |
| **Forschungsdaten** | | | |
| RADAR4Memory | Suche der Weboberfläche (HTML-Ausschnitt) | nein, aber Proxy nötig | nein |
| DataCite | REST-API (JSON) | nein | nein |

Die Forschungsdaten stehen auf der Seite in einer eigenen Gruppe: Es sind keine Quellen im engeren Sinn, sondern veröffentlichte Ergebnisse historischer Arbeit, etwa Datenbanken, Transkriptionen, Register oder Interviews.

<div class="toc-rail" markdown="1">
<nav class="toc" aria-labelledby="toc-title" markdown="1">
<p id="toc-title">Inhalt</p>

* Inhalt
{:toc}
</nav>
</div>

## Gemeinsame Eingrenzungen

„Suchen in“, „nur mit Digitalisat“ und ein gewählter GND-Datensatz gelten für alle Quellen. Die Seite übersetzt sie in die Möglichkeiten der jeweiligen Schnittstelle:

| Quelle | Titel | Person | Ort | nur mit Digitalisat | GND-Datensatz |
|---|---|---|---|---|---|
| Archivportal-D | wie DDB | wie DDB | wie DDB | ja | wie DDB |
| correspSearch | nicht möglich | über den GND-Datensatz | über den GND-Datensatz | nicht möglich | nötig: GND-Nummer, bei Orten die Verknüpfung mit GeoNames |
| Culture KG | Bezeichnung | Bezeichnung | Bezeichnung | mit Abbildung | Namensformen in der Bezeichnung |
| DataCite | Titel | Ersteller:innen | überall | alles digital | bis zu drei Namensformen |
| DDB | Titel | beteiligte Personen und Körperschaften | Ortsangaben | ja | GND-Nummer und Namensformen |
| EGO | überall | überall | überall | alles digital | eine Namensform im Freitext |
| Europeana | Titel | beteiligte Personen (`who:`) | Orte (`where:`) | mit Digitalisat (`media`) | GND-URI und bis zu drei Namensformen |
| Friedensverträge | Vertragstitel | Vertragspartner | Vertragsort | mit Digitalisat | GND-Nummer und Namensformen |
| Kalliope | Titel | Personen und Körperschaften | Entstehungsort | nicht möglich | GND-Nummer als Verfasser oder Adressat; Orte über Namensformen |
| RADAR4Memory | überall | überall | überall | alles digital | Name im Freitext |
| Religionsfrieden (EuReD) | überall | überall | überall | alles digital | bis zu drei Namensformen im Volltext |
| Rijksmuseum | Titel | Künstler:in und dargestellte Person | überall | mit Abbildung | bis zu drei Namensformen |
| Sozinianische Briefwechsel | Briefkopf (wer an wen, wo, wann) | Absender:in und Empfänger:in | Absende- und Empfangsort | alles digital | Personen: GND-Nummer bei Absender:in oder Empfänger:in und Familiennamen; Orte über Namensformen |
| Zeitungsportal | Titel der Zeitung | Volltext | Volltext | immer digitalisiert | Namensformen im Volltext |

Die Namensformen eines GND-Datensatzes kommen von lobid-gnd. Verwendet werden nur Formen in lateinischer Schrift, je nach Quelle in der Reihenfolge der GND („Stuyvesant, Petrus“), in natürlicher Reihenfolge („Petrus Stuyvesant“) oder beides. Die DDB verknüpft viele Datensätze selbst mit der GND (Felder `affiliate_fct_normdata` und `place_fct_normdata`); dort findet die GND-Nummer auch Objekte mit abweichender Namensschreibung. Dasselbe gilt für Vertragspartner und Orte der Friedensverträge.

## Archivportal-D

Das Archivportal-D ist das Archiv-Teilportal der DDB. Die Seite fragt deren Solr-Index ab (siehe Deutsche Digitale Bibliothek), beschränkt auf die Sparte Archiv (`sector_fct:sec_01`), und verlinkt die Treffer auf die Objektseiten des Archivportals. Zusätzlich angezeigt werden Signatur und Gliederungskontext (Bestand, Klassifikation). Sind DDB und Archivportal-D gleichzeitig ausgewählt, schließt die DDB-Abfrage die Sparte Archiv aus (`fq={!tag=dup}-sector_fct:sec_01`), damit keine Archivalie zweimal erscheint. Dieselbe Anfrage zählt die ausgeblendeten Treffer mit (`facet.query={!ex=dup key=hidden}sector_fct:sec_01`); die Zahl steht im Abschnitt DDB unter der Trefferzahl und in „Treffer je Quelle“. „Hier auch zeigen“ in diesem Hinweis hebt den Ausschluss auf, ebenso ein Filter auf eine Sparte der DDB (siehe [Hilfe: Doppelte Treffer]({{ '/hilfe/' | relative_url }}#doppelte-treffer)). Die Zeitleiste der Startseite zieht dafür den Bestand des Archivportals-D vom Bestand der DDB ab.

## correspSearch

[correspSearch](https://correspsearch.net/) der Berlin-Brandenburgischen Akademie der Wissenschaften sammelt die Metadaten edierter Briefe aus gedruckten und digitalen Briefeditionen: wer wem von wo nach wo und wann geschrieben hat. Im Dezember 2026 waren es rund 429.000 Briefe aus etwa 650 Editionen, vom 15. bis ins 20. Jahrhundert, die meisten aus dem 18. und 19. Jahrhundert. Die Seite fragt die [API 2.0](https://correspsearch.net/de/api.html) im Format TEI-JSON ab (`https://correspsearch.net/api/v2.0/tei-json.xql`). Sie erlaubt Abfragen aus dem Browser, braucht keinen Schlüssel und gilt beim Anbieter noch als Beta. Die Daten stehen unter CC BY 4.0.

Eine Freitextsuche gibt es nicht: correspSearch findet Briefe über die Normdaten der Korrespondenzpartner. Gesucht wird deshalb nur, wenn oben ein GND-Datensatz gewählt ist:

- **Person oder Körperschaft:** über die GND-Nummer (Parameter `s`). Es erscheinen alle Briefe von und an sie, gleich wie die Edition den Namen schreibt. Die Option „Briefe“ grenzt auf „nur von“ oder „nur an“ ein.
- **Ort:** über GeoNames (Parameter `p`), denn correspSearch kennt Orte nur so. Die GeoNames-Kennung stammt aus den Verknüpfungen des GND-Datensatzes bei lobid-gnd; fehlt sie, sagt der Abschnitt das. „Ort als“ unterscheidet Schreib- und Empfangsort.

Ist kein GND-Datensatz gewählt, schlägt der Abschnitt bis zu vier Personen aus der GND zum Suchtext vor, zu denen correspSearch Briefe kennt, mit deren Zahl. Ein Klick wählt die Person für die ganze Suche, wie ein Vorschlag unter dem Suchfeld; dann suchen auch alle anderen Quellen nach ihren Namensformen. Findet sich keine solche Person, etwa bei Sachbegriffen, steht correspSearch bei den Quellen ohne Treffer.

Ein Treffer zeigt Absender:in und Empfänger:in, das Briefdatum, Schreib- und Empfangsort, die Art der Edition und die Edition selbst. Der Link öffnet den Brief in der Edition, wenn sie eine Adresse dafür angibt, sonst die Edition. Die Option „Edition“ grenzt auf Briefe aus Editionen ein, die nur online, gedruckt und online oder nur gedruckt erschienen sind. „Nur mit Digitalisat“ lässt sich nicht anwenden: correspSearch weist Briefe nach, keine Digitalisate. Der Zeitraum gilt für das Briefdatum; Briefe mit einer Zeitspanne zählen, wenn sie ihn berühren. Facetten bietet die API nicht.

Die API liefert zehn Briefe je Anfrage und nimmt nur wenige Anfragen je Sekunde an; wer schneller fragt, bekommt „429 Too Many Requests“. Die Seite stellt deshalb alle Anfragen an correspSearch in eine Warteschlange, in der die Trefferliste vor den Zählungen für die Zeitleiste kommt.

## Culture Knowledge Graph

Der Culture Knowledge Graph von NFDI4Culture wird über den öffentlichen SPARQL-Endpunkt `https://nfdi4culture.de/sparql` abgefragt. Durchsucht werden die Bezeichnungen der Forschungsdaten-Objekte, die Einrichtungen über Datenfeeds liefern, etwa aus museum-digital, Bildindex der Kunst und Architektur oder Deutsche Inschriften Online. Alle Wörter der Anfrage müssen in der Bezeichnung vorkommen; Groß- und Kleinschreibung spielt keine Rolle.

Viele Objekte tragen eine Datierung (`cto:CTO_0001073`), allerdings als freien Text: „1530“, „1530-1540“, „April 12, 1530“, „ca. 800“ oder ISO-Intervalle. Als Jahr gilt die erste drei- oder vierstellige Zahl darin; das rechnet die SPARQL-Abfrage selbst aus. Danach richten sich der Zeitraumfilter und die Zeitleiste. Objekte ohne solche Zahl, etwa mit „19. century“, gelten als undatiert und fallen bei gesetztem Zeitraum heraus.

Die Anzahl der Treffer und die Facette nach Datenfeed werden in einer zweiten Abfrage gezählt. Bei sehr häufigen Wörtern dauert das einige Sekunden. Über „SPARQL kopieren“ lässt sich die Abfrage übernehmen und im Endpunkt weiterbearbeiten.

## Deutsche Digitale Bibliothek

Durchsucht wird der Gesamtbestand der DDB über `https://api.deutsche-digitale-bibliothek.de/2/search/index/search/select`. Die API ist seit Version 2 ohne API-Schlüssel nutzbar und erlaubt Abfragen aus dem Browser. Die Suchanfrage wird unverändert an Solr übergeben; Operatoren wie `AND`, `OR`, `NOT`, Phrasen in Anführungszeichen und Trunkierung mit `*` funktionieren.

Angezeigt werden Titel, Objektart, Datierung, beteiligte Personen, Orte und die liefernde Einrichtung. Vorschaubilder kommen vom IIIF-Server der DDB. Facetten: Sparte, Medientyp und Einrichtung.

Der Zeitraumfilter nutzt die Felder `begin_time` und `end_time` des Index. Gefunden werden Objekte, deren Laufzeit den Zeitraum berührt; Objekte ohne Datierung fallen bei gesetztem Zeitraum heraus.

## Deutsches Zeitungsportal

Gesucht wird im Volltext der Zeitungsseiten (`plainpagefulltext`) des Index `newspaper-issues`. Ein Treffer ist eine Seite; der Link öffnet die Ausgabe im Zeitungsportal auf dieser Seite. Das Zeitungsportal selbst zählt Ausgaben, deshalb nennt es meist etwas weniger Treffer als diese Seite. Die Textausschnitte mit hervorgehobenen Fundstellen stammen aus der OCR und enthalten deren Fehler, auch Zeichen wie das lange s (ſ). Die Treffer erscheinen nach Relevanz; eine Sortierung nach Datum bietet die Schnittstelle nicht an. Facetten: Zeitungstitel und Verbreitungsort.

## EGO | Europäische Geschichte Online

[EGO](https://www.ieg-ego.eu/) ist die transkulturelle Geschichte Europas im Internet, herausgegeben vom IEG: begutachtete Beiträge zur Geschichte Europas zwischen 1450 und 1950, verknüpft mit Medien (Bildern, Karten, Quellen) und Abbildungen, auf Deutsch und Englisch. Es sind Forschungsbeiträge, keine Quellen im engeren Sinn; sie ergänzen die Treffer um Überblick und Einordnung.

Eine Such-API hat EGO nicht. Abgefragt wird die Suchseite des Portals (`/search?SearchableText=…`), die Abfragen von anderen Websites erlaubt; die Seite liest die Trefferliste aus dem HTML aus. Ändert EGO die Gestaltung dieser Seite, muss der Adapter angepasst werden; der Abschnitt meldet das dann. Ein Treffer zeigt Titel, Art (Beitrag, Medium oder Abbildung) und Sprache, Autor:innen, den Ort im Portal und den Anfang der Beschreibung. Deutsche und englische Fassungen eines Beitrags erscheinen als eigene Treffer.

Alle Wörter müssen vorkommen, `*` kürzt am Wortende. Anführungszeichen, Klammern und `AND`, `OR`, `NOT` wirken nicht verlässlich; die Seite entfernt sie. „Inhalt“ grenzt auf Beiträge ein, so wie die Suche des Portals selbst. Der Zeitraum nutzt die Zeitangabe der Einträge in Jahrzehnten (von 1450 bis 2010); ein gewählter Zeitraum wird auf ganze Jahrzehnte erweitert. Facetten gibt es nicht, weil die Suchseite keine Zählungen liefert. Für die Zeitleiste stellt die Seite je Abschnitt eine Zählanfrage über dessen Jahrzehnte (siehe Zeitleiste). Ein GND-Datensatz wird als Name im Freitext gesucht.

## Europeana

[Europeana](https://www.europeana.eu/de) verzeichnet Kulturerbe aus Archiven, Bibliotheken und Museen in ganz Europa, im Dezember 2026 rund 63 Millionen Objekte. Die Einrichtungen liefern ihre Daten meist über nationale oder fachliche Aggregatoren; für Deutschland ist das vor allem die Deutsche Digitale Bibliothek. Die Seite fragt die [Search API](https://europeana.atlassian.net/wiki/spaces/EF/pages/2385739812) ab (`https://api.europeana.eu/record/v2/search.json`).

Die API verlangt einen Schlüssel, und Europeana bittet darum, ihn nicht in Websites oder Quelltext sichtbar zu machen. Die Seite fragt deshalb über den Proxy (Route `/europeana/search`): Er hält den Schlüssel als geheime Variable, reicht nur Suchanfragen mit festen Parametern weiter, entfernt den Schlüssel aus den Antworten (die API wiederholt ihn dort) und hält Antworten eine Stunde vor. Ohne Proxy verlinkt der Abschnitt auf die Suche bei Europeana.

Gesucht wird in der Suchsprache Solr: Mehrere Wörter müssen alle vorkommen, `"…"` bildet eine Phrase, `*` kürzt am Wortende, `AND`, `OR` und `NOT` verknüpfen. Doppelpunkte, Klammern und andere Sonderzeichen entfernt die Seite, weil die API sie sonst als Feldnamen liest. „Titel“, „Person“ und „Ort“ suchen in `title:`, `who:` und `where:`. Ein GND-Datensatz wird über seine GND-URI gesucht, die viele Datensätze aus der DDB tragen, und über bis zu drei Namensformen. Der Zeitraum gilt für das Jahr der Datierung (Facette `YEAR`); Objekte ohne Jahr fallen dann heraus. „Nur mit Digitalisat“ verlangt eine Abbildung oder Datei (`media=true`), „Nachnutzung: frei nachnutzbar“ eine offene Lizenz. Facetten: Art, Land, Einrichtung und „geliefert über“ (der Aggregator). Sortiert wird nach Relevanz oder mit Vorschaubild zuerst.

Ein Treffer zeigt Titel, Jahr, Art und Rechteangabe, Urheber:innen, die Einrichtung mit Land, den Aggregator („geliefert über …“), den Anfang der Beschreibung und ein Vorschaubild; der Link öffnet das Objekt bei Europeana. Die API gibt nur die ersten 1.000 Treffer einer Suche in Relevanzfolge heraus; danach hilft Eingrenzen oder die Suche bei Europeana. Für die Zeitleiste zählt eine einzige Anfrage alle Jahre über die Facette `YEAR`.

**Doppelte Treffer mit der DDB:** Die DDB liefert ihre Objekte an Europeana weiter, dort unter dem Namen „German Digital Library“. Sucht die DDB mit, blendet Europeana diese Objekte aus (`qf=-PROVIDER:"German Digital Library"`) und nennt ihre Zahl in einem Hinweis. „Hier auch zeigen“ in diesem Hinweis hebt das auf, ebenso ein Filter auf „geliefert über“. Die Zeitleiste zählt Europeana dann ebenfalls ohne diese Objekte; auf der Startseite steht dafür eine eigene Zählung in `_data/bestand.json`. Auch Bestände des Archivportals-D erreichen Europeana über die DDB; sucht nur das Archivportal-D mit, nicht aber die DDB, können sie doppelt erscheinen.

## Europäische Friedensverträge

[Europäische Friedensverträge der Vormoderne in Daten](https://friedensvertraege.ieg-mainz.de/) (FriVer+) ist ein Angebot des IEG mit rund 1.800 Verträgen von 1450 bis 1789. Zu jedem Vertrag gibt es Datum, Vertragspartner, Orte, Sprache und Angaben zur Überlieferung, bei vielen auch Digitalisate, bei einigen Transkriptionen, Editionen und ein Regest.

Das Portal hat keine Such-API. Es lädt alle Verträge als eine Datei (`data.json`, rund 4 MB) und sucht im Browser. Die Quellensuche macht es genauso: Die Datei wird bei der ersten Suche einmal geladen, danach rechnen Suche, Facetten und Zeitleiste mit dieser Kopie und antworten sofort. Weil friedensvertraege.ieg-mainz.de für diese Datei keine Abfragen von anderen Websites erlaubt, kommt sie über den Proxy (Route `/friver/data.json`). Ohne Proxy verlinkt der Abschnitt auf die Suche im Portal.

Gesucht wird standardmäßig in Titel, Vertragspartnern und Orten, unter „Suchen in“ auf Wunsch auch in Regest, Überlieferung, Drucken und Literatur. Alle Wörter müssen vorkommen, auch als Wortteil (`Westfal` findet „Westfälisch“); Groß- und Kleinschreibung und Akzente spielen keine Rolle, `ue` findet auch `ü`. Ausgeschlossen wird mit `-Wort` oder `NOT Wort`, eine Wortgruppe steht in Anführungszeichen, `*` allein zeigt alle Verträge. Facetten: Vertragspartner, Ort, Sprache und was im Portal vorhanden ist (Digitalisat, Transkription, Edition). Sortiert wird nach Relevanz oder Datum. Der Link eines Treffers öffnet die Vertragsseite im Portal.

Die Abfrage aller Verträge lässt sich mit „Datendatei“ direkt laden, etwa für eigene Auswertungen in Python oder R.

## Europäische Religionsfrieden Digital

[Europäische Religionsfrieden Digital](https://eured.de/) (EuReD) ediert die Rechtsordnungen konfessioneller Koexistenz in Europa von 1485 bis 1802, mit Einleitungen, in zwölf Modulen; ein Vorhaben der Akademie der Wissenschaften und der Literatur Mainz mit der ULB Darmstadt. In der Quellensuche heißt die Quelle kurz „Religionsfrieden“.

Abgefragt wird die REST-Schnittstelle der Edition (wdbplus auf dem eXist-Server der ULB Darmstadt, `search/collection/pa000008.xml`), die Abfragen aus dem Browser erlaubt. Gesucht wird im Volltext der Einleitungen und edierten Texte. Die Schnittstelle versteht die Lucene-Syntax: Mehrere Wörter müssen alle vorkommen, `"…"` ist eine Phrase, `*` kürzt am Wortende (nicht am Wortanfang), `AND`, `OR` und `NOT` verknüpfen. Zeichen, an denen die Schnittstelle scheitert (etwa Klammern), entfernt die Seite und sagt es.

Die Schnittstelle liefert 25 Treffer je Seite mit Titel, Datierung und Autor:in der Einleitung, aber weder Zeitraumfilter noch Facetten. Weil die Edition klein ist (rund 130 Dateien), lädt die Seite alle Treffer einer Suche in wenigen Anfragen und filtert, zählt und sortiert selbst: nach Zeitraum (Datum der Regelung), nach Art (Einleitung oder edierter Text) und nach Modul, sortiert nach Relevanz oder Datum. So bekommt die Quelle auch Balken in der Zeitleiste. Der Link eines Treffers öffnet den Text in der Edition. Ein GND-Datensatz wird über bis zu drei Namensformen im Volltext gesucht.

## Kalliope-Verbund

Der [Kalliope-Verbund](https://kalliope-verbund.info/) der Staatsbibliothek zu Berlin weist Nachlässe, Autographen und Verlagsarchive aus Bibliotheken, Archiven, Museen und Forschungseinrichtungen nach, vor allem Briefe. Abgefragt wird die SRU-Schnittstelle (`https://kalliope-verbund.info/sru`) mit der Suchsprache CQL; die Datensätze kommen im Format MODS 3.7.

Ein Treffer zeigt Titel, Gattung und Umfang, Entstehungszeit und -ort, Verfasser:in und Adressat:in, die besitzende Einrichtung mit Signatur und den Bestand, zu dem das Stück gehört (etwa einen Nachlass). Der Link öffnet den Eintrag im Kalliope-Katalog. Eingrenzungen nutzen die Indizes `ead.title` (Titel), `ead.pers` (Personen und Körperschaften), `ead.geog.origin` (Entstehungsort) und `ead.unitdate` (Entstehungszeit). Ein GND-Datensatz einer Person oder Körperschaft wird über `ead.creator.gnd` und `ead.addressee.gnd` gesucht; so erscheinen alle Briefe und Schriften von und an diese Person, unabhängig von der Schreibweise des Namens. Eigene CQL-Anfragen wie `ead.genre=="Brief" AND Luther` gibt die Seite unverändert weiter. Facetten und eine Verteilung in der Zeitleiste gibt es nicht, weil die Schnittstelle keine Zählungen liefert.

Die SRU-Schnittstelle sendet keine CORS-Header. Die Seite fragt sie deshalb über den Proxy ab (Route `/kalliope/sru`); er lässt nur Suchanfragen durch, wiederholt sie einmal, wenn Kalliope nicht antwortet, und hält Antworten eine Stunde vor. Ohne Proxy verlinkt der Abschnitt auf die Suche im Katalog. Kalliope antwortet nicht immer gleich schnell; einzelne Anfragen dauern mehrere Sekunden.

## RADAR4Memory

[RADAR4Memory](https://radar4memory.radar-service.eu/radar/de/home) ist das Forschungsdaten-Repositorium von FIZ Karlsruhe für NFDI4Memory: Datenpublikationen der historisch arbeitenden Wissenschaften und der Gedächtnisinstitutionen, etwa Interviews, Häuserbücher oder Adressbuchdaten. Abgefragt wird die Suche der Weboberfläche (`/radar/ajax/searchEntities`), weil nur sie auf die Datensätze von RADAR4Memory beschränkt ist und im Freitext sucht; die REST-API von RADAR durchsucht alle RADAR-Instanzen und verlangt ein Suchfeld. Die Antwort ist ein HTML-Ausschnitt, den die Seite ausliest. Eine Umgestaltung der Oberfläche kann die Anbindung deshalb unterbrechen; der Abschnitt meldet das dann.

Ein Treffer zeigt Titel, Fachgebiet, Ersteller:innen, das Datum der Datenpublikation und den Anfang der Beschreibung; der Link öffnet die Seite des Datensatzes. Mehrere Wörter müssen alle vorkommen. `AND`, `OR` und `NOT` beantwortet die Suche mit einem Fehler, die Seite entfernt sie deshalb; Anführungszeichen und ein vorangestelltes Minus wirken nicht. Sortiert wird nach Relevanz oder Publikationsdatum. Feldsuche, Zeitraum und Facetten bietet die Suche nicht; die Datensätze tragen nur ein Erstellungs- und Publikationsjahr, keine historische Datierung. Ein GND-Datensatz wird als Name im Freitext gesucht.

RADAR sendet keine CORS-Header. Die Seite fragt deshalb über den Proxy (Route `/radar4memory/search`); er reicht nur diese Suche mit festen Parametern durch und hält Antworten eine Stunde vor. Ohne Proxy verlinkt der Abschnitt auf die Suche im Repositorium. Eine Abfrage dauert meist zwei bis fünf Sekunden.

## DataCite

[DataCite](https://datacite.org/) vergibt DOIs für Forschungsdaten und verzeichnet die Metadaten aller so registrierten Datensätze, aus Zenodo, figshare, RADAR, den Dataverse-Installationen und vielen anderen Repositorien. Die Seite fragt die [REST-API](https://support.datacite.org/docs/api) ab (`https://api.datacite.org/dois`); sie erlaubt Abfragen aus dem Browser und braucht keinen Schlüssel.

Ohne Eingrenzung ist das Ergebnis sehr breit: Für „Reformation“ fand DataCite im Dezember 2026 rund 11.000 Einträge, überwiegend Texte und Aufsätze aller Fächer, darunter auch Physik. Voreingestellt sind deshalb zwei Eingrenzungen, die im Abschnitt als Auswahlfelder stehen und sich aufheben lassen:

- **Fach: Geschichte** – Einträge mit einem Schlagwort, das „histor“ oder „geschicht“ enthält (History, Histoire, Historia, Geschichte, Kirchengeschichte …), oder mit der Fächerklassifikation „History and archaeology“. Was ohne Fachangabe hochgeladen wurde, fällt dabei heraus.
- **Art: Datensätze und Sammlungen** – die DataCite-Arten Dataset und Collection. Mit „alle Arten“ erscheinen auch Texte, Bilder, Audiovisuelles und Weiteres.

Ein Hinweis im Abschnitt nennt, wie viele Einträge es ohne diese Eingrenzung wären und welche Arten dann überwiegen. Facetten: Repositorium, Art, Sprache und Erscheinungsjahr. Sortiert wird nach Relevanz oder nach dem Datum der Registrierung.

Ältere Versionen desselben Datensatzes blendet die Seite aus: bei Zenodo über die Beziehung „IsVersionOf“, bei figshare über die Versionsnummer am Ende der DOI (`.v1`, `.v2` …). Datensätze aus RADAR4Memory stehen auch in DataCite; sucht RADAR4Memory mit, blendet DataCite sie aus und nennt ihre Zahl. Mit „Hier auch zeigen“ in diesem Hinweis erscheinen sie wieder. Die meisten Datensätze von RADAR4Memory sind in DataCite allerdings als Text oder Audiovisuelles eingetragen und fallen unter die Voreinstellung ohnehin nicht.

Ein Treffer zeigt Titel, Art, Lizenz und Erscheinungsjahr („veröffentlicht 2024“), Ersteller:innen, das Repositorium, die DOI und den Anfang der Beschreibung; der Link führt über die DOI zum Datensatz. Nennt der Titel einen Zeitraum („1339–1550“, „1544 à 1564“), steht er als „behandelt …“ dabei. Er ist aus dem Titel erschlossen, nicht aus einem eigenen Feld. Einen Zeitraumfilter und eine Verteilung in der Zeitleiste gibt es nicht, weil DataCite nur das Erscheinungsjahr kennt.

Gesucht wird in der Suchsprache von Elasticsearch: Mehrere Wörter müssen alle vorkommen, Anführungszeichen bilden eine Phrase, `*` kürzt am Wortende, `AND`, `OR` und `NOT` verknüpfen. Klammern, Doppelpunkte und andere Sonderzeichen beantwortet die Schnittstelle mit einem Fehler; die Seite entfernt sie und weist darauf hin. „Titel“ sucht in den Titeln, „Person“ unter den Ersteller:innen. Ein GND-Datensatz wird über bis zu drei Namensformen gesucht. Eine Abfrage dauert meist unter zwei Sekunden; die Zahl ohne Eingrenzung und die der ausgeblendeten RADAR4Memory-Datensätze kommen mit je einer weiteren kleinen Anfrage.

## Rijksmuseum

Die Search API des Rijksmuseums (`https://data.rijksmuseum.nl/search/collection`) liefert nur Kennungen. Jede Kennung wird anschließend über den PID-Resolver im Profil Dublin Core aufgelöst, Abbildungen kommen über IIIF. Dieselben Schnittstellen nutzt der MCP-Server [rijksmuseum-mcp-plus](https://github.com/kintopp/rijksmuseum-mcp-plus).

Die Search API kennt keine Freitextsuche über alle Felder. Standardmäßig fragt die Seite deshalb Titel, Künstler:in und Beschreibung getrennt ab und führt die Treffer zusammen; die Trefferzahl ist dann eine Untergrenze. Gesucht wird nach ganzen Wörtern, Trunkierung gibt es nicht. Die Erschließung ist überwiegend niederländisch, niederländische Begriffe wie `Nachtwacht` finden daher mehr. Den Zeitraum kann die Schnittstelle nur als einzelnes Jahr, Jahrzehnt (z. B. 1640 bis 1649) oder Jahrhundert (z. B. 1600 bis 1699) filtern.

## Sozinianische Briefwechsel

[Sozinianische Briefwechsel und Inedita digital](https://sozinianer.de/) ist eine Edition der Akademie der Wissenschaften und der Literatur \| Mainz und der Johannes a Lasco Bibliothek Emden, gefördert von der DFG. Sie umfasst rund 2.250 Briefe von 1545 bis 1744 mit Beilagen und Abbildungen, in den Teilkorpora Stanisław Lubieniecki, Martin Ruarus, Fausto Sozzini und Lelio Sozzini. Edition und Forschungsdaten stehen unter CC BY 4.0.

Abgefragt wird die GraphQL-Schnittstelle der Edition (`https://sozinianer.mni.thm.de/graphql`) mit ihrer Volltextsuche. Sie durchsucht Brieftexte, Regesten und Register, findet auch Wortteile, achtet nicht auf Groß- und Kleinschreibung und liefert alle Treffer auf einmal. Wörter unter drei Zeichen beantwortet sie mit einem Fehler, mehrere Wörter verknüpft sie nicht verlässlich. Die Seite fragt deshalb jedes Wort einzeln ab (bis zu fünf, ohne sehr häufige wie „von“ oder „und“) und behält die Einträge, die alle Wörter enthalten; ein Wort ohne jeden Treffer nennt der Abschnitt. Facetten (Art, Korrespondenz, Bearbeitungsstand), Sortierung, weitere Seiten und die Zeitleiste rechnen mit den geladenen Treffern, ohne weitere Anfrage.

Ein Treffer zeigt den Briefkopf der Edition (wer an wen, von wo nach wo, wann), die Art (Brief, Dokument, Abbildung), den Bearbeitungsstand (nur Metadaten, transkribiert, tief erschlossen), bei Beilagen den Brief, dem sie beiliegen, und bis zu drei Textausschnitte mit den Fundstellen. Der Link führt über den Permalink der Edition (`https://sozinianer.de/id/…`) zum Eintrag. Datiert wird nach dem Briefdatum, Beilagen nach dem Datum ihres Briefs. Eine GND-Person findet die Seite über ihre GND-Nummer bei Absender:in oder Empfänger:in und über ihre Familiennamen; Vornamen allein träfen einen großen Teil der Edition.

Die Schnittstelle sendet keine CORS-Header. Die Seite fragt deshalb über den Proxy (Route `/sozinianer/search`); er nimmt nur ein Suchwort entgegen, stellt damit eine fest vorgegebene Abfrage und hält Antworten eine Stunde vor. Ohne Proxy verlinkt der Abschnitt auf die Suche der Edition. Eine Abfrage dauert je nach Wort eine halbe bis knapp vier Sekunden; häufige Wörter liefern mehrere Hundert Kilobyte. Die Briefe Stanisław Lubienieckis verzeichnet auch correspSearch (siehe [Hilfe: Doppelte Treffer]({{ '/hilfe/' | relative_url }}#doppelte-treffer)).

## Zeitleiste

Für Archivportal-D, DDB und Zeitungsportal zählt die Seite die Treffer je Zeitabschnitt mit Facettenabfragen (`facet.query`) an denselben Solr-Indizes. Gezählt wird nach Anfangsdatum (`begin_time`) bzw. Erscheinungsdatum (`publication_date`). Zuerst entsteht eine Übersicht in 50-Jahres-Schritten von 500 bis 2049; daraus wählt die Seite die Spanne, in der 96 Prozent der datierten Treffer liegen; Treffer außerhalb nennt die Tabelle „Zahlen je Quelle“ unter der Zeitleiste, und zählt dort feiner, je nach verfügbarer Breite in 1-, 2-, 5-, 10-, 25-, 50- oder 100-Jahres-Schritten. Die Zählung berücksichtigt die Facettenfilter der jeweiligen Quelle, nicht aber den gewählten Zeitraum, damit dieser sich wieder erweitern lässt. Für den Culture Knowledge Graph zählt eine einzige SPARQL-Abfrage die Treffer je Jahr; daraus bildet die Seite alle Abschnitte. Für Europeana zählt ebenso eine einzige Anfrage alle Jahre (Facette `YEAR`); ein Objekt mit mehreren Jahren zählt in jedem davon. Für die Friedensverträge, die Religionsfrieden und die Sozinianischen Briefwechsel zählt die Seite selbst, nach dem Vertrags-, Regelungs- bzw. Briefdatum. EGO kennt nur Jahrzehnte: Für jeden Abschnitt fragt die Seite die Zahl der Einträge ab, die eines seiner Jahrzehnte behandeln (bei Abschnitten unter zehn Jahren das Jahrzehnt, in dem sie liegen), je Suche etwa zehn bis 25 Anfragen von je einer knappen halben Sekunde. Ein Beitrag zählt in jedem Abschnitt, den er behandelt; die Tabelle „Zahlen je Quelle“ nennt trotzdem jeden Eintrag nur einmal. Für correspSearch fragt die Seite, wie viele Briefe in eine Spanne von Abschnitten fallen, und teilt nur Spannen mit Briefen weiter auf. Abschnitte unter zehn Jahren zählt sie nicht einzeln, sondern je Jahrzehnt, und verteilt dessen Briefe gleichmäßig auf seine Abschnitte; sonst bräuchte eine Ansicht in einzelnen Jahren Dutzende Anfragen. So bleibt es meist bei 10 bis 30 kleinen Anfragen; wegen der Warteschlange erscheint die Zeile nach einigen Sekunden. Ohne GND-Datensatz steht dort „nur mit GND-Person oder -Ort“.

Kalliope, RADAR4Memory und das Rijksmuseum haben in der Zeitleiste nach einer Suche keine Balken, sondern eine schraffierte Zeile mit der Trefferzahl aus der Übersicht. Kalliope und das Rijksmuseum könnten nur eine Zeitspanne je Anfrage zählen; eine Verteilung bräuchte 40 bis über 100 Anfragen pro Suche, bei Kalliope je einige Sekunden. Die Datensätze von RADAR4Memory haben keine historische Datierung. Hinter den Balken liegt blass der Bestand der Quelle aus `_data/bestand.json`, auf die Abschnitte der Ansicht verteilt (innerhalb eines Jahrzehnts gleichmäßig). Den Anteil der Treffer mit Jahresangabe und, bei gewähltem Zeitraum, die geschätzte Zahl darin rechnet die Seite aus denselben Zählungen. Die Zeilen stehen alphabetisch nach dem Kurznamen der Quelle, die Gruppe „Forschungsdaten“ wie überall auf der Seite am Ende.

Die Zeitleiste der Startseite zeigt den Gesamtbestand je Jahrzehnt. Ihn bei jedem Aufruf zu zählen, würde die Schnittstellen bis zu 20 Sekunden beschäftigen. Die Zahlen liegen deshalb in `_data/bestand.json` (Stand {{ site.data.bestand.stand }}); erzeugt werden sie mit einer Bereichsfacette (`facet.range`) über `begin_time` für Archivportal-D und DDB, mit einer SPARQL-Abfrage für den Culture Knowledge Graph, mit der Facette `YEAR` für Europeana (über den Proxy, einmal mit allen Objekten und einmal ohne die aus der DDB), aus der Datendatei für die Friedensverträge, mit einer Abfrage aller Briefdaten über die GraphQL-Schnittstelle für die Sozinianischen Briefwechsel (nur Briefe, ohne Beilagen), mit je einer Zählanfrage pro Jahrzehnt für Kalliope (`ead.unitdate`; nacheinander mit Pausen, weil Kalliope schnelle Absender vorübergehend sperrt), correspSearch (Zeitraum `d`, ebenfalls mit Pausen; die Gesamtzahl aus der Statistik des Dienstes) und das Rijksmuseum (`creationDate`, etwa `164*`) und mit einer Facettenabfrage je Jahrzehnt für das Zeitungsportal. Kalliope und das Rijksmuseum haben deshalb nur auf der Startseite eine eigene Verteilung. Für EGO zählt das Skript mit einer Anfrage je Jahrzehnt über die Zeitangabe der Einträge, für die Religionsfrieden aus einer breiten Volltextsuche, die praktisch alle Texte findet, nach dem Datum der Regelung. Bei Kalliope zählen Stücke mit einer Laufzeit, etwa Briefsammlungen, bei correspSearch Briefe mit einer Zeitspanne und bei EGO Beiträge über mehrere Jahrzehnte in jedem Jahrzehnt, das sie berühren; beim Culture Knowledge Graph zählen Objekte mit mehreren Datierungen mehrfach. Aus denselben Zahlen entstehen der Kernzeitraum, die Schätzung für einen gewählten Zeitraum und die Streifen in den Quellenschaltern. Das Skript `tools/bestand.mjs` erneuert die Datei.

## Datenschutz

Die Seite setzt keine Cookies und zählt keine Besuche. Bei einer Suche erfahren die abgefragten Portale, der Proxy bei Cloudflare und, für die GND-Vorschläge, lobid-gnd Ihre IP-Adresse und, je nach Dienst, die Suchanfrage. Einzelheiten stehen in der [Datenschutzerklärung]({{ '/datenschutz/' | relative_url }}).

## Nutzungsbedingungen

Die Metadaten der DDB-API stehen unter CC0; für Digitalisate gelten die Rechteangaben am Objekt. Anwendungen auf Basis der DDB-API sollen mit „Powered by Deutsche Digitale Bibliothek“ gekennzeichnet sein. Die Metadaten von RADAR und Europeana stehen ebenfalls unter CC0, die Briefmetadaten von correspSearch unter CC BY 4.0 (Datengeber sind die jeweiligen Editionen), Edition und Forschungsdaten der Sozinianischen Briefwechsel ebenfalls unter CC BY 4.0. Für die übrigen Quellen gelten deren Bedingungen.

## Über diese Seite

Die Quellensuche entsteht im DH Lab des [Leibniz-Instituts für Europäische Geschichte (IEG)](https://www.ieg-mainz.de/) in Mainz, das digitale Methoden für die historische Forschung entwickelt. Aus der Arbeit des DH Lab berichtet [sein Blog](https://dhlab.hypotheses.org/).
{% if site.repository_url != "" %}
Der Quellcode liegt [auf GitHub]({{ site.repository_url }}). Die README dort beschreibt, wie sich eine weitere Quelle anbinden lässt.
{% endif %}{% if site.contact_email != "" or site.repository_url != "" %}
**Rückmeldungen:** Fehler, fehlende oder falsche Treffer und Wünsche nach weiteren Quellen nehmen wir gern entgegen{% if site.contact_email != "" %}, per E-Mail an [{{ site.contact_email }}](mailto:{{ site.contact_email }}){% endif %}{% if site.repository_url != "" %}{% if site.contact_email != "" %} oder{% endif %} als [Issue auf GitHub]({{ site.repository_url }}/issues){% endif %}. Am meisten hilft der Link zu der Suche, bei der etwas nicht stimmt („Link zur Suche kopieren“).
{% endif %}
{{ site.credit }}
