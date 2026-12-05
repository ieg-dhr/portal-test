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

const BASE = 'https://dutchatlanticsources.com/en';
const TOOLS = { transcripts: 'search_transcripts', metadata: 'search_metadata' };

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
    from: pick(['date_from', 'year_from', 'from_year', 'start_year', 'yearfrom', 'date_start', 'start_date', 'min_year', 'from_date']),
    to: pick(['date_to', 'year_to', 'to_year', 'end_year', 'yearto', 'date_end', 'end_date', 'max_year', 'to_date']),
  };
}

function dateValue(prop, year, end) {
  const type = [].concat(prop?.type);
  if (type.includes('integer') || type.includes('number')) return year;
  const isDate = prop?.format === 'date' || /date/i.test(prop?.description || '') || /\d{4}-\d\d/.test(prop?.description || '');
  return isDate ? `${String(year).padStart(4, '0')}-${end ? '12-31' : '01-01'}` : String(year);
}

function buildArguments(plan, { q, from, to, pageSize, offset }) {
  const args = { [plan.query]: q };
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
      type: 'select',
      default: 'transcripts',
      choices: [['transcripts', 'Transkriptionen (Volltext)'], ['metadata', 'Personen, Orten und Dokumentbeschreibungen']],
    },
  ],

  portalUrl: transcriptionsUrl,

  async search({ q, from, to, options, cursor, pageSize, signal, config }) {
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
    const wanted = TOOLS[options.tool] || TOOLS.transcripts;
    const tools = await mcp.listTools({ signal });
    const tool = tools.find((t) => t.name === wanted)
      || tools.find((t) => t.name.includes(options.tool === 'metadata' ? 'metadata' : 'transcri'));
    if (!tool) throw new SourceError(`Der MCP-Server bietet das Werkzeug „${wanted}“ nicht (mehr) an.`);

    const plan = argumentPlan(tool.inputSchema);
    const offset = cursor?.offset ?? 0;
    const { args, size, paging, dateApplied } = buildArguments(plan, { q, from, to, pageSize, offset });
    const result = await mcp.callTool(tool.name, args, { signal, timeout: 45000 });
    if (result?.isError) {
      const message = asArray(result.content).map((c) => c?.text).filter(Boolean).join(' ').slice(0, 300);
      throw new SourceError(message || 'Das Werkzeug des MCP-Servers meldet einen Fehler.');
    }

    const parsed = parseResult(result);
    const notices = [];
    if ((from != null || to != null) && !dateApplied) notices.push('Zeitraum hier nicht angewendet: Das Werkzeug bietet keinen Zeitfilter an.');
    if (parsed.raw) notices.push('Die Antwort des MCP-Servers ließ sich nicht in einzelne Treffer zerlegen; sie steht unten im Wortlaut.');

    const more = paging && parsed.items.length >= size && (parsed.total == null || offset + parsed.items.length < parsed.total);
    return {
      total: parsed.total ?? (offset === 0 && !more ? parsed.items.length : null),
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
export const dasInternals = { argumentPlan, buildArguments, parseResult, parseMarkdown };
