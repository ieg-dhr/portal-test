// Europäische Religionsfrieden Digital (EuReD): kritische Edition der europäischen
// Religionsfriedensregelungen 1485–1802 mit Einleitungen (Akademie der Wissenschaften
// und der Literatur Mainz, ULB Darmstadt).
//
// Abgefragt wird die REST-Schnittstelle von wdbplus auf dem eXist-Server der ULB
// Darmstadt (search/collection/pa000008.xml?q=…). Sie erlaubt Abfragen aus dem
// Browser, liefert 25 Treffer je Seite mit Gesamtzahl und versteht die Lucene-
// Syntax: mehrere Wörter mit UND, Phrasen, AND/OR/NOT, * am Wortende (geprüft
// Dezember 2026). Zeitraum, Facetten und Sortierung bietet sie nicht; weil die
// Edition klein ist (rund 130 Dateien), lädt der Adapter alle Treffer einer Suche
// und filtert, zählt und sortiert selbst.

import { SourceError, fetchText, fetchJSON } from '../lib/util.js';
import { entityNames } from '../lib/gnd.js';

const API = 'https://exist.ulb.tu-darmstadt.de/1/r/edoc';
const COLLECTION = 'pa000008';
const VIEWER = 'https://tueditions.ulb.tu-darmstadt.de';
const PAGE = 25; // feste Seitengröße der Schnittstelle
const MAX_HITS = 400; // Obergrenze, falls die Edition stark wächst

/**
 * Suchtext für Lucene. Zeichen, an denen die Schnittstelle scheitert, fallen weg:
 * Klammern und andere Sonderzeichen, * oder ? am Wortanfang, unpaarige
 * Anführungszeichen und Operatoren am Anfang oder Ende. Mit GND-Datensatz:
 * die Namensformen als Phrasen, mit OR verbunden.
 */
