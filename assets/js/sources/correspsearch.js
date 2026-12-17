// correspSearch (Berlin-Brandenburgische Akademie der Wissenschaften): Metadaten
// edierter Briefe aus rund 650 gedruckten und digitalen Briefeditionen, von der
// Reformation bis ins 20. Jahrhundert, mit Absender:in, Empfänger:in, Ort und Datum.
//
// Abgefragt wird die API 2.0 (TEI-JSON, ohne Schlüssel, aus dem Browser erlaubt,
// noch als Beta bezeichnet; geprüft Dezember 2026):
//   https://correspsearch.net/api/v2.0/tei-json.xql?s=…&p=…&d=…&a=…&x=…
//   s  Normdaten-URI einer Person oder Körperschaft (GND, VIAF …), mit ::sent oder
//      ::received nur als Absender bzw. Empfänger
//   p  GeoNames-URI eines Schreib- oder Empfangsorts (in der Form
//      http://sws.geonames.org/…; www.geonames.org findet nichts), ebenso mit ::sent/::received
//   d  Zeitraum JJJJ-MM-TT-JJJJ-MM-TT; Briefe mit Zeitspanne zählen, wenn sie ihn berühren
//   a  Ausgabe der Edition: online, print oder hybrid (nur ein Wert)
//   x  Seite; geliefert werden zehn Briefe je Seite (die Dokumentation nennt hundert),
//      nach Datum geordnet. notesStmt/note nennt die Trefferzahl („1-10 of 508 hits“).
// Eine Freitextsuche gibt es nicht. Der Adapter sucht deshalb nur, wenn oben eine
// GND-Person, -Körperschaft oder ein GND-Ort gewählt ist (Orte über die Verknüpfung
// des GND-Datensatzes mit GeoNames). Ohne GND-Bezug schlägt der Abschnitt Personen
// aus der GND zum Suchtext vor, zu denen correspSearch Briefe kennt.
//
// Die API begrenzt die Anfragen je Browser (nginx; schon bei gut zwei Anfragen je
// Sekunde über längere Zeit kommt HTTP 429). Die Antwort 429 trägt keinen CORS-Header,
// der Browser meldet sie deshalb als Netzwerkfehler. Alle Anfragen dieses Adapters laufen
// durch eine gemeinsame Warteschlange; die Suche selbst hat Vorrang vor den Zählungen
// für die Zeitleiste, und nach einem Fehler wartet der Adapter und fragt erneut.

import { SourceError, asArray, safeUrl, formatCount } from '../lib/util.js';
import { naturalName, suggest } from '../lib/gnd.js';

const BASE = 'https://correspsearch.net';
const API = `${BASE}/api/v2.0/tei-json.xql`;
const SEARCH_PAGE = `${BASE}/de/suche.html`;
const PAGE = 10; // feste Seitengröße der API

/* ---------- Warteschlange gegen HTTP 429 ---------- */

const RATE = 1.8; // Anfragen je Sekunde im Mittel
const BURST = 4; // so viele dürfen nach einer Pause sofort hinaus
let tokens = BURST;
let lastFill = Date.now();
let timer = null;
const waiting = [];

function pump() {
  const now = Date.now();
  tokens = Math.min(BURST, tokens + ((now - lastFill) / 1000) * RATE);
  lastFill = now;
  while (waiting.length && tokens >= 1) {
    tokens -= 1;
    waiting.shift().go();
  }
  if (waiting.length && !timer) {
    timer = setTimeout(() => { timer = null; pump(); }, Math.max(50, Math.ceil(((1 - tokens) / RATE) * 1000)));
  }
}

/** Auf einen freien Platz warten; first: vor allen wartenden Zählungen. */
function slot({ first = false, signal } = {}) {
  return new Promise((resolve, reject) => {
    const entry = {
      go: () => { signal?.removeEventListener('abort', entry.abort); resolve(); },
      abort: () => {
        const i = waiting.indexOf(entry);
        if (i !== -1) waiting.splice(i, 1);
        reject(signal.reason ?? new DOMException('Abgebrochen', 'AbortError'));
      },
    };
    if (signal?.aborted) { entry.abort(); return; }
    signal?.addEventListener('abort', entry.abort, { once: true });
    if (first) waiting.unshift(entry); else waiting.push(entry);
    pump();
  });
}

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Abbruch durch die Seite oder nach ms Millisekunden. */
function withTimeout(signal, ms) {
  const timeout = AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined;
  if (!signal) return timeout;
  if (!timeout || !AbortSignal.any) return signal;
  return AbortSignal.any([signal, timeout]);
}

