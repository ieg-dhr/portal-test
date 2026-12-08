// Dutch Atlantic Sources (https://dutchatlanticsources.com/en)
// Transkribierte Quellen der Westindischen Compagnie und der niederländischen
// Atlantikwelt, über den MCP-Server des Projekts:
//   https://mcp.dutchatlanticsources.com/mcp  (ohne Konto, nur lesend)
//
// Der MCP-Server lehnt Anfragen aus Browsern ab („Origin not allowed“).
// Die Seite spricht ihn deshalb über den Proxy im Ordner proxy/ an
// (Route /das/mcp). Ohne Proxy zeigt der Abschnitt Links ins Portal.
//
// Parameter und Antwortformat der Werkzeuge liest der Adapter zur Laufzeit
// aus (tools/list) und erkennt gängige Formate (strukturierte Ergebnisse,
// JSON im Text, Markdown mit Dokument-Links).

import { asArray, esc, SourceError, unique } from '../lib/util.js';
import { createMcpClient } from '../lib/mcp.js';
import { entityNames, entitySurnames } from '../lib/gnd.js';

const BASE = 'https://dutchatlanticsources.com/en';
const TOOLS = { transcripts: 'search_transcripts', metadata: 'search_metadata' };

/**
 * Suchtext für einen GND-Datensatz. In den Transkriptionen stehen Personen meist
 * nur mit Familiennamen; Orte und Körperschaften mit ihren Namensformen als Phrasen.
 */
function entityQuery(entity, toolName) {
  if (toolName === TOOLS.metadata) return entityNames(entity, { order: 'natural', max: 1 })[0] || entity.name;
  if (entity.kind === 'person') return entitySurnames(entity, 4).join(' OR ');
  return entityNames(entity, { order: 'natural', max: 4 }).map((n) => `"${n.replace(/"/g, '')}"`).join(' OR ');
}

const transcriptionsUrl = (q) => `${BASE}/search-transcriptions?${new URLSearchParams({ keywords: q })}`;
const metadataUrl = (q) => `${BASE}/search-database?${new URLSearchParams({ query: q })}`;

const clients = new Map();
function client(proxy) {
  const endpoint = `${proxy}/das/mcp`;
  if (!clients.has(endpoint)) clients.set(endpoint, createMcpClient(endpoint));
  return clients.get(endpoint);
}

/* ---------- Werkzeugparameter erkennen ---------- */

function argumentPlan(schema) {
  const props = schema?.properties || {};
  const names = Object.keys(props);
  const pick = (candidates) => {
    for (const c of candidates) {
      const hit = names.find((n) => n.toLowerCase() === c);
      if (hit) return hit;
    }
    return null;
  };
  const stringKeys = names.filter((n) => [].concat(props[n]?.type).includes('string'));
  return {
    props,
    query: pick(['query', 'q', 'keywords', 'search', 'term', 'text', 'search_term', 'searchterm'])
      || asArray(schema?.required).find((k) => stringKeys.includes(k)) || stringKeys[0] || 'query',
    limit: pick(['limit', 'max_results', 'maxresults', 'size', 'page_size', 'pagesize', 'per_page', 'rows', 'n', 'count', 'top_k']),
    offset: pick(['offset', 'start', 'skip']),
    page: pick(['page', 'page_number', 'pagenumber']),
    from: pick(['year_start', 'year_from', 'from_year', 'start_year', 'yearfrom', 'date_from', 'date_start', 'start_date', 'min_year', 'from_date']),
    to: pick(['year_end', 'year_to', 'to_year', 'end_year', 'yearto', 'date_to', 'date_end', 'end_date', 'max_year', 'to_date']),
    fuzzy: pick(['fuzzy']),
    sortBy: pick(['sortby', 'sort_by']),
    sortOrder: pick(['sortorder', 'sort_order']),
    types: pick(['types']),
  };
}

function dateValue(prop, year, end) {
  const type = [].concat(prop?.type);
  if (type.includes('integer') || type.includes('number')) {
    let y = year;
    if (prop?.maximum != null) y = Math.min(y, prop.maximum);
    if (prop?.minimum != null) y = Math.max(y, prop.minimum);
    return y;
  }
  const isDate = prop?.format === 'date' || /date/i.test(prop?.description || '') || /\d{4}-\d\d/.test(prop?.description || '');
  return isDate ? `${String(year).padStart(4, '0')}-${end ? '12-31' : '01-01'}` : String(year);
}

