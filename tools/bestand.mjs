// Erzeugt _data/bestand.json neu: Objekte je Jahrzehnt für die Zeitleiste der Startseite.
// Aufruf im Hauptordner des Repositorys (Node 22 oder neuer):  node tools/bestand.mjs
// Danach die geänderte Datei _data/bestand.json hochladen. Vierteljährlich erledigt das
// die GitHub Action .github/workflows/bestand-aktualisieren.yml. Dauer: etwa fünf Minuten,
// das meiste davon für Kalliope und correspSearch (eine Anfrage je Jahrzehnt, nacheinander).
//
// Antwortet eine Quelle nicht, bleiben ihre bisherigen Zahlen stehen (mit dem Stand,
// aus dem sie stammen), die übrigen werden erneuert. Die nicht neu gezählten Quellen
// nennt das Skript am Ende und, in der GitHub Action, in der Ausgabe „unvollstaendig“.

import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { ddbDayFromDate } from '../assets/js/sources/ddb-api.js';

const API = 'https://api.deutsche-digitale-bibliothek.de/2/search/index';
const FILE = new URL('../_data/bestand.json', import.meta.url);
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const START = 500;
const END = 2030;

async function json(url) {
  const r = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error(`${r.status} bei ${url.slice(0, 120)}`);
  return r.json();
}

/** DDB und Archivportal-D: Bereichsfacette über das Anfangsdatum, je etwa zehn Jahre. */
async function ddb(fq) {
  const p = new URLSearchParams({
    q: '*:*', rows: '0', wt: 'json', facet: 'true', 'facet.range': 'begin_time',
    'facet.range.start': String(ddbDayFromDate(START, 0, 1)), 'facet.range.end': String(ddbDayFromDate(END, 0, 1)),
    'facet.range.gap': '3652', 'facet.range.other': 'all', 'facet.range.hardend': 'true',
  });
  if (fq) p.append('fq', fq);
  const j = await json(`${API}/search/select?${p}`);
  const f = j.facet_counts.facet_ranges.begin_time;
  const counts = [];
  for (let i = 1; i < f.counts.length; i += 2) counts.push(f.counts[i]);
  // Die letzte, angebrochene Spanne gehört zum letzten Jahrzehnt.
  const decades = (END - START) / 10;
  while (counts.length > decades) counts[decades - 1] += counts.pop();
  return { start: START, step: 10, total: j.response.numFound, before: f.before, after: f.after, counts };
}

/** Zeitungsportal: eine Facettenabfrage je Jahrzehnt über das Erscheinungsdatum. */
async function zp() {
  const p = new URLSearchParams({ q: '*:*', rows: '0', wt: 'json', facet: 'true' });
  const decades = [];
  for (let y = 1600; y < END; y += 10) { decades.push(y); p.append('facet.query', `publication_date:[${y} TO ${y + 9}]`); }
  const j = await json(`${API}/newspaper-issues/select?${p}`);
  const counts = Object.values(j.facet_counts.facet_queries).slice(0, decades.length);
  return { start: 1600, step: 10, total: j.response.numFound, before: 0, after: 0, counts };
}

/** Kalliope: eine Zählanfrage (SRU, maximumRecords=0) je Jahrzehnt. Stücke mit
 *  Laufzeit zählen in jedem Jahrzehnt, das sie berühren.
 *  Kalliope sperrt Absender, die schnell hintereinander fragen, für kurze Zeit mit
 *  „403 Forbidden“ (bei vier gleichzeitigen Anfragen schon nach wenigen Sekunden),
 *  und jede weitere Anfrage während der Sperre verlängert sie. Deshalb fragt das
 *  Skript nacheinander mit einer Sekunde Pause und wartet nach einer Sperre 30, 60
 *  und 120 Sekunden, bevor es dieselbe Anfrage wiederholt. */
async function kalliope() {
  const count = async (query) => {
    const p = new URLSearchParams({ version: '1.2', operation: 'searchRetrieve', query, maximumRecords: '0', recordSchema: 'mods37' });
    let problem = '';
    for (const pause of [0, 30, 60, 120]) {
      if (pause) {
        console.log(`Kalliope: ${problem}, warte ${pause} s …`);
        await sleep(pause * 1000);
      }
      try {
        const r = await fetch(`https://kalliope-verbund.info/sru?${p}`, { signal: AbortSignal.timeout(60000) });
        const m = /numberOfRecords>(\d+)/.exec(await r.text());
        if (r.ok && m) {
          await sleep(1000);
          return Number(m[1]);
        }
        problem = `HTTP ${r.status}`;
      } catch (error) {
        problem = error.name === 'TimeoutError' ? 'keine Antwort binnen 60 s' : error.message;
      }
    }
    throw new Error(`Kalliope antwortet nicht (${problem}) auf ${query}`);
  };
  const counts = [];
  for (let y = 1000; y < END; y += 10) counts.push(await count(`ead.unitdate>=${y} AND ead.unitdate<=${y + 9}`));
  const before = await count('ead.unitdate<=999');
  const after = await count(`ead.unitdate>=${END}`);
  const total = await count('ead.unitdate>=1');
  return { start: 1000, step: 10, total, before, after, counts };
}

