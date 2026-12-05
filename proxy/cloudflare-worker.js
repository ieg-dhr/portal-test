// Proxy für Quellen, die der Browser nicht direkt abfragen darf, als Cloudflare Worker.
//
// 1. prometheus-API (Pfade /api/v1/…)
//    Die API sendet keine CORS-Header. Der Worker leitet ausgewählte
//    Leseanfragen weiter und reicht Anmeldedaten (HTTP Basic) nur durch.
//
// 2. MCP-Server von Dutch Atlantic Sources (Pfad /das/mcp)
//    Der Server lehnt Anfragen aus Browsern ab („Origin not allowed“) und
//    beantwortet nur Anfragen ohne Origin-Header, wie sie MCP-Clients auf
//    Servern stellen. Der Worker tritt als solcher Client auf: Er leitet nur
//    die Suche (search_transcripts, search_metadata) und den nötigen
//    Protokollrahmen weiter (MCP-Fassung 2026-07-28, ältere Fassungen auch).
//
// Der Worker antwortet nur Websites aus ALLOWED_ORIGINS. Er speichert und
// protokolliert nichts.
//
// Einstellung (Umgebungsvariable des Workers):
//   ALLOWED_ORIGINS = https://ihr-name.github.io,http://localhost:4000

const PROMETHEUS = 'https://prometheus.uni-koeln.de';
const PROMETHEUS_PATHS = [
  /^\/api\/v1\/json\/search\/(hits|index|search)$/,
  /^\/api\/v1\/json\/image\/show\/[\w.-]+$/,
];

const DAS_MCP = 'https://mcp.dutchatlanticsources.com/mcp';
// tools/list, tools/call und server/discover (Protokollfassung 2026-07-28);
// initialize, notifications/initialized und ping für Server älterer Fassungen.
const MCP_METHODS = new Set(['server/discover', 'tools/list', 'tools/call', 'initialize', 'notifications/initialized', 'ping']);
const MCP_TOOLS = new Set(['search_transcripts', 'search_metadata']);
const MAX_BODY = 16 * 1024;

function corsHeaders(origin, allowed) {
  if (!allowed) return { Vary: 'Origin' };
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version, Mcp-Method, Mcp-Name',
    'Access-Control-Expose-Headers': 'Mcp-Session-Id',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

const plain = (body, status, cors) => new Response(body, { status, headers: { ...cors, 'Content-Type': 'text/plain; charset=utf-8' } });

async function prometheus(request, url, cors) {
  if (request.method !== 'GET') return plain('Nur Leseanfragen erlaubt.', 405, cors);
  if (!PROMETHEUS_PATHS.some((re) => re.test(url.pathname))) return plain('Pfad nicht freigegeben.', 404, cors);
  const headers = { Accept: 'application/json' };
  const auth = request.headers.get('Authorization');
  if (auth && auth.startsWith('Basic ')) headers.Authorization = auth;
  let upstream;
  try {
    upstream = await fetch(PROMETHEUS + url.pathname + url.search, { headers, redirect: 'manual' });
  } catch {
    return plain('prometheus ist nicht erreichbar.', 502, cors);
  }
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { ...cors, 'Content-Type': upstream.headers.get('Content-Type') || 'application/json', 'Cache-Control': 'no-store' },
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
    if (url.pathname.startsWith('/api/')) return prometheus(request, url, cors);
    return plain('Pfad nicht freigegeben.', 404, cors);
  },
};