function buildArguments(plan, { q, from, to, pageSize, offset, options = {}, filters = [] }) {
  const variant = filters.find((f) => f.field === 'variant')?.value;
  const args = { [plan.query]: variant || q };
  const allowed = (key, value) => !plan.props[key]?.enum || plan.props[key].enum.includes(value);
  if (plan.fuzzy && options.fuzzy && options.fuzzy !== 'off' && allowed(plan.fuzzy, options.fuzzy)) args[plan.fuzzy] = options.fuzzy;
  if (plan.sortBy && options.sort && options.sort !== 'relevance') {
    args[plan.sortBy] = 'source_date';
    if (plan.sortOrder) args[plan.sortOrder] = options.sort === 'date_desc' ? 'desc' : 'asc';
  }
  const types = filters.filter((f) => f.field === 'types').map((f) => f.value);
  if (plan.types && types.length) args[plan.types] = types;
  let size = pageSize;
  if (plan.limit) {
    const max = plan.props[plan.limit]?.maximum;
    size = max ? Math.min(pageSize, max) : pageSize;
    args[plan.limit] = size;
  }
  let paging = false;
  if (plan.offset) { args[plan.offset] = offset; paging = true; } else if (plan.page && plan.limit) {
    args[plan.page] = Math.floor(offset / size) + 1;
    paging = true;
  }
  let dateApplied = false;
  if (from != null && plan.from) { args[plan.from] = dateValue(plan.props[plan.from], from, false); dateApplied = true; }
  if (to != null && plan.to) { args[plan.to] = dateValue(plan.props[plan.to], to, true); dateApplied = true; }
  return { args, size, paging, dateApplied };
}

/* ---------- Antworten auswerten ---------- */

const LIST_KEYS = ['results', 'hits', 'documents', 'items', 'matches', 'records', 'pages', 'data', 'actors', 'places'];
const TOTAL_KEYS = ['total', 'total_hits', 'totalhits', 'total_results', 'totalresults', 'num_found', 'numfound', 'hits_total', 'total_documents', 'count'];

function findList(value, depth = 0) {
  if (depth > 4 || value == null) return null;
  if (Array.isArray(value)) return value.some((v) => v && typeof v === 'object' && !Array.isArray(v)) ? value : null;
  if (typeof value !== 'object') return null;
  const keys = Object.keys(value);
  const ordered = [...keys.filter((k) => LIST_KEYS.includes(k.toLowerCase())), ...keys.filter((k) => !LIST_KEYS.includes(k.toLowerCase()))];
  for (const k of ordered) {
    const found = findList(value[k], depth + 1);
    if (found) return found;
  }
  return null;
}

function findTotal(value, depth = 0) {
  if (depth > 3 || !value || typeof value !== 'object' || Array.isArray(value)) return null;
  for (const [k, v] of Object.entries(value)) {
    if (!TOTAL_KEYS.includes(k.toLowerCase())) continue;
    if (typeof v === 'number') return v;
    if (v && typeof v.value === 'number') return v.value; // Elasticsearch: { total: { value } }
  }
  for (const v of Object.values(value)) {
    const t = findTotal(v, depth + 1);
    if (t != null) return t;
  }
  return null;
}

/** Wert aus einem Treffer lesen, auch aus verschachtelten Objekten wie document oder metadata. */
function field(obj, names) {
  const scopes = [obj, obj?.document, obj?.metadata, obj?.doc, obj?.source].filter((s) => s && typeof s === 'object');
  for (const scope of scopes) {
    for (const [k, v] of Object.entries(scope)) {
      if (!names.includes(k.toLowerCase()) || v == null || v === '') continue;
      if (Array.isArray(v)) {
        const parts = v.map((x) => (typeof x === 'object' ? x?.name || x?.label || x?.title || '' : String(x))).filter(Boolean);
        if (parts.length) return parts;
      } else if (typeof v === 'object') {
        const s = v.name || v.label || v.title || v.value;
        if (s) return String(s);
      } else {
        return String(v);
      }
    }
  }
  return '';
}
const text = (v) => (Array.isArray(v) ? v.join('; ') : v || '');