/** Rijksmuseum: Search API mit creationDate-Muster je Jahrzehnt („164*“). */
async function rijks() {
  const counts = [];
  for (let y = 1000; y < END; y += 10) {
    const j = await json(`https://data.rijksmuseum.nl/search/collection?creationDate=${String(y).slice(0, 3)}*`);
    counts.push(j.partOf?.totalItems ?? 0);
  }
  return { start: 1000, step: 10, total: counts.reduce((a, b) => a + b, 0), before: 0, after: 0, counts };
}

/** Culture Knowledge Graph: Jahre aller Objekte in einer SPARQL-Abfrage. */
async function ckg() {
  const query = `PREFIX cto: <https://nfdi4culture.de/ontology/>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
SELECT ?y (COUNT(?item) AS ?n) WHERE { ?item a cto:CTO_0001005 .
  OPTIONAL { ?item cto:CTO_0001073 ?p . BIND(xsd:integer(REPLACE(STR(?p), "^.*?([0-9]{3,4}).*$", "$1")) AS ?y) } } GROUP BY ?y`;
  const r = await fetch('https://nfdi4culture.de/sparql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/sparql-results+json' },
    body: new URLSearchParams({ query }),
  });
  const rows = (await r.json()).results.bindings;
  const counts = new Array((END - START) / 10).fill(0);
  let before = 0; let after = 0; let total = 0;
  for (const b of rows) {
    const n = Number(b.n.value);
    total += n;
    if (!b.y) continue;
    const y = Number(b.y.value);
    if (y < START) before += n;
    else if (y >= END) after += n;
    else counts[Math.floor((y - START) / 10)] += n;
  }
  return { start: START, step: 10, total, before, after, counts };
}

/** EGO: Einträge je Jahrzehnt über die Zeitangabe der Suchseite (timeframe); ein
 *  Eintrag zählt in jedem Jahrzehnt, das er behandelt. Gesamtzahl: alle Einträge. */
