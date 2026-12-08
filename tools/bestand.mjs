// Erzeugt _data/bestand.json neu: Objekte je Jahrzehnt für die Zeitleiste der Startseite.
// Aufruf im Hauptordner des Repositorys (Node 18 oder neuer):  node tools/bestand.mjs
// Danach die geänderte Datei _data/bestand.json hochladen. Dauer: etwa eine Minute.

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
  hinweis: 'Anzahl der Objekte je Jahrzehnt nach Anfangsjahr, für die Zeitleiste der Startseite. Erzeugt mit einer Abfrage je Quelle; neu erzeugen mit tools/bestand.mjs.',
  sources: {
    ddb: await ddb(),
    apd: await ddb('sector_fct:sec_01'),
    zp: await zp(),
    friver: await friver(),
  },
};
await writeFile(new URL('../_data/bestand.json', import.meta.url), `${JSON.stringify(out)}\n`);
console.log(`_data/bestand.json geschrieben (Stand ${month}).`);
