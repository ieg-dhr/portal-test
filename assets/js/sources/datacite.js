// DataCite: Forschungsdaten mit DOI aus vielen Repositorien (Zenodo, figshare,
// RADAR, Dataverse-Installationen und andere). REST-API https://api.datacite.org/dois,
// mit CORS, ohne Schlüssel.
//
// Ohne Eingrenzung ist das Ergebnis sehr breit: Für „Reformation“ fand DataCite im
// Dezember 2026 rund 11.000 Einträge, überwiegend Texte und Aufsätze aller Fächer.
// Voreingestellt sind deshalb das Fach Geschichte (Schlagwörter mit „histor…“ oder
// „…geschicht…“ oder die Fächerklassifikation „History and archaeology“) und die
// Arten Datensatz und Sammlung. Beides lässt sich im Abschnitt aufheben; ein Hinweis
// nennt, wie viele Einträge es ohne die Eingrenzung wären.
//
// Ältere Versionen desselben Datensatzes (Zenodo: „IsVersionOf“, figshare: DOI auf
// „.v1“, „.v2“ …) werden ausgeblendet. Datensätze aus RADAR4Memory stehen auch in
// DataCite; sucht RADAR4Memory mit, blendet dieser Abschnitt sie aus.
//
// Ein Zeitraumfilter fehlt: DataCite kennt nur das Erscheinungsjahr, nicht den
// behandelten Zeitraum. Nennt ein Titel einen Zeitraum („1520–1790“), zeigt der
// Treffer ihn als „behandelt …“ an.

import { esc, fetchJSON, formatCount } from '../lib/util.js';
import { entityNames } from '../lib/gnd.js';

const API = 'https://api.datacite.org/dois';
const COMMONS = 'https://commons.datacite.org/doi.org';
const HISTORY = '(subjects.subject:*istor* OR subjects.subject:*eschicht* OR subjects.subject:"FOS: History and archaeology")';
const DATA_TYPES = 'dataset,collection';
const NO_VERSIONS = 'NOT relatedIdentifiers.relationType:IsVersionOf';
const R4M = 'url:"https://radar4memory.radar-service.eu"*';
const FACETS = 'clients,languages,resourceTypes,published';

const TYPES = {
  dataset: 'Datensatz', collection: 'Sammlung', text: 'Text', 'journal-article': 'Aufsatz', book: 'Buch',
  'book-chapter': 'Buchkapitel', dissertation: 'Dissertation', software: 'Software', image: 'Bild',
  audiovisual: 'Audiovisuelles', sound: 'Ton', 'physical-object': 'Objekt', 'interactive-resource': 'Interaktive Ressource',
  'conference-paper': 'Tagungsbeitrag', 'conference-proceeding': 'Tagungsband', preprint: 'Preprint', report: 'Bericht',
  'data-paper': 'Datenpublikation', model: 'Modell', workflow: 'Workflow', service: 'Dienst', event: 'Veranstaltung',
  journal: 'Zeitschrift', 'peer-review': 'Gutachten', standard: 'Standard', 'computational-notebook': 'Notebook',
  'output-management-plan': 'Datenmanagementplan', 'study-registration': 'Studienregistrierung', instrument: 'Instrument',
  award: 'Förderung', project: 'Projekt', poster: 'Poster', presentation: 'Vortrag', other: 'Sonstiges',
};
/** resourceTypeGeneral („JournalArticle“) oder Facetten-id („journal-article“) als deutscher Name. */
const typeLabel = (value) => {
  const key = String(value || '').replace(/([a-z])([A-Z])/g, '$1-$2').replace(/\s+/g, '-').toLowerCase();
  return TYPES[key] || value || '';
};

let languageNames = null;
try { languageNames = new Intl.DisplayNames(['de'], { type: 'language' }); } catch { /* ältere Browser */ }
const languageLabel = (code) => {
  try { return languageNames?.of(code) || code; } catch { return code; }
};

/**
 * Suchtext für die Elasticsearch-Abfrage von DataCite. Erlaubt sind Wörter,
 * Wortgruppen in Anführungszeichen, * am Wortende sowie AND, OR und NOT; alle
 * übrigen Sonderzeichen beantwortet die Schnittstelle mit einem Fehler und
 * werden deshalb entfernt.
 */