/** Hervorhebungen (<em>, <mark>, **…**) in sichere <mark>-Auszeichnung umwandeln. */
export function markSnippet(raw, max = 420) {
  let s = String(raw || '').replace(/\s+/g, ' ').trim();
  if (s.length > max) s = `${s.slice(0, max).replace(/\s\S*$/, '')} …`;
  return esc(s)
    .replace(/&lt;(em|mark|b|strong)&gt;(.*?)&lt;\/\1&gt;/g, '<mark>$2</mark>')
    .replace(/\*\*(.+?)\*\*/g, '<mark>$1</mark>')
    .replace(/&lt;\/?(em|mark|b|strong)&gt;/g, '');
}

function objectUrl(obj) {
  const url = field(obj, ['url', 'link', 'source_url', 'das_url', 'permalink', 'href', 'document_url', 'web_url']);
  if (url && /^https?:\/\//.test(url)) return url;
  const id = field(obj, ['document_id', 'doc_id', 'documentid', 'actor_id', 'place_id', 'id']);
  if (!id) return '';
  if (/^actor_/.test(id)) return `${BASE}/actor/${id}`;
  if (/^place_/.test(id)) return `${BASE}/place/${id}`;
  return /^\d+$/.test(id) ? `${BASE}/document/${id}` : '';
}

function mapObject(obj) {
  const snippet = field(obj, ['snippet', 'snippets', 'highlight', 'highlights', 'excerpt', 'context', 'fragment', 'match', 'matches', 'kwic']);
  const page = field(obj, ['page', 'page_number', 'scan', 'scan_number', 'folio']);
  const type = field(obj, ['type', 'document_type', 'genre', 'kind', 'doc_type']);
  return {
    title: text(field(obj, ['title', 'document_title', 'doc_title', 'name', 'label', 'summary', 'description'])).slice(0, 300) || '(ohne Titel)',
    subtitle: [text(type), page ? `Scan ${text(page)}` : ''].filter(Boolean).join(', '),
    date: text(field(obj, ['date', 'date_display', 'date_text', 'datum', 'year', 'period', 'dates'])),
    people: unique([
      ...[].concat(field(obj, ['authors', 'author', 'sender', 'creator', 'creators'])),
      ...[].concat(field(obj, ['addressee', 'addressees', 'recipient', 'recipients'])),
    ]).slice(0, 3),
    place: text(field(obj, ['place', 'places', 'location', 'place_of_writing'])),
    holder: text(field(obj, ['repository', 'archive', 'archive_name', 'institution', 'holding'])),
    ref: text(field(obj, ['inventory', 'inventory_number', 'reference', 'signature', 'call_number', 'archival_reference', 'source_reference'])),
    snippetHtml: snippet ? markSnippet(Array.isArray(snippet) ? snippet.join(' … ') : snippet) : '',
    url: objectUrl(obj),
  };
}

const DOC_URL = /https:\/\/dutchatlanticsources\.com\/[a-z]{2}\/(?:document|actor|place|scan)\/[^\s)\]>|"]+/;

