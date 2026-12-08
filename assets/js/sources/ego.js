// EGO | Europäische Geschichte Online (IEG Mainz): Beiträge zur Geschichte
// Europas 1450–1950 und die Medien (Bilder, Karten, Quellen) dazu.
//
// EGO läuft auf Plone und hat keine offene Such-API. Die Suchseite
// (www.ieg-ego.eu/search) erlaubt aber Abfragen aus dem Browser (CORS: *).
// Die Seite liest deshalb deren Trefferliste aus: zehn Treffer je Seite,
// Gesamtzahl in .search-result-count, Treffer als dt/dd in dl.searchResults.

import { SourceError, esc, fetchText, unique } from '../lib/util.js';
import { entitySurnames, plainName } from '../lib/gnd.js';

const BASE = 'https://www.ieg-ego.eu';
const PAGE = 10; // feste Seitengröße der EGO-Suche
// Ablageorte in Plone (für den Parameter path), ermittelt im Dezember 2026.
const ROOT = '/EGO';

/** Suchparameter für EGO. */
export function egoParams({ q, global = {}, options = {}, start = 0 }) {
  const p = new URLSearchParams();
  let text = q;
  if (global.entity) {
    // Volltextsuche ohne Phrasen: Bei Personen trägt der Familienname am weitesten.
    const e = global.entity;
    text = e.kind === 'person' ? (entitySurnames(e)[0] || plainName(e.name)) : plainName(e.name);
  }
  // Phrasen kennt die EGO-Suche nicht: Mit Anführungszeichen findet sie nichts.
  text = String(text).replace(/"/g, ' ').replace(/\s+/g, ' ').trim();
  p.set('SearchableText', text);
  if (global.field === 'title') p.set('Title', text);
  const langs = options.lang === 'de' || options.lang === 'en' ? [options.lang] : ['de', 'en'];
  if (options.area === 'threads') {
    for (const l of langs) p.append('path:list', `${ROOT}/${l}/threads`);
  } else if (langs.length === 1) {
    p.append('path:list', `${ROOT}/${langs[0]}`);
  }
  if (options.sort === 'date') p.set('sort_on', 'Date');
  if (start) p.set('b_start:int', String(start));
  return p;
}

const text = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();

/** Brotkrümel als Liste [{ title, href }], ohne „Home“ und Sprachebene. */
function crumbs(ul) {
  return [...(ul?.querySelectorAll('a') || [])]
    .map((a) => ({ title: text(a), href: a.getAttribute('href') || '' }))
    .filter((c) => c.title && !/^(home|startseite|de|en)$/i.test(c.title));
}

function kindOf(path) {
  if (/\/threads\//.test(path)) return 'Beitrag';
  if (/\/mediainfo\//.test(path)) return 'Medium';
  return '';
}

/**
 * Trefferliste aus dem HTML der EGO-Suchseite.
 * doc: ein mit DOMParser gelesenes Dokument.
 */
export function parseEgo(doc) {
  const countEl = doc.querySelector('.search-result-count');
  const dl = doc.querySelector('dl.searchResults');
  if (!countEl && !dl) {
    throw new SourceError('Die Suchseite von EGO hat ein unbekanntes Format; die Treffer lassen sich nicht auslesen.');
  }
  const total = Number.parseInt(text(countEl).replace(/\D/g, ''), 10) || 0;
  const items = [];
  for (const dt of dl ? dl.querySelectorAll(':scope > dt') : []) {
    const a = dt.querySelector('a');
    if (!a) continue;
    const dd = dt.nextElementSibling?.tagName === 'DD' ? dt.nextElementSibling : null;
    const href = new URL(a.getAttribute('href') || '', BASE).href;
    const path = new URL(href).pathname;
    const lang = /^\/(de|en)\//.exec(path)?.[1];
    const kind = kindOf(path);
    const own = crumbs(dd?.querySelector(':scope ul.breadcrumbs'));
    // Beiträge: Thema und Unterthema aus dem Pfad (ohne den Beitrag selbst).
    const trail = own.filter((c) => !/^(threads|media info|mediainfo)$/i.test(c.title)).slice(0, -1).map((c) => c.title);
    // Medien: in welchem Beitrag sie stehen.
    const usedIn = unique([...(dd?.querySelectorAll('.references ul.breadcrumbs') || [])]
      .map((ul) => crumbs(ul).at(-1)?.title));
    const author = text(dd?.querySelector('.documentAuthor .author'));
    items.push({
      title: text(a) || '(ohne Titel)',
      subtitle: [kind, lang === 'de' ? 'deutsch' : lang === 'en' ? 'englisch' : ''].filter(Boolean).join(', '),
      people: author ? [author] : [],
      context: kind === 'Medium'
        ? (usedIn.length ? `Im Beitrag: ${usedIn.slice(0, 2).join('; ')}${usedIn.length > 2 ? ' …' : ''}` : '')
        : trail.join(' › '),
      snippet: text(dd?.querySelector('.croppedDescription')),
      url: href,
    });
  }
  return { total, items };
}

export const egoSource = {
  id: 'ego',
  name: 'Europäische Geschichte Online',
  short: 'EGO',
  description: 'Beiträge des IEG zur Geschichte Europas 1450–1950 mit Bildern, Karten und Quellen, deutsch und englisch.',
  homepage: 'https://www.ieg-ego.eu/',
  dateSupport: 'none',
  options: [
    { key: 'area', label: 'Inhalt', type: 'select', default: 'all', choices: [['all', 'Beiträge und Medien'], ['threads', 'nur Beiträge']] },
    { key: 'lang', label: 'Sprache', type: 'select', default: 'all', choices: [['all', 'deutsch und englisch'], ['de', 'deutsch'], ['en', 'englisch']] },
    { key: 'sort', label: 'Sortierung', type: 'select', default: 'relevance', choices: [['relevance', 'Relevanz'], ['date', 'neueste zuerst']] },
  ],
  support: {
    fields: { title: true },
    digital: 'all',
  },

  portalUrl: (q) => `${BASE}/search?${new URLSearchParams({ SearchableText: q })}`,

  async search({ q, options = {}, cursor, signal, global = {} }) {
    const start = cursor?.start ?? 0;
    const params = egoParams({ q, global, options, start });
    const url = `${BASE}/search?${params}`;
    const doc = new DOMParser().parseFromString(await fetchText(url, { signal }), 'text/html');
    const { total, items } = parseEgo(doc);
    const next = start + PAGE;
    const notice = [];
    if (global.entity && start === 0) {
      notice.push(`Gesucht wird im Volltext nach „${params.get('SearchableText')}“; GND-Nummern kennt EGO nicht.`);
    } else if (q.includes('"') && start === 0) {
      notice.push('Wortgruppen in Anführungszeichen kennt EGO nicht; gesucht wird nach allen Wörtern.');
    }
    return {
      total,
      items: items.map(({ snippet, ...rest }) => ({ ...rest, snippetHtml: snippet ? esc(snippet) : '' })),
      cursor: next < total && items.length ? { start: next } : null,
      apiUrl: url,
      apiUrlLabel: 'Suchseite',
      notice,
    };
  },
};
