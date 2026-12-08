// Europäische Friedensverträge der Vormoderne in Daten (FriVer+), IEG Mainz
// https://friedensvertraege.ieg-mainz.de/
//
// Rund 1.800 Verträge von 1450 bis 1789. Das Portal hat keine Such-API: Es lädt
// alle Verträge als eine JSON-Datei (data.json, rund 4 MB) und filtert im
// Browser. Dieser Adapter macht es genauso. Weil friedensvertraege.ieg-mainz.de
// keine CORS-Header sendet, kommt die Datei über den Proxy aus dem Ordner
// proxy/ (Route /friver/data.json). Ohne Proxy zeigt der Abschnitt Links ins Portal.
//
// Die Datei wird einmal je Sitzung geladen; alle weiteren Suchen, Facetten und
// die Zeitleiste rechnen mit der Kopie im Speicher.

import { asArray, esc, SourceError, fetchJSON } from '../lib/util.js';

const BASE = 'https://friedensvertraege.ieg-mainz.de';

const STYLE_LABELS = { facsimile: 'Digitalisat', transliteration: 'Transkription', edition: 'Edition' };
const FACETS = [
  ['signatory', 'Vertragspartner', (d) => d.signatories],
  ['place', 'Ort', (d) => d.places],
  ['language', 'Sprache', (d) => d.languages],
  ['style', 'Im Portal', (d) => d.styles],
];

/* ---------- Text aufbereiten ---------- */

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function decodeEntities(text) {
  return String(text ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return NAMED[code.toLowerCase()] ?? m;
  });
}

/** HTML aus den Datenfeldern in schlichten Text umwandeln. */
function plain(html) {
  return decodeEntities(String(html ?? '')
    .replace(/<(br|\/p|\/li|\/div)\b[^>]*>/gi, ' ')
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]*>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

/** Für den Vergleich: Kleinbuchstaben, ohne diakritische Zeichen, ß → ss. */
const fold = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');

/** 1666-04-18 → 18.04.1666, 1561-08 → 08.1561, 1561 → 1561 */
function formatDate(value) {
  const m = /^(\d{4})(?:-(\d\d))?(?:-(\d\d))?/.exec(value || '');
  if (!m) return value || '';
  if (!m[2] || m[2] === '00') return m[1];
  if (!m[3] || m[3] === '00') return `${m[2]}.${m[1]}`;
  return `${m[3]}.${m[2]}.${m[1]}`;
}

/** Ein Datensatz aus data.json in die Form, mit der Suche und Anzeige arbeiten. */
function prepare(d) {
  const aspects = asArray(d.aspects);
  const aspectText = (type) => aspects.filter((a) => a?.type === type)
    .flatMap((a) => asArray(a.data))
    .map((x) => plain(typeof x === 'string' ? x : x?.label))
    .filter(Boolean)
    .join(' ');
  const rec = {
    id: d.id,
    title: plain(d.title) || `Vertrag ${d.id}`,
    date: d.date || '',
    year: parseInt(d.date, 10) || null,
    signatories: asArray(d.signatories).map((s) => s?.name).filter(Boolean),
    places: asArray(d.places).map((s) => s?.name).filter(Boolean),
    languages: asArray(d.languages).filter((l) => l && l !== 'null'),
    styles: asArray(d.styles).map((s) => s?.id || s?.type).filter((s) => STYLE_LABELS[s]),
    abstract: aspectText('abstract'),
    source: plain(d.source),
    prints: aspectText('prints'),
    archives: aspectText('archives'),
    biblio: aspectText('biblio'),
  };
  rec.foldTitle = fold(rec.title);
  rec.foldParties = fold([...rec.signatories, ...rec.places].join(' | '));
  rec.foldMore = fold([rec.abstract, rec.source, rec.prints, rec.archives, rec.biblio].join(' | '));
  return rec;
}

/* ---------- Daten laden (einmal je Sitzung) ---------- */

const loads = new Map();

function dataUrl(config) {
  const proxy = String(config?.proxy || '').replace(/\/+$/, '');
  if (proxy) return `${proxy}/friver/data.json`;
  return String(config?.data_url || '');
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

function loadRecords(url, signal) {
  if (!loads.has(url)) {
    const promise = fetchJSON(url, { timeout: 90000 })
      .then((json) => {
        const list = Array.isArray(json) ? json : Object.values(json || {});
        if (!list.length) throw new SourceError('Die Datendatei der Friedensverträge enthielt keine Verträge.');
        return list.map(prepare).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id));
      })
      .catch((error) => {
        loads.delete(url); // beim nächsten Versuch neu laden
        throw error;
      });
    loads.set(url, promise);
  }
  return withSignal(loads.get(url), signal);
}

/* ---------- Suchanfrage ---------- */

/**
 * Wörter müssen alle vorkommen (UND). "Wortgruppe" sucht zusammenhängend,
 * -Wort oder NOT Wort schließt aus, * am Wortende wird ignoriert (gesucht wird
 * ohnehin nach Wortteilen). * allein zeigt alle Verträge.
 */