export function dataciteTerms(q) {
  let s = String(q ?? '').normalize('NFC').replace(/[{}[\]()^~:\\/!<>=&|+]/g, ' ');
  if ((s.match(/"/g) || []).length % 2) s = s.replace(/"/g, ' ');
  s = s
    .replace(/(^|\s)[*?]+(?=\S)/g, '$1') // kein * oder ? am Wortanfang
    .replace(/(^|\s)-+(?=\s|$)/g, ' ') // einzelne Striche
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:(?:AND|OR|NOT)\s+)+/, '')
    .replace(/(?:\s+(?:AND|OR|NOT))+$/, '');
  if (!s || /^[*?\s]+$/.test(s)) return /\*/.test(String(q)) ? '*' : '';
  return s;
}

const phrase = (s) => `"${String(s).replace(/["\\]/g, ' ').trim()}"`;

/** Teil der Abfrage, der die Suche der Nutzerin beschreibt (ohne Eingrenzungen). */
export function dataciteUserClause(q, global = {}) {
  if (global.entity) {
    const names = entityNames(global.entity, { order: global.field === 'person' ? 'both' : 'natural', max: 3 });
    if (names.length) {
      const any = `(${names.map(phrase).join(' OR ')})`;
      return global.field === 'person' ? `creators.name:${any}` : global.field === 'title' ? `titles.title:${any}` : any;
    }
  }
  const terms = dataciteTerms(q);
  if (!terms || terms === '*') return terms;
  if (global.field === 'title') return `titles.title:(${terms})`;
  if (global.field === 'person') return `creators.name:(${terms})`;
  return `(${terms})`;
}

/** Werte eines Facettenfilters. */
const valuesOf = (filters, field) => filters.filter((f) => f.field === field).map((f) => f.value);

/**
 * Parameter einer Anfrage. restricted: false lässt Fach und Art weg (für die Zahl
 * „ohne Eingrenzung“); r4m: 'hide' blendet RADAR4Memory aus, 'only' zählt nur diese.
 */
export function dataciteParams({ q, options = {}, filters = [], global = {}, restricted = true, r4m = null, page = 1, size = 10, facets = true }) {
  const user = dataciteUserClause(q, global);
  const parts = [user && user !== '*' ? user : '*'];
  if (restricted && options.fach !== 'alle') parts.push(HISTORY);
  const languages = valuesOf(filters, 'language');
  if (languages.length) parts.push(`(${languages.map((l) => `language:${l.replace(/[^\w-]/g, '')}`).join(' OR ')})`);
  parts.push(NO_VERSIONS);
  if (r4m === 'hide') parts.push(`NOT ${R4M}`);
  if (r4m === 'only') parts.push(R4M);
  const p = new URLSearchParams({ query: parts.join(' AND '), 'page[size]': String(size) });
  if (page > 1) p.set('page[number]', String(page));
  const types = valuesOf(filters, 'type');
  if (types.length) p.set('resource-type-id', types.join(','));
  else if (restricted && options.art !== 'alle') p.set('resource-type-id', DATA_TYPES);
  const clients = valuesOf(filters, 'client');
  if (clients.length) p.set('client-id', clients.join(','));
  const years = valuesOf(filters, 'year');
  if (years.length) p.set('published', years.join(','));
  if (options.sort === 'neu') p.set('sort', '-created');
  if (facets) { p.set('disable-facets', 'false'); p.set('facets', FACETS); }
  return p;
}

/** Zeitraum, den ein Titel nennt („1339–1550“, „1520 - 1790“), sonst ''. */
export function coveredPeriod(title, published) {
  const m = /\b(1\d{3}|20[0-2]\d)\s*(?:[-–—]|bis|to|until|à|au|tot|al)\s*(1\d{3}|20[0-2]\d)\b/.exec(String(title || ''));
  if (!m) return '';
  const a = Number(m[1]);
  const b = Number(m[2]);
  const limit = Number(published) || new Date().getFullYear();
  return a < b && b - a <= 1000 && b <= limit ? `${a}–${b}` : '';
}