const BUSY = 'correspSearch antwortet gerade nicht oder nimmt keine weiteren Anfragen an. Bitte einen Moment warten und erneut versuchen.';

async function api(params, { first = false, signal } = {}) {
  const url = `${API}?${params}`;
  for (let attempt = 0; ; attempt += 1) {
    await slot({ first, signal });
    let response = null;
    try {
      response = await fetch(url, { signal: withTimeout(signal, 20000) });
    } catch (error) {
      if (signal?.aborted) throw error;
      // Netzwerkfehler: meist die Sperre (429 ohne CORS-Header), seltener ein Ausfall.
    }
    if (response?.ok) {
      const text = await response.text();
      try {
        return JSON.parse(text);
      } catch {
        throw new SourceError('Die Antwort von correspSearch war kein gültiges JSON.', { detail: text.slice(0, 200) });
      }
    }
    if (response && response.status !== 429 && response.status < 500) {
      throw new SourceError('correspSearch hat die Anfrage abgelehnt.', { status: response.status, detail: (await response.text()).slice(0, 400) });
    }
    if (attempt >= 3) throw new SourceError(BUSY, { status: response?.status });
    tokens = 0; // gesperrt oder gestört: die ganze Warteschlange bremsen
    await sleep(2000 * (attempt + 1));
  }
}

/** Trefferzahl aus notesStmt/note („1-10 of 508 hits“). */
function totalOf(json) {
  const note = asArray(json?.teiHeader?.fileDesc?.notesStmt?.note)
    .map((n) => (typeof n === 'string' ? n : n?.['#text'] || '')).join(' ');
  const m = /of\s+(\d+)\s+hits/i.exec(note);
  return m ? Number(m[1]) : null;
}

/** Zählungen (Zeitleiste, Vorschläge), je Anfrage einmal. */
const counts = new Map();
function countFor(params, { first = false, signal } = {}) {
  const key = params.toString();
  if (!counts.has(key)) {
    const promise = api(params, { first, signal })
      .then((json) => totalOf(json) ?? 0)
      .catch((error) => { counts.delete(key); throw error; });
    counts.set(key, promise);
    if (counts.size > 500) counts.delete(counts.keys().next().value);
  }
  return counts.get(key);
}

/**
 * Spannen ohne Briefe je Anfrage (ohne Zeitraum). Liegt eine Spanne ganz darin, ist
 * sie ebenfalls leer und braucht keine Anfrage: So zählt die feinere Ansicht der
 * Zeitleiste nur dort nach, wo die Übersicht Briefe gefunden hat.
 */
const empty = new Map();

function knownEmpty(key, a, b) {
  const list = [...(empty.get(key) || [])].sort((x, y) => x[0] - y[0]);
  let at = a;
  for (const [x, y] of list) {
    if (x > at) break;
    if (y >= at) at = y + 1;
    if (at > b) return true;
  }
  return at > b;
}

function noteEmpty(key, a, b) {
  if (!empty.has(key)) {
    empty.set(key, []);
    if (empty.size > 50) empty.delete(empty.keys().next().value);
  }
  empty.get(key).push([a, b]);
}

/* ---------- Anfrage ---------- */

const gndUri = (id) => `http://d-nb.info/gnd/${id}`;

/** GeoNames-Kennung aus den Verknüpfungen eines GND-Datensatzes. */
function geonamesOf(entity) {
  for (const uri of entity?.sameAs || []) {
    const m = /geonames\.org\/(\d+)/.exec(uri);
    if (m) return `http://sws.geonames.org/${m[1]}`;
  }
  return '';
}

/** Wonach correspSearch sucht: Person/Körperschaft (s) oder Ort (p). */
export function targetFor(entity) {
  if (!entity?.id) return null;
  if (entity.kind === 'place') {
    const uri = geonamesOf(entity);
    return uri ? { key: 'p', uri, place: true } : null;
  }
  return { key: 's', uri: gndUri(entity.id), place: false };
}

const pad = (y) => String(y).padStart(4, '0');

/** Zeitraum für den Parameter d; null, wenn er leer ist. */
export function dateParam(from, to) {
  if (from == null && to == null) return '';
  const a = Math.max(1, from ?? 1);
  const b = Math.min(9999, to ?? 9999);
  if (a > b) return null;
  return `${pad(a)}-01-01-${pad(b)}-12-31`;
}

