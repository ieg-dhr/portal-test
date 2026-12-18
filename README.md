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
| DataCite (Gruppe Forschungsdaten) | REST-API `api.datacite.org/dois` | Forschungsdaten mit DOI, voreingestellt auf Fach Geschichte und Datensätze/Sammlungen; Facetten Repositorium, Art, Sprache, Jahr |

Es gibt keinen Server und keinen eigenen Index. Der Browser der Nutzer:innen fragt die öffentlichen Schnittstellen direkt ab. Bis auf die Friedensverträge, Kalliope und RADAR4Memory erlauben das alle Quellen ohne Schlüssel, auch EGO, EuReD, DataCite und correspSearch; das wurde im Dezember 2026 geprüft. Europeana erlaubt Abfragen aus dem Browser, verlangt aber einen API-Schlüssel, der nicht in der Website stehen soll. Für diese vier liegt im Ordner `proxy/` ein kleiner Cloudflare Worker bei; den Europeana-Schlüssel hält er als geheime Variable `EUROPEANA_KEY`.

Weitere Funktionen: Vorschläge von Personen und Orten aus der GND mit Suche nach allen Namensformen und der GND-Nummer, gemeinsame Eingrenzung nach Feld (Titel, Person, Ort) und „nur mit Digitalisat“, Zeitleiste mit Zeitraumauswahl und einer Zeile je Quelle (auf der Startseite der Bestand je Jahrzehnt mit Kernzeitraum und Schätzung für einen gewählten Zeitraum; nach einer Suche die Treffer je Abschnitt vor dem Bestand, für Archivportal-D, correspSearch, Culture Knowledge Graph, DDB, EGO, Friedensverträge, Religionsfrieden und Zeitungsportal; die übrigen Quellen mit Trefferzahl und Grund), Bestandsstreifen in den Quellenschaltern, Facettenfilter je Quelle, An- und Abwahl einzelner Quellen, keine doppelten Archivalien (sucht das Archivportal-D mit, blendet die DDB ihr Archivgut aus und nennt dessen Zahl), keine doppelten Objekte in Europeana (sucht die DDB mit, blendet Europeana aus, was die DDB dorthin liefert) und keine doppelten Forschungsdaten (dasselbe bei DataCite und RADAR4Memory, dazu ältere Versionen eines Datensatzes), „Weitere Treffer laden“, Export der geladenen Treffer als CSV, Links zur Originalsuche und zur Roh-API-Anfrage, teilbare Such-URLs.

Einen Vermerk im Seitenfuß und unter „Quellen“ setzt der Eintrag `credit` in `_config.yml` (derzeit keiner).

## Auf GitHub Pages veröffentlichen

1. Auf GitHub ein neues Repository anlegen, z. B. `quellensuche`.
2. Den Inhalt dieses Ordners hochladen (per `git push` oder im Browser über **Add file → Upload files**).
3. Im Repository **Settings → Pages** öffnen. Unter **Build and deployment** als Quelle **Deploy from a branch** wählen, Branch `main`, Ordner `/ (root)`, speichern.
4. Nach ein bis zwei Minuten ist die Seite unter `https://<name>.github.io/quellensuche/` erreichbar.

GitHub Pages baut Jekyll-Seiten selbst; es sind keine Actions oder Build-Schritte nötig. GitHub setzt dabei die `baseurl` für Projektseiten automatisch. Fehlen auf der veröffentlichten Seite Schrift und Gestaltung, tragen Sie in `_config.yml` `baseurl: "/quellensuche"` (Name Ihres Repositorys) ein.

## Lokal ansehen

```bash
bundle install
bundle exec jekyll serve
# http://localhost:4000
```

## Einstellungen

