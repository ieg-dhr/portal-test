// Rijksmuseum Amsterdam: Linked-Data-APIs (ohne API-Schlüssel, CORS-fähig).
// 1. Search API (https://data.rijksmuseum.nl/search/collection) liefert nur IDs.
// 2. Jede ID wird über den PID-Resolver im Profil "dc" (Dublin Core, JSON-LD) aufgelöst.
// 3. Abbildungen kommen über IIIF (iiif.micr.io).
// Dieselben Schnittstellen nutzt auch https://github.com/kintopp/rijksmuseum-mcp-plus.

import { asArray, fetchJSON, unique } from '../lib/util.js';

const SEARCH = 'https://data.rijksmuseum.nl/search/collection';

const FIELDS = {
  title: 'Titel',
  creator: 'Künstler:in',
  description: 'Beschreibung',
  aboutActor: 'Dargestellte Person',
};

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
  options: [
    {
      key: 'field',
      label: 'Suchen in',
      type: 'select',
      default: 'all',
      choices: [['all', 'Titel, Künstler:in und Beschreibung'], ...Object.entries(FIELDS)],
    },
    { key: 'image', label: 'Nur mit Abbildung', type: 'checkbox', default: false },
  ],

  portalUrl: (q) => `https://www.rijksmuseum.nl/nl/collectie/zoeken?query=${encodeURIComponent(q)}`,

  async search({ q, from, to, options, cursor, pageSize, signal }) {
    let notice;
    if (!cursor) {
      const fields = options.field && options.field !== 'all' ? [options.field] : ['title', 'creator', 'description'];
      const pattern = creationDatePattern(from, to);
      if ((from != null || to != null) && !pattern) {
        notice = 'Zeitraum hier nicht angewendet: Das Rijksmuseum filtert nur nach einem Jahr, einem Jahrzehnt (z. B. 1640–1649) oder einem Jahrhundert (z. B. 1600–1699).';
      }
      cursor = {
        seen: new Set(),
        streams: fields.map((field) => {
          const sp = new URLSearchParams({ [field]: q });
          if (options.image) sp.set('imageAvailable', 'true');
          if (pattern) sp.set('creationDate', pattern);
          return { field, next: `${SEARCH}?${sp}`, buffer: [], total: null };
        }),
      };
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
      totalNote: single
        ? ''
        : cursor.streams.map((s) => `${FIELDS[s.field]}: ${new Intl.NumberFormat('de-DE').format(s.total ?? 0)}`).join(', '),
      items,
      cursor: hasMore(cursor) ? cursor : null,
      apiUrl: firstUrl,
      notice,
    };
  },
};
