# Quellensuche

Eine statische Website, die mit einer Suchanfrage mehrere Kulturerbe-Portale gleichzeitig abfragt:

| Quelle | Schnittstelle | Ergebnis auf der Seite |
|---|---|---|
| Archivportal-D | DDB-API v2, Solr-Index `search`, Sparte Archiv | Trefferliste mit Signatur und Bestand |
| correspSearch (BBAW) | API 2.0, TEI-JSON; sucht nur mit GND-Person oder -Ort (Orte über GeoNames) | Briefe aus Editionen mit Absender:in, Empfänger:in, Ort, Datum und Edition; ohne GND-Bezug Vorschläge von Personen mit Briefen; Zeitleiste |
| Culture Knowledge Graph | SPARQL-Endpunkt von NFDI4Culture | Forschungsdaten-Objekte, Facette Datenfeed, Zeitleiste |
| Deutsche Digitale Bibliothek | DDB-API v2, Solr-Index `search` | Trefferliste, Facetten, Zeitraumfilter |
| Deutsches Zeitungsportal | DDB-API v2, Solr-Index `newspaper-issues` | Zeitungsseiten mit Textausschnitten |
| Europeana | Search API (über den Proxy, der den API-Schlüssel hält) | Objekte aus ganz Europa mit Vorschaubild, Facetten Art, Land, Einrichtung, Aggregator; Zeitleiste; ohne die Objekte aus der DDB, wenn die DDB mitsucht |
| EGO – Europäische Geschichte Online (IEG) | Suchseite des Portals (Plone), HTML-Ausschnitt | Beiträge, Medien und Abbildungen mit Autor:in und Beschreibung |
| Europäische Religionsfrieden Digital (EuReD) | REST-Schnittstelle von wdbplus (XML) | Einleitungen und edierte Texte mit Facetten (Art, Modul) und Zeitleiste |
| Europäische Friedensverträge (IEG) | Datendatei des Portals, Suche im Browser (über den Proxy) | Verträge mit Facetten und Zeitleiste; ohne Proxy Link ins Portal |
| Kalliope-Verbund | SRU-Schnittstelle, CQL, MODS 3.7 (über den Proxy) | Nachlässe, Briefe, Autographen mit Verfasser:in, Adressat:in, Einrichtung und Signatur; ohne Proxy Link in den Katalog |
| RADAR4Memory (Gruppe Forschungsdaten) | Suche der Weboberfläche, HTML-Ausschnitt (über den Proxy) | Forschungsdaten mit Fachgebiet, Ersteller:innen und Beschreibung; ohne Proxy Link ins Repositorium |
| Rijksmuseum | Search API, PID-Resolver, IIIF | Objekte mit Abbildung |
| Sozinianische Briefwechsel | GraphQL-Schnittstelle der Edition, Volltextsuche je Wort (über den Proxy) | Briefe, Beilagen und Abbildungen mit Briefkopf, Bearbeitungsstand und Textausschnitten; Facetten Art, Korrespondenz, Bearbeitungsstand; Zeitleiste; ohne Proxy Link zur Suche der Edition |
| DataCite (Gruppe Forschungsdaten) | REST-API `api.datacite.org/dois` | Forschungsdaten mit DOI, voreingestellt auf Fach Geschichte und Datensätze/Sammlungen; Facetten Repositorium, Art, Sprache, Jahr |

Weitere Funktionen: Vorschläge von Personen und Orten aus der GND mit Suche nach allen Namensformen und der GND-Nummer, gemeinsame Eingrenzung nach Feld (Titel, Person, Ort) und „nur mit Digitalisat“, Zeitleiste mit Zeitraumauswahl und einer Zeile je Quelle (auf der Startseite der Bestand je Jahrzehnt mit Kernzeitraum und Schätzung für einen gewählten Zeitraum; nach einer Suche die Treffer je Abschnitt vor dem Bestand, für Archivportal-D, correspSearch, Culture Knowledge Graph, DDB, EGO, Friedensverträge, Religionsfrieden, Sozinianische Briefwechsel und Zeitungsportal; die übrigen Quellen mit Trefferzahl und Grund), Bestandsstreifen in den Quellenschaltern, Facettenfilter je Quelle, An- und Abwahl einzelner Quellen, keine doppelten Archivalien (sucht das Archivportal-D mit, blendet die DDB ihr Archivgut aus und nennt dessen Zahl), keine doppelten Objekte in Europeana (sucht die DDB mit, blendet Europeana aus, was die DDB dorthin liefert) und keine doppelten Forschungsdaten (dasselbe bei DataCite und RADAR4Memory, dazu ältere Versionen eines Datensatzes), „Weitere Treffer laden“, Export der geladenen Treffer als CSV, Links zur Originalsuche und zur Roh-API-Anfrage, teilbare Such-URLs.

Einen Vermerk im Seitenfuß und unter „Quellen“ setzt der Eintrag `credit` in `_config.yml` (derzeit keiner).

## Rechtliches

- Code (Website, Proxy in `proxy/`, Skripte in `tools/`): [MIT-Lizenz](LICENSE), © Leibniz Institute of European History – IEG.
- Texte der Website: Sie fallen nicht unter die MIT-Lizenz; es gilt, was im Impressum unter „Urheberrecht und Lizenzen“ steht.
- DDB-API: Anwendungen sollen mit „Powered by Deutsche Digitale Bibliothek“ gekennzeichnet sein; der Seitenfuß enthält diesen Hinweis als Text. Das offizielle Logo finden Sie in den [API-Nutzungsbedingungen](https://www.deutsche-digitale-bibliothek.de/content/terms/api).
- Metadaten und Abbildungen unterliegen den Bedingungen der jeweiligen Einrichtung.
- Schriften: Bitter (© The Bitter Project Authors) und Source Sans 3 (© Adobe), beide unter der SIL Open Font License 1.1, Lizenztexte in `assets/fonts/`.