- `_config.yml`: Titel, Unterzeile, Treffer pro Nachladen (`page_size`), Kontakt und Repository für „Über diese Seite“ sowie die Adressen von Impressum und Datenschutzerklärung im Seitenfuß.
- `impressum.md`, `datenschutz.md`: Impressum und Datenschutzerklärung dieser Seite. Kommt eine Quelle oder ein Dienst hinzu (etwa ein anderer Proxy), muss die Datenschutzerklärung mitgeändert werden.
- `_data/sources.yml`: Quellen ein- und ausblenden, Reihenfolge, Vorauswahl beim Start, Gruppe (`group: forschungsdaten` stellt eine Quelle in die Gruppe „Forschungsdaten“), Proxy-Adresse für die Friedensverträge, Kalliope, RADAR4Memory und Europeana.

### Farben

Die Farben stammen aus dem Farbraum des Leibniz-Instituts für Europäische Geschichte (IEG): Bordeaux (`#8d1c3f`) für Links und Schaltflächen, warme Grautöne für Hintergrund und Linien. Jede Quelle hat eine eigene Farbe, benannt nach einem historischen Pigment (Ocker, Ultramarin, Graphit, Smalte, Grüne Erde, Preußischblau, Pergament, Sepia, Grünspan, Krapplack, Siena gebrannt, Malachit, Mauvein). Bordeaux ist keiner Quelle zugeordnet. Benachbarte Quellen unterscheiden sich in Farbton und Helligkeit, und jede Farbe hat mindestens 3 : 1 Kontrast zum Papierton. Alle Werte stehen als Variablen am Anfang von `assets/css/style.css`; eine neue Quelle braucht dort eine eigene Variable `--c-<id>` und eine Zeile `[data-src="<id>"]`.

## Friedensverträge, Kalliope und RADAR4Memory

Siehe [`proxy/README.md`](proxy/README.md). Kurz: Ohne Proxy erscheinen für diese drei Quellen nur Links ins jeweilige Portal. Mit einem kostenlosen Cloudflare Worker (Code liegt bei) zeigt die Seite die Trefferlisten. Die Adresse des Workers wird in `_data/sources.yml` bei allen drei Quellen eingetragen.

Die Friedensverträge haben keine Such-API. Der Adapter lädt wie das Portal selbst die Datendatei mit allen Verträgen (`data.json`, rund 4 MB) einmal je Sitzung und sucht im Browser. Sendet friedensvertraege.ieg-mainz.de für diese Datei eines Tages den Header `Access-Control-Allow-Origin`, geht es auch ohne Proxy: `proxy` leer lassen und `data_url: "https://friedensvertraege.ieg-mainz.de/data.json"` eintragen. Da das Portal zum IEG gehört, lässt sich das vielleicht mit der IT des Instituts klären.

## Automatische Prüfungen

Zwei GitHub Actions halten die Seite im Blick. Beide lassen sich unter **Actions** auch von Hand starten (**Run workflow**).

- **Quellen prüfen** (`.github/workflows/quellen-pruefen.yml`, täglich): `tools/quellen-pruefen.mjs` stellt jeder Quelle eine Testsuche mit denselben Adaptern und Einstellungen wie die Website, bei Friedensverträgen, Kalliope und RADAR4Memory über den eingetragenen Proxy. Liefert eine Quelle keine Treffer, legt die Action ein Issue mit dem Label `quellenpruefung` an oder aktualisiert das offene; antworten wieder alle Quellen, schließt sie es. Damit der Proxy die Anfragen annimmt, gibt sich das Skript als `https://<Besitzer>.github.io` aus; bei eigener Domain die Umgebungsvariable `SITE_ORIGIN` im Workflow setzen. Lokal: `npm ci --prefix tools && node tools/quellen-pruefen.mjs`.
- **Bestand aktualisieren** (`.github/workflows/bestand-aktualisieren.yml`, vierteljährlich): führt `tools/bestand.mjs` aus, übernimmt eine geänderte `_data/bestand.json` in `main` und fordert einen Pages-Build an. Der Stand („Stand …“) erscheint auf der Startseite, unter „Quellen“ und unter „Hilfe“. Antwortet eine Quelle nicht, bleiben ihre bisherigen Zahlen stehen (mit ihrem eigenen `stand`); die übrigen werden übernommen, und der Lauf endet rot mit dem Namen der Quelle. Kalliope wird langsam abgefragt, eine Anfrage nach der anderen mit einer Sekunde Pause, weil es schnelle Absender vorübergehend mit „403 Forbidden“ sperrt.

