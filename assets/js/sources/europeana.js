// Europeana: Kulturerbe aus Archiven, Bibliotheken und Museen in ganz Europa,
// rund 63 Millionen Objekte (Dezember 2026), geliefert von nationalen und
// fachlichen Aggregatoren, für Deutschland vor allem von der Deutschen Digitalen
// Bibliothek.
//
// Abgefragt wird die Search API (https://api.europeana.eu/record/v2/search.json).
// Sie erlaubt Abfragen aus dem Browser, verlangt aber einen API-Schlüssel, und
// Europeana bittet darum, ihn nicht in Websites oder Quelltext sichtbar zu machen.
// Die Seite fragt deshalb über den Proxy (Route /europeana/search), der den
// Schlüssel als geheime Variable hält und ihn aus den Antworten entfernt. Ohne
// Proxy verlinkt der Abschnitt auf die Suche bei Europeana.
//
// Suchsprache: Solr (Wörter, "Phrasen", * am Wortende, AND, OR, NOT); Felder
// title:, who:, where:. Doppelpunkte, Klammern und andere Sonderzeichen werden
// entfernt, sonst liest die API sie als Feldnamen. Eine GND-Person oder ein
// GND-Ort wird über die GND-URI (viele Datensätze aus der DDB tragen sie) und bis
// zu drei Namensformen gesucht. Zeitraum über die Facette YEAR, „nur mit
// Digitalisat“ über media=true. Geblättert wird mit start: Die API liefert so nur
// die ersten 1000 Treffer, aber nach Relevanz geordnet (mit cursor ginge es
// weiter, doch dann nach Kennung statt Relevanz, und eine Sortierung ist mit
// cursor nicht erlaubt). Die Zeitleiste zählt mit einer einzigen Anfrage über die
// Facette YEAR (alle Jahre auf einmal).
//
// Die DDB liefert ihre Objekte an Europeana weiter (dort „German Digital Library“).
// Sucht die DDB mit, blendet dieser Abschnitt diese Objekte aus (qf=-PROVIDER:…)
// und nennt ihre Zahl; „Objekte aus der DDB auch hier zeigen“ hebt das auf.

import { SourceError, esc, fetchJSON, formatCount, safeUrl } from '../lib/util.js';
import { entityNames } from '../lib/gnd.js';
import { dataciteTerms as solrTerms } from './datacite.js';

const PORTAL = 'https://www.europeana.eu/de';
const DDB = 'German Digital Library';
const ROWS_MAX = 50;
const DEPTH = 1000; // so weit blättert die API mit start
const FACETS = ['TYPE', 'COUNTRY', 'DATA_PROVIDER', 'PROVIDER'];
const FACET_LIMITS = { TYPE: 6, COUNTRY: 8, DATA_PROVIDER: 6, PROVIDER: 6 };

const TYPES = { TEXT: 'Text', IMAGE: 'Bild', SOUND: 'Ton', VIDEO: 'Video', '3D': '3D-Objekt' };

// Europeana liefert Länder und Aggregatoren mit englischen Namen.
const COUNTRIES = {
  Austria: 'Österreich', Belgium: 'Belgien', Bulgaria: 'Bulgarien', Croatia: 'Kroatien', Cyprus: 'Zypern',
  Czechia: 'Tschechien', 'Czech Republic': 'Tschechien', Denmark: 'Dänemark', Estonia: 'Estland', Europe: 'Europa',
  Finland: 'Finnland', France: 'Frankreich', Germany: 'Deutschland', Greece: 'Griechenland', Hungary: 'Ungarn',
  Iceland: 'Island', Ireland: 'Irland', Italy: 'Italien', Latvia: 'Lettland', Lithuania: 'Litauen',
  Luxembourg: 'Luxemburg', Malta: 'Malta', Netherlands: 'Niederlande', Norway: 'Norwegen', Poland: 'Polen',
  Portugal: 'Portugal', Romania: 'Rumänien', Serbia: 'Serbien', Slovakia: 'Slowakei', Slovenia: 'Slowenien',
  Spain: 'Spanien', Sweden: 'Schweden', Switzerland: 'Schweiz', 'United Kingdom': 'Vereinigtes Königreich',
  Ukraine: 'Ukraine', Israel: 'Israel', 'United States of America': 'USA',
};
const PROVIDERS = {
  [DDB]: 'Deutsche Digitale Bibliothek',
  'Archives Portal Europe': 'Archivportal Europa',
  'The European Library': 'The European Library',
  Kulturpool: 'Kulturpool (Österreich)',
};
const country = (v) => COUNTRIES[v] || v;
const provider = (v) => PROVIDERS[v] || v;

