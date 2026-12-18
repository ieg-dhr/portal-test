// Sozinianische Briefwechsel und Inedita digital (Akademie der Wissenschaften und der
// Literatur | Mainz, Johannes a Lasco Bibliothek Emden): rund 2.250 Briefe von 1545
// bis 1744 aus den Korrespondenzen von Stanisław Lubieniecki, Martin Ruarus, Fausto
// und Lelio Sozzini, mit Beilagen, Abbildungen, Transkriptionen und Regesten.
//
// Abgefragt wird die GraphQL-Schnittstelle der Edition (sozinianer.mni.thm.de/graphql,
// ohne Schlüssel) mit ihrer Volltextsuche search(phrase). Sie durchsucht Brieftexte,
// Regesten und Register, achtet nicht auf Groß- und Kleinschreibung, findet Wortteile
// („Komet“ auch in „Kometen“) und liefert alle Treffer auf einmal, mit Absender:in,
// Empfänger:in, Orten, Datum und Textausschnitten. Wörter unter drei Zeichen
// beantwortet sie mit einem Fehler, mehrere Wörter verknüpft sie nicht verlässlich
// (geprüft Dezember 2026). Der Adapter sucht deshalb jedes Wort einzeln und behält die
// Briefe, die alle Wörter enthalten. Weil die Schnittstelle keine CORS-Header sendet,
// läuft sie über den Proxy (Route /sozinianer/search, ein Wort je Anfrage). Seiten,
// Facetten und Zeitleiste rechnen mit den geladenen Treffern, ohne weitere Anfrage.

import { SourceError, esc, fetchJSON, unique } from '../lib/util.js';
import { entityNames, entitySurnames } from '../lib/gnd.js';

const SITE = 'https://sozinianer.de';
const APP = 'https://sozinianer.mni.thm.de';
// Gleich lautend im Proxy (proxy/cloudflare-worker.js); hier nur für den Link „GraphQL-Anfrage“.
export const SOZ_QUERY = 'query($p:String!){search(phrase:$p){letters{guid label occurrences reference{doctype status participants{type dateStart dateEnd dateType person{label normdata{guid prefix}} place{label}} attachedBy{dateStart letter{guid label}}}}}}';

const MIN_LENGTH = 3; // kürzere Wörter beantwortet die Edition mit einem Fehler
const MAX_WORDS = 5;
// Häufige Wörter, die fast jeden Brief treffen und nur große Antworten erzeugen.
const STOP = new Set([
  'und', 'der', 'die', 'das', 'den', 'dem', 'des', 'von', 'vom', 'zum', 'zur', 'mit', 'für', 'auf', 'aus', 'bei',
  'ein', 'eine', 'einer', 'eines', 'einem', 'einen', 'van', 'the', 'and', 'cum', 'est', 'non', 'sed', 'qui', 'quae',
  'quod', 'les', 'une', 'del', 'dei', 'della',
]);

const KINDS = { letter: 'Brief', document: 'Dokument', image: 'Abbildung' };
const STATUS = { 40: 'nur Metadaten', 70: 'transkribiert', 100: 'tief erschlossen' };

/* ---------- Text ---------- */

/** Für Vergleich und Markierung: Kleinbuchstaben, ohne diakritische Zeichen, ß → ss. */
const fold = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
/** Wie die Edition: „Muenster“ findet auch „Münster“. */
const foldMatch = (s) => fold(s).replace(/([aou])e/g, '$1');
const contains = (text, word) => foldMatch(text).includes(foldMatch(word));

/**
 * Suchwörter aus dem Suchtext: ohne Anführungszeichen, Klammern, Platzhalter und
 * AND/OR/NOT, mindestens drei Zeichen, ohne Dubletten. Häufige Wörter fallen weg,
 * solange andere übrig bleiben.
 */