Voraussetzungen: Actions und Issues sind im Repository aktiviert. Die Workflows fordern ihre Rechte selbst an (`permissions`: Issues schreiben bzw. Inhalte schreiben und Pages-Build anfordern); schränkt die Organisation die Rechte von Workflows ein, muss sie das für dieses Repository erlauben. GitHub pausiert zeitgesteuerte Actions in öffentlichen Repositorys nach 60 Tagen ohne Aktivität und kündigt das per E-Mail an; die vierteljährlichen Commits der Bestands-Action halten das Repository aktiv.

## Aufbau

```
_config.yml              Website-Einstellungen
_data/sources.yml        Quellen an/aus, Proxy-Adresse
_data/bestand.json       Gesamtbestand je Jahrzehnt für die Zeitleiste der Startseite
_layouts/                Seitengerüst
index.html               Suchseite
quellen.md, hilfe.md     Erläuterungen zu Quellen und Suchsyntax
impressum.md, datenschutz.md  Impressum und Datenschutzerklärung
assets/css/style.css     Gestaltung
assets/fonts/            Bitter, Source Sans 3 (SIL Open Font License, lokal eingebunden)
assets/js/app.js         Oberfläche, Zustand in der URL, Export
assets/js/timeline.js    Zeitleiste (Zählung, Darstellung, Auswahl)
assets/js/lib/util.js    Hilfsfunktionen
assets/js/lib/gnd.js     GND-Vorschläge und Namensformen (lobid-gnd)
assets/js/lib/scope.js   gemeinsame Eingrenzungen: was jede Quelle davon umsetzt
assets/js/sources/       ein Adapter je Quelle
proxy/                   optionaler Proxy für Friedensverträge, Kalliope, RADAR4Memory und Europeana
tools/bestand.mjs        erneuert _data/bestand.json (node tools/bestand.mjs)
tools/quellen-pruefen.mjs  Testsuche in jeder Quelle (siehe „Automatische Prüfungen“)
tools/package.json       Abhängigkeiten der Hilfsprogramme (jsdom, yaml), nicht der Website
.github/workflows/       GitHub Actions: Quellen prüfen, Bestand aktualisieren
```

## Eine Quelle ergänzen

Ein Adapter ist ein Objekt in `assets/js/sources/`. Er wird in `assets/js/sources/index.js` eingetragen und bekommt einen Eintrag in `_data/sources.yml`.