function rightsLabel(uri) {
  const u = String(uri || '');
  if (/publicdomain\/mark/.test(u)) return 'gemeinfrei';
  if (/publicdomain\/zero/.test(u)) return 'CC0';
  const cc = /licenses\/(by(?:-nc)?(?:-nd|-sa)?)\//.exec(u);
  if (cc) return `CC ${cc[1].toUpperCase()}`;
  if (/InC-EDU/.test(u)) return 'urheberrechtlich geschützt, Bildungszwecke';
  if (/InC/.test(u)) return 'urheberrechtlich geschützt';
  if (/NoC/.test(u)) return 'kein Urheberrecht';
  return '';
}

const phrase = (s) => `"${String(s).replace(/["\\]/g, ' ').trim()}"`;
const FIELD = { title: 'title', person: 'who', place: 'where' };

/** Teil der Abfrage, der die Suche der Nutzerin beschreibt. */
export function europeanaQuery(q, global = {}) {
  const field = FIELD[global.field];
  if (global.entity) {
    const names = entityNames(global.entity, { order: 'both', max: 3 }).map(phrase);
    const id = String(global.entity.id || '').replace(/[^0-9Xx-]/g, '');
    const uris = id ? [`"https://d-nb.info/gnd/${id}"`, `"http://d-nb.info/gnd/${id}"`] : [];
    const named = names.length ? (field ? `${field}:(${names.join(' OR ')})` : names.join(' OR ')) : '';
    // Im Feld „Titel“ hilft die GND-URI nicht; sonst findet sie Objekte mit anderer Schreibweise.
    const parts = global.field === 'title' ? [named] : [...uris, named];
    const clause = parts.filter(Boolean).join(' OR ');
    if (clause) return `(${clause})`;
  }
  const terms = solrTerms(q);
  if (!terms || terms === '*') return '*';
  return field ? `${field}:(${terms})` : terms;
}

const valuesOf = (filters, field) => filters.filter((f) => f.field === field).map((f) => f.value);

/** qf für einen Zeitraum über die Facette YEAR. */
function yearFilter(from, to) {
  if (from == null && to == null) return '';
  return `YEAR:[${from ?? '*'} TO ${to ?? '*'}]`;
}

/**
 * Parameter einer Anfrage an /europeana/search.
 * ddb: 'hide' blendet die Objekte aus der DDB aus, 'only' zählt nur diese.
 */
export function europeanaParams({ q, from = null, to = null, options = {}, filters = [], global = {}, ddb = null, rows = 10, start = 1, facets = false, years = false }) {
  const p = new URLSearchParams({ query: europeanaQuery(q, global), rows: String(rows) });
  for (const field of FACETS) {
    const values = valuesOf(filters, field);
    // FIELD:("A" OR "B") findet bei COUNTRY nichts; so geht es bei allen Feldern.
    if (values.length) p.append('qf', values.map((v) => `${field}:${phrase(v)}`).join(' OR '));
  }
  const time = yearFilter(from, to);
  if (time) p.append('qf', time);
  if (ddb === 'hide') p.append('qf', `-PROVIDER:${phrase(DDB)}`);
  if (ddb === 'only') p.append('qf', `PROVIDER:${phrase(DDB)}`);
  if (global.digital) p.set('media', 'true');
  if (options.reuse === 'open') p.set('reusability', 'open');
  if (rows > 0) {
    if (start > 1) p.set('start', String(start));
    if (options.sort === 'bild') { p.append('sort', 'has_thumbnails desc'); p.append('sort', 'score desc'); }
  }
  const profile = rows > 0 ? ['standard'] : ['minimal'];
  if (facets || years) profile.push('facets');
  p.set('profile', profile.join(' '));
  if (facets || years) p.set('facet', [...(facets ? FACETS : []), ...(years ? ['YEAR'] : [])].join(','));
  if (facets) for (const [f, n] of Object.entries(FACET_LIMITS)) p.set(`f.${f}.facet.limit`, String(n));
  if (years) p.set('f.YEAR.facet.limit', '3000');
  return p;
}

const first = (v) => (Array.isArray(v) ? v[0] : v);
const isUri = (s) => /^https?:\/\//.test(String(s));
const langValues = (obj) => Object.values(obj || {}).flat().filter(Boolean);

