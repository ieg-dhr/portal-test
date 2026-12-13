---
layout: page
title: Quellen
permalink: /quellen/
---

# Quellen und Schnittstellen

Die Quellensuche hat keinen eigenen Server und keinen eigenen Index. Jede Suche wird in Ihrem Browser in mehrere Anfragen an die öffentlichen Schnittstellen der Portale übersetzt; die Ergebnisse kommen direkt von dort. Was eine Quelle nicht anbietet, kann die Seite deshalb auch nicht anzeigen.

| Quelle | Schnittstelle | Schlüssel nötig | Zeitraumfilter |
|---|---|---|---|
| Archivportal-D | Solr-Index `search` der DDB, Sparte Archiv | nein | ja |
| Culture Knowledge Graph | SPARQL-Endpunkt von NFDI4Culture | nein | ja, nach Anfangsjahr der Datierung |
| Deutsche Digitale Bibliothek | Solr-Index `search`, API Version 2 | nein | ja |
| Deutsches Zeitungsportal | Solr-Index `newspaper-issues` | nein | ja, nach Erscheinungsdatum |
| Europäische Friedensverträge | Datendatei des Portals (`data.json`) | nein, aber Proxy nötig | ja, nach Vertragsdatum |
| Kalliope-Verbund | SRU-Schnittstelle (CQL, MODS) | nein, aber Proxy nötig | ja, nach Entstehungszeit |
| RADAR4Memory | Suche der Weboberfläche (HTML-Ausschnitt) | nein, aber Proxy nötig | nein |
| Rijksmuseum | Search API, PID-Resolver, IIIF | nein | nur Jahr, Jahrzehnt oder Jahrhundert |

## Gemeinsame Eingrenzungen

„Suchen in“, „nur mit Digitalisat“ und ein gewählter GND-Datensatz gelten für alle Quellen. Die Seite übersetzt sie in die Möglichkeiten der jeweiligen Schnittstelle:

| Quelle | Titel | Person | Ort | nur mit Digitalisat | GND-Datensatz |
|---|---|---|---|---|---|
| Archivportal-D | wie DDB | wie DDB | wie DDB | ja | wie DDB |
| Culture KG | Bezeichnung | Bezeichnung | Bezeichnung | mit Abbildung | Namensformen in der Bezeichnung |
| DDB | Titel | beteiligte Personen und Körperschaften | Ortsangaben | ja | GND-Nummer und Namensformen |
| Friedensverträge | Vertragstitel | Vertragspartner | Vertragsort | mit Digitalisat | GND-Nummer und Namensformen |
| Kalliope | Titel | Personen und Körperschaften | Entstehungsort | nicht möglich | GND-Nummer als Verfasser oder Adressat; Orte über Namensformen |
| RADAR4Memory | überall | überall | überall | alles digital | Name im Freitext |
| Rijksmuseum | Titel | Künstler:in und dargestellte Person | überall | mit Abbildung | bis zu drei Namensformen |
| Zeitungsportal | Titel der Zeitung | Volltext | Volltext | immer digitalisiert | Namensformen im Volltext |

Die Namensformen eines GND-Datensatzes kommen von lobid-gnd. Verwendet werden nur Formen in lateinischer Schrift, je nach Quelle in der Reihenfolge der GND („Stuyvesant, Petrus“), in natürlicher Reihenfolge („Petrus Stuyvesant“) oder beides. Die DDB verknüpft viele Datensätze selbst mit der GND (Felder `affiliate_fct_normdata` und `place_fct_normdata`); dort findet die GND-Nummer auch Objekte mit abweichender Namensschreibung. Dasselbe gilt für Vertragspartner und Orte der Friedensverträge.

## Archivportal-D

Das Archivportal-D ist das Archiv-Teilportal der DDB. Die Seite fragt deren Solr-Index ab (siehe Deutsche Digitale Bibliothek), beschränkt auf die Sparte Archiv (`sector_fct:sec_01`), und verlinkt die Treffer auf die Objektseiten des Archivportals. Zusätzlich angezeigt werden Signatur und Gliederungskontext (Bestand, Klassifikation). Sind DDB und Archivportal-D gleichzeitig ausgewählt, schließt die DDB-Abfrage die Sparte Archiv aus (`fq={!tag=dup}-sector_fct:sec_01`), damit keine Archivalie zweimal erscheint. Dieselbe Anfrage zählt die ausgeblendeten Treffer mit (`facet.query={!ex=dup key=hidden}sector_fct:sec_01`); die Zahl steht im Abschnitt DDB. Die Option „Archivgut auch hier zeigen“ hebt den Ausschluss auf, ebenso ein Filter auf eine Sparte der DDB. Die Zeitleiste der Startseite zieht dafür den Bestand des Archivportals-D vom Bestand der DDB ab.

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