function parseQuery(q) {
  const include = [];
  const exclude = [];
  let negateNext = false;
  for (const m of String(q || '').matchAll(/(-?)"([^"]+)"|(\S+)/g)) {
    let neg = negateNext || m[1] === '-';
    negateNext = false;
    let term = m[2] ?? m[3];
    if (m[3]) {
      if (/^(AND|UND|&&)$/.test(term)) continue;
      if (/^(NOT|NICHT)$/.test(term)) { negateNext = true; continue; }
      if (term.startsWith('-') && term.length > 1) { neg = true; term = term.slice(1); }
      term = term.replace(/^\++|[*?]+$/g, '');
    }
    const folded = fold(term).trim();
    if (!folded) continue;
    // Umschreibungen ä→ae usw. ebenfalls erkennen: „Muenster“ findet „Münster“.
    const variants = [...new Set([folded, folded.replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u')])];
    (neg ? exclude : include).push({ text: term, variants });
  }
  return { include, exclude };
}

const has = (hay, term) => term.variants.some((v) => hay.includes(v));

function scoreRecord(rec, query, scope) {
  const more = scope === 'all';
  for (const t of query.exclude) {
    if (has(rec.foldTitle, t) || has(rec.foldParties, t) || (more && has(rec.foldMore, t))) return 0;
  }
  let score = 1;
  for (const t of query.include) {
    if (has(rec.foldTitle, t)) score += 4;
    else if (has(rec.foldParties, t)) score += 2;
    else if (more && has(rec.foldMore, t)) score += 1;
    else return 0;
  }
  return score;
}

function facetValue(rec, field) {
  const f = FACETS.find(([key]) => key === field);
  return f ? f[2](rec) : [];
}

function matchesFilters(rec, filters) {
  return filters.every((f) => facetValue(rec, f.field).includes(f.value));
}

function inRange(rec, from, to) {
  if (from == null && to == null) return true;
  if (rec.year == null) return false;
  return (from == null || rec.year >= from) && (to == null || rec.year <= to);
}

/** Alle Verträge, die zu Suchbegriff, Bereich und Facettenfiltern passen (ohne Zeitraum). */
function select(records, { q, options = {}, filters = [] }) {
  const query = parseQuery(q);
  const scope = options.scope === 'all' ? 'all' : 'core';
  const out = [];
  for (const rec of records) {
    if (!matchesFilters(rec, filters)) continue;
    const score = query.include.length || query.exclude.length ? scoreRecord(rec, query, scope) : 1;
    if (score) out.push({ rec, score });
  }
  return { hits: out, query };
}

/* ---------- Anzeige ---------- */

/** Fundstellen markieren, ohne Groß-/Kleinschreibung und Akzente zu beachten. */
function markTerms(text, terms) {
  const source = String(text ?? '');
  if (!terms.length) return esc(source);
  let folded = '';
  const map = [];
  for (let i = 0; i < source.length; i += 1) {
    const f = fold(source[i]);
    for (let k = 0; k < f.length; k += 1) { folded += f[k]; map.push(i); }
  }
  const ranges = [];
  for (const t of terms) {
    for (const v of t.variants) {
      if (!v) continue;
      let at = folded.indexOf(v);
      while (at !== -1) {
        ranges.push([map[at], map[at + v.length - 1] + 1]);
        at = folded.indexOf(v, at + v.length);
      }
    }
  }
  if (!ranges.length) return esc(source);
  ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  let html = '';
  let pos = 0;
  for (const [a, b] of ranges) {
    if (a < pos) continue;
    html += `${esc(source.slice(pos, a))}<mark>${esc(source.slice(a, b))}</mark>`;
    pos = b;
  }
  return html + esc(source.slice(pos));
}

/** Ausschnitt um die erste Fundstelle in einem längeren Text. */
function excerpt(text, terms, size = 260) {
  if (!text) return '';
  const folded = fold(text);
  let at = -1;
  for (const t of terms) {
    for (const v of t.variants) {
      const i = folded.indexOf(v);
      if (i !== -1 && (at === -1 || i < at)) at = i;
    }
  }
  if (text.length <= size) return markTerms(text, terms);
  let start = at > 80 ? at - 80 : 0;
  if (start) start = text.indexOf(' ', start) + 1 || start;
  let end = Math.min(text.length, start + size);
  if (end < text.length) end = text.lastIndexOf(' ', end) > start ? text.lastIndexOf(' ', end) : end;
  return `${start ? '… ' : ''}${markTerms(text.slice(start, end), terms)}${end < text.length ? ' …' : ''}`;
}

/** Textausschnitt und Herkunft (Regest, Überlieferung, Drucke …). */
function snippetFor(rec, query, scope) {
  const terms = query.include;
  if (scope === 'all' && terms.length) {
    const fields = ['abstract', 'source', 'prints', 'archives', 'biblio'];
    const field = fields.find((f) => rec[f] && terms.some((t) => has(fold(rec[f]), t)));
    if (field) return { html: excerpt(rec[field], terms), field };
  }
  return { html: rec.abstract ? excerpt(rec.abstract, terms) : '', field: 'abstract' };
}

function shorten(text, max = 220) {
  if (!text || text.length <= max) return text || '';
  return `${text.slice(0, max).replace(/\s\S*$/, '')} …`;
}

function toItem(rec, query, scope) {
  const snippet = snippetFor(rec, query, scope);
  return {
    title: rec.title,
    date: formatDate(rec.date),
    subtitle: rec.languages.join(', '),
    people: rec.signatories.length ? [rec.signatories.join(', ')] : [],
    place: rec.places.length ? `Vertragsort: ${rec.places.join(', ')}` : '',
    ref: rec.styles.length ? `Im Portal: ${rec.styles.map((s) => STYLE_LABELS[s]).join(', ')}` : '',
    // Die Überlieferung steht als Kontext da, außer der Ausschnitt stammt schon aus ihr.
    context: snippet.field === 'source' ? '' : shorten(rec.source),
    snippetHtml: snippet.html,
    url: `${BASE}/treaties/${rec.id}`,
  };
}

function facetsFor(hits) {
  return FACETS.map(([field, label, values]) => {
    const counts = new Map();
    for (const { rec } of hits) for (const v of new Set(values(rec))) counts.set(v, (counts.get(v) || 0) + 1);
    const top = [...counts].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), 'de')).slice(0, 8);
    return {
      field,
      label,
      values: top.map(([value, count]) => ({ value, label: field === 'style' ? STYLE_LABELS[value] : value, count })),
    };
  }).filter((f) => f.values.length);
}