export function sozWords(text) {
  const all = String(text || '')
    .replace(/["„“”»«()[\]{}*?+~^]/g, ' ')
    .split(/\s+/)
    .filter((w) => !/^(AND|OR|NOT)$/.test(w))
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter((w) => [...w].length >= MIN_LENGTH);
  const seen = new Set();
  const words = all.filter((w) => {
    const key = fold(w);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const content = words.filter((w) => !STOP.has(fold(w)));
  return (content.length ? content : words).slice(0, MAX_WORDS);
}

/** Wörter eines Suchtexts, die nicht gesucht werden (zu kurz oder zu häufig). */
function droppedWords(text, used) {
  const keep = new Set(used.map(fold));
  return unique(String(text || '')
    .replace(/["„“”»«()[\]{}*?+~^]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !/^(AND|OR|NOT)$/.test(w))
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter((w) => w && !keep.has(fold(w))));
}

/** Jahr aus „1666-04-02“, „1666-04“, „1666-xx-xx“ (das volle Datum steht schon im Titel). */
const yearOf = (value) => {
  const m = /^(\d{3,4})/.exec(String(value || ''));
  return m ? Number(m[1]) : null;
};

/* ---------- Antwort lesen ---------- */

/** Ein Eintrag der Suche in die Form, mit der Filter und Anzeige arbeiten. */
export function prepare(entry) {
  const ref = entry?.reference || {};
  const parts = Array.isArray(ref.participants) ? ref.participants : [];
  const sent = parts.find((p) => p?.type === 'sentPerson');
  const host = (Array.isArray(ref.attachedBy) ? ref.attachedBy : []).find((a) => a?.letter?.guid) || null;
  const dateStart = sent?.dateStart || parts.find((p) => p?.dateStart)?.dateStart || host?.dateStart || '';
  const people = unique(parts.map((p) => p?.person?.label));
  const places = unique(parts.map((p) => p?.place?.label));
  const gnds = unique(parts.flatMap((p) => (p?.person?.normdata || [])
    .filter((n) => /d-nb\.info\/gnd/.test(n?.prefix || ''))
    .map((n) => String(n.guid || '').trim())));
  return {
    guid: String(entry?.guid || ''),
    label: String(entry?.label || '').replace(/\s+/g, ' ').trim(),
    occurrences: unique((entry?.occurrences || []).map((o) => String(o || '').replace(/\s+/g, ' ').trim())),
    doctype: ref.doctype || '',
    status: ref.status ?? null,
    people,
    places,
    gnds,
    year: yearOf(dateStart),
    // Zum Sortieren: „1666-04-02“, unbekannte Teile als 00 („1666-xx-xx“ → „1666-00-00“).
    dateKey: yearOf(dateStart) == null ? '' : String(dateStart).replace(/x/gi, '0'),
    attachedTo: host ? { guid: String(host.letter.guid), label: String(host.letter.label || '').trim() } : null,
  };
}

/**
 * Antwort der Volltextsuche: Map guid → Eintrag. Derselbe Brief kann mehrfach
 * vorkommen (je Text, in dem das Wort steht); die Ausschnitte werden zusammengeführt.
 */
export function parseSearch(json, word = '') {
  const letters = json?.data?.search?.letters;
  if (!Array.isArray(letters)) {
    const message = json?.errors?.[0]?.message;
    throw new SourceError(`Die Edition beantwortet die Suche nach „${word}“ mit einem Fehler.`, { detail: message || JSON.stringify(json).slice(0, 200) });
  }
  const out = new Map();
  for (const entry of letters) {
    const rec = prepare(entry);
    if (!rec.guid) continue;
    const seen = out.get(rec.guid);
    if (seen) seen.occurrences = unique([...seen.occurrences, ...rec.occurrences]);
    else out.set(rec.guid, rec);
  }
  return out;
}

/* ---------- Laden (je Wort einmal je Sitzung) ---------- */

const loads = new Map();

const proxyOf = (config) => String(config?.proxy || '').replace(/\/+$/, '');

function withSignal(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(signal.reason ?? new DOMException('Abgebrochen', 'AbortError'));
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason ?? new DOMException('Abgebrochen', 'AbortError'));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}

/** Alle Treffer zu einem Wort; die Ladung teilen sich Suche, Zeitleiste und weitere Seiten. */
function loadWord(proxy, word, signal) {
  const key = `${proxy}|${fold(word)}`;
  if (!loads.has(key)) {
    const promise = fetchJSON(`${proxy}/sozinianer/search?${new URLSearchParams({ q: word })}`, { timeout: 60000 })
      .then((json) => parseSearch(json, word))
      .catch((error) => { loads.delete(key); throw error; });
    loads.set(key, promise);
    if (loads.size > 60) loads.delete(loads.keys().next().value);
  }
  return withSignal(loads.get(key), signal);
}

/** Briefe, die alle Wörter enthalten (Ausschnitte aus allen Wörtern), und Wörter ohne Treffer. */
async function allOf(proxy, words, signal) {
  if (!words.length) return { hits: new Map(), missing: [] };
  const maps = await Promise.all(words.map((w) => loadWord(proxy, w, signal)));
  const missing = words.filter((w, i) => !maps[i].size);
  const [smallest, ...rest] = [...maps].sort((a, b) => a.size - b.size);
  const hits = new Map();
  for (const [guid, rec] of smallest) {
    if (!rest.every((m) => m.has(guid))) continue;
    hits.set(guid, { ...rec, occurrences: unique([rec, ...rest.map((m) => m.get(guid))].flatMap((r) => r.occurrences)) });
  }
  return { hits, missing };
}

/* ---------- Auswahl ---------- */

/**
 * Namensformen eines GND-Datensatzes als Wortlisten. Bei Personen nur die
 * Familiennamen: Vornamen wie „Johannes“ träfen einen großen Teil der Edition.
 */
function nameForms(entity) {
  if (entity.kind === 'person') {
    const forms = [];
    const seen = new Set();
    for (const surname of entitySurnames(entity, 3)) {
      const words = sozWords(surname); // Pseudonyme ohne Komma: mehrere Wörter
      const key = words.map(fold).join(' ');
      if (words.length && !seen.has(key)) { seen.add(key); forms.push(words); }
    }
    return forms;
  }
  const forms = [];
  const seen = new Set();
  for (const name of entityNames(entity, { order: 'natural', max: 3 })) {
    const words = sozWords(name);
    const key = words.map(fold).join(' ');
    if (words.length && !seen.has(key)) { seen.add(key); forms.push(words); }
  }
  return forms;
}

/**
 * Was für eine Suche geladen werden muss. Bei einer GND-Person zusätzlich die Briefe
 * von und an sie: Sie stehen unter ihrem Familiennamen und tragen ihre GND-Nummer
 * bei Absender:in oder Empfänger:in (gndWord ist das Wort, unter dem sie stehen).
 */
export function sozPlan(q, global = {}) {
  const entity = global.entity || null;
  if (entity) {
    const forms = nameForms(entity);
    const gndWord = entity.kind === 'person' && entity.id ? forms[0]?.[0] || '' : '';
    return { entity, forms, gndWord, terms: unique(forms.flat()), dropped: [] };
  }
  const words = sozWords(q);
  return { entity: null, forms: words.length ? [words] : [], gndWord: '', terms: words, dropped: droppedWords(q, words) };
}

const personText = (rec) => (rec.people.length ? rec.people.join(' ; ') : rec.label.replace(/\([^)]*\)/g, ' '));
const placeText = (rec) => (rec.places.length ? rec.places.join(' ; ') : (rec.label.match(/\(([^)]*)\)/g) || []).join(' ; '));

/** Liegt der Treffer im gewählten Feld (Titel, Person, Ort)? */
function inField(rec, field, plan) {
  if (field === 'all') return true;
  if (field === 'person' && plan.entity?.id && rec.gnds.includes(String(plan.entity.id))) return true;
  const text = field === 'title' ? rec.label : field === 'person' ? personText(rec) : field === 'place' ? placeText(rec) : '';
  return plan.forms.some((words) => words.every((w) => contains(text, w)));
}

const FACETS = [
  ['kind', 'Art', (rec) => [KINDS[rec.doctype] || rec.doctype].filter(Boolean)],
  ['person', 'Korrespondenz', (rec) => rec.people],
  ['status', 'Bearbeitungsstand', (rec) => [STATUS[rec.status]].filter(Boolean)],
];
const facetValue = (rec, field) => FACETS.find(([f]) => f === field)?.[2](rec) || [];
const matchesFilters = (rec, filters) => filters.every((f) => facetValue(rec, f.field).includes(f.value));

/** Alle Treffer zu Suchtext, GND-Datensatz, Feld und Facetten (ohne Zeitraum). */
async function selectRecords(proxy, { q, filters = [], global = {} }, signal) {
  const plan = sozPlan(q, global);
  const found = new Map();
  const add = (map) => { for (const [guid, rec] of map) if (!found.has(guid)) found.set(guid, rec); };
  const [byForm, byGnd] = await Promise.all([
    Promise.all(plan.forms.map((words) => allOf(proxy, words, signal))),
    plan.gndWord ? loadWord(proxy, plan.gndWord, signal) : null,
  ]);
  const byName = byForm.map((r) => r.hits);
  // Briefe von und an die Person (GND-Nummer bei Absender:in oder Empfänger:in).
  if (byGnd) add(new Map([...byGnd].filter(([, rec]) => rec.gnds.includes(String(plan.entity.id)))));
  // Im Feld „Person“ mit GND-Datensatz nur diese; sonst auch Erwähnungen der Namensformen.
  if (!(plan.entity && plan.gndWord && global.field === 'person')) byName.forEach(add);
  const field = global.field || 'all';
  const recs = [...found.values()].filter((rec) => inField(rec, field, plan) && matchesFilters(rec, filters));
  return { recs, plan, missing: plan.entity ? [] : byForm[0]?.missing || [] };
}

const inRange = (rec, from, to) => (from == null && to == null)
  || (rec.year != null && (from == null || rec.year >= from) && (to == null || rec.year <= to));

function facetsFor(recs) {
  return FACETS.map(([field, label, values]) => {
    const counts = new Map();
    for (const rec of recs) for (const v of new Set(values(rec))) counts.set(v, (counts.get(v) || 0) + 1);
    const top = [...counts].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), 'de')).slice(0, 8);
    return { field, label, values: top.map(([value, count]) => ({ value, label: value, count })) };
  }).filter((f) => f.values.length);
}