## Europäische Friedensverträge

[Europäische Friedensverträge der Vormoderne in Daten](https://friedensvertraege.ieg-mainz.de/) (FriVer+) ist ein Angebot des IEG mit rund 1.800 Verträgen von 1450 bis 1789. Zu jedem Vertrag gibt es Datum, Vertragspartner, Orte, Sprache und Angaben zur Überlieferung, bei vielen auch Digitalisate, bei einigen Transkriptionen, Editionen und ein Regest.

Das Portal hat keine Such-API. Es lädt alle Verträge als eine Datei (`data.json`, rund 4 MB) und sucht im Browser. Die Quellensuche macht es genauso: Die Datei wird bei der ersten Suche einmal geladen, danach rechnen Suche, Facetten und Zeitleiste mit dieser Kopie und antworten sofort. Weil friedensvertraege.ieg-mainz.de für diese Datei keine Abfragen von anderen Websites erlaubt, kommt sie über den Proxy (Route `/friver/data.json`). Ohne Proxy verlinkt der Abschnitt auf die Suche im Portal.

Gesucht wird standardmäßig in Titel, Vertragspartnern und Orten, unter „Suchen in“ auf Wunsch auch in Regest, Überlieferung, Drucken und Literatur. Alle Wörter müssen vorkommen, auch als Wortteil (`Westfal` findet „Westfälisch“); Groß- und Kleinschreibung und Akzente spielen keine Rolle, `ue` findet auch `ü`. Ausgeschlossen wird mit `-Wort` oder `NOT Wort`, eine Wortgruppe steht in Anführungszeichen, `*` allein zeigt alle Verträge. Facetten: Vertragspartner, Ort, Sprache und was im Portal vorhanden ist (Digitalisat, Transkription, Edition). Sortiert wird nach Relevanz oder Datum. Der Link eines Treffers öffnet die Vertragsseite im Portal.

Die Abfrage aller Verträge lässt sich mit „Datendatei“ direkt laden, etwa für eigene Auswertungen in Python oder R.

## Kalliope-Verbund

Der [Kalliope-Verbund](https://kalliope-verbund.info/) der Staatsbibliothek zu Berlin weist Nachlässe, Autographen und Verlagsarchive aus Bibliotheken, Archiven, Museen und Forschungseinrichtungen nach, vor allem Briefe. Abgefragt wird die SRU-Schnittstelle (`https://kalliope-verbund.info/sru`) mit der Suchsprache CQL; die Datensätze kommen im Format MODS 3.7.

Ein Treffer zeigt Titel, Gattung und Umfang, Entstehungszeit und -ort, Verfasser:in und Adressat:in, die besitzende Einrichtung mit Signatur und den Bestand, zu dem das Stück gehört (etwa einen Nachlass). Der Link öffnet den Eintrag im Kalliope-Katalog. Eingrenzungen nutzen die Indizes `ead.title` (Titel), `ead.pers` (Personen und Körperschaften), `ead.geog.origin` (Entstehungsort) und `ead.unitdate` (Entstehungszeit). Ein GND-Datensatz einer Person oder Körperschaft wird über `ead.creator.gnd` und `ead.addressee.gnd` gesucht; so erscheinen alle Briefe und Schriften von und an diese Person, unabhängig von der Schreibweise des Namens. Eigene CQL-Anfragen wie `ead.genre=="Brief" AND Luther` gibt die Seite unverändert weiter. Facetten und eine Zeitleiste gibt es nicht, weil die Schnittstelle keine Zählungen liefert.

Die SRU-Schnittstelle sendet keine CORS-Header. Die Seite fragt sie deshalb über den Proxy ab (Route `/kalliope/sru`); er lässt nur Suchanfragen durch, wiederholt sie einmal, wenn Kalliope nicht antwortet, und hält Antworten eine Stunde vor. Ohne Proxy verlinkt der Abschnitt auf die Suche im Katalog. Kalliope antwortet nicht immer gleich schnell; einzelne Anfragen dauern mehrere Sekunden.

## RADAR4Memory

[RADAR4Memory](https://radar4memory.radar-service.eu/radar/de/home) ist das Forschungsdaten-Repositorium von FIZ Karlsruhe für NFDI4Memory: Datenpublikationen der historisch arbeitenden Wissenschaften und der Gedächtnisinstitutionen, etwa Interviews, Häuserbücher oder Adressbuchdaten. Abgefragt wird die Suche der Weboberfläche (`/radar/ajax/searchEntities`), weil nur sie auf die Datensätze von RADAR4Memory beschränkt ist und im Freitext sucht; die REST-API von RADAR durchsucht alle RADAR-Instanzen und verlangt ein Suchfeld. Die Antwort ist ein HTML-Ausschnitt, den die Seite ausliest. Eine Umgestaltung der Oberfläche kann die Anbindung deshalb unterbrechen; der Abschnitt meldet das dann.

Ein Treffer zeigt Titel, Fachgebiet, Ersteller:innen, das Datum der Datenpublikation und den Anfang der Beschreibung; der Link öffnet die Seite des Datensatzes. Mehrere Wörter müssen alle vorkommen. `AND`, `OR` und `NOT` beantwortet die Suche mit einem Fehler, die Seite entfernt sie deshalb; Anführungszeichen und ein vorangestelltes Minus wirken nicht. Sortiert wird nach Relevanz oder Publikationsdatum. Feldsuche, Zeitraum und Facetten bietet die Suche nicht; die Datensätze tragen nur ein Erstellungs- und Publikationsjahr, keine historische Datierung. Ein GND-Datensatz wird als Name im Freitext gesucht.

RADAR sendet keine CORS-Header. Die Seite fragt deshalb über den Proxy (Route `/radar4memory/search`); er reicht nur diese Suche mit festen Parametern durch und hält Antworten eine Stunde vor. Ohne Proxy verlinkt der Abschnitt auf die Suche im Repositorium. Eine Abfrage dauert meist zwei bis fünf Sekunden.

## Rijksmuseum

Die Search API des Rijksmuseums (`https://data.rijksmuseum.nl/search/collection`) liefert nur Kennungen. Jede Kennung wird anschließend über den PID-Resolver im Profil Dublin Core aufgelöst, Abbildungen kommen über IIIF. Dieselben Schnittstellen nutzt der MCP-Server [rijksmuseum-mcp-plus](https://github.com/kintopp/rijksmuseum-mcp-plus).

Die Search API kennt keine Freitextsuche über alle Felder. Standardmäßig fragt die Seite deshalb Titel, Künstler:in und Beschreibung getrennt ab und führt die Treffer zusammen; die Trefferzahl ist dann eine Untergrenze. Gesucht wird nach ganzen Wörtern, Trunkierung gibt es nicht. Die Erschließung ist überwiegend niederländisch, niederländische Begriffe wie `Nachtwacht` finden daher mehr. Den Zeitraum kann die Schnittstelle nur als einzelnes Jahr, Jahrzehnt (z. B. 1640 bis 1649) oder Jahrhundert (z. B. 1600 bis 1699) filtern.

## Zeitleiste

Für Archivportal-D, DDB und Zeitungsportal zählt die Seite die Treffer je Zeitabschnitt mit Facettenabfragen (`facet.query`) an denselben Solr-Indizes. Gezählt wird nach Anfangsdatum (`begin_time`) bzw. Erscheinungsdatum (`publication_date`). Zuerst entsteht eine Übersicht in 50-Jahres-Schritten von 500 bis 2049; daraus wählt die Seite die Spanne, in der 96 Prozent der datierten Treffer liegen; Treffer außerhalb nennt die Tabelle „Zahlen je Quelle“ unter der Zeitleiste, und zählt dort feiner, je nach verfügbarer Breite in 1-, 2-, 5-, 10-, 25-, 50- oder 100-Jahres-Schritten. Die Zählung berücksichtigt die Facettenfilter der jeweiligen Quelle, nicht aber den gewählten Zeitraum, damit dieser sich wieder erweitern lässt. Für den Culture Knowledge Graph zählt eine einzige SPARQL-Abfrage die Treffer je Jahr; daraus bildet die Seite alle Abschnitte. Für die Friedensverträge zählt die Seite selbst, nach dem Vertragsdatum.

Kalliope, RADAR4Memory und das Rijksmuseum fehlen in der Zeitleiste nach einer Suche. Kalliope und das Rijksmuseum könnten nur eine Zeitspanne je Anfrage zählen; eine Zeitleiste bräuchte 40 bis über 100 Anfragen pro Suche, bei Kalliope je einige Sekunden. Die Datensätze von RADAR4Memory haben keine historische Datierung. Die Spuren stehen alphabetisch nach ihrer Beschriftung.

Die Zeitleiste der Startseite zeigt den Gesamtbestand je Jahrzehnt. Ihn bei jedem Aufruf zu zählen, würde die Schnittstellen bis zu 20 Sekunden beschäftigen. Die Zahlen liegen deshalb in `_data/bestand.json` (Stand {{ site.data.bestand.stand }}); erzeugt werden sie mit einer Bereichsfacette (`facet.range`) über `begin_time` für Archivportal-D und DDB, mit einer SPARQL-Abfrage für den Culture Knowledge Graph, aus der Datendatei für die Friedensverträge, mit je einer Zählanfrage pro Jahrzehnt für Kalliope (`ead.unitdate`) und das Rijksmuseum (`creationDate`, etwa `164*`) und mit einer Facettenabfrage je Jahrzehnt für das Zeitungsportal. Kalliope und das Rijksmuseum erscheinen deshalb nur auf der Startseite. Bei Kalliope zählen Stücke mit einer Laufzeit, etwa Briefsammlungen, in jedem Jahrzehnt, das sie berühren; beim Culture Knowledge Graph zählen Objekte mit mehreren Datierungen mehrfach. Das Skript `tools/bestand.mjs` erneuert die Datei.

## Datenschutz

Die Seite setzt keine Cookies, zählt keine Besuche und bindet keine externen Schriften oder Skripte ein. Beim Aufruf und bei der Suche erfahren jedoch mehrere Anbieter Ihre IP-Adresse:

- **Hosting bei GitHub Pages.** Die Seite liegt auf GitHub Pages, einem Dienst von GitHub, Inc. (USA). GitHub protokolliert beim Aufruf die IP-Adresse und speichert sie zu Sicherheitszwecken, auch wenn Sie nicht bei GitHub angemeldet sind ([Angaben von GitHub](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)).
- **Anfragen an die Portale.** Bei einer Suche schickt Ihr Browser die Suchanfrage direkt an die ausgewählten Portale; diese sehen dabei Ihre IP-Adresse, wie bei einem Besuch ihrer Websites. Vorschaubilder werden von den Bildservern der Einrichtungen geladen.
- **Proxy bei Cloudflare.** Die Datendatei der Friedensverträge und die Anfragen an Kalliope und RADAR4Memory laufen über einen Proxy, den die Betreiber:innen dieser Seite als Cloudflare Worker betreiben. Dabei verarbeitet Cloudflare, Inc. (USA) Ihre IP-Adresse und die Suchanfrage in seinen Rechenzentren in Europa und den USA; Cloudflare ist nach dem EU-U.S. Data Privacy Framework zertifiziert ([Datenschutzerklärung von Cloudflare](https://www.cloudflare.com/privacypolicy/)). Der Proxy schreibt keine eigenen Protokolle; die Antworten von Kalliope und RADAR4Memory hält Cloudflare eine Stunde im Cache. Die Suche in den Friedensverträgen selbst findet nur in Ihrem Browser statt.
- **GND-Vorschläge.** Für die Vorschläge aus der GND geht der eingegebene Text ab drei Zeichen an lobid-gnd des Hochschulbibliothekszentrums NRW (hbz).
{% if site.datenschutz_url != "" %}
Alles Weitere, auch zu Ihren Rechten und zur verantwortlichen Stelle, steht in der [Datenschutzerklärung]({{ site.datenschutz_url }}).
{% endif %}
## Nutzungsbedingungen

Die Metadaten der DDB-API stehen unter CC0; für Digitalisate gelten die Rechteangaben am Objekt. Anwendungen auf Basis der DDB-API sollen mit „Powered by Deutsche Digitale Bibliothek“ gekennzeichnet sein. Die Metadaten von RADAR stehen ebenfalls unter CC0. Für die übrigen Quellen gelten deren Bedingungen.

## Über diese Seite

Die Quellensuche entsteht im DH Lab des [Leibniz-Instituts für Europäische Geschichte (IEG)](https://www.ieg-mainz.de/) in Mainz, das digitale Methoden für die historische Forschung entwickelt. Aus der Arbeit des DH Lab berichtet [sein Blog](https://dhlab.hypotheses.org/).
{% if site.repository_url != "" %}
Der Quellcode liegt [auf GitHub]({{ site.repository_url }}). Die README dort beschreibt den Aufbau der Seite und wie sich eine weitere Quelle anbinden lässt.
{% endif %}{% if site.contact_email != "" or site.repository_url != "" %}
**Rückmeldungen:** Fehler, fehlende oder falsche Treffer und Wünsche nach weiteren Quellen nehmen wir gern entgegen{% if site.contact_email != "" %}, per E-Mail an [{{ site.contact_email }}](mailto:{{ site.contact_email }}){% endif %}{% if site.repository_url != "" %}{% if site.contact_email != "" %} oder{% endif %} als [Issue auf GitHub]({{ site.repository_url }}/issues){% endif %}. Am meisten hilft der Link zu der Suche, bei der etwas nicht stimmt („Link zur Suche kopieren“).
{% endif %}
{{ site.credit }}
