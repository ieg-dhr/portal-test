// EGO | Europäische Geschichte Online (IEG): Beiträge zur transkulturellen
// Geschichte Europas 1450–1950 mit Medien und Abbildungen.
//
// Abgefragt wird die Suchseite des Portals (Plone, /search?SearchableText=…). Sie
// erlaubt Abfragen aus dem Browser und liefert HTML mit zehn Treffern je Seite,
// die die Seite ausliest; eine Such-API gibt es nicht. Alle Wörter müssen
// vorkommen, * kürzt am Wortende; Phrasen und Operatoren wirken nicht verlässlich.
// Einträge tragen eine Zeitangabe in Jahrzehnten (Index „timeframe“, 1450–2010),
// nach der sich filtern lässt (geprüft Dezember 2026). Für die Zeitleiste stellt
// der Adapter je Abschnitt eine Zählanfrage über dessen Jahrzehnte; ein Eintrag
// zählt in jedem Abschnitt, dessen Jahrzehnte er behandelt. Ändert EGO die
// Oberfläche, muss parseEgo angepasst werden; der Abschnitt meldet das dann.

import { SourceError, esc, fetchText, unique } from '../lib/util.js';
import { entityNames } from '../lib/gnd.js';

const BASE = 'https://www.ieg-ego.eu';
const PAGE = 10; // feste Seitengröße der Suchseite
const FIRST_DECADE = 1450;
const LAST_DECADE = 2010;