/* ---------- Anzeige ---------- */

/** Fundstellen markieren, ohne Groß-/Kleinschreibung und Akzente zu beachten. */
export function markTerms(text, terms) {
  const source = String(text ?? '');
  let folded = '';
  const map = [];
  for (let i = 0; i < source.length; i += 1) {
    const f = fold(source[i]);
    for (let k = 0; k < f.length; k += 1) { folded += f[k]; map.push(i); }
  }
  const ranges = [];
  for (const term of terms) {
    const t = fold(term);
    if (!t) continue;
    for (let at = folded.indexOf(t); at !== -1; at = folded.indexOf(t, at + t.length)) {
      ranges.push([map[at], map[at + t.length - 1] + 1]);
    }
  }
  if (!ranges.length) return esc(source);
  ranges.sort((a, b) => a[0] - b[0]);
  let html = '';
  let pos = 0;
  for (const [a, b] of ranges) {
    if (b <= pos) continue;
    const start = Math.max(a, pos);
    html += `${esc(source.slice(pos, start))}<mark>${esc(source.slice(start, b))}</mark>`;
    pos = b;
  }
  return html + esc(source.slice(pos));
}

/**
 * Die Edition schneidet Ausschnitte auf 100 Zeichen zu, meist mitten im Wort: Solche
 * Ausschnitte auf ganze Wörter kürzen und mit „…“ kennzeichnen. Kürzere sind ganze Texte.
 */