/** Ein Objekt aus der Trefferliste der Search API als Treffer der Seite. */
export function europeanaItem(it) {
  const title = first(it.title) || langValues(it.dcTitleLangAware)[0] || first(it.dcDescription)?.slice(0, 120) || 'ohne Titel';
  const creators = [...new Set([...(it.dcCreator || []), ...langValues(it.dcCreatorLangAware)].filter((c) => c && !isUri(c)))];
  const span = (it.edmTimespanLabel || []).map((t) => t?.def).find((d) => d && !isUri(d));
  const year = first(it.year);
  const data = first(it.dataProvider) || '';
  const via = first(it.provider) || '';
  const description = String(first(it.dcDescription) || '').replace(/\s+/g, ' ').trim();
  return {
    title: String(title).replace(/\s+/g, ' ').trim(),
    date: year || span || '',
    subtitle: [TYPES[it.type] || it.type || '', rightsLabel(first(it.rights))].filter(Boolean).join(' · '),
    people: creators.length > 3 ? [`${creators.slice(0, 3).join('; ')} u. a.`] : creators.length ? [creators.join('; ')] : [],
    holder: data,
    place: (it.country || []).map(country).join(', '),
    context: via && via !== data ? `geliefert über ${provider(via)}` : '',
    snippetHtml: description && description !== title ? esc(description.length > 280 ? `${description.slice(0, 277)} …` : description) : '',
    thumb: safeUrl(first(it.edmPreview)),
    url: it.id ? `${PORTAL}/item${it.id}` : safeUrl(first(it.edmIsShownAt)),
  };
}

function facetsFrom(json) {
  const label = { TYPE: 'Art', COUNTRY: 'Land', DATA_PROVIDER: 'Einrichtung', PROVIDER: 'geliefert über' };
  const map = { TYPE: (v) => TYPES[v] || v, COUNTRY: country, DATA_PROVIDER: (v) => v, PROVIDER: provider };
  return FACETS.map((name) => {
    const f = (json.facets || []).find((x) => x.name === name);
    return {
      field: name,
      label: label[name],
      values: (f?.fields || []).map((v) => ({ value: v.label, label: map[name](v.label), count: v.count })),
    };
  }).filter((f) => f.values.length);
}

const proxyOf = (config) => String(config?.proxy || '').replace(/\/+$/, '');

async function call(config, params, { signal, timeout = 30000 } = {}) {
  const json = await fetchJSON(`${proxyOf(config)}/europeana/search?${params}`, { signal, timeout });
  if (json?.success === false) throw new SourceError(`Europeana meldet: ${json.error || 'Fehler'}`);
  return json;
}

