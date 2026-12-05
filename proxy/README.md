# Proxy für prometheus und Dutch Atlantic Sources

Zwei Quellen lassen sich nicht direkt aus dem Browser abfragen:

- **prometheus:** Die API sendet keine CORS-Header, und die Trefferliste gibt es nur mit Konto.
- **Dutch Atlantic Sources:** Der MCP-Server (`https://mcp.dutchatlanticsources.com/mcp`) lehnt Anfragen aus Browsern grundsätzlich ab („Origin not allowed“). Er beantwortet nur Anfragen, wie sie MCP-Clients auf Servern stellen.

Der Worker in diesem Ordner übernimmt beides. Ohne ihn zeigt die Quellensuche für beide Quellen nur Links ins jeweilige Portal. Mit ihm zeigt sie

- für Dutch Atlantic Sources die Trefferliste aus den Transkriptionen oder den Metadaten,
- für prometheus die Trefferzahl und, nach Anmeldung mit einem eigenen prometheus-Konto, die Trefferliste.

## Einrichtung im Cloudflare-Dashboard (ohne Kommandozeile)

1. Bei [Cloudflare](https://dash.cloudflare.com/) ein kostenloses Konto anlegen.
2. **Workers & Pages** → **Create** → **Create Worker**, einen Namen vergeben (z. B. `quellensuche-proxy`) und **Deploy** wählen.
3. **Edit code**, den Inhalt von `cloudflare-worker.js` vollständig einfügen und erneut **Deploy** wählen.
4. Unter **Settings** → **Variables and Secrets** eine Variable `ALLOWED_ORIGINS` anlegen, Wert z. B. `https://ihr-name.github.io,http://localhost:4000`: die Adresse Ihrer GitHub-Pages-Seite ohne Pfad und ohne Schrägstrich am Ende. Speichern und neu deployen.
5. Die Adresse des Workers (etwa `https://quellensuche-proxy.ihr-konto.workers.dev`) in `_data/sources.yml` bei `prometheus` **und** bei `das` unter `proxy:` eintragen und die Änderung zu GitHub hochladen. Wer nur eine der beiden Quellen über den Proxy nutzen will, trägt die Adresse nur dort ein.

Die Bezeichnungen im Cloudflare-Dashboard ändern sich gelegentlich; die Schritte bleiben im Kern gleich.

## Einrichtung aus dem GitHub-Repository (Workers Builds)

Wer den Worker mit dem Repository verbindet, muss Cloudflare sagen, dass der Worker im Ordner `proxy/` liegt. Sonst hält Cloudflare die ganze Jekyll-Website für das Projekt und bricht beim Bauen ab (Meldung `npx bundle exec jekyll build … could not determine executable to run`).

1. Im Worker unter **Settings** → **Build** → **Build configuration**:
   - **Root directory:** `proxy`
   - **Build command:** leer lassen
   - **Deploy command:** `npx wrangler deploy`
2. Unter **Settings** → **Variables and Secrets** die Variable `ALLOWED_ORIGINS` anlegen (siehe oben, Schritt 4).
3. Einen neuen Build auslösen (**Deployments** → **Retry build** oder eine Änderung ins Repository schieben).

Den Namen des Workers übernimmt Workers Builds automatisch; der Name in `wrangler.toml` muss nicht angepasst werden.

## Einrichtung mit wrangler (Kommandozeile)

```bash
cd proxy
npx wrangler deploy
```

Danach `ALLOWED_ORIGINS` im Dashboard setzen (siehe oben).

## Prüfen, ob der Worker läuft

Die Adresse des Workers mit angehängtem `/das/mcp` im Browser öffnen, etwa `https://quellensuche-proxy.ihr-konto.workers.dev/das/mcp`. Erwartet ist die Meldung „Diese Website ist für den Proxy nicht freigegeben.“ Das ist richtig so: Der Worker läuft und weist Aufrufe ab, die nicht von Ihrer Website kommen.

## Was der Proxy tut und was nicht

- Er beantwortet nur Anfragen von den Websites in `ALLOWED_ORIGINS`.
- **prometheus:** Er leitet nur Leseanfragen an drei Pfade der API weiter (Trefferzahl, Suche, Metadaten eines Bildes) und reicht die Anmeldedaten des Browsers unverändert durch. Er enthält selbst keine Zugangsdaten; jede Person meldet sich mit ihrem eigenen Konto an, wie es die Nutzungsbedingungen von prometheus verlangen.
- **Dutch Atlantic Sources:** Er leitet unter `/das/mcp` nur den MCP-Protokollrahmen (`initialize`, `tools/list`, `ping`) und die beiden Suchwerkzeuge `search_transcripts` und `search_metadata` an den MCP-Server weiter. Alle anderen Werkzeuge und Methoden lehnt er ab.
- Er speichert und protokolliert nichts.

## Hinweise zu Dutch Atlantic Sources

Der MCP-Server steht laut Projekt allen MCP-Clients ohne Konto offen und erlaubt 90 Anfragen pro Minute und IP-Adresse. Über den Proxy teilen sich alle Besucher:innen Ihrer Seite dieses Kontingent; bei einer Seite für eine Arbeitsgruppe reicht das in der Regel. Wenn Sie die Seite öffentlich bewerben, informieren Sie das Projekt am besten vorab (info@dutchatlanticsources.com).

Das Antwortformat der Werkzeuge ist nicht veröffentlicht. Der Adapter (`assets/js/sources/dutch-atlantic.js`) liest die Parameter beim ersten Aufruf vom Server und erkennt die üblichen Formate: strukturierte Ergebnisse, JSON im Text und Markdown mit Dokument-Links. Lässt sich eine Antwort nicht zerlegen, zeigt der Abschnitt sie im Wortlaut an.

## Andere Infrastruktur

Die Anfragen laufen über Cloudflare. Wenn das in Ihrer Einrichtung nicht gewünscht ist, eignet sich auch ein eigener kleiner Server: Er muss die Pfade wie der Worker weiterleiten, beim MCP-Server den `Origin`-Header weglassen und für Ihre Website `Access-Control-Allow-Origin`, `Access-Control-Allow-Headers` (`Authorization, Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version`) und `Access-Control-Expose-Headers: Mcp-Session-Id` setzen.

## Ungetestet

Beide Wege konnten ohne laufenden Worker nicht gegen die echten Dienste getestet werden. Geprüft ist der Worker selbst (mit nachgebildeten Antworten) sowie, ohne Proxy, die öffentliche Trefferzahl von prometheus. Falls nach der Einrichtung etwas nicht passt: Im jeweiligen Abschnitt zeigen „API-Anfrage“ bzw. „MCP-Aufruf kopieren“, was genau gesendet wurde.
