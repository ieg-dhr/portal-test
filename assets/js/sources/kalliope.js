// Kalliope-Verbund: Nachlässe, Autographen und Verlagsarchive
// (Staatsbibliothek zu Berlin) über die SRU-Schnittstelle, Antwort in MODS 3.7.
//
// Die SRU-Schnittstelle sendet keine CORS-Header; die Seite fragt sie deshalb
// über den Proxy ab (Route /kalliope/sru). Suchsprache ist CQL; verwendet werden
// die Indizes ead.title, ead.pers, ead.geog.origin, ead.unitdate sowie
// ead.creator.gnd und ead.addressee.gnd für GND-Nummern (geprüft Dezember 2026).

import { SourceError, esc, fetchText, unique } from '../lib/util.js';
import { entityNames } from '../lib/gnd.js';

const PORTAL = 'https://kalliope-verbund.info';

/** Begriff für CQL: einfache Wörter bleiben, alles andere in Anführungszeichen. */
export function cqlTerm(s) {
  const t = String(s).trim();
  if (/^".*"$/.test(t)) return t;
  return /^[\p{L}\p{N}*?.'-]+$/u.test(t) ? t : `"${t.replace(/(["\\])/g, '\\$1')}"`;
}

/** Suchtext in Begriffe zerlegen; Phrasen in Anführungszeichen bleiben zusammen. */
function tokens(q) {
  return String(q).match(/"[^"]*"|\S+/g) || [];
}

const OPERATOR = /^(AND|OR|NOT)$/;
// Sieht der Text schon wie CQL aus (Index, Relation), wird er unverändert übergeben.
const LOOKS_LIKE_CQL = /\b(ead|eac|gi)\.[a-z.]+\s*(==|=|<|>|adj|any|all)/i;

/** Begriffe auf einen Index legen, Operatoren behalten, sonst mit AND verbinden. */
function onIndex(q, index) {
  const out = [];
  for (const tok of tokens(q)) {
    if (OPERATOR.test(tok)) { out.push(tok); continue; }
    if (out.length && !OPERATOR.test(out.at(-1))) out.push('AND');
    out.push(`${index}=${cqlTerm(tok)}`);
  }
  return out.join(' ');
}

const INDEX = { title: 'ead.title', person: 'ead.pers', place: 'ead.geog.origin' };

/**
 * CQL-Anfrage aus Suchtext, Feld, GND-Datensatz und Zeitraum.
 * Personen und Körperschaften findet Kalliope über die GND-Nummer als
 * Verfasser oder Adressat; Orte über die Namensformen als Entstehungsort.
 */
export function kalliopeQuery(q, { global = {}, from = null, to = null } = {}) {
  const field = global.field || 'all';
  const e = global.entity;
  let core;
  if (e && e.kind !== 'place' && field !== 'title') {
    core = `ead.creator.gnd==${cqlTerm(e.id)} OR ead.addressee.gnd==${cqlTerm(e.id)}`;
  } else if (e) {
    const names = entityNames(e, { order: 'natural', max: 3 });
    const index = field === 'title' ? INDEX.title : INDEX.place;
    core = (names.length ? names : [q]).map((n) => `${index}=${cqlTerm(n)}`).join(' OR ');
  } else if (LOOKS_LIKE_CQL.test(q) || field === 'all') {
    core = q.trim();
  } else {
    core = onIndex(q, INDEX[field] || 'gi.index');
  }
  const parts = [`(${core})`];
  if (from != null) parts.push(`ead.unitdate>=${from}`);
  if (to != null) parts.push(`ead.unitdate<=${to}`);
  return parts.length === 1 ? core : parts.join(' AND ');
}

/* ---------- MODS lesen ---------- */

const kids = (el, name) => [...(el?.children || [])].filter((c) => c.localName === name);
const kid = (el, name) => kids(el, name)[0];
const all = (el, name) => [...(el?.getElementsByTagNameNS('*', name) || [])];
const txt = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();

function roleOf(name) {
  const terms = all(name, 'roleTerm');
  const code = txt(terms.find((t) => t.getAttribute('type') === 'code'));
  const label = txt(terms.find((t) => t.getAttribute('type') === 'text'));
  return { code, label };
}

function titleOf(mods) {
  const ti = kids(mods, 'titleInfo').find((t) => !t.getAttribute('type')) || kid(mods, 'titleInfo');
  const title = txt(kid(ti, 'title'));
  const sub = txt(kid(ti, 'subTitle'));
  return [title, sub].filter(Boolean).join(' – ') || '(ohne Titel)';
}

function dateOf(mods) {
  const dates = kids(kid(mods, 'originInfo'), 'dateCreated');
  const verbal = dates.find((d) => !d.getAttribute('encoding'));
  if (verbal && txt(verbal)) return txt(verbal);
  const year = (d) => /^-?\d{1,4}/.exec(txt(d))?.[0];
  const start = year(dates.find((d) => d.getAttribute('point') === 'start') || dates[0]);
  const end = year(dates.find((d) => d.getAttribute('point') === 'end'));
  return start && end && start !== end ? `${start}–${end}` : start || '';
}

/** Ein MODS-Datensatz als Treffer. */
export function modsToItem(mods) {
  const creators = [];
  const addressees = [];
  const others = [];
  let holderName = '';
  for (const name of kids(mods, 'name')) {
    const label = unique(all(name, 'namePart').map(txt)).join(' ');
    if (!label) continue;
    const role = roleOf(name);
    if (role.code === 'his' || /bestandshaltend/i.test(role.label)) { holderName = label; continue; }
    if (['cre', 'aut'].includes(role.code) || /verfasser/i.test(role.label)) creators.push(label);
    else if (role.code === 'rcp' || /adressat/i.test(role.label)) addressees.push(label);
    else others.push(role.label ? `${label} (${role.label})` : label);
  }
  let people = creators.join('; ');
  if (addressees.length) people = `${people ? `${people} ` : ''}an ${addressees.join('; ')}`;

  const location = kid(mods, 'location');
  const host = kids(mods, 'relatedItem').find((r) => r.getAttribute('type') === 'host');
  const hostTitle = txt(kid(kid(host, 'titleInfo'), 'title'));
  const holder = txt(kid(location, 'physicalLocation')) || holderName;
  const place = all(kid(mods, 'originInfo'), 'placeTerm').map(txt).find((p) => p && !/^(ohne ort|o\.\s?o\.?|s\.\s?l\.?|\[?ohne ort\]?)$/i.test(p) && !/^ohne ort/i.test(p)) || '';
  const genres = unique(kids(mods, 'genre').map(txt)).slice(0, 3);
  const extent = txt(kid(kid(mods, 'physicalDescription'), 'extent'));
  const id = txt(kids(mods, 'identifier').find((i) => i.getAttribute('type') === 'uri'))
    || (txt(all(mods, 'recordIdentifier')[0]) ? `${PORTAL}/${txt(all(mods, 'recordIdentifier')[0])}` : '');
  const abstract = txt(kid(mods, 'abstract'));

  return {
    title: titleOf(mods),
    subtitle: [...genres, extent].filter(Boolean).join(', '),
    // Wie bei Briefen üblich: Ort und Datum zusammen („Wittenberg, 14.05.1521“).
    date: [place, dateOf(mods)].filter(Boolean).join(', '),
    people: [people, ...others.slice(0, 2)].filter(Boolean),
    holder,
    ref: txt(kid(location, 'shelfLocator')),
    context: hostTitle && hostTitle !== holder ? hostTitle : '',
    snippet: abstract.length > 240 ? `${abstract.slice(0, 237)} …` : abstract,
    url: id.replace(/^http:\/\//, 'https://'),
  };
}

/** SRU-Antwort lesen: Gesamtzahl, Treffer, Fehlermeldung. */
export function parseKalliope(doc) {
  const diag = all(doc, 'diagnostic')[0];
  if (diag) {
    const message = txt(all(diag, 'message')[0]);
    const details = txt(all(diag, 'details')[0]);
    throw new SourceError(`Kalliope kann die Anfrage nicht ausführen: ${message || 'unbekannter Fehler'}${details ? ` (${details})` : ''}.`);
  }
  const countEl = all(doc, 'numberOfRecords')[0];
  if (!countEl) throw new SourceError('Die Antwort von Kalliope hat ein unbekanntes Format.');
  const items = all(doc, 'mods').map(modsToItem);
  return { total: Number.parseInt(txt(countEl), 10) || 0, items };
}

export const kalliopeSource = {
  id: 'kalliope',
  name: 'Kalliope-Verbund',
  short: 'Kalliope',
  description: 'Nachlässe, Briefe, Autographen und Verlagsarchive aus Bibliotheken, Archiven und Museen (Verbundkatalog der Staatsbibliothek zu Berlin).',
  homepage: 'https://kalliope-verbund.info/',
  dateSupport: 'full',
  dateBasis: 'Laufzeit',
  options: [],
  support: {
    fields: { title: true, person: true, place: true },
  },

  portalUrl: (q) => `${PORTAL}/de/query?${new URLSearchParams({ q })}`,

  async search({ q, from, to, cursor, pageSize, signal, config, global = {} }) {
    const proxy = String(config?.proxy || '').replace(/\/+$/, '');
    if (!proxy) {
      return {
        total: null,
        items: [],
        cursor: null,
        status: 'linkout',
        notice: 'Die SRU-Schnittstelle von Kalliope erlaubt keine Abfragen von anderen Websites aus. Mit dem Proxy aus dem Repository erscheinen die Treffer hier; bis dahin öffnet sich die Suche im Katalog.',
        links: [{ label: `„${q}“ in Kalliope suchen`, url: this.portalUrl(q) }],
      };
    }
    const start = cursor?.start ?? 1;
    const query = kalliopeQuery(q, { global, from, to });
    const params = new URLSearchParams({
      version: '1.2',
      operation: 'searchRetrieve',
      query,
      startRecord: String(start),
      maximumRecords: String(pageSize),
      recordSchema: 'mods37',
    });
    const xml = await fetchText(`${proxy}/kalliope/sru?${params}`, { signal, timeout: 40000 });
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const { total, items } = parseKalliope(doc);
    const next = start + items.length;

    const notices = [];
    if (global.entity && start === 1) {
      notices.push(global.entity.kind === 'place' || global.field === 'title'
        ? 'Gesucht wird nach den Namensformen aus der GND.'
        : 'Gesucht wird nach der GND-Nummer: Briefe und Schriften von und an diese Person oder Körperschaft.');
    }
    return {
      total,
      items: items.map(({ snippet, ...rest }) => ({ ...rest, snippetHtml: snippet ? esc(snippet) : '' })),
      cursor: next <= total && items.length ? { start: next } : null,
      apiUrl: `${PORTAL}/sru?${params}`,
      notice: notices,
    };
  },
};