const portalUrl = (q) => `${BASE}/start?${new URLSearchParams({ flavor: 'search', terms: q === '*' ? '' : q })}`;

export const friverSource = {
  id: 'friver',
  name: 'Europäische Friedensverträge',
  short: 'Friedensverträge',
  description: 'Rund 1.800 europäische Friedensverträge von 1450 bis 1789 mit Vertragspartnern, Orten, Digitalisaten und Transkriptionen (IEG).',
  homepage: BASE,
  dateSupport: 'full',
  options: [
    {
      key: 'scope',
      label: 'Suchen in',
      type: 'select',
      default: 'core',
      choices: [['core', 'Titel, Vertragspartnern und Orten'], ['all', 'auch Regest, Überlieferung und Drucken']],
    },
    {
      key: 'sort',
      label: 'Sortierung',
      type: 'select',
      default: 'relevance',
      choices: [['relevance', 'Relevanz'], ['date_asc', 'Datum, älteste zuerst'], ['date_desc', 'Datum, neueste zuerst']],
    },
  ],

  portalUrl,

  canHistogram() {
    return Boolean(dataUrl(this.config));
  },

  async dateHistogram({ q, options, filters, bins, signal }) {
    const records = await loadRecords(dataUrl(this.config), signal);
    const { hits } = select(records, { q, options, filters });
    const counts = bins.map(() => 0);
    let before = 0;
    let after = 0;
    for (const { rec } of hits) {
      if (rec.year == null) continue;
      if (rec.year < bins[0][0]) { before += 1; continue; }
      if (rec.year > bins.at(-1)[1]) { after += 1; continue; }
      const i = bins.findIndex(([a, b]) => rec.year >= a && rec.year <= b);
      if (i !== -1) counts[i] += 1;
    }
    return { counts, before, after, total: hits.length };
  },

  async search({ q, from, to, options = {}, filters = [], cursor, pageSize, signal, config }) {
    const url = dataUrl(config);
    if (!url) {
      return {
        total: null,
        items: [],
        cursor: null,
        status: 'linkout',
        notice: 'Die Friedensverträge-Seite erlaubt keine Abfragen von anderen Websites aus. Mit dem Proxy aus dem Repository erscheinen die Treffer hier; bis dahin öffnet sich die Suche im Portal (dort nur im Titel).',
        links: [{ label: `„${q}“ in den Friedensverträgen suchen`, url: portalUrl(q) }],
      };
    }

    const records = await loadRecords(url, signal);
    const scope = options.scope === 'all' ? 'all' : 'core';
    const { hits, query } = select(records, { q, options, filters });
    const inPeriod = hits.filter(({ rec }) => inRange(rec, from, to));

    const byDate = (a, b) => (a.rec.date < b.rec.date ? -1 : a.rec.date > b.rec.date ? 1 : 0);
    if (options.sort === 'date_asc') inPeriod.sort(byDate);
    else if (options.sort === 'date_desc') inPeriod.sort((a, b) => byDate(b, a));
    else inPeriod.sort((a, b) => b.score - a.score || byDate(a, b));

    const offset = cursor?.offset ?? 0;
    const page = inPeriod.slice(offset, offset + pageSize);
    return {
      total: inPeriod.length,
      items: page.map(({ rec }) => toItem(rec, query, scope)),
      cursor: offset + pageSize < inPeriod.length ? { offset: offset + pageSize } : null,
      facets: offset === 0 ? facetsFor(inPeriod) : undefined,
      apiUrl: `${BASE}/data.json`,
      apiUrlLabel: 'Datendatei',
    };
  },
};

export const friverInternals = { prepare, parseQuery, select, markTerms, excerpt, formatDate, decodeEntities, plain, loads };