```js
export const beispielSource = {
  id: 'beispiel',                       // Kürzel, auch in URL und sources.yml
  name: 'Beispielportal',               // Überschrift des Abschnitts
  short: 'Beispiel',                    // Kurzname in Auswahl und Übersicht
  description: 'Was hier zu finden ist.',
  homepage: 'https://example.org/',
  dateSupport: 'none',                  // 'full' | 'partial' | 'none'
  dateBasis: 'Erscheinungsdatum',       // wonach datiert wird (Zeitleiste); ohne Datierung weglassen
  options: [                            // optionale Bedienelemente des Abschnitts
    { key: 'image', label: 'Nur mit Abbildung', type: 'checkbox', default: false },
  ],
  portalUrl: (q) => `https://example.org/suche?q=${encodeURIComponent(q)}`,
  support: {                            // was von den gemeinsamen Eingrenzungen umgesetzt wird
    fields: { title: true, person: true },          // fehlende Felder: Suche überall, mit Hinweis
    digital: 'filter',                             // 'filter' | 'all' (alles digitalisiert)
    duplicates: {                                  // optional: Teil des Bestands, den eine andere Quelle auch zeigt
      of: 'apd',                                   // id der anderen Quelle
      option: 'archiv',                            // Option (hidden: true), die „Hier auch zeigen“ schaltet
      label: 'Archivgut',
      badge: 'ohne Archivgut',                     // Zusatz im Quellenschalter
      note: 'DDB ohne das Archivgut, …',           // Satz für die Zeitleiste und Hinweis am Zusatz
      hiddenText: (n) => `${n} Treffer …`,         // Hinweis im Abschnitt; n ist null, wenn nicht gezählt
      shownText: 'Archivgut wird hier mitgezeigt, …',
    },
  },

  async search({ q, from, to, options, filters, cursor, pageSize, signal, config, global }) {
    // global = { field, digital, digitalRequested, entity, dedupe }: bereits auf diese Quelle
    // zugeschnitten (siehe assets/js/lib/scope.js); entity ist ein GND-Datensatz oder null
    // (Namensformen über entityNames() aus assets/js/lib/gnd.js). dedupe ist die id der
    // Quelle aus support.duplicates, wenn sie mitsucht: Dann soll der Adapter diesen Teil
    // ausblenden, hidesDuplicates(filters, global, options) sagt der Seite, ob er es tut, und
    // `hidden` im Ergebnis nennt die Zahl des Ausgeblendeten (siehe Hilfe, „Doppelte Treffer“).
    // cursor ist beim ersten Aufruf null, danach der zuletzt zurückgegebene Wert
    return {
      total: 123,                       // Trefferzahl oder null
      items: [{ title, date, subtitle, people, holder, place, ref, context, snippetHtml, thumb, url }],
      cursor: { page: 2 },              // null, wenn es keine weiteren Treffer gibt
      facets: [{ field, label, values: [{ value, label, count }] }],
      apiUrl: 'https://…',              // Link „API-Anfrage“
      hidden: 6509,                     // nur mit duplicates: ausgeblendete Treffer (null: nicht gezählt)
    };
  },
};
```

Optional kann ein Adapter `dateHistogram({ q, options, filters, global, bins })` anbieten; er liefert `{ counts, before, after, total }` für die übergebenen Jahresabschnitte `[[von, bis], …]`. Dann zeigt die Zeitleiste in der Zeile der Quelle Balken; sonst nur die Trefferzahl und den Grund. Die Zeitleiste fragt zuerst eine Übersicht ab (500–1449, danach Jahrzehnte bis 2049) und zählt die erste Ansicht daraus zusammen, ohne zweite Anfrage. Das geht nur, wenn ein Treffer in genau einem Abschnitt zählt; zählt der Adapter einen Treffer in mehreren Abschnitten (wie EGO in jedem behandelten Jahrzehnt), setzt er `histogramAdditive: false`, dann wird jede Ansicht eigens gezählt. Den blassen Hintergrund und die Reihenfolge der Zeilen liefert ein Eintrag in `_data/bestand.json` (siehe `tools/bestand.mjs`). Mit `canHistogram(global)` kann er die Balken abschalten, etwa solange kein Proxy eingetragen ist oder (correspSearch) kein GND-Datensatz gewählt ist; `histogramReason(global)` nennt dann den Grund für die Zeile. `apiUrlLabel` ändert die Beschriftung des Links „API-Anfrage“, `portalUrl` im Ergebnis den Link ins Portal für genau diese Suche. Quellen, die nur verlinken, geben `status: 'linkout'` und `links: [{ label, url }]` zurück. Quellen, die ohne weitere Angabe nicht suchen können, geben `status: 'skip'` mit `statusLabel` und einem Hinweis zurück, dazu wahlweise `choices: [{ id, name, label, note }]` und `choicesLabel`: GND-Datensätze, die ein Klick für die ganze Suche wählt.

Neue Module unter `assets/js/` brauchen keine weitere Einstellung: `index.html` nimmt jede JavaScript-Datei dort mit einer Versionskennung des jeweiligen Builds in die Import-Map auf, damit Browser nach einer Veröffentlichung keine alten und neuen Module mischen.

Alle Felder eines Treffers außer `title` sind optional. `snippetHtml` muss bereits maskiert sein (siehe `highlightSnippet` in `util.js`). Die Schnittstelle der neuen Quelle muss CORS erlauben; sonst braucht sie wie die Friedensverträge einen Proxy.

## Hugo statt Jekyll

Die eigentliche Anwendung ist reines HTML, CSS und JavaScript ohne Build-Schritt. Für Hugo kommen `assets/` nach `static/assets/`, der Inhalt von `index.html` und `_layouts/default.html` wird zu einem Hugo-Template, und der Inhalt von `_data/sources.yml` wird im Template als JSON in das Element `#site-config` geschrieben. Hugo braucht auf GitHub Pages einen Workflow mit GitHub Actions; Jekyll nicht.

