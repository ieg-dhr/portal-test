# Proxy für die Friedensverträge, Kalliope und Dutch Atlantic Sources

Drei Quellen lassen sich nicht direkt aus dem Browser abfragen:

- **Europäische Friedensverträge der Vormoderne (IEG):** Das Portal stellt alle Verträge als eine Datei bereit (`https://friedensvertraege.ieg-mainz.de/data.json`), sendet dafür aber keine CORS-Header. Andere Websites dürfen sie deshalb nicht laden.
- **Kalliope-Verbund:** Die SRU-Schnittstelle (`https://kalliope-verbund.info/sru`) sendet keine CORS-Header.
- **Dutch Atlantic Sources:** Der MCP-Server (`https://mcp.dutchatlanticsources.com/mcp`) lehnt Anfragen aus Browsern grundsätzlich ab („Origin not allowed“). Er beantwortet nur Anfragen, wie sie MCP-Clients auf Servern stellen.

Der Worker in diesem Ordner übernimmt alle drei. Ohne ihn zeigt die Quellensuche für diese Quellen nur Links ins jeweilige Portal. Mit ihm zeigt sie die Trefferlisten.

## Einrichtung im Cloudflare-Dashboard (ohne Kommandozeile)

1. Bei [Cloudflare](https://dash.cloudflare.com/) ein kostenloses Konto anlegen.
2. **Workers & Pages** → **Create** → **Create Worker**, einen Namen vergeben (z. B. `quellensuche-proxy`) und **Deploy** wählen.
3. **Edit code**, den Inhalt von `cloudflare-worker.js` vollständig einfügen und erneut **Deploy** wählen.
4. Unter **Settings** → **Variables and Secrets** eine Variable `ALLOWED_ORIGINS` anlegen, Wert z. B. `https://ihr-name.github.io,http://localhost:4000`: die Adresse Ihrer GitHub-Pages-Seite ohne Pfad und ohne Schrägstrich am Ende. Speichern und neu deployen.
5. Die Adresse des Workers (etwa `https://quellensuche-proxy.ihr-konto.workers.dev`) in `_data/sources.yml` bei `friver`, `kalliope` **und** `das` unter `proxy:` eintragen und die Änderung zu GitHub hochladen. Wer nur einzelne dieser Quellen über den Proxy nutzen will, trägt die Adresse nur dort ein.

Die Bezeichnungen im Cloudflare-Dashboard ändern sich gelegentlich; die Schritte bleiben im Kern gleich.

## Einrichtung aus dem GitHub-Repository (Workers Builds)

Wer den Worker mit dem Repository verbindet, muss Cloudflare sagen, dass der Worker im Ordner `proxy/` liegt. Sonst hält Cloudflare die ganze Jekyll-Website für das Projekt und bricht beim Bauen ab (Meldung `npx bundle exec jekyll build … could not determine executable to run`).

1. Im Worker unter **Settings** → **Build** → **Build configuration**:
   - **Root directory:** `proxy`
   - **Build command:** leer lassen
   - **Deploy command:** `npx wrangler deploy`
2. Unter **Settings** → **Variables and Secrets** die Variable `ALLOWED_ORIGINS` anlegen (siehe oben, Schritt 4).
3. Einen neuen Build auslösen (**Deployments** → **Retry build** oder eine Änderung ins Repository schieben).

Den Namen des Workers übernimmt Workers Builds automatisch; der Name in `wrangler.toml` muss nicht angepasst werden. Ist der Worker so verbunden, wird jede geänderte `cloudflare-worker.js` im Repository automatisch neu veröffentlicht.

## Einrichtung mit wrangler (Kommandozeile)

```bash
cd proxy
npx wrangler deploy
```

Danach `ALLOWED_ORIGINS` im Dashboard setzen (siehe oben).

## Prüfen, ob der Worker läuft

Die Adresse des Workers mit angehängtem `/friver/data.json` im Browser öffnen, etwa `https://quellensuche-proxy.ihr-konto.workers.dev/friver/data.json`. Erwartet ist die Meldung „Diese Website ist für den Proxy nicht freigegeben.“ Das ist richtig so: Der Worker läuft und weist Aufrufe ab, die nicht von Ihrer Website kommen. Steht dort stattdessen „Pfad nicht freigegeben.“, läuft noch eine ältere Fassung des Workers.

## Was der Proxy tut und was nicht

- Er beantwortet nur Anfragen von den Websites in `ALLOWED_ORIGINS`.
- **Friedensverträge:** Er reicht unter `/friver/data.json` genau eine Datei unverändert durch, nur lesend. Ob die Datei seit dem letzten Laden geändert wurde, prüft er beim Portal (ETag), sodass Browser eine schon geladene Kopie weiterverwenden können. Die Suche selbst läuft im Browser.
- **Kalliope:** Er reicht unter `/kalliope/sru` nur Suchanfragen (`operation=searchRetrieve`) mit den Parametern `version`, `query`, `startRecord`, `maximumRecords` (höchstens 50) und `recordSchema` an die SRU-Schnittstelle weiter, nur lesend. Antwortet Kalliope nicht, versucht er es einmal erneut. Erfolgreiche Antworten hält Cloudflare eine Stunde im Cache, sodass wiederholte Suchen Kalliope nicht erneut belasten.
- **Dutch Atlantic Sources:** Er leitet unter `/das/mcp` nur den MCP-Protokollrahmen (`server/discover`, `tools/list`, für ältere Server `initialize` und `ping`) und die beiden Suchwerkzeuge `search_transcripts` und `search_metadata` an den MCP-Server weiter. Alle anderen Werkzeuge und Methoden lehnt er ab.
- Er speichert und protokolliert nichts.

## Hinweise zu den Friedensverträgen

Die Datei ist rund 4 MB groß und wird von jedem Browser einmal je Sitzung geladen, so wie es auch das Portal selbst tut. Auf dem kostenlosen Cloudflare-Tarif ist das unkritisch, weil der Worker die Datei nur durchreicht und nicht verarbeitet.

Einfacher wäre es ohne Proxy: Sendet friedensvertraege.ieg-mainz.de für `data.json` den Header `Access-Control-Allow-Origin: *` (oder die Adresse Ihrer Seite), trägt man in `_data/sources.yml` bei `friver` statt `proxy` die Zeile `data_url: "https://friedensvertraege.ieg-mainz.de/data.json"` ein. Da das Portal zum IEG gehört, lässt sich das mit der IT des Instituts klären.

## Hinweise zu Dutch Atlantic Sources

Der MCP-Server steht laut Projekt allen MCP-Clients ohne Konto offen und erlaubt 90 Anfragen pro Minute und IP-Adresse. Über den Proxy teilen sich alle Besucher:innen Ihrer Seite dieses Kontingent; bei einer Seite für eine Arbeitsgruppe reicht das in der Regel. Wenn Sie die Seite öffentlich bewerben, informieren Sie das Projekt am besten vorab (info@dutchatlanticsources.com).

Der Server spricht die MCP-Fassung 2026-07-28. Der Adapter (`assets/js/sources/dutch-atlantic.js`) liest die Parameter der Werkzeuge beim ersten Aufruf vom Server und wertet das strukturierte Antwortformat aus; ältere Formate erkennt er ebenfalls.

## Andere Infrastruktur

Die Anfragen laufen über Cloudflare. Wenn das in Ihrer Einrichtung nicht gewünscht ist, eignet sich auch ein eigener kleiner Server: Er muss die beiden Pfade wie der Worker weiterleiten, beim MCP-Server den `Origin`-Header weglassen und für Ihre Website `Access-Control-Allow-Origin`, `Access-Control-Allow-Headers` (`Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version, Mcp-Method, Mcp-Name`) und `Access-Control-Expose-Headers: Mcp-Session-Id` setzen.