export const europeanaSource = {
  id: 'europeana',
  name: 'Europeana',
  short: 'Europeana',
  description: 'Kulturerbe aus Archiven, Bibliotheken und Museen in ganz Europa; für Deutschland vor allem aus der DDB.',
  homepage: `${PORTAL}`,
  dateSupport: 'full',
  dateBasis: 'Jahr der Datierung',
  options: [
    { key: 'sort', label: 'Sortierung', type: 'select', default: 'relevance', choices: [['relevance', 'Relevanz'], ['bild', 'mit Vorschaubild zuerst']] },
    { key: 'reuse', label: 'Nachnutzung', type: 'select', default: 'all', choices: [['all', 'alle Lizenzen'], ['open', 'frei nachnutzbar']] },
    { key: 'ddb', label: 'Objekte aus der DDB auch hier zeigen', type: 'checkbox', default: false, hidden: true },
  ],
  support: {
    fields: { title: true, person: true, place: true },
    digital: 'filter',
    duplicates: {
      of: 'ddb',
      option: 'ddb',
      label: 'Objekte aus der DDB',
      badge: 'ohne DDB-Objekte',
      note: 'Europeana ohne die Objekte, die die DDB an Europeana liefert; sie stehen unter DDB.',
      hiddenText: (n) => (n == null ? 'Was die DDB an Europeana liefert, steht nur unter DDB.'
        : n === 1 ? '1 Objekt hat die DDB an Europeana geliefert. Es steht nur unter DDB.'
          : `${formatCount(n)} Objekte hat die DDB an Europeana geliefert. Sie stehen nur unter DDB.`),
      shownText: 'Objekte, die die DDB an Europeana liefert, werden hier mitgezeigt, obwohl sie auch unter DDB stehen.',
    },
  },

  hidesDuplicates(filters = [], global = {}, options = {}) {
    return global.dedupe === 'ddb' && !options.ddb && !valuesOf(filters, 'PROVIDER').length;
  },

  portalUrl: (q) => `${PORTAL}/search?${new URLSearchParams({ query: q || '*' })}`,

  canHistogram() {
    return Boolean(proxyOf(this.config));
  },

  /** Zeitleiste: eine Anfrage, Facette YEAR mit allen Jahren. */
  async dateHistogram({ q, options = {}, filters = [], global = {}, bins, signal }) {
    const ddb = this.hidesDuplicates(filters, global, options) ? 'hide' : null;
    const json = await call(this.config, europeanaParams({ q, options, filters, global, ddb, rows: 0, years: true }), { signal });
    const years = ((json.facets || []).find((f) => f.name === 'YEAR')?.fields || [])
      .map((f) => [parseInt(f.label, 10), f.count])
      .filter(([y]) => Number.isFinite(y));
    const counts = bins.map(() => 0);
    let before = 0;
    let after = 0;
    let dated = 0;
    for (const [y, n] of years) {
      dated += n;
      if (y < bins[0][0]) { before += n; continue; }
      if (y > bins.at(-1)[1]) { after += n; continue; }
      const i = bins.findIndex(([a, b]) => y >= a && y <= b);
      if (i !== -1) counts[i] += n;
    }
    // Ein Objekt kann mehrere Jahre tragen; „datiert“ höchstens so viele wie gefunden.
    const total = json.totalResults ?? 0;
    return { counts, before, after, total, dated: Math.min(dated, total), outside: before + after };
  },

  async search({ q, from, to, options = {}, filters = [], cursor, pageSize = 10, signal, config, global = {} }) {
    if (!proxyOf(config)) {
      return {
        total: null,
        items: [],
        cursor: null,
        status: 'linkout',
        notice: 'Europeana verlangt einen API-Schlüssel, den die Seite nur über den Proxy aus dem Repository nutzt. Bis er eingetragen ist, öffnet sich die Suche bei Europeana.',
        links: [{ label: `„${q}“ bei Europeana suchen`, url: this.portalUrl(q) }],
      };
    }
    const start = cursor?.start ?? 1;
    const rows = Math.min(Math.max(pageSize, 1), ROWS_MAX, DEPTH - start + 1);
    const firstPage = start === 1;
    const hiding = this.hidesDuplicates(filters, global, options);
    const params = europeanaParams({ q, from, to, options, filters, global, ddb: hiding ? 'hide' : null, rows, start, facets: firstPage });
    const [main, inDdb] = await Promise.allSettled([
      call(config, params, { signal }),
      firstPage && hiding
        ? call(config, europeanaParams({ q, from, to, options, filters, global, ddb: 'only', rows: 0 }), { signal, timeout: 20000 })
        : null,
    ]);
    if (main.status === 'rejected') throw main.reason;
    const json = main.value;
    const total = json.totalResults ?? 0;
    const items = (json.items || []).map(europeanaItem);
    const next = start + items.length;

    const notice = [];
    if (firstPage) {
      if (global.entity) {
        notice.push(`Gesucht wird nach der GND-Nummer und den Namensformen ${entityNames(global.entity, { order: 'both', max: 3 }).join(', ')}.`);
      } else {
        const terms = solrTerms(q);
        if (terms && terms !== String(q).replace(/\s+/g, ' ').trim()) notice.push(`Gesucht wird nach: ${terms} (Sonderzeichen entfernt).`);
      }
    }
    if (next > DEPTH && total > DEPTH) {
      notice.push(`Europeana gibt über die Schnittstelle nur die ersten ${formatCount(DEPTH)} Treffer heraus. Für mehr bitte eingrenzen oder die Suche bei Europeana öffnen.`);
    }
    return {
      total,
      items,
      cursor: next <= Math.min(total, DEPTH) && items.length ? { start: next } : null,
      facets: firstPage ? facetsFrom(json) : undefined,
      portalUrl: this.portalUrl(q),
      notice,
      // Zahl der ausgeblendeten Objekte aus der DDB; die Seite zeigt sie über den Treffern.
      hidden: firstPage && hiding ? (inDdb.status === 'fulfilled' ? inDdb.value?.totalResults ?? null : null) : undefined,
    };
  },
};