const WINDOW = 95;
export function snippetsHtml(occurrences, terms, max = 3) {
  const parts = occurrences.slice(0, max).map((o) => {
    const t = String(o || '').trim();
    if (t.length < WINDOW) return { html: markTerms(t, terms), cut: false };
    const cut = t.replace(/^\S*\s+/, '').replace(/\s+\S*$/, '');
    return { html: markTerms(cut.length >= 20 ? cut : t, terms), cut: true };
  });
  if (!parts.length) return '';
  return `${parts[0].cut ? '… ' : ''}${parts.map((p) => p.html).join(' … ')}${parts.at(-1).cut ? ' …' : ''}`;
}

export function toItem(rec, terms) {
  const kind = KINDS[rec.doctype] || 'Eintrag';
  return {
    title: rec.label || `${kind} ${rec.guid}`,
    subtitle: [kind, STATUS[rec.status]].filter(Boolean).join(', '),
    context: rec.attachedTo ? `Beilage zu: ${rec.attachedTo.label}` : '',
    snippetHtml: snippetsHtml(rec.occurrences, terms),
    url: `${SITE}/id/${encodeURIComponent(rec.guid)}`,
  };
}

/** Nach Datum, Einträge ohne Datum zuletzt. */
const byDate = (a, b) => (!a.dateKey - !b.dateKey) || a.dateKey.localeCompare(b.dateKey) || a.label.localeCompare(b.label, 'de');