export function euredQuery(q, global = {}) {
  if (global.entity) {
    const names = entityNames(global.entity, { order: 'natural', max: 3 }).map((n) => n.replace(/["\\]/g, ''));
    if (names.length) return names.map((n) => (/\s/.test(n) ? `"${n}"` : n)).join(' OR ');
  }
  let s = String(q).replace(/[{}[\]()^~:\\/!]/g, ' ');
  s = s.replace(/(^|\s)[*?]+/g, '$1');
  if ((s.match(/"/g) || []).length % 2) s = s.replace(/"/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  s = s.replace(/^((AND|OR|NOT|[-+])\s+)+/, '').replace(/(\s+(AND|OR|NOT|[-+]))+$/, '').trim();
  return /[\p{L}\p{N}]/u.test(s) ? s : '';
}

const childText = (el, name, attr) => [...(el?.children || [])]
  .filter((c) => c.localName === name && (!attr || c.getAttribute(attr[0]) === attr[1]))
  .map((c) => c.textContent.replace(/\s+/g, ' ').trim());

const yearOf = (iso) => {
  const m = /^(-?\d{3,4})/.exec(iso || '');
  return m ? Number(m[1]) : null;
};

/** Modul aus der Kennung: pa000008-0108 → 1, pa000008-1203 → 12. */
const SERIES = /^Europäische Religionsfrieden Digital$/i;

const moduleNo = (id) => Number(/-(\d\d)\d\d$/.exec(id)?.[1]) || null;

/** Ein Treffer der Schnittstelle (<file> mit <titleStmt>) als Datensatz. */
export function parseFile(file) {
  const id = file.getAttribute('id');
  const ts = [...file.children].find((c) => c.localName === 'titleStmt');
  // Haupttitel (level="a"); in einzelnen Dateien sind Reihen- und Haupttitel vertauscht.
  const titles = [...(ts?.children || [])].filter((c) => c.localName === 'title')
    .map((c) => ({ level: c.getAttribute('level'), text: c.textContent.replace(/\s+/g, ' ').trim() }))
    .filter((t) => t.text && !SERIES.test(t.text));
  const full = (titles.find((t) => t.level === 'a') || titles[0])?.text || id;
  // „Name (Datum) - Einleitung“ bzw. „Name (Datum) - VD16 … (Deutscher Text)“
  const m = /^(.*\))\s*-\s*(.+)$/.exec(full);
  const head = (m ? m[1] : full).trim();
  let rest = (m ? m[2] : '').trim();
  const introduction = /^Einleitung\b/i.test(rest);
  // Sprache („Deutscher Text“, auch in Klammern) und Fassung („diplomatisch“)
  let lang = '';
  const lm = /\(?\s*(\p{L}+?)er Text\s*\)?/u.exec(rest);
  if (lm) {
    lang = lm[1].toLowerCase();
    rest = `${rest.slice(0, lm.index)} ${rest.slice(lm.index + lm[0].length)}`.replace(/\s+/g, ' ').trim();
  }
  // Kurze Angaben wie „diplomatisch“ sind die Fassung, alles andere (VD16, Archivsignatur) die Vorlage.
  const isRef = /\d/.test(rest) || rest.split(/\s+/).length > 3;
  // Jahre aus den <date>-Angaben, sonst aus dem Titel („(1485)“, „(1781-1783)“)
  let years = [...ts.getElementsByTagNameNS('*', 'date')].flatMap((d) => [
    yearOf(d.getAttribute('when')), yearOf(d.getAttribute('from')), yearOf(d.getAttribute('to')),
  ]).filter((y) => y != null);
  if (!years.length) years = [...head.matchAll(/\b(1[3-9]\d\d)\b/g)].map((x) => Number(x[1]));
  const year = years.length ? Math.min(...years) : null;
  const yearTo = years.length ? Math.max(...years) : null;
  return {
    id,
    head,
    kind: introduction ? 'Einleitung' : 'Edierter Text',
    lang,
    variant: introduction || isRef ? '' : rest.replace(/\.$/, ''),
    ref: !introduction && isRef ? rest.replace(/\.$/, '') : '',
    authors: introduction ? childText(ts, 'author') : [],
    year,
    yearTo,
    module: moduleNo(id),
  };
}

/** Modulnamen aus der Collection, einmal je Sitzung. */
let modulesPromise = null;
function loadModules() {
  modulesPromise ||= fetchJSON(`${API}/collection/${COLLECTION}.json`, { timeout: 15000 })
    .then((j) => new Map((j.collection || []).map((c) => {
      const label = String(c.label || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
      const no = Number(/Modul\s+(\d+)/.exec(label)?.[1]);
      return [no, label.replace(/^Modul\s+\d+:\s*/, '')];
    }).filter(([no]) => no)))
    .catch(() => { modulesPromise = null; return new Map(); });
  return modulesPromise;
}

const searchUrl = (query, start = 1) => {
  const p = new URLSearchParams({ q: query });
  if (start > 1) p.set('start', String(start));
  return `${API}/search/collection/${COLLECTION}.xml?${p}`;
};

async function fetchPage(query, start, signal) {
  let xml;
  try {
    xml = await fetchText(searchUrl(query, start), { signal, timeout: 30000 });
  } catch (error) {
    if (signal?.aborted || !(error instanceof SourceError)) throw error;
    // Bei Fehlern sendet der Server keine CORS-Header; der Browser meldet dann nur „nicht erreichbar“.
    throw new SourceError('EuReD hat die Anfrage nicht beantwortet. Bei Sonderzeichen oder ungewöhnlicher Suchsyntax hilft oft ein einfacher Suchbegriff.', { detail: error.detail || error.message });
  }
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const root = doc.documentElement;
  if (root?.localName !== 'results') throw new SourceError('Die Antwort von EuReD hat ein unbekanntes Format.', { detail: xml.slice(0, 300) });
  return {
    count: Number(root.getAttribute('count')) || 0,
    records: [...root.children].filter((c) => c.localName === 'file').map(parseFile),
  };
}

/** Alle Treffer einer Suche, in Relevanzreihenfolge; je Suchtext einmal geladen. */
const loads = new Map();
function loadAll(query) {
  if (!loads.has(query)) {
    const promise = (async () => {
      const first = await fetchPage(query, 1);
      const total = Math.min(first.count, MAX_HITS);
      const starts = [];
      for (let s = PAGE + 1; s <= total; s += PAGE) starts.push(s);
      const rest = await Promise.all(starts.map((s) => fetchPage(query, s)));
      const records = [first, ...rest].flatMap((p) => p.records).map((r, i) => ({ ...r, rank: i }));
      return { records, count: first.count };
    })().catch((error) => { loads.delete(query); throw error; });
    loads.set(query, promise);
    if (loads.size > 30) loads.delete(loads.keys().next().value);
  }
  return loads.get(query);
}

/** Wartet auf die gemeinsame Ladung, lässt sich aber pro Suche abbrechen. */
function withSignal(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(signal.reason ?? new DOMException('Abgebrochen', 'AbortError'));
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason ?? new DOMException('Abgebrochen', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}

const FACETS = [
  ['kind', 'Art', (r) => [r.kind]],
  ['module', 'Modul', (r) => (r.module ? [String(r.module)] : [])],
];

const facetValues = (rec, field) => FACETS.find(([f]) => f === field)?.[2](rec) || [];
const matchesFilters = (rec, filters) => filters.every((f) => facetValues(rec, f.field).includes(f.value));

function inRange(rec, from, to) {
  if (from == null && to == null) return true;
  if (rec.year == null) return false;
  return (from == null || rec.yearTo >= from) && (to == null || rec.year <= to);
}

function facetsFor(records, modules) {
  return FACETS.map(([field, label, values]) => {
    const counts = new Map();
    for (const r of records) for (const v of values(r)) counts.set(v, (counts.get(v) || 0) + 1);
    const sorted = [...counts].sort((a, b) => (field === 'module' ? Number(a[0]) - Number(b[0]) : b[1] - a[1]));
    return {
      field,
      label,
      values: sorted.map(([value, count]) => ({
        value,
        label: field === 'module' ? `${value}: ${modules.get(Number(value)) || `Modul ${value}`}` : value,
        count,
      })),
    };
  }).filter((f) => f.values.length);
}

function toItem(rec, modules) {
  const dateLabel = rec.year == null ? '' : rec.yearTo && rec.yearTo !== rec.year ? `${rec.year}–${rec.yearTo}` : String(rec.year);
  return {
    title: rec.head,
    date: dateLabel,
    subtitle: [rec.kind, rec.lang, rec.variant].filter(Boolean).join(', '),
    people: rec.authors.length ? [rec.authors.join('; ')] : [],
    ref: rec.ref,
    context: rec.module ? `Modul ${rec.module}: ${modules.get(rec.module) || ''}`.replace(/:\s*$/, '') : '',
    url: `${VIEWER}/v/${rec.id}`,
  };
}

export const euredSource = {
  id: 'eured',
  name: 'Europäische Religionsfrieden Digital',
  short: 'Religionsfrieden',
  description: 'Kritische Edition europäischer Religionsfriedensregelungen von 1485 bis 1802 mit Einleitungen (Akademie Mainz, ULB Darmstadt).',
  homepage: 'https://eured.de/',
  dateSupport: 'full',
  dateBasis: 'Regelungsdatum',
  // Gesucht wird im Volltext; Felder gibt es nicht. Alle Texte sind digital ediert.
  support: { fields: {}, digital: 'all' },
  options: [
    {
      key: 'sort',
      label: 'Sortierung',
      type: 'select',
      default: 'relevance',
      choices: [['relevance', 'Relevanz'], ['date_asc', 'Datum, älteste zuerst'], ['date_desc', 'Datum, neueste zuerst']],
    },
  ],

  // Die Volltextsuche der Edition lässt sich nicht mit einem Suchbegriff aufrufen.
  portalUrl: () => `${VIEWER}/s/${COLLECTION}`,

  async dateHistogram({ q, filters = [], global = {}, bins }) {
    const query = euredQuery(q, global);
    const counts = bins.map(() => 0);
    if (!query) return { counts, before: 0, after: 0, total: 0 };
    const { records } = await loadAll(query);
    let before = 0;
    let after = 0;
    let total = 0;
    for (const rec of records) {
      if (!matchesFilters(rec, filters)) continue;
      total += 1;
      if (rec.year == null) continue;
      if (rec.year < bins[0][0]) { before += 1; continue; }
      if (rec.year > bins.at(-1)[1]) { after += 1; continue; }
      const i = bins.findIndex(([a, b]) => rec.year >= a && rec.year <= b);
      if (i !== -1) counts[i] += 1;
    }
    return { counts, before, after, total };
  },

  async search({ q, from, to, options = {}, filters = [], cursor, pageSize, signal, global = {} }) {
    const query = euredQuery(q, global);
    if (!query) {
      return { total: 0, items: [], cursor: null, notice: 'EuReD braucht einen Suchbegriff; * allein oder nur Sonderzeichen versteht die Suche nicht.' };
    }
    const [{ records, count }, modules] = await Promise.all([withSignal(loadAll(query), signal), loadModules()]);
    const hits = records.filter((r) => matchesFilters(r, filters) && inRange(r, from, to));
    const byDate = (a, b) => (a.year ?? 9999) - (b.year ?? 9999) || a.rank - b.rank;
    if (options.sort === 'date_asc') hits.sort(byDate);
    else if (options.sort === 'date_desc') hits.sort((a, b) => byDate(b, a));
    else hits.sort((a, b) => a.rank - b.rank);

    const offset = cursor?.offset ?? 0;
    const notice = [];
    if (offset === 0) {
      if (global.entity) notice.push(`Gesucht wird im Volltext nach ${query}.`);
      else if (query !== String(q).replace(/\s+/g, ' ').trim()) notice.push(`Gesucht wurde nach „${query}“; Klammern, Sonderzeichen und * am Wortanfang versteht die Suche nicht.`);
      if (count > MAX_HITS) notice.push(`Berücksichtigt sind die ersten ${MAX_HITS} von ${count} Treffern.`);
    }
    return {
      total: hits.length,
      items: hits.slice(offset, offset + pageSize).map((r) => toItem(r, modules)),
      cursor: offset + pageSize < hits.length ? { offset: offset + pageSize } : null,
      facets: offset === 0 ? facetsFor(hits, modules) : undefined,
      apiUrl: searchUrl(query),
      notice,
    };
  },
};
