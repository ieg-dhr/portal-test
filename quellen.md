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
| prometheus | prometheus-API | Konto und Proxy | nein |
| Dutch Atlantic Sources | keine nutzbare Schnittstelle, nur Links | – | nein |

## Deutsche Digitale Bibliothek

Durchsucht wird der Gesamtbestand der DDB über `https://api.deutsche-digitale-bibliothek.de/2/search/index/search/select`. Die API ist seit Version 2 ohne API-Schlüssel nutzbar und erlaubt Abfragen aus dem Browser. Die Suchanfrage wird unverändert an Solr übergeben; Operatoren wie `AND`, `OR`, `NOT`, Phrasen in Anführungszeichen und Trunkierung mit `*` funktionieren.

Angezeigt werden Titel, Objektart, Datierung, beteiligte Personen, Orte und die liefernde Einrichtung. Vorschaubilder kommen vom IIIF-Server der DDB. Facetten: Sparte, Medientyp und Einrichtung.

Der Zeitraumfilter nutzt die Felder `begin_time` und `end_time` des Index. Gefunden werden Objekte, deren Laufzeit den Zeitraum berührt; Objekte ohne Datierung fallen bei gesetztem Zeitraum heraus.

## Archivportal-D

Das Archivportal-D ist das Archiv-Teilportal der DDB. Die Seite fragt denselben Index ab, beschränkt auf die Sparte Archiv (`sector_fct:sec_01`), und verlinkt die Treffer auf die Objektseiten des Archivportals. Zusätzlich angezeigt werden Signatur und Gliederungskontext (Bestand, Klassifikation). Wenn DDB und Archivportal-D gleichzeitig aktiv sind, erscheinen Archivalien in beiden Abschnitten; in der DDB lässt sich das mit der Facette Sparte vermeiden.

## Deutsches Zeitungsportal

Gesucht wird im Volltext der Zeitungsseiten (`plainpagefulltext`) des Index `newspaper-issues`. Ein Treffer ist eine Seite; der Link öffnet die Ausgabe im Zeitungsportal auf dieser Seite. Das Zeitungsportal selbst zählt Ausgaben, deshalb nennt es meist etwas weniger Treffer als diese Seite. Die Textausschnitte mit hervorgehobenen Fundstellen stammen aus der OCR und enthalten deren Fehler, auch Zeichen wie das lange s (ſ). Die Treffer erscheinen nach Relevanz; eine Sortierung nach Datum bietet die Schnittstelle nicht an. Facetten: Zeitungstitel und Verbreitungsort.

## Culture Knowledge Graph

Der Culture Knowledge Graph von NFDI4Culture wird über den öffentlichen SPARQL-Endpunkt `https://nfdi4culture.de/sparql` abgefragt. Durchsucht werden die Bezeichnungen der Forschungsdaten-Objekte, die Einrichtungen über Datenfeeds liefern, etwa aus museum-digital, Bildindex der Kunst und Architektur oder Deutsche Inschriften Online. Alle Wörter der Anfrage müssen in der Bezeichnung vorkommen; Groß- und Kleinschreibung spielt keine Rolle.

Die Anzahl der Treffer und die Facette nach Datenfeed werden in einer zweiten Abfrage gezählt. Bei sehr häufigen Wörtern dauert das einige Sekunden. Über „SPARQL kopieren“ lässt sich die Abfrage übernehmen und im Endpunkt weiterbearbeiten.

## Rijksmuseum

