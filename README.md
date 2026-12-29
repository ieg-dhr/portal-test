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

## Eine Quelle ergänzen

1. Adapter in `assets/js/sources/` anlegen und in `assets/js/sources/index.js` eintragen.
2. Eintrag in `_data/sources.yml` mit `id`, `enabled`, `default_on` und den abgefragten Adressen in `hosts`. Erlaubt die Schnittstelle keine Abfragen aus dem Browser (CORS), braucht sie stattdessen einen eigenen Pfad im Worker und `proxy`.
3. Farbe in `assets/css/style.css`: Variable `--c-<id>` (mindestens 3 : 1 Kontrast zum Papierton) und Zeile `[data-src="<id>"]`.
4. Testsuche in `tools/quellen-pruefen.mjs` und, wenn die Quelle datiert ist, Zählung in `tools/bestand.mjs`.
5. Texte: `quellen.md`, `hilfe.md`, `datenschutz.md`, Seitenfuß in `_layouts/default.html` und die Tabelle oben.

```js
export const beispielSource = {
  id: 'beispiel',                       // Kürzel, auch in URL und sources.yml
  name: 'Beispielportal',               // Überschrift des Abschnitts
  short: 'Beispiel',                    // Kurzname in Auswahl und Übersicht
  description: 'Was hier zu finden ist.',
  homepage: 'https://example.org/',
  dateSupport: 'none',                  // 'full' | 'partial' | 'none'
  options: [                            // optionale Bedienelemente des Abschnitts
    { key: 'image', label: 'Nur mit Abbildung', type: 'checkbox', default: false },
  ],
  support: {                            // was von den gemeinsamen Eingrenzungen umgesetzt wird
    fields: { title: true, person: true },
    digital: 'filter',                  // 'filter' | 'all' (alles digitalisiert)
  },
  portalUrl: (q) => `https://example.org/suche?q=${encodeURIComponent(q)}`,

  async search({ q, from, to, options, filters, cursor, pageSize, signal, config, global }) {
    // global: Feld, Digitalisat und GND-Datensatz, bereits auf diese Quelle zugeschnitten (lib/scope.js)
    // cursor: beim ersten Aufruf null, danach der zuletzt zurückgegebene Wert
    return {
      total: 123,                       // Trefferzahl oder null
      items: [{ title, date, subtitle, people, holder, place, ref, context, snippetHtml, thumb, url }],
      cursor: { page: 2 },              // null, wenn es keine weiteren Treffer gibt
      facets: [{ field, label, values: [{ value, label, count }] }],
      apiUrl: 'https://…',              // Link „API-Anfrage“
    };
  },
};
```

Alle Felder eines Treffers außer `title` sind optional. Die Seite maskiert sie selbst, nur `snippetHtml` nicht: Es muss fertig maskiert sein (`highlightSnippet` in `assets/js/lib/util.js`). Mit `dateHistogram({ q, options, filters, global, bins })` bekommt die Quelle Balken in der Zeitleiste; ein Beispiel dafür ist `europeana.js`, für doppelte Bestände (`support.duplicates`) `datacite.js`, für Quellen, die ohne weitere Angabe nicht suchen können, `correspsearch.js`.

## Grenzen

- Die Trefferzahlen der Quellen sind nicht direkt vergleichbar: EGO zählt deutsche und englische Fassungen getrennt, der Culture Knowledge Graph durchsucht nur Bezeichnungen, das Zeitungsportal zählt Seiten, und beim Rijksmuseum ist die Zahl in der Standardeinstellung eine Untergrenze.
- EGO und RADAR4Memory werden über das HTML ihrer Suchseiten abgefragt. Ändert sich dieses HTML, muss der Adapter angepasst werden; die tägliche Prüfung meldet das.
- correspSearch kennt keine Freitextsuche und nimmt nur wenige Anfragen je Sekunde an; die Zeitleiste füllt sich dort erst nach einigen Sekunden.
- DataCite antwortet zeitweise erst nach einer halben Minute.
- Europeana gibt nur die ersten 1.000 Treffer einer Suche heraus.
- Der Proxy nimmt je IP-Adresse und Quelle 120 Anfragen in der Minute an. Er weist andere Websites ab, aber keine Programme, die sich als diese Website ausgeben.
- Fällt eine Schnittstelle aus, zeigt ihr Abschnitt einen Fehler; die anderen Quellen arbeiten weiter.

## Rechtliches

- Code (Website, Proxy in `proxy/`, Skripte in `tools/`): [MIT-Lizenz](LICENSE), © Leibniz Institute of European History – IEG.
- Texte der Website: Sie fallen nicht unter die MIT-Lizenz; es gilt, was im Impressum unter „Urheberrecht und Lizenzen“ steht.
- DDB-API: Anwendungen sollen mit „Powered by Deutsche Digitale Bibliothek“ gekennzeichnet sein; der Seitenfuß enthält diesen Hinweis als Text. Das offizielle Logo finden Sie in den [API-Nutzungsbedingungen](https://www.deutsche-digitale-bibliothek.de/content/terms/api).
- Metadaten und Abbildungen unterliegen den Bedingungen der jeweiligen Einrichtung.
- Schriften: Bitter (© The Bitter Project Authors) und Source Sans 3 (© Adobe), beide unter der SIL Open Font License 1.1, Lizenztexte in `assets/fonts/`.