export function csParams({ target, from = null, to = null, options = {}, page = 1 }) {
  const p = new URLSearchParams();
  const role = target.place ? options.placeRole : options.role;
  p.set(target.key, `${target.uri}${role === 'sent' || role === 'received' ? `::${role}` : ''}`);
  const d = dateParam(from, to);
  if (d) p.set('d', d);
  if (['online', 'print', 'hybrid'].includes(options.edition)) p.set('a', options.edition);
  if (page > 1) p.set('x', String(page));
  return p;
}

/** Link auf dieselbe Suche in der Weboberfläche von correspSearch. */
function searchPage(params) {
  const p = new URLSearchParams(params);
  p.delete('x');
  return `${SEARCH_PAGE}?${p}`;
}

/* ---------- Treffer ---------- */

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

/** „1530-03-14“ → „14.3.1530“, „1530-03“ → „März 1530“. */
function day(iso) {
  const m = /^(-?\d{1,4})(?:-(\d\d))?(?:-(\d\d))?/.exec(String(iso || '').trim());
  if (!m) return '';
  const year = String(parseInt(m[1], 10));
  if (m[3]) return `${parseInt(m[3], 10)}.${parseInt(m[2], 10)}.${year}`;
  if (m[2]) return `${MONTHS[parseInt(m[2], 10) - 1] || m[2]} ${year}`;
  return year;
}

/** Datierung eines Briefs aus correspAction/date. */
export function letterDate(date) {
  const d = asArray(date)[0];
  if (!d || typeof d !== 'object') return typeof d === 'string' ? d : '';
  if (d.when) return day(d.when);
  if (d.from || d.to) return [day(d.from), day(d.to)].filter(Boolean).join('–');
  if (d.notBefore && d.notAfter) return `zwischen ${day(d.notBefore)} und ${day(d.notAfter)}`;
  if (d.notBefore) return `nicht vor ${day(d.notBefore)}`;
  if (d.notAfter) return `nicht nach ${day(d.notAfter)}`;
  return String(d['#text'] || '').trim();
}

const textOf = (v) => (typeof v === 'string' ? v : v?.['#text'] || '').replace(/\s+/g, ' ').trim();

function namesOf(action) {
  return [...asArray(action?.persName), ...asArray(action?.orgName)]
    .map(textOf).filter(Boolean).map((n) => naturalName(n) || n);
}

const placeOf = (action) => asArray(action?.placeName).map(textOf).find(Boolean) || '';

/** Höchstens zwei Namen, dann „u. a.“. */
function nameList(names) {
  if (names.length <= 2) return names.join(' und ');
  return `${names.slice(0, 2).join(', ')} u. a.`;
}

const EDITION_TYPES = { online: 'Edition online', print: 'gedruckte Edition', hybrid: 'Edition gedruckt und online' };

