# prometheus über einen Proxy einbinden

Ohne Proxy zeigt die Quellensuche für prometheus nur einen Link zur Suche im Bildarchiv. Der Grund: Die prometheus-API sendet keine CORS-Header, Browser blockieren deshalb Abfragen von anderen Websites aus. Zudem gibt prometheus die Trefferliste nur angemeldeten Nutzer:innen heraus.

Mit dem Worker in diesem Ordner zeigt die Seite

- ohne Anmeldung die Trefferzahl für die Suchanfrage,
- nach Anmeldung mit einem eigenen prometheus-Konto die Trefferliste mit Vorschaubildern.

## Einrichtung im Cloudflare-Dashboard (ohne Kommandozeile)

1. Bei [Cloudflare](https://dash.cloudflare.com/) ein kostenloses Konto anlegen.
2. **Workers & Pages** → **Create** → **Create Worker**, einen Namen vergeben (z. B. `prometheus-proxy`) und **Deploy** wählen.
3. **Edit code**, den Inhalt von `cloudflare-worker.js` vollständig einfügen und erneut **Deploy** wählen.
4. Unter **Settings** → **Variables and Secrets** eine Variable `ALLOWED_ORIGINS` anlegen, Wert z. B. `https://ihr-name.github.io,http://localhost:4000`: die Adresse Ihrer GitHub-Pages-Seite ohne Pfad und ohne Schrägstrich am Ende. Speichern und neu deployen.
5. Die Adresse des Workers (etwa `https://prometheus-proxy.ihr-konto.workers.dev`) in `_data/sources.yml` bei `prometheus` unter `proxy:` eintragen und die Änderung zu GitHub hochladen.

Die Bezeichnungen im Cloudflare-Dashboard ändern sich gelegentlich; die Schritte bleiben im Kern gleich.

## Einrichtung mit wrangler (Kommandozeile)

```bash
cd proxy
# in wrangler.toml ALLOWED_ORIGINS anpassen
npx wrangler deploy
```

## Was der Proxy tut und was nicht

- Er beantwortet nur Anfragen von den Websites in `ALLOWED_ORIGINS`.
- Er leitet nur Leseanfragen an drei Pfade der prometheus-API weiter: Trefferzahl, Suche und Metadaten eines Bildes.
- Er reicht die Anmeldedaten (HTTP Basic) des Browsers unverändert an prometheus durch. Er speichert und protokolliert nichts.
- Er enthält selbst keine Zugangsdaten. Jede Person meldet sich mit ihrem eigenen prometheus-Konto an; ein geteiltes Konto widerspräche den Nutzungsbedingungen von prometheus.

Die Zugangsdaten laufen über die Infrastruktur von Cloudflare. Wenn das in Ihrer Einrichtung nicht gewünscht ist, eignet sich jeder eigene Reverse Proxy (z. B. nginx), der dieselben Pfade an `https://prometheus.uni-koeln.de` weiterleitet und `Access-Control-Allow-Origin` sowie `Access-Control-Allow-Headers: Authorization` setzt.

## Ungetestet

Die Trefferzahl-Abfrage ist ohne Konto öffentlich und wurde geprüft. Die Trefferliste ließ sich ohne prometheus-Konto nicht testen. Falls die Liste nach der Anmeldung leer bleibt, obwohl eine Trefferzahl erscheint, öffnen Sie im Abschnitt prometheus „API-Anfrage“: Die Zuordnung der Felder steht in `assets/js/sources/prometheus.js` in der Funktion `mapRecord`.
