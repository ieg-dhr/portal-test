// Prüft jede Quelle mit einer Testsuche, so wie die Website sie stellt: mit
// denselben Adaptern, den Einstellungen aus _data/sources.yml und, bei den
// Friedensverträgen, Kalliope, RADAR4Memory, Europeana und den Sozinianischen
// Briefwechseln über den eingetragenen Proxy.
//
// Geprüft wird dabei auch, ob jede abgefragte Adresse in _data/sources.yml steht (hosts,
// proxy): Nur diese erlaubt die Content Security Policy der Seite. Im Browser wäre eine
// fehlende Adresse gesperrt, ohne dass die Schnittstelle selbst einen Fehler meldet.
//
// Aufruf im Hauptordner des Repositorys (Node 22.22, 24.15 oder neuer):
//   npm install --prefix tools
//   node tools/quellen-pruefen.mjs [--bericht pruefbericht.md]
//
// Exit-Code 0: Alle Quellen liefern Treffer. Exit-Code 1: Mindestens eine nicht.
// Mit --bericht schreibt das Skript eine Zusammenfassung in Markdown; daraus legt
// die GitHub Action .github/workflows/quellen-pruefen.yml ein Issue an.
//
// Der Proxy antwortet nur Websites aus ALLOWED_ORIGINS. Das Skript gibt sich
// deshalb als die veröffentlichte Seite aus (Umgebungsvariable SITE_ORIGIN,
// sonst https://<Besitzer>.github.io bzw. https://ieg-dhr.github.io).

import { readFile, writeFile, appendFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { parse } from 'yaml';
import { allSources } from '../assets/js/sources/index.js';
import { planFor } from '../assets/js/lib/scope.js';
import { SourceError, formatCount, safeUrl } from '../assets/js/lib/util.js';

// Kalliope (XML) und RADAR4Memory (HTML) lesen ihre Antworten mit DOMParser,
// den es in Node nicht gibt.
globalThis.DOMParser = new JSDOM('').window.DOMParser;

/** Testsuche je Quelle: Begriffe, die dort sicher Treffer haben. */
const TESTS = {
  apd: 'Luther',
  ckg: 'Luther',
  correspsearch: 'Luther, Martin',
  datacite: 'Reformation',
  ddb: 'Luther',
  ego: 'Luther',
  eured: 'Kaiser',
  europeana: 'Luther',
  friver: 'Münster',
  kalliope: 'Luther',
  r4m: 'Interview',
  rijks: 'Rembrandt',
  sozinianer: 'Komet',
  zp: 'Luther',
};

/** Quellen, die nur mit einem GND-Datensatz suchen (correspSearch: Briefe über Normdaten). */
const ENTITIES = {
  correspsearch: { id: '118575449', name: 'Luther, Martin', kind: 'person', info: '1483-1546', names: ['Luther, Martin'], sameAs: [] },
};

const TIMEOUT = 90_000;
const RETRY_PAUSE = Number(process.env.RETRY_PAUSE ?? 20_000);

const args = process.argv.slice(2);
const berichtPfad = args.includes('--bericht') ? args[args.indexOf('--bericht') + 1] : null;

// Einstellungen wie auf der Seite: _data/sources.yml bestimmt, welche Quellen
// aktiv sind und welche einen Proxy nutzen.
const yaml = parse(await readFile(new URL('../_data/sources.yml', import.meta.url), 'utf8')) || [];
const sources = yaml
  .filter((entry) => entry.enabled !== false)
  .map((entry) => {
    const adapter = allSources.find((s) => s.id === entry.id);
    return adapter ? { ...adapter, config: entry } : null;
  })
  .filter(Boolean);
const ids = sources.map((s) => s.id);

// Anfragen an den Proxy mit der Herkunft der veröffentlichten Seite schicken.
const owner = (process.env.GITHUB_REPOSITORY_OWNER || 'ieg-dhr').toLowerCase();
const origin = process.env.SITE_ORIGIN || `https://${owner}.github.io`;
const proxies = [...new Set(sources.map((s) => String(s.config.proxy || '').replace(/\/+$/, '')).filter(Boolean))];
const originOf = (url) => { try { return new URL(url).origin; } catch { return ''; } };
const allowedHosts = new Set([
  'https://lobid.org', // GND, siehe _layouts/default.html
  ...sources.flatMap((s) => [...(s.config.hosts || []), s.config.proxy, s.config.data_url]).filter(Boolean).map(originOf),
]);
function checkHost(url) {
  const host = originOf(url);
  if (allowedHosts.has(host)) return;
  throw new SourceError(`Die Adresse ${host} fehlt in _data/sources.yml (hosts); der Browser sperrt die Abfrage.`);
}
const nativeFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  checkHost(url);
  let options = init;
  if (proxies.some((p) => String(url).startsWith(p))) {
    const headers = new Headers(init.headers || {});
    headers.set('Origin', origin);
    options = { ...init, headers };
  }
  const response = await nativeFetch(url, options);
  checkHost(response.url || url); // auch nach einer Weiterleitung
  return response;
};

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