async function ego() {
  const count = async (params) => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const r = await fetch(`https://www.ieg-ego.eu/search?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(60000) });
        if (r.ok) {
          const text = (await r.text()).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
          const m = /(?:Search results|Suchergebnisse)\s*([\d.,]+)/i.exec(text);
          return m ? Number(m[1].replace(/[.,]/g, '')) : 0;
        }
      } catch { /* erneut versuchen */ }
      await sleep((attempt + 1) * 10000);
    }
    throw new Error(`EGO antwortet nicht: ${JSON.stringify(params)}`);
  };
  const decades = [];
  for (let y = 1450; y <= 2010; y += 10) decades.push(y);
  const counts = new Array(decades.length);
  let next = 0;
  // Höchstens zwei Anfragen gleichzeitig, um den Server des IEG zu schonen.
  await Promise.all(Array.from({ length: 2 }, async () => {
    while (next < decades.length) { const i = next++; counts[i] = await count({ timeframe: String(decades[i]) }); }
  }));
  const total = await count({ portal_type: 'Site' });
  return { start: 1450, step: 10, total, before: 0, after: 0, counts };
}

/** Religionsfrieden (EuReD): alle Texte über eine breite Volltextsuche; Jahr aus den
 *  <date>-Angaben des Titels, sonst aus dem Titeltext (wie im Adapter). */
async function eured() {
  const API = 'https://exist.ulb.tu-darmstadt.de/1/r/edoc/search/collection/pa000008.xml';
  const q = 'die OR der OR und OR et OR de'; // trifft praktisch jeden Text, deutsch, lateinisch, französisch
  const years = new Map();
  for (let start = 1; ; start += 25) {
    const p = new URLSearchParams({ q });
    if (start > 1) p.set('start', String(start));
    const r = await fetch(`${API}?${p}`, { signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error(`${r.status} bei EuReD`);
    const xml = await r.text();
    const count = Number(/count="(\d+)"/.exec(xml)?.[1] || 0);
    for (const block of xml.split('<file ').slice(1)) {
      const id = /id="([^"]+)"/.exec(block)?.[1];
      let ys = [...block.matchAll(/\b(?:when|from|to)="(-?\d{3,4})/g)].map((m) => Number(m[1]));
      if (!ys.length) ys = [...block.replace(/<[^>]+>/g, ' ').matchAll(/\b(1[3-9]\d\d)\b/g)].map((m) => Number(m[1]));
      if (id) years.set(id, ys.length ? Math.min(...ys) : null);
    }
    if (start + 25 > count) break;
  }
  const first = 1480;
  const end = 1810;
  const counts = new Array((end - first) / 10).fill(0);
  let before = 0;
  let after = 0;
  for (const y of years.values()) {
    if (y == null) continue;
    if (y < first) before += 1;
    else if (y >= end) after += 1;
    else counts[Math.floor((y - first) / 10)] += 1;
  }
  return { start: first, step: 10, total: years.size, before, after, counts };
}

/** correspSearch: Briefe je Jahrzehnt über die API (Zeitraum d); Briefe mit Zeitspanne
 *  zählen in jedem Jahrzehnt, das sie berühren. Die Gesamtzahl stammt aus der Statistik
 *  des Dienstes (die API zählt ohne Eingrenzung nur bis 200.000). Die API erlaubt nur
 *  wenige Anfragen je Sekunde (sonst HTTP 429): nacheinander mit Pause. */
async function correspsearch() {
  const pad = (y) => String(y).padStart(4, '0');
  const count = async (d) => {
    let problem = '';
    for (const pause of [0, 5, 15, 30, 60]) {
      if (pause) {
        console.log(`correspSearch: ${problem}, warte ${pause} s …`);
        await sleep(pause * 1000);
      }
      try {
        const r = await fetch(`https://correspsearch.net/api/v2.0/tei-json.xql?d=${d}`, { signal: AbortSignal.timeout(60000) });
        const m = /of (\d+) hits/.exec(await r.text());
        if (r.ok && m) {
          await sleep(500);
          return Number(m[1]);
        }
        problem = `HTTP ${r.status}`;
      } catch (error) {
        problem = error.name === 'TimeoutError' ? 'keine Antwort binnen 60 s' : error.message;
      }
    }
    throw new Error(`correspSearch antwortet nicht (${problem}) auf d=${d}`);
  };
  const first = 1400;
  const counts = [];
  for (let y = first; y < END; y += 10) counts.push(await count(`${pad(y)}-01-01-${pad(y + 9)}-12-31`));
  const before = await count(`0001-01-01-${pad(first - 1)}-12-31`);
  const after = await count(`${END}-01-01-9999-12-31`);
  let total = 0;
  try {
    const r = await fetch('https://correspsearch.net/resources/statistic.xml', { signal: AbortSignal.timeout(60000) });
    const all = [...(await r.text()).matchAll(/<row name="correspDesc">(\d+)<\/row>/g)];
    total = Number(all.at(-1)?.[1] || 0);
  } catch { /* unten aus den Jahrzehnten */ }
  if (!total) total = await count(`0001-01-01-9999-12-31`);
  return { start: first, step: 10, total, before, after, counts };
}

/** Europeana: alle Jahre auf einmal über die Facette YEAR (ein Objekt zählt in jedem
 *  Jahr, das es trägt), einmal mit allen Objekten und einmal ohne die, die die DDB an
 *  Europeana liefert (für die Zeitleiste, wenn die DDB mitsucht). Abgefragt über den
 *  Proxy aus _data/sources.yml, der den API-Schlüssel hält; das Skript gibt sich dafür
 *  als die veröffentlichte Seite aus (wie tools/quellen-pruefen.mjs). */
