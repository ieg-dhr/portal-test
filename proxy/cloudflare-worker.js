// Proxy für Quellen, die der Browser nicht direkt abfragen darf, als Cloudflare Worker.
//
// 1. Europäische Friedensverträge der Vormoderne (Pfad /friver/data.json)
//    friedensvertraege.ieg-mainz.de stellt alle Verträge als eine JSON-Datei
//    bereit, sendet aber keine CORS-Header. Der Worker reicht diese eine
//    Datei unverändert durch; gesucht wird im Browser.
//
// 2. MCP-Server von Dutch Atlantic Sources (Pfad /das/mcp)
//    Der Server lehnt Anfragen aus Browsern ab („Origin not allowed“) und
//    beantwortet nur Anfragen ohne Origin-Header, wie sie MCP-Clients auf
//    Servern stellen. Der Worker tritt als solcher Client auf: Er leitet nur
//    die Suche (search_transcripts, search_metadata) und den nötigen
//    Protokollrahmen weiter (MCP-Fassung 2026-07-28, ältere Fassungen auch).
//
// 3. Kalliope-Verbundkatalog (Pfad /kalliope/sru)
//    Die SRU-Schnittstelle von kalliope-verbund.info sendet keine CORS-Header.
//    Der Worker reicht nur Suchanfragen (searchRetrieve) mit einer festen
//    Liste von Parametern durch, wiederholt sie einmal, wenn Kalliope nicht
//    antwortet, und hält Antworten eine Stunde im Cache von Cloudflare.
//
// Der Worker antwortet nur Websites aus ALLOWED_ORIGINS. Er speichert und
// protokolliert nichts.
//
// Einstellung (Umgebungsvariable des Workers):
//   ALLOWED_ORIGINS = https://ihr-name.github.io,http://localhost:4000

const FRIVER_DATA = 'https://friedensvertraege.ieg-mainz.de/data.json';

const DAS_MCP = 'https://mcp.dutchatlanticsources.com/mcp';
// tools/list, tools/call und server/discover (Protokollfassung 2026-07-28);
// initialize, notifications/initialized und ping für Server älterer Fassungen.
const MCP_METHODS = new Set(['server/discover', 'tools/list', 'tools/call', 'initialize', 'notifications/initialized', 'ping']);
const MCP_TOOLS = new Set(['search_transcripts', 'search_metadata']);
const MAX_BODY = 16 * 1024;

const KALLIOPE_SRU = 'https://kalliope-verbund.info/sru';
const SRU_PARAMS = {
  version: /^1\.[12]$/,
  operation: /^searchRetrieve$/,
  query: /^[\s\S]{1,2000}$/,
  startRecord: /^\d{1,7}$/,
  maximumRecords: /^\d{1,3}$/,
  recordSchema: /^(mods37|mods|dc)$/,
};

function corsHeaders(origin, allowed) {
  if (!allowed) return { Vary: 'Origin' };
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version, Mcp-Method, Mcp-Name',
    'Access-Control-Expose-Headers': 'Mcp-Session-Id, ETag, Last-Modified',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

const plain = (body, status, cors) => new Response(body, { status, headers: { ...cors, 'Content-Type': 'text/plain; charset=utf-8' } });

async function friver(request, cors) {
  if (request.method !== 'GET') return plain('Nur Leseanfragen erlaubt.', 405, cors);
  // Bedingte Anfragen durchreichen, damit der Browser seine Kopie weiterverwenden kann.
  const headers = { Accept: 'application/json', 'User-Agent': 'Quellensuche-Proxy (Cloudflare Worker)' };
  for (const name of ['If-None-Match', 'If-Modified-Since']) {
    const value = request.headers.get(name);
    if (value) headers[name] = value;
  }
  let upstream;
  try {
    upstream = await fetch(FRIVER_DATA, { headers, redirect: 'follow', cf: { cacheTtl: 3600, cacheEverything: true } });
  } catch {
    return plain('friedensvertraege.ieg-mainz.de ist nicht erreichbar.', 502, cors);
  }
  const out = { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=3600' };
  for (const name of ['ETag', 'Last-Modified']) {
    const value = upstream.headers.get(name);
    if (value) out[name] = value;
  }
  return new Response(upstream.status === 304 ? null : upstream.body, { status: upstream.status, headers: out });
}

async function kalliope(request, cors) {
  if (request.method !== 'GET') return plain('Nur Leseanfragen erlaubt.', 405, cors);
  const params = new URLSearchParams();
  for (const [key, value] of new URL(request.url).searchParams) {
    if (!SRU_PARAMS[key]?.test(value)) return plain(`Parameter nicht freigegeben: ${key}`, 400, cors);
    params.set(key, value);
  }
  if (params.get('operation') !== 'searchRetrieve' || !params.get('query')) {
    return plain('Nur Suchanfragen (operation=searchRetrieve mit query) sind freigegeben.', 400, cors);
  }
  if (Number(params.get('maximumRecords') || 10) > 50) params.set('maximumRecords', '50');

  const target = `${KALLIOPE_SRU}?${params}`;
  const init = {
    headers: { Accept: 'application/xml', 'User-Agent': 'Quellensuche-Proxy (Cloudflare Worker)' },
    cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 3600, '300-599': 0 } },
  };
  // Kalliope bricht Verbindungen gelegentlich ab: einmal wiederholen.
  let upstream = null;
  for (let attempt = 0; attempt < 2 && !upstream; attempt += 1) {
    try {
      const response = await fetch(target, init);
      if (response.status < 500 || attempt === 1) upstream = response;
    } catch {
      upstream = null;
    }
  }
  if (!upstream) return plain('Kalliope ist nicht erreichbar.', 502, cors);
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { ...cors, 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=600' },
  });
}