function licenseLabel(rightsList = []) {
  const r = rightsList.find((x) => x.rightsIdentifier || x.rights) || {};
  const id = String(r.rightsIdentifier || '');
  const cc = /^cc-(by(?:-nc)?(?:-nd|-sa)?)-(\d\.\d)/i.exec(id);
  if (cc) return `CC ${cc[1].toUpperCase()} ${cc[2]}`;
  if (/^cc0/i.test(id)) return 'CC0';
  if (id) return id.toUpperCase();
  const text = String(r.rights || '');
  return text.length <= 40 ? text : '';
}

/** Ein DataCite-Datensatz als Treffer der Seite. */
export function dataciteItem(record) {
  const a = record.attributes || {};
  const titles = a.titles || [];
  const title = (titles.find((t) => !t.titleType) || titles[0])?.title || record.id;
  const creators = (a.creators || []).map((c) => c.name).filter(Boolean);
  const publisher = typeof a.publisher === 'string' ? a.publisher : a.publisher?.name || '';
  const year = a.publicationYear;
  const period = coveredPeriod(title, year);
  const description = ((a.descriptions || []).find((d) => d.descriptionType === 'Abstract') || (a.descriptions || [])[0])?.description || '';
  const text = String(description).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return {
    title,
    subtitle: [typeLabel(a.types?.resourceTypeGeneral), licenseLabel(a.rightsList), year ? `veröffentlicht ${year}` : ''].filter(Boolean).join(' · '),
    people: creators.length > 3 ? [`${creators.slice(0, 3).join('; ')} u. a.`] : creators.length ? [creators.join('; ')] : [],
    holder: publisher,
    ref: `DOI ${record.id}`,
    context: period ? `behandelt ${period}` : '',
    snippetHtml: text ? esc(text.length > 280 ? `${text.slice(0, 277)} …` : text) : '',
    url: `https://doi.org/${record.id}`,
  };
}

function facetsFrom(meta = {}) {
  const list = (values, map) => (values || []).map((v) => ({ value: String(v.id), label: map(v), count: v.count }));
  return [
    { field: 'client', label: 'Repositorium', values: list(meta.clients, (v) => v.title || v.id) },
    { field: 'type', label: 'Art', values: list(meta.resourceTypes, (v) => typeLabel(v.id) || v.title) },
    { field: 'language', label: 'Sprache', values: list(meta.languages, (v) => languageLabel(v.id)) },
    { field: 'year', label: 'veröffentlicht', values: list(meta.published, (v) => String(v.title || v.id)).slice(0, 10) },
  ].filter((f) => f.values.length);
}

/** Satz zur Eingrenzung mit der Zahl ohne sie. */
function scopeNotice(options, filters, unrestricted) {
  const fach = options.fach !== 'alle';
  const art = options.art !== 'alle' && !valuesOf(filters, 'type').length;
  if (!fach && !art) return '';
  const what = art ? 'Datensätze und Sammlungen' : 'Einträge';
  let s = `Eingegrenzt auf ${what}${fach ? ' mit der Fachangabe Geschichte' : ''}.`;
  if (unrestricted?.meta?.total != null) {
    const top = (unrestricted.meta.resourceTypes || []).slice(0, 3).map((t) => `${typeLabel(t.id) || t.title} ${formatCount(t.count)}`);
    s += ` Ohne diese Eingrenzung findet DataCite ${formatCount(unrestricted.meta.total)} Einträge${top.length ? `, am häufigsten ${top.join(', ')}` : ''}.`;
  }
  return s;
}

