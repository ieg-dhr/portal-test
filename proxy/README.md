# Proxy für die Friedensverträge, Kalliope, RADAR4Memory, Europeana und die Sozinianischen Briefwechsel

Fünf Quellen lassen sich nicht direkt aus dem Browser abfragen:

- **Europäische Friedensverträge der Vormoderne (IEG):** Das Portal stellt alle Verträge als eine Datei bereit (`https://friedensvertraege.ieg-mainz.de/data.json`), sendet dafür aber keine CORS-Header. Andere Websites dürfen sie deshalb nicht laden.
- **Kalliope-Verbund:** Die SRU-Schnittstelle (`https://kalliope-verbund.info/sru`) sendet keine CORS-Header.
- **RADAR4Memory:** Die Suche der Weboberfläche (`https://radar4memory.radar-service.eu/radar/ajax/searchEntities`) sendet keine CORS-Header.
- **Europeana:** Die Search API erlaubt Abfragen aus dem Browser, verlangt aber einen API-Schlüssel, und Europeana bittet darum, ihn nicht in Websites oder Quelltext sichtbar zu machen. Der Worker hält ihn als geheime Variable.
- **Sozinianische Briefwechsel:** Die GraphQL-Schnittstelle der Edition (`https://sozinianer.mni.thm.de/graphql`) sendet keine CORS-Header.

Der Worker in diesem Ordner übernimmt alle fünf. Ohne ihn zeigt die Quellensuche für diese Quellen nur Links ins jeweilige Portal. Mit ihm zeigt sie die Trefferlisten.

## Einrichtung im Cloudflare-Dashboard (ohne Kommandozeile)

