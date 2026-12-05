// CORS-Proxy für die prometheus-API als Cloudflare Worker.
//
// Warum: Die prometheus-API sendet keine CORS-Header. Browser dürfen sie daher
// von einer anderen Website (z. B. Ihrer GitHub-Pages-Seite) aus nicht abfragen.
// Dieser Worker leitet ausgewählte Leseanfragen an prometheus weiter und ergänzt
// die nötigen Header – nur für die Websites, die Sie in ALLOWED_ORIGINS eintragen.
//
// Er speichert und protokolliert nichts. Zugangsdaten (HTTP Basic) werden nur
// durchgereicht, wenn der Browser sie mitschickt.
//
// Einstellung (Umgebungsvariable des Workers):
//   ALLOWED_ORIGINS = https://ihr-name.github.io,http://localhost:4000

const UPSTREAM = 'https://prometheus.uni-koeln.de';

// Nur diese Pfade werden weitergeleitet (alle nur lesend).
const ALLOWED_PATHS = [
  /^\/api\/v1\/json\/search\/(hits|index|search)$/,
  /^\/api\/v1\/json\/image\/show\/[\w.-]+$/,
];

function corsHeaders(origin, allowed) {
  if (!allowed) return { Vary: 'Origin' };
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowedOrigins = String(env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean);
    const originOk = allowedOrigins.includes(origin);
    const cors = corsHeaders(origin, originOk);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: originOk ? 204 : 403, headers: cors });
    }
    if (!originOk) {
      return new Response('Diese Website ist für den Proxy nicht freigegeben.', { status: 403, headers: cors });
    }
    if (request.method !== 'GET') {
      return new Response('Nur Leseanfragen erlaubt.', { status: 405, headers: cors });
    }

    const url = new URL(request.url);
    if (!ALLOWED_PATHS.some((re) => re.test(url.pathname))) {
      return new Response('Pfad nicht freigegeben.', { status: 404, headers: cors });
    }

    const headers = { Accept: 'application/json' };
    const auth = request.headers.get('Authorization');
    if (auth && auth.startsWith('Basic ')) headers.Authorization = auth;

    let upstream;
    try {
      upstream = await fetch(UPSTREAM + url.pathname + url.search, { headers, redirect: 'manual' });
    } catch {
      return new Response('prometheus ist nicht erreichbar.', { status: 502, headers: cors });
    }

    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        ...cors,
        'Content-Type': upstream.headers.get('Content-Type') || 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  },
};
