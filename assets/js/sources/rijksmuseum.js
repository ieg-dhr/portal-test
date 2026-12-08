// Rijksmuseum Amsterdam: Linked-Data-APIs (ohne API-Schlüssel, CORS-fähig).
// 1. Search API (https://data.rijksmuseum.nl/search/collection) liefert nur IDs.
// 2. Jede ID wird über den PID-Resolver im Profil "dc" (Dublin Core, JSON-LD) aufgelöst.
// 3. Abbildungen kommen über IIIF (iiif.micr.io).
// Dieselben Schnittstellen nutzt auch https://github.com/kintopp/rijksmuseum-mcp-plus.

import { asArray, fetchJSON, unique } from '../lib/util.js';
import { entityNames } from '../lib/gnd.js';

const SEARCH = 'https://data.rijksmuseum.nl/search/collection';

const FIELDS = {
  title: 'Titel',
  creator: 'Künstler:in',
  description: 'Beschreibung',
  aboutActor: 'Dargestellte Person',
};

// Felder der Search API je Suchfeld der Seite. Eine Ortssuche bietet die API nicht.
const FIELD_SETS = {
  all: ['title', 'creator', 'description'],
  title: ['title'],
  person: ['creator', 'aboutActor'],
};
// Objektarten für „Bilder“ (Parameter type, je Abfrage ein Wert).
const IMAGE_TYPES = ['painting', 'print', 'drawing', 'photograph'];
const MAX_STREAMS = 8;

/** Alle Kombinationen aus Feld, Suchwort und Objektart, höchstens MAX_STREAMS. */
function plan(fields, terms, types) {
  let t = terms;
  let f = fields;
  const size = () => f.length * t.length * types.length;
  if (size() > MAX_STREAMS) t = t.slice(0, Math.max(1, Math.floor(MAX_STREAMS / (f.length * types.length))));
  if (size() > MAX_STREAMS) f = f.slice(0, Math.max(1, Math.floor(MAX_STREAMS / (t.length * types.length))));
  const out = [];
  for (const type of types) for (const term of t) for (const field of f) out.push({ field, term, type });
  return out.slice(0, MAX_STREAMS);
}

function pickText(value, prefer = ['en', 'nl']) {
  const list = asArray(value);
  if (!list.length) return '';
  const plain = list.find((v) => typeof v === 'string');
  for (const lang of prefer) {
    const hit = list.find((v) => v && v['@language'] === lang);
    if (hit) return hit['@value'];
  }
  if (plain) return plain;
  const obj = list[0];
  if (obj && typeof obj === 'object') {
    if (obj['@value']) return obj['@value'];
    if (obj.title) return pickText(obj.title, prefer);
  }
  return '';
}

/** Zeitraum in das Wildcard-Format der Search API übersetzen (1642, 164?, 16??). */
function creationDatePattern(from, to) {
  if (from == null || to == null || from < 0 || to < 0) return null;
  if (from === to) return String(from);
  if (Math.floor(from / 10) === Math.floor(to / 10) && from % 10 === 0 && to % 10 === 9) {
    return `${Math.floor(from / 10)}?`;
  }
  if (Math.floor(from / 100) === Math.floor(to / 100) && from % 100 === 0 && to % 100 === 99) {
    return `${Math.floor(from / 100)}??`;
  }
  return null;
}

async function loadPage(stream, signal) {
  const json = await fetchJSON(stream.next, { signal });
  stream.buffer.push(...asArray(json.orderedItems).map((o) => o.id).filter(Boolean));
  stream.total = json.partOf?.totalItems ?? stream.total ?? 0;
  stream.next = json.next?.id || null;
}

async function takeIds(cursor, n, signal) {
  const out = [];
  while (out.length < n) {
    let progressed = false;
    for (const s of cursor.streams) {
      while (s.buffer.length && cursor.seen.has(s.buffer[0])) s.buffer.shift();
      if (s.buffer.length && out.length < n) {
        const id = s.buffer.shift();
        cursor.seen.add(id);
        out.push(id);
        progressed = true;
      }
    }
    if (!progressed) {
      const pending = cursor.streams.filter((s) => !s.buffer.length && s.next);
      if (!pending.length) break;
      await Promise.all(pending.map((s) => loadPage(s, signal)));
    }
  }
  return out;
}

