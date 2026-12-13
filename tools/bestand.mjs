// Erzeugt _data/bestand.json neu: Objekte je Jahrzehnt für die Zeitleiste der Startseite.
// Aufruf im Hauptordner des Repositorys (Node 22 oder neuer):  node tools/bestand.mjs
// Danach die geänderte Datei _data/bestand.json hochladen. Vierteljährlich erledigt das
// die GitHub Action .github/workflows/bestand-aktualisieren.yml. Dauer: etwa fünf Minuten,
// fast alles davon für Kalliope (eine Anfrage je Jahrzehnt, jede einige Sekunden).

import { writeFile } from 'node:fs/promises';
import { ddbDayFromDate } from '../assets/js/sources/ddb-api.js';

const API = 'https://api.deutsche-digitale-bibliothek.de/2/search/index';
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
 *  Laufzeit zählen in jedem Jahrzehnt, das sie berühren. */
async function kalliope() {
  const count = async (query) => {
    const p = new URLSearchParams({ version: '1.2', operation: 'searchRetrieve', query, maximumRecords: '0', recordSchema: 'mods37' });
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const text = await (await fetch(`https://kalliope-verbund.info/sru?${p}`, { signal: AbortSignal.timeout(60000) })).text();
        const m = /numberOfRecords>(\d+)/.exec(text);
        if (m) return Number(m[1]);
      } catch { /* erneut versuchen */ }
      await new Promise((r) => setTimeout(r, 2000));
    }
    throw new Error(`Kalliope antwortet nicht: ${query}`);
  };
  const jobs = [];
  for (let y = 1000; y < END; y += 10) jobs.push(`ead.unitdate>=${y} AND ead.unitdate<=${y + 9}`);
  const counts = new Array(jobs.length);
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < jobs.length) { const i = next++; counts[i] = await count(jobs[i]); }
  }));
  const [before, after, total] = await Promise.all([
    count('ead.unitdate<=999'), count(`ead.unitdate>=${END}`), count('ead.unitdate>=1'),
  ]);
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
      await new Promise((res) => setTimeout(res, 2000));
    }
    throw new Error(`EGO antwortet nicht: ${JSON.stringify(params)}`);
  };
  const decades = [];
  for (let y = 1450; y <= 2010; y += 10) decades.push(y);
  const counts = new Array(decades.length);
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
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

const month = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' }).format(new Date());
const out = {
  stand: month,
  hinweis: 'Anzahl der Objekte je Jahrzehnt nach Anfangsjahr (Kalliope und EGO: in jedem Jahrzehnt, das sie betreffen), für die Zeitleiste der Startseite. Neu erzeugen mit tools/bestand.mjs.',
  sources: {
    ddb: await ddb(),
    apd: await ddb('sector_fct:sec_01'),
    kalliope: await kalliope(),
    zp: await zp(),
    ckg: await ckg(),
    rijks: await rijks(),
    friver: await friver(),
    ego: await ego(),
    eured: await eured(),
  },
};
await writeFile(new URL('../_data/bestand.json', import.meta.url), `${JSON.stringify(out)}\n`);
console.log(`_data/bestand.json geschrieben (Stand ${month}).`);