Die Search API des Rijksmuseums (`https://data.rijksmuseum.nl/search/collection`) liefert nur Kennungen. Jede Kennung wird anschließend über den PID-Resolver im Profil Dublin Core aufgelöst, Abbildungen kommen über IIIF. Dieselben Schnittstellen nutzt der MCP-Server [rijksmuseum-mcp-plus](https://github.com/kintopp/rijksmuseum-mcp-plus).

Die Search API kennt keine Freitextsuche über alle Felder. Standardmäßig fragt die Seite deshalb Titel, Künstler:in und Beschreibung getrennt ab und führt die Treffer zusammen; die Trefferzahl ist dann eine Untergrenze. Gesucht wird nach ganzen Wörtern, Trunkierung gibt es nicht. Die Erschließung ist überwiegend niederländisch, niederländische Begriffe wie `Nachtwacht` finden daher mehr. Den Zeitraum kann die Schnittstelle nur als einzelnes Jahr, Jahrzehnt (z. B. 1640 bis 1649) oder Jahrhundert (z. B. 1600 bis 1699) filtern.

## prometheus

prometheus zeigt Treffer nur angemeldeten Nutzer:innen, und seine API erlaubt keine Abfragen von fremden Websites aus (keine CORS-Freigabe). Ohne weitere Einrichtung verlinkt die Seite deshalb auf die Suche in prometheus.

Mit einem kleinen Proxy, etwa einem kostenlosen Cloudflare Worker aus dem Ordner `proxy/` des Repositorys, zeigt die Seite die Trefferzahl an. Nach Anmeldung mit einem eigenen prometheus-Konto erscheint die Trefferliste. Die Zugangsdaten bleiben im Browser und gehen nur über Ihren Proxy an prometheus. Der Proxy speichert nichts und leitet nur Leseanfragen an die prometheus-API weiter.

## Dutch Atlantic Sources

[Dutch Atlantic Sources](https://dutchatlanticsources.com/en) erschließt transkribierte Quellen der Westindischen Compagnie zu Neu-Niederland und Niederländisch-Brasilien (1600 bis 1675), vor allem aus dem Nationaal Archief und New Yorker Archiven. Das Projekt bietet keine Schnittstelle, die eine fremde Website aus dem Browser abfragen kann: Die interne Such-API und der für KI-Agenten gedachte Endpunkt `/.well-known/search` erlauben keine Abfragen von anderen Websites, und laut FAQ ist automatisiertes Auslesen der Website nicht gestattet. Für KI-Werkzeuge gibt es einen MCP-Server.

Die Quellensuche zeigt deshalb zwei Links, die die Anfrage direkt in der Transkriptionssuche bzw. in der Suche nach Personen, Orten und Dokumenten öffnen. Wer Treffer direkt auf dieser Seite anzeigen möchte, sollte beim Projekt nach einer freigegebenen Schnittstelle fragen.

## Zeitleiste

Für DDB, Archivportal-D und Zeitungsportal zählt die Seite die Treffer je Zeitabschnitt mit Facettenabfragen (`facet.query`) an denselben Solr-Indizes. Gezählt wird nach Anfangsdatum (`begin_time`) bzw. Erscheinungsdatum (`publication_date`). Zuerst entsteht eine Übersicht in 50-Jahres-Schritten von 500 bis 2049; daraus wählt die Seite die Spanne, in der 98 Prozent der datierten Treffer liegen, und zählt dort feiner, je nach verfügbarer Breite in 1-, 2-, 5-, 10-, 25-, 50- oder 100-Jahres-Schritten. Die Zählung berücksichtigt die Facettenfilter der jeweiligen Quelle, nicht aber den gewählten Zeitraum, damit dieser sich wieder erweitern lässt.

## Datenschutz

Die Seite setzt keine Cookies und bindet keine externen Schriften oder Skripte ein. Bei einer Suche schickt Ihr Browser die Suchanfrage direkt an die ausgewählten Portale; diese sehen dabei Ihre IP-Adresse, wie bei einem Besuch ihrer Websites. Vorschaubilder werden von den Bildservern der Einrichtungen geladen. prometheus-Zugangsdaten werden nur gespeichert, wenn Sie „Auf diesem Gerät merken“ wählen, und zwar ausschließlich im lokalen Speicher Ihres Browsers.

## Nutzungsbedingungen

Die Metadaten der DDB-API stehen unter CC0; für Digitalisate gelten die Rechteangaben am Objekt. Anwendungen auf Basis der DDB-API sollen mit „Powered by Deutsche Digitale Bibliothek“ gekennzeichnet sein. Für die übrigen Quellen gelten deren Bedingungen, bei prometheus insbesondere die Nutzungsbedingungen des Bildarchivs.