const hasMore = (cursor) =>
  cursor.streams.some((s) => s.next || s.buffer.some((id) => !cursor.seen.has(id)));

async function resolveObject(pid, signal) {
  const j = await fetchJSON(`${pid}?_profile=dc`, { signal, timeout: 20000 });
  const relation = asArray(j.relation).map((r) => r?.['@id'] || '').find((u) => u.includes('iiif'));
  return {
    title: pickText(j.title) || '(ohne Titel)',
    subtitle: pickText(asArray(j.type)[0]?.title),
    date: typeof j.date === 'string' ? j.date : pickText(j.date),
    people: unique(asArray(j.creator).map((c) => pickText(c?.title))).slice(0, 3),
    place: unique(asArray(j.coverage).map((c) => pickText(c?.title))).slice(0, 2).join(', '),
    ref: pickText(j.identifier),
    holder: 'Rijksmuseum',
    thumb: relation ? relation.replace('/full/max/', '/full/!240,240/') : '',
    url: j['@id'] || pid,
  };
}

export const rijksmuseumSource = {
  id: 'rijks',
  name: 'Rijksmuseum Amsterdam',
  short: 'Rijksmuseum',
  description: 'Sammlung des Rijksmuseums über die Linked-Data-APIs; Erschließung überwiegend niederländisch.',
  homepage: 'https://data.rijksmuseum.nl/',
  dateSupport: 'partial',
  options: [],
  support: {
    fields: { title: true, person: true },
    digital: 'filter',
    genres: { bild: 'filter', archiv: 'none', schrift: 'none', zeitung: 'none' },
  },

  portalUrl: (q) => `https://www.rijksmuseum.nl/nl/collectie/zoeken?query=${encodeURIComponent(q)}`,

  async search({ q, from, to, cursor, pageSize, signal, global = {} }) {
    let notice;
    if (!cursor) {
      let fields = FIELD_SETS[global.field] || FIELD_SETS.all;
      let terms = [q];
      if (global.entity) {
        // Die API vergleicht Namen wortweise, „Stuyvesant, Petrus“ = „Petrus Stuyvesant“.
        terms = entityNames(global.entity, { order: 'natural', max: 3 });
        if (!terms.length) terms = [q];
        if (!global.field || global.field === 'all') fields = ['creator', 'aboutActor', 'title', 'description'];
      }
      const types = global.genre === 'bild' ? IMAGE_TYPES : [null];
      const pattern = creationDatePattern(from, to);
      if ((from != null || to != null) && !pattern) {
        notice = 'Zeitraum hier nicht angewendet: Das Rijksmuseum filtert nur nach einem Jahr, einem Jahrzehnt (z. B. 1640–1649) oder einem Jahrhundert (z. B. 1600–1699).';
      }
      cursor = {
        seen: new Set(),
        streams: plan(fields, terms, types).map(({ field, term, type }) => {
          const sp = new URLSearchParams({ [field]: term });
          if (type) sp.set('type', type);
          if (global.digital) sp.set('imageAvailable', 'true');
          if (pattern) sp.set('creationDate', pattern);
          return { field, next: `${SEARCH}?${sp}`, buffer: [], total: null };
        }),
      };
      cursor.byField = types.length === 1 && terms.length === 1;
    }
    const firstUrl = cursor.firstUrl || cursor.streams[0].next;
    cursor.firstUrl = firstUrl;

    const ids = await takeIds(cursor, pageSize, signal);
    const settled = await Promise.allSettled(ids.map((id) => resolveObject(id, signal)));
    if (signal?.aborted) throw new DOMException('Abgebrochen', 'AbortError');
    const items = settled.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    if (ids.length && !items.length) {
      throw settled[0].reason;
    }

    const totals = cursor.streams.map((s) => s.total ?? 0);
    const single = cursor.streams.length === 1;
    return {
      total: single ? totals[0] : Math.max(...totals),
      totalApprox: !single && totals.filter((t) => t > 0).length > 1,
      totalNote: single || !cursor.byField
        ? ''
        : cursor.streams.map((s) => `${FIELDS[s.field]}: ${new Intl.NumberFormat('de-DE').format(s.total ?? 0)}`).join(', '),
      items,
      cursor: hasMore(cursor) ? cursor : null,
      apiUrl: firstUrl,
      notice,
    };
  },
};