/** Suchtext für EGO: Anführungszeichen, Klammern und Operatoren fallen weg. */
export function egoQuery(q, global = {}) {
  if (global.entity) {
    const name = entityNames(global.entity, { order: 'natural', max: 1 })[0];
    if (name) return name;
  }
  return String(q)
    .replace(/["()[\]{}]/g, ' ')
    .replace(/\b(AND|OR|NOT)\b/g, ' ')
    .replace(/(^|\s)[-+*?]+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Zeitraum als Liste der Jahrzehnte, wie sie die Filter der Suchseite verwenden. */
export function egoTimeframe(from, to) {
  if (from == null && to == null) return '';
  const a = Math.max(FIRST_DECADE, Math.floor((from ?? FIRST_DECADE) / 10) * 10);
  const b = Math.min(LAST_DECADE, Math.floor((to ?? LAST_DECADE) / 10) * 10);
  if (a > b) return null; // außerhalb der Zeitangaben von EGO
  const decades = [];
  for (let y = a; y <= b; y += 10) decades.push(y);
  return decades.join(' OR ');
}

export function egoParams({ q, from, to, options = {}, global = {}, start = 0 }) {
  const p = new URLSearchParams({ SearchableText: egoQuery(q, global) });
  if (options.content === 'articles') {
    // So grenzt die Suchseite selbst auf Beiträge ein.
    p.set('portal_type', 'Site');
    p.set('Title', 'freigabe');
  }
  const tf = egoTimeframe(from, to);
  if (tf) p.set('timeframe', tf);
  if (options.sort === 'date') { p.set('sort_on', 'effective'); p.set('sort_order', 'descending'); }
  else if (options.sort === 'title') p.set('sort_on', 'sortable_title');
  if (start) p.set('b_start', String(start));
  return p;
}

const KINDS = { threads: 'Beitrag', mediainfo: 'Medium', illustrationen: 'Abbildung' };
const LANGS = { de: 'deutsch', en: 'englisch' };
const text = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();

/** Trefferliste der Suchseite. doc: ein mit DOMParser gelesenes Dokument. */
export function parseEgo(doc) {
  const body = text(doc.body);
  const count = /(?:Search results|Suchergebnisse)\s*([\d.,]+)/i.exec(body);
  const list = doc.querySelector('dl.searchResults');
  const items = [];
  for (const dt of list ? list.querySelectorAll('dt') : []) {
    const a = dt.querySelector('a[href]');
    const title = text(a);
    if (!a || !title) continue;
    const url = new URL(a.getAttribute('href'), BASE).href;
    const dd = dt.nextElementSibling?.tagName === 'DD' ? dt.nextElementSibling : null;
    const [, lang, section] = /^https?:\/\/[^/]+\/(?:(de|en)\/)?([^/]+)/.exec(url) || [];
    const crumbs = [...(dd?.querySelectorAll('.breadcrumbs li') || [])]
      .map((li) => text(li).replace(/^→\s*/, ''))
      .filter((c) => c && !/^(Home|de|en|Threads|Mediainfo|Illustrationen)$/i.test(c) && c !== title);
    items.push({
      title,
      subtitle: [KINDS[section] || '', LANGS[lang] || ''].filter(Boolean).join(', '),
      people: unique([...(dd?.querySelectorAll('.author') || [])].map((el) => text(el).replace(/^[,;\s]+|[,;\s]+$/g, ''))),
      context: crumbs.slice(-2).join(' › '),
      snippet: text(dd?.querySelector('.croppedDescription')),
      url,
    });
  }
  if (!count && !items.length) {
    if (/keine Ergebnisse|no results|did not match/i.test(body) || list) return { total: 0, items };
    throw new SourceError('Die Antwort von EGO hat ein unbekanntes Format; die Treffer lassen sich nicht auslesen.');
  }
  const total = count ? Number(count[1].replace(/[.,]/g, '')) : items.length;
  return { total, items };
}

async function fetchPage(params, signal) {
  const html = await fetchText(`${BASE}/search?${params}`, { signal, timeout: 30000 });
  return parseEgo(new DOMParser().parseFromString(html, 'text/html'));
}

/** Trefferzahl einer Suche (für die Zeitleiste), je Anfrage einmal geladen. */
const counts = new Map();
function countFor(params) {
  const key = params.toString();
  if (!counts.has(key)) {
    const promise = fetchPage(params).then((r) => r.total).catch((error) => { counts.delete(key); throw error; });
    counts.set(key, promise);
    if (counts.size > 400) counts.delete(counts.keys().next().value);
  }
  return counts.get(key);
}

/** Aufgaben mit höchstens n gleichzeitigen Anfragen abarbeiten. */
async function pool(tasks, n = 6) {
  const results = new Array(tasks.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, tasks.length) }, async () => {
    while (next < tasks.length) { const i = next++; results[i] = await tasks[i](); }
  }));
  return results;
}

/** Jahrzehnte von EGO, die in [a, b] beginnen. */
function decadesIn(a, b) {
  const out = [];
  for (let y = Math.max(FIRST_DECADE, Math.ceil(a / 10) * 10); y <= Math.min(LAST_DECADE, b); y += 10) out.push(y);
  return out;
}

export const egoSource = {
  id: 'ego',
  name: 'EGO | Europäische Geschichte Online',
  short: 'EGO',
  description: 'Beiträge zur transkulturellen Geschichte Europas 1450–1950 mit Medien und Abbildungen (IEG).',
  homepage: `${BASE}/`,
  dateSupport: 'partial',
  dateBasis: 'behandelte Zeit',
  // Ein Beitrag zählt in jedem Jahrzehnt, das er behandelt: Jahrzehnte lassen sich
  // nicht zu größeren Abschnitten zusammenzählen, die Zeitleiste fragt dafür eigens.
  histogramAdditive: false,
  // Feldsuche gibt es nicht; alle Inhalte sind online.
  support: { fields: {}, digital: 'all' },
  options: [
    {
      key: 'content',
      label: 'Inhalt',
      type: 'select',
      default: 'all',
      choices: [['all', 'Beiträge, Medien und Abbildungen'], ['articles', 'nur Beiträge']],
    },
    {
      key: 'sort',
      label: 'Sortierung',
      type: 'select',
      default: 'relevance',
      choices: [['relevance', 'Relevanz'], ['date', 'neueste zuerst'], ['title', 'Titel']],
    },
  ],

  portalUrl: (q) => `${BASE}/search?${new URLSearchParams({ SearchableText: egoQuery(q) })}`,

  /**
   * Zeitleiste: je Abschnitt eine Zählanfrage über die Jahrzehnte, die in ihm
   * beginnen; kürzere Abschnitte zählen das Jahrzehnt, in dem sie liegen.
   */
  async dateHistogram({ q, options = {}, global = {}, bins }) {
    const counts0 = bins.map(() => 0);
    if (!egoQuery(q, global) || !bins.length) return { counts: counts0, before: 0, after: 0, total: 0 };
    const withTf = (decades) => {
      const p = egoParams({ q, options: { content: options.content }, global });
      if (decades.length) p.set('timeframe', decades.join(' OR '));
      return p;
    };
    const perBin = bins.map(([a, b]) => {
      const ds = decadesIn(a, b);
      if (ds.length) return ds;
      const d = Math.floor(a / 10) * 10;
      return d >= FIRST_DECADE && d <= LAST_DECADE ? [d] : [];
    });
    const lo = bins[0][0];
    const hi = bins.at(-1)[1];
    const beforeDs = decadesIn(FIRST_DECADE, lo - 10);
    const afterDs = decadesIn(hi + 1, LAST_DECADE);
    const inView = [...new Set(perBin.flat())];
    const [values, before, after, total, dated, shown] = await Promise.all([
      pool(perBin.map((ds) => () => (ds.length ? countFor(withTf(ds)) : Promise.resolve(0)))),
      beforeDs.length ? countFor(withTf(beforeDs)) : 0,
      afterDs.length ? countFor(withTf(afterDs)) : 0,
      countFor(withTf([])),
      // Ein Eintrag zählt in jedem Abschnitt, den er behandelt; für die Tabelle unter
      // der Zeitleiste deshalb eigens: Einträge mit Zeitangabe und davon in der Ansicht.
      countFor(withTf(decadesIn(FIRST_DECADE, LAST_DECADE))),
      inView.length ? countFor(withTf(inView)) : 0,
    ]);
    return { counts: values, before, after, total, dated, outside: Math.max(0, dated - shown) };
  },

  async search({ q, from, to, options = {}, cursor, pageSize, signal, global = {} }) {
    const query = egoQuery(q, global);
    if (!query || egoTimeframe(from, to) === null) {
      return {
        total: 0,
        items: [],
        cursor: null,
        notice: query ? 'EGO behandelt die Zeit von 1450 bis 2010; der gewählte Zeitraum liegt außerhalb.' : 'EGO braucht einen Suchbegriff.',
      };
    }
    // Die Suchseite liefert immer zehn Treffer; für größere Seiten mehrere zugleich laden.
    const start = cursor?.start ?? 0;
    const pages = Math.max(1, Math.ceil(pageSize / PAGE));
    const results = await Promise.all(Array.from({ length: pages }, (_, i) => fetchPage(
      egoParams({ q, from, to, options, global, start: start + i * PAGE }),
      signal,
    )));
    const total = results[0].total;
    const items = results.flatMap((r) => r.items).slice(0, pageSize);
    const next = start + items.length;

    const notice = [];
    if (start === 0) {
      if (global.entity) notice.push(`Gesucht wird nach „${query}“; GND-Nummern kennt EGO nicht.`);
      else if (/["()]|\b(AND|OR|NOT)\b/.test(q)) notice.push('Anführungszeichen, Klammern und AND, OR, NOT wirken in EGO nicht verlässlich; gesucht wird nach allen Wörtern.');
      if (from != null || to != null) notice.push('EGO filtert nach den Jahrzehnten, die ein Eintrag behandelt; Einträge ohne Zeitangabe fallen dabei heraus.');
    }
    const first = egoParams({ q, from, to, options, global });
    return {
      total,
      items: items.map(({ snippet, ...rest }) => ({ ...rest, snippetHtml: snippet ? esc(snippet) : '' })),
      cursor: next < total && items.length ? { start: next } : null,
      apiUrl: `${BASE}/search?${first}`,
      apiUrlLabel: 'Suchseite',
      notice,
    };
  },
};