export const dataciteSource = {
  id: 'datacite',
  name: 'Forschungsdaten (DataCite)',
  short: 'DataCite',
  description: 'Forschungsdaten mit DOI aus vielen Repositorien, voreingestellt auf das Fach Geschichte und auf Datensätze und Sammlungen.',
  homepage: 'https://commons.datacite.org/',
  dateSupport: 'none',
  options: [
    { key: 'fach', label: 'Fach', type: 'select', default: 'geschichte', choices: [['geschichte', 'Geschichte'], ['alle', 'alle Fächer']] },
    { key: 'art', label: 'Art', type: 'select', default: 'daten', choices: [['daten', 'Datensätze und Sammlungen'], ['alle', 'alle Arten']] },
    { key: 'sort', label: 'Sortierung', type: 'select', default: 'relevance', choices: [['relevance', 'Relevanz'], ['neu', 'neueste zuerst']] },
    { key: 'r4m', label: 'Datensätze aus RADAR4Memory auch hier zeigen', type: 'checkbox', default: false, hidden: true },
  ],
  support: {
    fields: { title: true, person: true },
    digital: 'all',
    duplicates: {
      of: 'r4m',
      option: 'r4m',
      label: 'Datensätze aus RADAR4Memory',
      badge: 'ohne RADAR4Memory',
      note: 'DataCite ohne die Datensätze von RADAR4Memory, die dort stehen.',
      hiddenText: (n) => (n == null ? 'Datensätze aus RADAR4Memory stehen nur unter RADAR4Memory.'
        : n === 1 ? '1 Datensatz stammt aus RADAR4Memory. Er steht nur dort.'
          : `${formatCount(n)} Datensätze stammen aus RADAR4Memory. Sie stehen nur dort.`),
      shownText: 'Datensätze aus RADAR4Memory werden hier mitgezeigt, obwohl sie auch unter RADAR4Memory stehen.',
    },
  },

  hidesDuplicates(filters = [], global = {}, options = {}) {
    return global.dedupe === 'r4m' && !options.r4m;
  },

  portalUrl: (q) => `${COMMONS}?${new URLSearchParams({ query: q, 'resource-type': 'dataset' })}`,

  async search({ q, options = {}, filters = [], cursor, pageSize = 10, signal, global = {} }) {
    const page = cursor?.page ?? 1;
    const size = Math.min(Math.max(pageSize, 1), 50);
    const hiding = this.hidesDuplicates(filters, global, options);
    const params = dataciteParams({ q, options, filters, global, r4m: hiding ? 'hide' : null, page, size, facets: page === 1 });
    const url = `${API}?${params}`;
    const restricted = options.fach !== 'alle' || (options.art !== 'alle' && !valuesOf(filters, 'type').length);
    const [main, unrestricted, inR4m] = await Promise.allSettled([
      // DataCite antwortet zeitweise erst nach einer halben Minute.
      fetchJSON(url, { signal, timeout: 50000 }),
      page === 1 && restricted
        ? fetchJSON(`${API}?${dataciteParams({ q, options: {}, filters: filters.filter((f) => f.field !== 'type'), global, restricted: false, r4m: hiding ? 'hide' : null, size: 0, facets: false })}&disable-facets=false&facets=resourceTypes`, { signal, timeout: 15000 })
        : null,
      page === 1 && hiding
        ? fetchJSON(`${API}?${dataciteParams({ q, options, filters, global, r4m: 'only', size: 0, facets: false })}`, { signal, timeout: 15000 })
        : null,
    ]);
    if (main.status === 'rejected') throw main.reason;
    const json = main.value;
    const total = json.meta?.total ?? 0;

    // figshare zählt Versionen in der DOI mit („….v1“); dieselbe Grund-DOI nur einmal zeigen.
    const seen = new Set(cursor?.seen || []);
    const items = [];
    for (const record of json.data || []) {
      const key = String(record.id).toLowerCase().replace(/\.v\d+$/, '');
      if (seen.has(key)) continue;
      seen.add(key);
      items.push(dataciteItem(record));
    }

    const notice = [];
    if (page === 1) {
      const scope = scopeNotice(options, filters, unrestricted.status === 'fulfilled' ? unrestricted.value : null);
      if (scope) notice.push(scope);
      if (global.entity) notice.push(`Gesucht wird nach den Namensformen aus der GND: ${entityNames(global.entity, { order: 'natural', max: 3 }).join(', ')}.`);
      else if (dataciteTerms(q) !== String(q).replace(/\s+/g, ' ').trim()) notice.push(`Gesucht wird nach: ${dataciteTerms(q) || '–'} (Sonderzeichen entfernt).`);
    }
    return {
      total,
      items,
      cursor: page * size < total && (json.data || []).length ? { page: page + 1, seen: [...seen] } : null,
      facets: page === 1 ? facetsFrom(json.meta) : undefined,
      apiUrl: url,
      notice,
      // Zahl der ausgeblendeten Datensätze aus RADAR4Memory; die Seite zeigt sie über den Treffern.
      hidden: page === 1 && hiding ? (inR4m.status === 'fulfilled' ? inR4m.value?.meta?.total ?? null : null) : undefined,
    };
  },
};