/** Rückfall: Markdown-Text in Treffer zerlegen (ein Treffer je Dokument-Link). */
function parseMarkdown(md) {
  const items = [];
  const blocks = String(md).split(/\n\s*\n|\n(?=#{1,4} |\d+\.\s|[-*] )/);
  for (const block of blocks) {
    const url = (DOC_URL.exec(block) || [])[0];
    if (!url) continue;
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const clean = (l) => l.replace(/^#+\s*/, '').replace(/^\d+\.\s*/, '').replace(/^[-*>]\s*/, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(DOC_URL, '').replace(/[|]+/g, ' ').trim();
    const title = clean(lines[0]) || url;
    const rest = lines.slice(1).map(clean).filter(Boolean).join(' ');
    const date = (/\b(1[5-8]\d\d(?:-\d\d(?:-\d\d)?)?)\b/.exec(block) || [])[1] || '';
    items.push({ title: title.replace(/\*\*/g, '').slice(0, 300), date, snippetHtml: rest ? markSnippet(rest) : '', url });
  }
  return items;
}

/* ---------- Antwortformat des DAS-MCP-Servers (structuredContent) ---------- */

const names = (v) => String(v || '').split(/\s*;\s*/).filter(Boolean);
function correspondents(r) {
  const a = names(r.authors).join('; ');
  const b = names(r.addressees).join('; ');
  if (a && b) return [`${a} an ${b}`];
  if (a) return [`von ${a}`];
  if (b) return [`an ${b}`];
  return [];
}

/** Treffertext: Kontext vor und nach dem Fundwort, auf eine lesbare Länge gekürzt. */
function transcriptSnippet(r) {
  const clean = (t) => String(t || '').replace(/<b>(.*?)<\/b>/gi, '**$1**').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ');
  let before = clean(r.context_before);
  let after = clean(r.context_after);
  if (before.length > 200) before = `… ${before.slice(-200).replace(/^\S*\s/, '')}`;
  if (after.length > 200) after = `${after.slice(0, 200).replace(/\s\S*$/, '')} …`;
  const word = r.matched_word || r.keyword || '';
  // Der Server liefert Kontext und Fundwort getrennt; Leerzeichen an den Nahtstellen ergänzen.
  const gapBefore = before && !/\s$/.test(before) ? ' ' : '';
  const gapAfter = after && !/^[\s,.;:!?)\]]/.test(after) ? ' ' : '';
  return markSnippet(`${before}${word ? `${gapBefore}**${word}**${gapAfter}` : ''}${after}`, 1000);
}

/** 1657-05-16 → 16.05.1657, 1657-11-00 → 11.1657, 1640-00-00 → 1640 */
function dasDate(value) {
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(value || '');
  if (!m) return value || '';
  if (m[2] === '00') return m[1];
  if (m[3] === '00') return `${m[2]}.${m[1]}`;
  return `${m[3]}.${m[2]}.${m[1]}`;
}

const describe = (r) => r.source_description_en || r.source_description || '';
const docRef = (r) => [r.repository_name ? '' : r.repository_id, r.collection_id, r.inventory_number ? `Inv.-Nr. ${r.inventory_number}` : '']
  .filter(Boolean).join(', ');

function mapTranscriptHit(r, sourceUrl, q) {
  return {
    title: describe(r) || `Dokument ${r.doc_id}`,
    subtitle: [r.source_type, r.scan_number ? `Scan ${r.scan_number}` : ''].filter(Boolean).join(', '),
    date: r.source_date ? dasDate(r.source_date) : [r.source_startdate, r.source_enddate].filter(Boolean).map(dasDate).join('–'),
    people: correspondents(r),
    place: r.place_name || '',
    holder: r.repository_name || '',
    ref: docRef(r),
    context: r.collection_name || '',
    snippetHtml: transcriptSnippet(r),
    url: sourceUrl || `${BASE}/document/${r.doc_id}?${new URLSearchParams({ scan_id: r.transcript_id, keyword: q })}`,
  };
}

function mapMetadataHit(r, sourceUrl) {
  if (r.type === 'actor' || r.type === 'place') {
    const count = Number(r.document_count);
    return {
      title: r.fullname || r.name || r.id,
      subtitle: r.type === 'actor' ? 'Person oder Institution' : 'Ort',
      context: count ? `in ${new Intl.NumberFormat('de-DE').format(count)} ${count === 1 ? 'Dokument' : 'Dokumenten'}` : '',
      url: sourceUrl || `${BASE}/${r.type}/${r.id}`,
    };
  }
  return {
    title: describe(r) || `Dokument ${r.doc_id}`,
    subtitle: [r.document_type || r.source_type, Number(r.has_transcripts) === 0 ? 'noch nicht transkribiert' : ''].filter(Boolean).join(', '),
    date: dasDate(r.source_date),
    people: correspondents(r),
    place: r.place_name || '',
    holder: r.repository_name || '',
    ref: docRef(r),
    url: sourceUrl || `${BASE}/document/${r.doc_id}`,
  };
}

function parseDas(toolName, result, q) {
  const sc = result?.structuredContent;
  if (!sc || sc.data == null) return null;
  const urls = asArray(sc.sourceUrls);
  if (toolName === 'search_transcripts') {
    const parts = asArray(sc.data);
    const main = parts.find((p) => p && Array.isArray(p.results));
    if (!main) return null;
    const variants = parts.flatMap((p) => asArray(p?.words)).flatMap((w) => asArray(w?.variants)).filter((v) => v?.text);
    return {
      items: main.results.map((r, i) => mapTranscriptHit(r, urls[i], q)),
      total: main.total ?? sc.pagination?.totalResults ?? null,
      totalNote: main.totalDocuments ? `in ${new Intl.NumberFormat('de-DE').format(main.totalDocuments)} Dokumenten` : '',
      hasMore: sc.pagination?.hasMore,
      facets: variants.length
        ? [{ field: 'variant', single: true, label: 'Andere Schreibweisen im Bestand (Seiten)', activeLabel: 'Gesucht als', values: variants.map((v) => ({ value: v.text, label: v.text, count: Number(v.pages) || 0 })) }]
        : [],
    };
  }
  if (toolName === 'search_metadata') {
    const data = sc.data;
    if (!Array.isArray(data?.results)) return null;
    const f = data.facets || {};
    const typeValues = [['actor', 'Personen und Institutionen', f.actors], ['place', 'Orte', f.places], ['document', 'Dokumente', f.documents]]
      .filter(([, , n]) => Number(n) > 0)
      .map(([value, label, count]) => ({ value, label, count: Number(count) }));
    return {
      items: data.results.map((r, i) => mapMetadataHit(r, urls[i])),
      total: data.totalCount ?? sc.pagination?.totalResults ?? null,
      hasMore: sc.pagination?.hasMore,
      facets: typeValues.length > 1 ? [{ field: 'types', label: 'Art', values: typeValues }] : [],
    };
  }
  return null;
}

function parseResult(result) {
  const texts = asArray(result?.content).filter((c) => c?.type === 'text').map((c) => c.text);
  let data = result?.structuredContent;
  if (!data) {
    for (const t of texts) {
      try { data = JSON.parse(t); break; } catch { /* kein JSON */ }
    }
  }
  const joined = texts.join('\n\n');
  if (data) {
    const list = findList(data);
    if (list) return { items: list.filter((o) => o && typeof o === 'object').map(mapObject), total: findTotal(data), raw: '' };
  }
  const items = parseMarkdown(joined);
  const totalMatch = /([\d.,]+)\s+(?:results|hits|matches|documents|pages|treffer)/i.exec(joined);
  return {
    items,
    total: totalMatch ? Number(totalMatch[1].replace(/[.,]/g, '')) : null,
    raw: items.length ? '' : joined,
  };
}

/* ---------- Adapter ---------- */

export const dutchAtlanticSource = {
  id: 'das',
  name: 'Dutch Atlantic Sources',
  short: 'Dutch Atlantic',
  description: 'Transkribierte Quellen der Westindischen Compagnie und der niederländischen Atlantikwelt, 17. und 18. Jahrhundert.',
  homepage: BASE,
  dateSupport: 'partial',
  options: [
    {
      key: 'tool',
      label: 'Suchen in',
      when: (o, g) => g?.field !== 'title',
      type: 'select',
      default: 'transcripts',
      resetsFilters: true,
      choices: [['transcripts', 'Transkriptionen (Volltext)'], ['metadata', 'Personen, Orten und Dokumentbeschreibungen']],
    },
    {
      key: 'fuzzy',
      label: 'Schreibweisen',
      type: 'select',
      default: 'off',
      when: (o, g) => o.tool !== 'metadata' && g?.field !== 'title',
      choices: [['off', 'genau wie eingegeben'], ['spelling', 'alle bekannten Schreibweisen'], ['medium', 'bis 1 Buchstabe abweichend'], ['high', 'bis 2 Buchstaben abweichend']],
    },
    {
      key: 'sort',
      label: 'Sortierung',
      type: 'select',
      default: 'relevance',
      when: (o, g) => o.tool !== 'metadata' && g?.field !== 'title',
      choices: [['relevance', 'Relevanz'], ['date_asc', 'Datum, älteste zuerst'], ['date_desc', 'Datum, neueste zuerst']],
    },
  ],

  portalUrl: transcriptionsUrl,

  support: {
    // „Titel“ sucht in den Beschreibungen der Dokumente (search_metadata, Art „document“).
    fields: { title: true },
    digital: 'all',
    genres: { archiv: 'all', schrift: 'none', bild: 'none', objekt: 'none', zeitung: 'none' },
  },

  async search({ q, from, to, options, filters = [], cursor, pageSize, signal, config, global = {} }) {
    const proxy = (config?.proxy || '').replace(/\/+$/, '');
    if (!proxy) {
      return {
        total: null,
        items: [],
        cursor: null,
        status: 'linkout',
        notice: 'Der MCP-Server von Dutch Atlantic Sources nimmt keine Anfragen aus Browsern an. Für Treffer auf dieser Seite muss der Proxy aus dem Repository eingerichtet werden. Bis dahin öffnet sich die Suche im Portal.',
        links: [
          { label: `„${q}“ in den Transkriptionen suchen`, url: transcriptionsUrl(q) },
          { label: `„${q}“ in Personen, Orten und Dokumenten suchen`, url: metadataUrl(q) },
        ],
      };
    }

    const mcp = client(proxy);
    const toolKey = global.field === 'title' ? 'metadata' : options.tool;
    const wanted = TOOLS[toolKey] || TOOLS.transcripts;
    const tools = await mcp.listTools({ signal });
    const tool = tools.find((t) => t.name === wanted)
      || tools.find((t) => t.name.includes(toolKey === 'metadata' ? 'metadata' : 'transcri'));
    if (!tool) throw new SourceError(`Der MCP-Server bietet das Werkzeug „${wanted}“ nicht (mehr) an.`);

    const plan = argumentPlan(tool.inputSchema);
    const offset = cursor?.offset ?? 0;
    const text = global.entity ? entityQuery(global.entity, tool.name) : q;
    // Im Feld „Titel“ nur Dokumente, keine Personen und Orte (sofern nicht schon gefiltert).
    const toolFilters = global.field === 'title' && !filters.some((f) => f.field === 'types')
      ? [...filters, { field: 'types', value: 'document' }]
      : filters;
    const { args, size, paging, dateApplied } = buildArguments(plan, { q: text, from, to, pageSize, offset, options, filters: toolFilters });
    const result = await mcp.callTool(tool.name, args, { signal, timeout: 45000 });
    if (result?.isError) {
      const message = asArray(result.content).map((c) => c?.text).filter(Boolean).join(' ').slice(0, 300);
      throw new SourceError(message || 'Das Werkzeug des MCP-Servers meldet einen Fehler.');
    }

    const parsed = parseDas(tool.name, result, args[plan.query]) || parseResult(result);
    const notices = [];
    if ((from != null || to != null) && !dateApplied) notices.push(tool.name === TOOLS.metadata
      ? 'Zeitraum hier nicht angewendet: Die Suche in Personen, Orten und Dokumentbeschreibungen kennt keinen Zeitfilter.'
      : 'Zeitraum hier nicht angewendet: Das Werkzeug bietet keinen Zeitfilter an.');
    if (parsed.raw) notices.push('Die Antwort des MCP-Servers ließ sich nicht in einzelne Treffer zerlegen; sie steht unten im Wortlaut.');
    if (global.field === 'title') notices.push('Im Feld „Titel“ durchsucht Dutch Atlantic Sources die Beschreibungen der Dokumente.');
    if (global.entity && tool.name === TOOLS.transcripts) {
      notices.push(`Mit dem GND-Datensatz wird im Text der Transkriptionen nach ${text} gesucht. Weitere historische Schreibweisen bezieht die Option „Schreibweisen“ ein.`);
    }
    if (global.digitalRequested && tool.name === TOOLS.metadata) {
      notices.push('„Nur mit Digitalisat“ gilt hier nicht: Die Suche in Personen, Orten und Dokumentbeschreibungen lässt sich nicht danach eingrenzen.');
    }

    const more = paging && parsed.items.length > 0 && (parsed.hasMore != null
      ? parsed.hasMore
      : parsed.items.length >= size && (parsed.total == null || offset + parsed.items.length < parsed.total));
    return {
      total: parsed.total ?? (offset === 0 && !more ? parsed.items.length : null),
      totalNote: parsed.totalNote || '',
      facets: offset === 0 ? parsed.facets : undefined,
      items: parsed.items,
      cursor: more ? { offset: offset + parsed.items.length } : null,
      notice: notices.join(' '),
      raw: parsed.raw,
      apiQuery: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: tool.name, arguments: args } }, null, 2),
      apiQueryLabel: 'MCP-Aufruf kopieren',
    };
  },
};

// Für Tests
export const dasInternals = { argumentPlan, buildArguments, parseResult, parseMarkdown, parseDas };