async function europeana() {
  const yml = await readFile(new URL('../_data/sources.yml', import.meta.url), 'utf8');
  const block = yml.split(/\n- id:\s*/).find((b) => /^europeana\b/.test(b)) || '';
  const proxy = (/\n\s*proxy:\s*"([^"]*)"/.exec(block)?.[1] || '').replace(/\/+$/, '');
  if (!proxy) throw new Error('Kein Proxy für Europeana in _data/sources.yml eingetragen.');
  const owner = (process.env.GITHUB_REPOSITORY_OWNER || 'ieg-dhr').toLowerCase();
  const origin = process.env.SITE_ORIGIN || `https://${owner}.github.io`;
  const first = 1000;
  const years = async (qf) => {
    const p = new URLSearchParams({ query: '*', rows: '0', profile: 'minimal facets', facet: 'YEAR', 'f.YEAR.facet.limit': '5000' });
    if (qf) p.append('qf', qf);
    const r = await fetch(`${proxy}/europeana/search?${p}`, { headers: { Origin: origin }, signal: AbortSignal.timeout(120000) });
    if (!r.ok) throw new Error(`Europeana über den Proxy: HTTP ${r.status} ${(await r.text()).slice(0, 120)}`);
    const j = await r.json();
    const counts = new Array((END - first) / 10).fill(0);
    let before = 0;
    let after = 0;
    for (const f of j.facets?.find((x) => x.name === 'YEAR')?.fields || []) {
      const y = parseInt(f.label, 10);
      if (!Number.isFinite(y)) continue;
      if (y < first) before += f.count;
      else if (y >= END) after += f.count;
      else counts[Math.floor((y - first) / 10)] += f.count;
    }
    return { start: first, step: 10, total: j.totalResults, before, after, counts };
  };
  const all = await years('');
  const withoutDdb = await years('-PROVIDER:"German Digital Library"');
  return { ...all, without: { ddb: withoutDdb } };
}

/** Friedensverträge: Datendatei des Portals. */
async function friver() {
  const docs = Object.values(await json('https://friedensvertraege.ieg-mainz.de/data.json'));
  const counts = new Array(34).fill(0);
  for (const d of docs) {
    const y = parseInt(d.date, 10);
    if (y >= 1450 && y < 1790) counts[Math.floor((y - 1450) / 10)] += 1;
  }
  return { start: 1450, step: 10, total: docs.length, before: 0, after: 0, counts };
}

/** Sozinianische Briefwechsel: Datum aller Briefe über die GraphQL-Schnittstelle der
 *  Edition (eine Anfrage; Beilagen und Abbildungen zählen nicht eigens). */
async function sozinianer() {
  const p = new URLSearchParams({ query: '{communications{dateStart}}' });
  const j = await json(`https://sozinianer.mni.thm.de/graphql?${p}`);
  const letters = j.data?.communications || [];
  if (!letters.length) throw new Error('Die Edition lieferte keine Briefe.');
  const first = 1540;
  const end = 1750;
  const counts = new Array((end - first) / 10).fill(0);
  let before = 0;
  let after = 0;
  for (const { dateStart } of letters) {
    const y = parseInt(dateStart, 10);
    if (!Number.isFinite(y)) continue;
    if (y < first) before += 1;
    else if (y >= end) after += 1;
    else counts[Math.floor((y - first) / 10)] += 1;
  }
  return { start: first, step: 10, total: letters.length, before, after, counts };
}

let previous = {};
try { previous = JSON.parse(await readFile(FILE, 'utf8')); } catch { /* erste Erzeugung */ }

const month = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' }).format(new Date());
const jobs = {
  ddb: () => ddb(),
  apd: () => ddb('sector_fct:sec_01'),
  kalliope,
  correspsearch,
  zp,
  ckg,
  rijks,
  friver,
  ego,
  europeana,
  eured,
  sozinianer,
};
const sources = {};
const failed = [];
for (const [id, run] of Object.entries(jobs)) {
  const started = Date.now();
  try {
    sources[id] = await run();
    console.log(`${id}: ${sources[id].total} Einträge (${Math.round((Date.now() - started) / 1000)} s)`);
  } catch (error) {
    failed.push(id);
    const old = previous.sources?.[id];
    if (old) sources[id] = { ...old, stand: old.stand || previous.stand };
    // In der GitHub Action eine Warnung im Lauf, sonst eine gewöhnliche Zeile.
    console.log(`::warning title=Bestand ${id}::${error.message}${old ? ` – die Zahlen vom ${sources[id].stand} bleiben stehen.` : ''}`);
  }
}
if (failed.length === Object.keys(jobs).length) {
  console.error('Keine Quelle hat geantwortet; _data/bestand.json bleibt unverändert.');
  process.exit(1);
}
const out = {
  stand: month,
  hinweis: 'Anzahl der Objekte je Jahrzehnt nach Anfangsjahr (Kalliope, correspSearch und EGO: in jedem Jahrzehnt, das sie betreffen), für die Zeitleiste der Startseite. Bei Europeana zusätzlich ohne die Objekte aus der DDB (without.ddb). Neu erzeugen mit tools/bestand.mjs.',
  sources,
};
await writeFile(FILE, `${JSON.stringify(out)}\n`);
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `unvollstaendig=${failed.join(', ')}\n`);
console.log(`_data/bestand.json geschrieben (Stand ${month})${failed.length ? `; nicht neu gezählt: ${failed.join(', ')}` : ''}.`);