1. Bei [Cloudflare](https://dash.cloudflare.com/) ein kostenloses Konto anlegen.
2. **Workers & Pages** → **Create** → **Create Worker**, einen Namen vergeben (z. B. `quellensuche-proxy`) und **Deploy** wählen.
3. **Edit code**, den Inhalt von `cloudflare-worker.js` vollständig einfügen und erneut **Deploy** wählen.
4. Unter **Settings** → **Variables and Secrets** eine Variable `ALLOWED_ORIGINS` anlegen, Wert z. B. `https://ihr-name.github.io,http://localhost:4000`: die Adresse Ihrer GitHub-Pages-Seite ohne Pfad und ohne Schrägstrich am Ende. Speichern und neu deployen.
5. Für Europeana am selben Ort mit **Add** eine Variable vom Typ **Secret** anlegen: Name `EUROPEANA_KEY`, Wert der API-Schlüssel von Europeana (erhältlich nach Anmeldung unter „Manage API key“ im Europeana-Konto). Als Secret ist der Wert danach auch im Dashboard nicht mehr lesbar. Speichern und neu deployen.
6. Die Adresse des Workers (etwa `https://quellensuche-proxy.ihr-konto.workers.dev`) in `_data/sources.yml` bei `friver`, `kalliope`, `r4m`, `europeana` **und** `sozinianer` unter `proxy:` eintragen und die Änderung zu GitHub hochladen. Wer nur einzelne dieser Quellen über den Proxy nutzen will, trägt die Adresse nur dort ein.

Die Bezeichnungen im Cloudflare-Dashboard ändern sich gelegentlich; die Schritte bleiben im Kern gleich.

## Einrichtung aus dem GitHub-Repository (Workers Builds)

Wer den Worker mit dem Repository verbindet, muss Cloudflare sagen, dass der Worker im Ordner `proxy/` liegt. Sonst hält Cloudflare die ganze Jekyll-Website für das Projekt und bricht beim Bauen ab (Meldung `npx bundle exec jekyll build … could not determine executable to run`).

1. Im Worker unter **Settings** → **Build** → **Build configuration**:
   - **Root directory:** `proxy`
   - **Build command:** leer lassen
   - **Deploy command:** `npx wrangler deploy`
2. Unter **Settings** → **Variables and Secrets** die Variable `ALLOWED_ORIGINS` und das Secret `EUROPEANA_KEY` anlegen (siehe oben, Schritte 4 und 5).
3. Einen neuen Build auslösen (**Deployments** → **Retry build** oder eine Änderung ins Repository schieben).

Den Namen des Workers übernimmt Workers Builds automatisch; der Name in `wrangler.toml` muss nicht angepasst werden. Ist der Worker so verbunden, wird jede geänderte `cloudflare-worker.js` im Repository automatisch neu veröffentlicht.

## Einrichtung mit wrangler (Kommandozeile)

```bash
cd proxy
npx wrangler deploy
```

Danach `ALLOWED_ORIGINS` im Dashboard setzen (siehe oben) und den Europeana-Schlüssel als Secret hinterlegen: `npx wrangler secret put EUROPEANA_KEY`.

## Prüfen, ob der Worker läuft

Die Adresse des Workers mit angehängtem `/friver/data.json` im Browser öffnen, etwa `https://quellensuche-proxy.ihr-konto.workers.dev/friver/data.json`. Erwartet ist die Meldung „Diese Website ist für den Proxy nicht freigegeben.“ Das ist richtig so: Der Worker läuft und weist Aufrufe ab, die nicht von Ihrer Website kommen. Steht dort stattdessen „Pfad nicht freigegeben.“, läuft noch eine ältere Fassung des Workers.

## Was der Proxy tut und was nicht

- Er beantwortet nur Anfragen von den Websites in `ALLOWED_ORIGINS`. Das hält andere Websites ab, nicht aber Programme: Außerhalb eines Browsers lässt sich die Herkunft beliebig angeben.
- Er nimmt je IP-Adresse (bei IPv6 je Anschluss, also je /64-Netz) und Quelle höchstens 120 Anfragen in 60 Sekunden an, danach antwortet er mit „429 Too Many Requests“. Das schützt das Kontingent des Europeana-Schlüssels und die Portale. Die Grenze steht in `wrangler.toml` (`[[ratelimits]]`) und wird bei `npx wrangler deploy` und mit Workers Builds eingerichtet. Cloudflare zählt je Rechenzentrum und nicht auf die Anfrage genau. Fehlt die Einstellung, etwa weil der Code nur im Dashboard eingefügt wurde, arbeitet der Worker ohne Begrenzung.
- **Friedensverträge:** Er reicht unter `/friver/data.json` genau eine Datei unverändert durch, nur lesend. Ob die Datei seit dem letzten Laden geändert wurde, prüft er beim Portal (ETag), sodass Browser eine schon geladene Kopie weiterverwenden können. Die Suche selbst läuft im Browser.
- **Kalliope:** Er reicht unter `/kalliope/sru` nur Suchanfragen (`operation=searchRetrieve`) mit den Parametern `version`, `query`, `startRecord`, `maximumRecords` (höchstens 50) und `recordSchema` an die SRU-Schnittstelle weiter, nur lesend. Antwortet Kalliope nicht, versucht er es einmal erneut. Erfolgreiche Antworten hält Cloudflare eine Stunde im Cache, sodass wiederholte Suchen Kalliope nicht erneut belasten.
- **RADAR4Memory:** Er reicht unter `/radar4memory/search` nur die Suche der Weboberfläche mit den Parametern `query`, `maxNumOfRecords` (10, 20, 50 oder 100), `selectedPage`, `offset` und `sort` (Publikationsdatum) weiter, nur lesend. Antwortet RADAR nicht, versucht er es einmal erneut; erfolgreiche Antworten hält Cloudflare eine Stunde im Cache.
- **Europeana:** Er reicht unter `/europeana/search` nur Suchanfragen an die Search API weiter (Parameter `query`, `qf`, `rows`, `start`, `profile`, `facet`, Facettengrenzen, `sort`, `media`, `thumbnail`, `reusability`, `lang`) und hängt den Schlüssel aus `EUROPEANA_KEY` als Header `X-Api-Key` an. Die API wiederholt den Schlüssel in jeder Antwort (Feld `apikey`, Links `link` der Treffer); der Worker entfernt ihn, bevor die Antwort den Browser erreicht. Fehlt `EUROPEANA_KEY`, antwortet er mit einer Fehlermeldung, die im Abschnitt Europeana erscheint. Erfolgreiche Antworten hält Cloudflare eine Stunde im Cache.
- **Sozinianische Briefwechsel:** Er nimmt unter `/sozinianer/search` nur ein Suchwort (`q`, 3 bis 100 Zeichen) entgegen und stellt damit eine fest im Worker stehende Abfrage an die GraphQL-Schnittstelle der Edition: die Volltextsuche mit den Feldern, die die Trefferliste braucht. Andere Abfragen reicht er nicht weiter, nur lesend. Antwortet die Edition nicht, versucht er es einmal erneut; erfolgreiche Antworten hält Cloudflare eine Stunde im Cache.
- Er protokolliert nichts. Für die Begrenzung zählt Cloudflare die Anfragen je IP-Adresse und Minute. Gespeichert werden nur die Antworten von Kalliope, RADAR4Memory, Europeana und den Sozinianischen Briefwechseln im Cache von Cloudflare, eine Stunde lang. Damit auch Cloudflare keine Aufrufprotokolle anlegt, schaltet `wrangler.toml` die Workers Logs ab (`[observability] enabled = false`). Wer den Worker nur im Dashboard pflegt, prüft das unter **Settings** → **Observability**.
- Cloudflare selbst verarbeitet als Betreiber die IP-Adressen der Anfragen. Die Seite „Quellen“ nennt das im Abschnitt „Datenschutz“.

## Hinweise zu den Friedensverträgen

Die Datei ist rund 4 MB groß und wird von jedem Browser einmal je Sitzung geladen, so wie es auch das Portal selbst tut. Auf dem kostenlosen Cloudflare-Tarif ist das unkritisch, weil der Worker die Datei nur durchreicht und nicht verarbeitet.

Einfacher wäre es ohne Proxy: Sendet friedensvertraege.ieg-mainz.de für `data.json` den Header `Access-Control-Allow-Origin: *` (oder die Adresse Ihrer Seite), trägt man in `_data/sources.yml` bei `friver` statt `proxy` die Zeile `data_url: "https://friedensvertraege.ieg-mainz.de/data.json"` ein. Da das Portal zum IEG gehört, lässt sich das mit der IT des Instituts klären.

## Andere Infrastruktur

Die Anfragen laufen über Cloudflare. Wenn das in Ihrer Einrichtung nicht gewünscht ist, eignet sich auch ein eigener kleiner Server: Er muss die fünf Pfade wie der Worker weiterleiten und für Ihre Website den Header `Access-Control-Allow-Origin` setzen.