function shorten(text, max = 140) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 30))} …`;
}

export function csItem(cd, bibls, fallbackUrl) {
  const actions = asArray(cd.correspAction);
  const sent = actions.find((a) => a?.type === 'sent') || {};
  const received = actions.find((a) => a?.type === 'received') || {};
  const from = namesOf(sent);
  const to = namesOf(received);
  const title = from.length && to.length
    ? `${nameList(from)} an ${nameList(to)}`
    : from.length ? `Brief von ${nameList(from)}` : to.length ? `Brief an ${nameList(to)}` : 'Brief';
  const bibl = bibls.get(String(cd.source || '').replace(/^#/, '')) || {};
  const places = [placeOf(sent), placeOf(received)];
  const place = places[0] && places[1] && places[0] !== places[1]
    ? `${places[0]} → ${places[1]}`
    : places[0] ? `aus ${places[0]}` : places[1] ? `nach ${places[1]}` : '';
  const edition = shorten(textOf(bibl));
  return {
    title,
    date: letterDate(sent.date) || letterDate(received.date),
    subtitle: EDITION_TYPES[bibl.type] || '',
    people: [...from, ...to].length > 3 ? [...new Set([...from, ...to])] : [],
    place,
    context: edition ? `aus: ${edition}` : '',
    url: safeUrl(cd.ref) || safeUrl(bibl.ref?.target) || fallbackUrl,
  };
}

/* ---------- Vorschläge ohne GND-Bezug ---------- */

/** „1483–1546, Reformator; Theologe; …“ → „1483–1546, Reformator“. */
const shortInfo = (info) => String(info || '').split(', ').slice(0, 2).map((x) => x.split(';')[0].trim()).filter(Boolean).join(', ');

/** Personen aus der GND zum Suchtext, zu denen correspSearch Briefe kennt. */
async function candidates(q, signal) {
  const text = String(q || '').replace(/["()[\]{}*?]|\b(AND|OR|NOT)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (text.length < 3) return [];
  const people = await suggest(text, { kind: 'person', size: 8, signal });
  const counted = await Promise.all(people.map(async (person) => {
    const n = await countFor(new URLSearchParams({ s: gndUri(person.id) }), { first: true, signal }).catch(() => 0);
    return { ...person, count: n };
  }));
  return counted.filter((p) => p.count > 0).sort((a, b) => b.count - a.count).slice(0, 4);
}

/* ---------- Quelle ---------- */

export const correspsearchSource = {
  id: 'correspsearch',
  name: 'correspSearch | Briefeditionen',
  short: 'correspSearch',
  description: 'Briefe aus rund 650 gedruckten und digitalen Editionen, Reformation bis 20. Jahrhundert, gefunden über GND-Personen und -Orte (BBAW).',
  homepage: `${BASE}/`,
  dateSupport: 'full',
  dateBasis: 'Briefdatum',
  // Gesucht wird ohnehin über eine Person oder einen Ort; „nur mit Digitalisat“
  // gibt es nicht (die Option „Edition“ unterscheidet online und gedruckt).
  support: { fields: { person: true, place: true } },
  options: [
    {
      key: 'role',
      label: 'Briefe',
      type: 'select',
      default: 'all',
      choices: [['all', 'von und an'], ['sent', 'nur von'], ['received', 'nur an']],
      when: (_, global) => Boolean(global?.entity) && global.entity.kind !== 'place',
    },
    {
      key: 'placeRole',
      label: 'Ort als',
      type: 'select',
      default: 'all',
      choices: [['all', 'Schreib- oder Empfangsort'], ['sent', 'Schreibort'], ['received', 'Empfangsort']],
      when: (_, global) => global?.entity?.kind === 'place',
    },
    {
      key: 'edition',
      label: 'Edition',
      type: 'select',
      default: 'all',
      choices: [['all', 'alle'], ['online', 'nur online'], ['hybrid', 'gedruckt und online'], ['print', 'nur gedruckt']],
      when: (_, global) => Boolean(global?.entity),
    },
  ],

  portalUrl: () => SEARCH_PAGE,

  /** Die Zeitleiste zählt nur mit GND-Bezug (ohne gibt es keine Suche). */
  canHistogram(global) {
    return global ? Boolean(targetFor(global.entity)) : true;
  },

  histogramReason(global) {
    if (!global?.entity) return 'nur mit GND-Person oder -Ort';
    if (!targetFor(global.entity)) return 'Ort ohne GeoNames-Verknüpfung';
    return '';
  },

  /**
   * Zeitleiste: Zählanfragen über den Zeitraum d. Leere Spannen werden nicht weiter
   * geteilt, so bleibt es bei wenigen Anfragen, auch wenn die Ansicht Jahrhunderte
   * zeigt. Abschnitte unter zehn Jahren zählt die Seite nicht einzeln (das wären bei
   * einer Ansicht in Jahren Dutzende Anfragen), sondern je Jahrzehnt und verteilt die
   * Briefe eines Jahrzehnts gleichmäßig auf seine Abschnitte.
   */
  async dateHistogram({ options = {}, global = {}, bins }) {
    const target = targetFor(global.entity);
    if (!target || !bins.length) return { counts: bins.map(() => 0), before: 0, after: 0, total: 0 };
    const key = csParams({ target, options }).toString();
    const count = async (from, to) => {
      if (dateParam(from, to) === null) return 0;
      const a = from ?? 1;
      const b = to ?? 9999;
      if (knownEmpty(key, a, b)) return 0;
      const n = await countFor(csParams({ target, from, to, options }));
      if (!n) noteEmpty(key, a, b);
      return n;
    };
    const lo = bins[0][0];
    const hi = bins.at(-1)[1];
    const fine = bins[0][1] - bins[0][0] + 1 < 10;
    // Einheiten, die gezählt werden: die Abschnitte selbst oder die Jahrzehnte darunter.
    const units = [];
    if (fine) for (let y = Math.floor(lo / 10) * 10; y <= hi; y += 10) units.push([y, y + 9]);
    else units.push(...bins);
    const values = units.map(() => 0);
    const fill = async (i, j) => {
      const n = await count(units[i][0], units[j][1]);
      if (!n) return;
      if (i === j) { values[i] = n; return; }
      const m = Math.floor((i + j) / 2);
      await Promise.all([fill(i, m), fill(m + 1, j)]);
    };
    const [total, dated, before, after] = await Promise.all([
      count(null, null),
      count(1, 9999),
      count(null, lo - 1),
      count(hi + 1, null),
      fill(0, units.length - 1),
    ]);
    const counts = fine
      ? bins.map(([a, b]) => units.reduce((sum, [u0, u1], k) => {
        const overlap = Math.min(b, u1) - Math.max(a, u0) + 1;
        return overlap > 0 ? sum + (values[k] * overlap) / 10 : sum;
      }, 0))
      : values;
    return { counts, before, after, total, dated, outside: before + after };
  },

  async search({ q, from, to, options = {}, cursor, pageSize, signal, global = {} }) {
    const entity = global.entity;

    // Ohne GND-Bezug: Personen vorschlagen, zu denen es Briefe gibt.
    if (!entity) {
      let people = [];
      let failed = false;
      try {
        people = await candidates(q, signal);
      } catch (error) {
        if (signal?.aborted) throw error;
        failed = true;
      }
      const intro = 'correspSearch findet Briefe nicht über Wörter, sondern über Personen und Orte aus Normdaten. Gesucht wird, wenn oben beim Tippen eine Person oder ein Ort aus der GND-Liste gewählt ist.';
      if (people.length) {
        return {
          status: 'skip',
          statusLabel: 'Person wählen',
          total: null,
          items: [],
          cursor: null,
          notice: `${intro} Die Auswahl gilt für die ganze Suche: Alle Quellen suchen dann nach den Namensformen aus der GND.`,
          choices: people.map((p) => ({
            id: p.id,
            name: p.name,
            label: `${naturalName(p.name) || p.name}${shortInfo(p.info) ? ` (${shortInfo(p.info)})` : ''}`,
            note: `${formatCount(p.count)} ${p.count === 1 ? 'Brief' : 'Briefe'}`,
          })),
          choicesLabel: 'Briefe von und an:',
        };
      }
      // Keine passende Person: wie eine Suche ohne Treffer, damit der Abschnitt
      // bei Sachbegriffen nicht im Weg steht.
      const oneWord = !/\s|,/.test(String(q || '').trim());
      return {
        total: 0,
        items: [],
        cursor: null,
        emptyText: '',
        notice: failed
          ? `${intro} Personen zum Suchtext ließen sich gerade nicht aus der GND laden.`
          : `${intro} Zu „${q}“ fand sich keine Person aus der GND, zu der correspSearch Briefe verzeichnet.${oneWord ? ' Mit Vor- und Nachnamen (etwa „Martin Luther“ statt „Luther“) findet die GND bekannte Personen leichter.' : ''}`,
      };
    }

    const target = targetFor(entity);
    if (!target) {
      return {
        status: 'skip',
        statusLabel: 'Ort nicht verknüpft',
        total: null,
        items: [],
        cursor: null,
        notice: `correspSearch kennt Orte nur über GeoNames. Der GND-Datensatz zu „${entity.name}“ ist nicht mit GeoNames verknüpft; deshalb lässt sich hier nicht nach Briefen aus diesem Ort suchen.`,
      };
    }
    if (dateParam(from, to) === null) return { total: 0, items: [], cursor: null };

    const start = cursor?.page ?? 1;
    const pages = Math.max(1, Math.ceil(pageSize / PAGE));
    const first = csParams({ target, from, to, options });
    const results = await Promise.all(Array.from({ length: pages }, (_, i) => api(
      csParams({ target, from, to, options, page: start + i }),
      { first: true, signal },
    )));
    const total = totalOf(results[0]) ?? 0;
    const fallback = searchPage(first);
    const items = [];
    for (const json of results) {
      const header = json?.teiHeader || {};
      const bibls = new Map(asArray(header.fileDesc?.sourceDesc?.bibl).map((b) => [b?.['xml:id'], b]));
      for (const cd of asArray(header.profileDesc?.correspDesc)) items.push(csItem(cd, bibls, fallback));
    }
    const seen = (start - 1) * PAGE + pages * PAGE;

    const notice = [];
    if (start === 1 && target.place) {
      const how = { sent: 'geschrieben', received: 'empfangen' }[options.placeRole] || 'geschrieben oder empfangen';
      notice.push(`Briefe, die in ${entity.name} ${how} wurden; correspSearch erkennt den Ort über GeoNames.`);
    }
    return {
      total,
      items,
      cursor: seen < total && items.length ? { page: start + pages } : null,
      apiUrl: `${API}?${first}`,
      apiUrlLabel: 'API-Anfrage',
      portalUrl: fallback,
      notice,
    };
  },
};