async function testSearch(src) {
  const q = TESTS[src.id] || 'Luther';
  const options = Object.fromEntries((src.options || []).map((o) => [o.key, o.default]));
  const { global } = planFor(src, { field: 'all', digital: false, entity: ENTITIES[src.id] || null, active: ids });
  const started = Date.now();
  const result = await src.search({
    q, from: null, to: null, options, filters: [], cursor: null, pageSize: 10,
    signal: AbortSignal.timeout(TIMEOUT), config: src.config, global,
  });
  // Nachgereichte Zählungen (Culture Knowledge Graph) dürfen nicht unbehandelt scheitern.
  result.facetsPromise?.catch(() => {});
  let total = result.total ?? null;
  if (total == null && result.totalPromise) total = await result.totalPromise.catch(() => null);
  const seconds = (Date.now() - started) / 1000;

  if (result.status === 'linkout') {
    throw new Error('Kein Proxy eingetragen: Die Seite zeigt für diese Quelle nur einen Link ins Portal.');
  }
  const items = result.items || [];
  if (!items.length) throw new Error(`Keine Treffer für „${q}“, obwohl die Quelle sonst welche liefert.`);
  if (items.every((i) => !i.title)) throw new Error('Die Treffer haben keinen Titel: Die Antwort wird offenbar nicht mehr richtig gelesen.');
  if (items.every((i) => !safeUrl(i.url))) throw new Error('Die Treffer haben keinen gültigen Link.');
  return { q, total, count: items.length, seconds, example: items[0].title };
}

async function check(src) {
  try {
    return { src, ok: true, ...(await testSearch(src)) };
  } catch (first) {
    // Viele Schnittstellen antworten gelegentlich langsam: einmal nach einer Pause wiederholen.
    await sleep(RETRY_PAUSE);
    try {
      return { src, ok: true, retried: true, firstError: first.message, ...(await testSearch(src)) };
    } catch (error) {
      return {
        src,
        ok: false,
        q: TESTS[src.id] || 'Luther',
        error: error.message,
        status: error.status,
        detail: error.detail ? String(error.detail).slice(0, 400) : '',
      };
    }
  }
}

const results = await Promise.all(sources.map(check));
const failed = results.filter((r) => !r.ok);

// Ausgabe für die Konsole
for (const r of results) {
  const line = r.ok
    ? `ok      ${r.src.name}: ${r.total != null ? formatCount(r.total) : r.count} Treffer für „${r.q}“ (${r.seconds.toFixed(1)} s)${r.retried ? ', beim zweiten Versuch' : ''}`
    : `FEHLER  ${r.src.name}: ${r.error}${r.status ? ` (HTTP ${r.status})` : ''}`;
  console.log(line);
}

// Bericht in Markdown (für das Issue und die Zusammenfassung der Action)
const when = new Intl.DateTimeFormat('de-DE', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Berlin' }).format(new Date());
const cellText = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ');
const lines = [
  `Prüfung vom ${when} (Zeit in Mainz), Herkunft für den Proxy: \`${origin}\`.`,
  '',
  '| Quelle | Testsuche | Ergebnis | Treffer | Dauer |',
  '|---|---|---|---|---|',
  ...results.map((r) => (r.ok
    ? `| ${r.src.name} | ${cellText(r.q)} | in Ordnung${r.retried ? ' (beim zweiten Versuch)' : ''} | ${r.total != null ? formatCount(r.total) : r.count} | ${r.seconds.toFixed(1).replace('.', ',')} s |`
    : `| ${r.src.name} | ${cellText(r.q)} | **Fehler:** ${cellText(r.error)} | – | – |`)),
];
for (const r of failed) {
  lines.push('', `### ${r.src.name}`, '', r.error);
  if (r.status) lines.push('', `HTTP-Status: ${r.status}`);
  if (r.detail) lines.push('', '```', r.detail, '```');
}
if (failed.length) {
  lines.push(
    '',
    '### Was zu tun ist',
    '',
    '- Die Quelle im Browser aufrufen: Ist sie nur vorübergehend nicht erreichbar, schließt sich dieses Issue bei der nächsten erfolgreichen Prüfung von selbst.',
    '- Hat der Anbieter seine Schnittstelle geändert, muss der Adapter in `assets/js/sources/` angepasst werden (siehe README, „Grenzen“).',
    '- Meldet der Proxy „nicht freigegeben“, stimmt `ALLOWED_ORIGINS` im Cloudflare Worker nicht mit der Adresse der Seite überein.',
  );
}
if (process.env.GITHUB_RUN_ID) {
  const run = `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`;
  lines.push('', `Protokoll: ${run}`);
}
const report = `${lines.join('\n')}\n`;

if (berichtPfad) await writeFile(berichtPfad, report);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `## Quellenprüfung\n\n${report}`);

process.exitCode = failed.length ? 1 : 0;