## Grenzen

- Die Trefferzahlen der Quellen sind nicht direkt vergleichbar: EGO zählt deutsche und englische Fassungen eines Beitrags getrennt; Der Culture Knowledge Graph durchsucht nur Objektbezeichnungen, die Friedensverträge suchen standardmäßig nur in Titel, Vertragspartnern und Orten, beim Rijksmuseum ist die Zahl in der Standardeinstellung eine Untergrenze, das Zeitungsportal zählt Seiten.
- EGO wird über die Suchseite des Portals abgefragt, deren HTML die Seite ausliest. Ändert EGO die Gestaltung, muss der Adapter (`assets/js/sources/ego.js`) angepasst werden; die tägliche Prüfung meldet das.
- correspSearch kennt keine Freitextsuche und findet Briefe nur über eine GND-Person oder einen Ort mit GeoNames-Verknüpfung. Die API (noch als Beta bezeichnet) nimmt nur wenige Anfragen je Sekunde an; der Adapter reiht seine Anfragen deshalb in eine Warteschlange, und die Zeitleiste füllt sich dort erst nach einigen Sekunden.
- Europeana gibt über die Search API nur die ersten 1.000 Treffer einer Suche in Relevanzfolge heraus. Der Schlüssel liegt im Proxy; Europeana empfiehlt für Dienste einen Projektschlüssel statt eines persönlichen, weil persönliche Schlüssel nur geringe Abfragegrenzen haben.
- RADAR4Memory wird über die Suche der Weboberfläche abgefragt, weil die REST-API von RADAR alle RADAR-Instanzen durchsucht und keine Freitextsuche kennt. Ändert RADAR das HTML dieser Suche, muss der Adapter angepasst werden.
- Die Suchsyntax unterscheidet sich je Quelle (siehe Seite „Hilfe“).
- Ändert ein Anbieter seine Schnittstelle, muss der jeweilige Adapter angepasst werden. Jeder Abschnitt zeigt dann einen Fehler, die anderen Quellen arbeiten weiter.

## Rechtliches

- DDB-API: Anwendungen sollen mit „Powered by Deutsche Digitale Bibliothek“ gekennzeichnet sein; der Seitenfuß enthält diesen Hinweis als Text. Das offizielle Logo finden Sie in den [API-Nutzungsbedingungen](https://www.deutsche-digitale-bibliothek.de/content/terms/api).
- Metadaten und Abbildungen unterliegen den Bedingungen der jeweiligen Einrichtung.
- Schriften: Bitter (© The Bitter Project Authors) und Source Sans 3 (© Adobe), beide unter der SIL Open Font License 1.1, Lizenztexte in `assets/fonts/`.
- Für den Code dieses Repositorys ist noch keine Lizenz festgelegt; ergänzen Sie bei Bedarf eine `LICENSE`-Datei.