function graphqlUrl(word) {
  return `${APP}/graphql?${new URLSearchParams({ query: SOZ_QUERY, variables: JSON.stringify({ p: word }) })}`;
}

const portalUrl = (q) => {
  const words = sozWords(q);
  return words.length ? `${APP}/search/${encodeURIComponent(words.join(' '))}` : `${SITE}/`;
};

export const sozinianerSource = {
  id: 'sozinianer',
  name: 'Sozinianische Briefwechsel',
  short: 'Sozinianer',
  description: 'Rund 2.250 Briefe sozinianischer Gelehrter (Lubieniecki, Ruarus, Fausto und Lelio Sozzini) von 1545 bis 1744 mit Beilagen, Abbildungen, Transkriptionen und Regesten (Akademie der Wissenschaften und der Literatur | Mainz, Johannes a Lasco Bibliothek Emden).',
  homepage: `${SITE}/`,
  dateSupport: 'full',
  dateBasis: 'Briefdatum',
  support: {
    fields: { title: true, person: true, place: true },
    digital: 'all',
  },
  options: [
    {
      key: 'sort',
      label: 'Sortierung',
      type: 'select',
      default: 'date_asc',
      choices: [['date_asc', 'Datum, älteste zuerst'], ['date_desc', 'Datum, neueste zuerst'], ['hits', 'meiste Fundstellen zuerst']],
    },
  ],

  portalUrl,

  canHistogram() {
    return Boolean(proxyOf(this.config));
  },

  async dateHistogram({ q, filters = [], global = {}, bins, signal }) {
    const counts = bins.map(() => 0);
    const proxy = proxyOf(this.config);
    if (!proxy || !bins.length) return { counts, before: 0, after: 0, total: 0 };
    const { recs } = await selectRecords(proxy, { q, filters, global }, signal);
    let before = 0;
    let after = 0;
    for (const rec of recs) {
      if (rec.year == null) continue;
      if (rec.year < bins[0][0]) { before += 1; continue; }
      if (rec.year > bins.at(-1)[1]) { after += 1; continue; }
      const i = bins.findIndex(([a, b]) => rec.year >= a && rec.year <= b);
      if (i !== -1) counts[i] += 1;
    }
    return { counts, before, after, total: recs.length };
  },

  async search({ q, from, to, options = {}, filters = [], cursor, pageSize, signal, config, global = {} }) {
    const proxy = proxyOf(config);
    if (!proxy) {
      return {
        total: null,
        items: [],
        cursor: null,
        status: 'linkout',
        notice: 'Die Schnittstelle der Edition erlaubt keine Abfragen von anderen Websites aus. Mit dem Proxy aus dem Repository erscheinen die Treffer hier; bis dahin öffnet sich die Suche der Edition.',
        links: [{ label: `„${q}“ in den Sozinianischen Briefwechseln suchen`, url: portalUrl(q) }],
      };
    }
    const plan = sozPlan(q, global);
    if (!plan.forms.length && !plan.gndWord) {
      return {
        total: 0,
        items: [],
        cursor: null,
        notice: 'Die Edition sucht nur nach Wörtern mit mindestens drei Buchstaben.',
      };
    }

    const { recs, missing } = await selectRecords(proxy, { q, filters, global }, signal);
    const inPeriod = recs.filter((rec) => inRange(rec, from, to));
    if (options.sort === 'date_desc') inPeriod.sort((a, b) => (!a.dateKey - !b.dateKey) || byDate(b, a));
    else if (options.sort === 'hits') inPeriod.sort((a, b) => b.occurrences.length - a.occurrences.length || byDate(a, b));
    else inPeriod.sort(byDate);

    const offset = cursor?.offset ?? 0;
    const page = inPeriod.slice(offset, offset + pageSize);

    const notice = [];
    if (offset === 0) {
      if (plan.entity) {
        notice.push(plan.gndWord
          ? global.field === 'person'
            ? 'Gezeigt werden Briefe von und an diese Person (GND-Nummer bei Absender:in oder Empfänger:in).'
            : 'Gezeigt werden Briefe von und an diese Person (GND-Nummer) und Einträge, in denen ihr Familienname vorkommt.'
          : 'Gesucht wird nach den Namensformen aus der GND.');
      } else {
        if (plan.dropped.length) {
          notice.push(`Nicht gesucht: ${plan.dropped.map((w) => `„${w}“`).join(', ')} (kürzer als drei Buchstaben, sehr häufig oder mehr als ${MAX_WORDS} Wörter).`);
        }
        if (missing.length) {
          notice.push(`Kein Treffer für ${missing.map((w) => `„${w}“`).join(', ')}, auch nicht als Wortteil. Die Briefe sind oft lateinisch oder in alter Schreibweise; Regesten und Register sind deutsch.`);
        }
        if (/["„“()]|\b(AND|OR|NOT)\b/.test(q)) {
          notice.push('Anführungszeichen, Klammern und AND, OR, NOT wirken hier nicht; gefunden werden Einträge, die alle Wörter enthalten, auch als Wortteil.');
        }
      }
      const undated = recs.length - recs.filter((r) => r.year != null).length;
      if ((from != null || to != null) && undated) {
        notice.push(`${undated} ${undated === 1 ? 'Eintrag' : 'Einträge'} ohne Datum ${undated === 1 ? 'fällt' : 'fallen'} beim gewählten Zeitraum heraus.`);
      }
    }
    const first = plan.forms[0]?.[0] || plan.gndWord;
    return {
      total: inPeriod.length,
      items: page.map((rec) => toItem(rec, plan.terms)),
      cursor: offset + pageSize < inPeriod.length ? { offset: offset + pageSize } : null,
      facets: offset === 0 ? facetsFor(inPeriod) : undefined,
      apiUrl: first ? graphqlUrl(first) : '',
      apiUrlLabel: 'GraphQL-Anfrage',
      portalUrl: plan.entity ? '' : portalUrl(q),
      notice,
    };
  },
};

export const sozinianerInternals = { prepare, parseSearch, sozWords, sozPlan, markTerms, snippetsHtml, toItem, loads, selectRecords };