async function dasMcp(request, cors) {
  if (request.method !== 'POST') return plain('Nur POST erlaubt.', 405, cors);
  const body = await request.text();
  if (body.length > MAX_BODY) return plain('Anfrage zu groß.', 413, cors);
  let message;
  try { message = JSON.parse(body); } catch { return plain('Kein gültiges JSON.', 400, cors); }
  if (!message || Array.isArray(message) || !MCP_METHODS.has(message.method)) {
    return plain('MCP-Methode nicht freigegeben.', 403, cors);
  }
  if (message.method === 'tools/call' && !MCP_TOOLS.has(message.params?.name)) {
    return plain('Werkzeug nicht freigegeben.', 403, cors);
  }

  // Bewusst ohne Origin- und Cookie-Header: so fragt ein MCP-Client auf einem Server an.
  const headers = {
    'Content-Type': 'application/json',
    Accept: request.headers.get('Accept') || 'application/json, text/event-stream',
    'User-Agent': 'Quellensuche-Proxy (Cloudflare Worker)',
  };
  for (const name of ['MCP-Protocol-Version', 'Mcp-Session-Id']) {
    const value = request.headers.get(name);
    if (value) headers[name] = value;
  }
  // Ab Protokollfassung 2026-07-28 müssen Methode und Werkzeugname auch als
  // Header mitkommen. Der Worker setzt sie aus dem geprüften Inhalt der Anfrage.
  headers['Mcp-Method'] = message.method;
  if (message.method === 'tools/call') headers['Mcp-Name'] = message.params.name;
  let upstream;
  try {
    upstream = await fetch(DAS_MCP, { method: 'POST', headers, body });
  } catch {
    return plain('Der MCP-Server ist nicht erreichbar.', 502, cors);
  }
  const out = { ...cors, 'Content-Type': upstream.headers.get('Content-Type') || 'application/json', 'Cache-Control': 'no-store' };
  const session = upstream.headers.get('Mcp-Session-Id');
  if (session) out['Mcp-Session-Id'] = session;
  return new Response(upstream.body, { status: upstream.status, headers: out });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    // Einträge dürfen auch mit Pfad angegeben sein (z. B. https://name.github.io/repo/):
    // verglichen wird nur der Ursprung (Protokoll und Host).
    const allowedOrigins = String(env.ALLOWED_ORIGINS || '')
      .split(/[,\s]+/)
      .map((entry) => {
        try { return new URL(entry.trim().replace(/^["']|["']$/g, '')).origin; } catch { return ''; }
      })
      .filter(Boolean);
    const originOk = allowedOrigins.includes(origin);
    const cors = corsHeaders(origin, originOk);

    // Vorabanfragen immer beantworten; geprüft wird die eigentliche Anfrage.
    // So kann die Seite eine verständliche Fehlermeldung anzeigen.
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: originOk ? cors : { ...corsHeaders('*', true), Vary: 'Origin' } });
    }
    if (!originOk) {
      const detail = !allowedOrigins.length
        ? ' ALLOWED_ORIGINS ist nicht gesetzt.'
        : origin ? ` Anfrage kam von ${origin}.` : '';
      return plain(`Diese Website ist für den Proxy nicht freigegeben.${detail}`, 403, { ...cors, 'Access-Control-Allow-Origin': '*' });
    }

    const url = new URL(request.url);
    if (url.pathname === '/das/mcp') return dasMcp(request, cors);
    if (url.pathname === '/friver/data.json') return friver(request, cors);
    if (url.pathname === '/kalliope/sru') return kalliope(request, cors);
    return plain('Pfad nicht freigegeben.', 404, cors);
  },
};
