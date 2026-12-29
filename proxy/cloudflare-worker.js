// Proxy für Quellen, die der Browser nicht direkt abfragen darf, als Cloudflare Worker.
//
// 1. Europäische Friedensverträge der Vormoderne (Pfad /friver/data.json)
//    friedensvertraege.ieg-mainz.de stellt alle Verträge als eine JSON-Datei
//    bereit, sendet aber keine CORS-Header. Der Worker reicht diese eine
//    Datei unverändert durch; gesucht wird im Browser.
//
// 2. Kalliope-Verbundkatalog (Pfad /kalliope/sru)
//    Die SRU-Schnittstelle von kalliope-verbund.info sendet keine CORS-Header.
//    Der Worker reicht nur Suchanfragen (searchRetrieve) mit einer festen
//    Liste von Parametern durch, wiederholt sie einmal, wenn Kalliope nicht
//    antwortet, und hält Antworten eine Stunde im Cache von Cloudflare.
//
// 3. RADAR4Memory (Pfad /radar4memory/search)
//    Die Suche der Weboberfläche von radar4memory.radar-service.eu liefert nur
//    Datensätze von RADAR4Memory, sendet aber keine CORS-Header. Der Worker
//    reicht nur diese Suche mit einer festen Liste von Parametern durch.
//
// 4. Europeana (Pfad /europeana/search)
//    Die Search API (api.europeana.eu/record/v2/search.json) erlaubt Abfragen aus
//    dem Browser, verlangt aber einen API-Schlüssel, und Europeana bittet darum,
//    Schlüssel nicht in Websites oder Quelltext sichtbar zu machen. Der Worker hängt
//    den Schlüssel aus seiner geheimen Variablen EUROPEANA_KEY an (Header X-Api-Key),
//    reicht nur Suchanfragen mit einer festen Liste von Parametern durch und entfernt
//    den Schlüssel, den die API in jeder Antwort wiederholt („apikey“, Links „link“).
//
// 5. Sozinianische Briefwechsel (Pfad /sozinianer/search)
//    Die Edition (sozinianer.de) hat eine GraphQL-Schnittstelle ohne Schlüssel,
//    sendet aber keine CORS-Header. Der Worker nimmt nur ein Suchwort (q)
//    entgegen und stellt damit eine fest vorgegebene Abfrage, die Volltextsuche
//    der Edition; andere Abfragen reicht er nicht weiter.
//
// Der Worker antwortet nur Websites aus ALLOWED_ORIGINS. Er protokolliert
// nichts; gespeichert werden nur Antworten von Kalliope, RADAR4Memory,
// Europeana und den Sozinianischen Briefwechseln im Cache von Cloudflare
// (eine Stunde).
//
// Einstellungen (Variablen des Workers):
//   ALLOWED_ORIGINS = https://ihr-name.github.io,http://localhost:4000
//   EUROPEANA_KEY   = API-Schlüssel von Europeana (als Secret, nicht als Text)
//   RATE_LIMITER    = Begrenzung der Anfragen (Rate Limiting Binding, siehe
//                     wrangler.toml). Fehlt es, arbeitet der Worker ohne Begrenzung.
//
// ALLOWED_ORIGINS hält nur andere Websites ab: Außerhalb eines Browsers lässt sich
// der Origin-Header beliebig setzen. Gegen Skripte, die den Proxy und damit das
// Kontingent des Europeana-Schlüssels verbrauchen, hilft deshalb RATE_LIMITER.

/** Ist der Parameter freigegeben und sein Wert zulässig? (hasOwn: „constructor“ ist kein Eintrag.) */
const allowed = (rules, name, value) => Object.hasOwn(rules, name) && rules[name].test(value);

const FRIVER_DATA = 'https://friedensvertraege.ieg-mainz.de/data.json';

const KALLIOPE_SRU = 'https://kalliope-verbund.info/sru';
const SRU_PARAMS = {
  version: /^1\.[12]$/,
  operation: /^searchRetrieve$/,
  query: /^[\s\S]{1,2000}$/,
  startRecord: /^\d{1,7}$/,
  maximumRecords: /^\d{1,3}$/,
  recordSchema: /^(mods37|mods|dc)$/,
};

const R4M_SEARCH = 'https://radar4memory.radar-service.eu/radar/ajax/searchEntities';
const R4M_PARAMS = {
  query: /^[\s\S]{0,500}$/,
  maxNumOfRecords: /^(10|20|50|100)$/,
  selectedPage: /^\d{1,4}$/,
  offset: /^\d{1,6}$/,
  sort: /^technicalMetadata\.archiveDate\/sort\.(descending|ascending)$/,
};

const EUROPEANA_SEARCH = 'https://api.europeana.eu/record/v2/search.json';
// Mehrfach erlaubt: qf (mehrere Filter), sort (mehrere Sortierschlüssel).
const EUROPEANA_PARAMS = {
  query: /^[\s\S]{1,1500}$/,
  qf: /^[\s\S]{1,500}$/,
  rows: /^\d{1,2}$|^100$/,
  start: /^\d{1,4}$/,
  profile: /^(minimal|standard|rich|facets|breadcrumbs)( (minimal|standard|rich|facets|breadcrumbs))*$/,
  facet: /^[A-Z_,]{1,100}$/,
  'f.YEAR.facet.limit': /^\d{1,4}$/,
  'f.TYPE.facet.limit': /^\d{1,3}$/,
  'f.COUNTRY.facet.limit': /^\d{1,3}$/,
  'f.DATA_PROVIDER.facet.limit': /^\d{1,3}$/,
  'f.PROVIDER.facet.limit': /^\d{1,3}$/,
  sort: /^(score|has_thumbnails|has_media|timestamp_created|timestamp_update) (asc|desc)$/,
  media: /^(true|false)$/,
  thumbnail: /^(true|false)$/,
  reusability: /^(open|restricted|permission)$/,
  lang: /^[a-z]{2}$/,
};
const EUROPEANA_MULTI = new Set(['qf', 'sort']);

const SOZ_GRAPHQL = 'https://sozinianer.mni.thm.de/graphql';
// Die einzige Abfrage, die der Worker stellt: Volltextsuche nach einem Wort mit den
// Feldern, die die Trefferliste braucht. Gleich lautend in assets/js/sources/sozinianer.js.
const SOZ_QUERY = 'query($p:String!){search(phrase:$p){letters{guid label occurrences reference{doctype status participants{type dateStart dateEnd dateType person{label normdata{guid prefix}} place{label}} attachedBy{dateStart letter{guid label}}}}}}';
// Ein Suchwort mit 3 bis 100 Zeichen (kürzere beantwortet die Edition mit einem Fehler).
const SOZ_TERM = /^[^\u0000-\u001f\u007f]{3,100}$/u;

async function sozinianer(request, cors) {
  if (request.method !== 'GET') return plain('Nur Leseanfragen erlaubt.', 405, cors);
  const search = new URL(request.url).searchParams;
  for (const key of search.keys()) {
    if (key !== 'q') return plain(`Parameter nicht freigegeben: ${key}`, 400, cors);
  }
  const terms = search.getAll('q');
  const q = String(terms[0] || '').trim();
  if (terms.length !== 1 || !SOZ_TERM.test(q)) return plain('Freigegeben ist nur ein Suchwort (q) mit 3 bis 100 Zeichen.', 400, cors);

  // Die Schnittstelle nimmt Abfragen auch als GET an; so kann Cloudflare die Antwort cachen.
  const params = new URLSearchParams({ query: SOZ_QUERY, variables: JSON.stringify({ p: q }) });
  const init = {
    headers: { Accept: 'application/json', 'User-Agent': 'Quellensuche-Proxy (Cloudflare Worker)' },
    cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 3600, '300-599': 0 } },
  };
  let upstream = null;
  for (let attempt = 0; attempt < 2 && !upstream; attempt += 1) {
    try {
      const response = await fetch(`${SOZ_GRAPHQL}?${params}`, init);
      if (response.status < 500 || attempt === 1) upstream = response;
    } catch {
      upstream = null;
    }
  }
  if (!upstream) return plain('Die Sozinianischen Briefwechsel sind nicht erreichbar.', 502, cors);
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=600' },
  });
}

async function europeana(request, cors, env) {
  if (request.method !== 'GET') return plain('Nur Leseanfragen erlaubt.', 405, cors);
  const key = String(env.EUROPEANA_KEY || '').trim();
  if (!key) return plain('Im Proxy ist kein Europeana-Schlüssel hinterlegt (Variable EUROPEANA_KEY).', 503, cors);
  const params = new URLSearchParams();
  for (const [name, value] of new URL(request.url).searchParams) {
    if (!allowed(EUROPEANA_PARAMS, name, value)) return plain(`Parameter nicht freigegeben: ${name}`, 400, cors);
    if (EUROPEANA_MULTI.has(name)) params.append(name, value);
    else params.set(name, value);
  }
  if (!params.get('query')) return plain('Nur Suchanfragen mit query sind freigegeben.', 400, cors);
  const init = {
    headers: { Accept: 'application/json', 'X-Api-Key': key, 'User-Agent': 'Quellensuche-Proxy (Cloudflare Worker)' },
    cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 3600, '300-599': 0 } },
  };
  let upstream = null;
  for (let attempt = 0; attempt < 2 && !upstream; attempt += 1) {
    try {
      const response = await fetch(`${EUROPEANA_SEARCH}?${params}`, init);
      if (response.status < 500 || attempt === 1) upstream = response;
    } catch {
      upstream = null;
    }
  }
  if (!upstream) return plain('Europeana ist nicht erreichbar.', 502, cors);
  // Die API wiederholt den Schlüssel in der Antwort; er darf den Browser nicht erreichen.
  let text = await upstream.text();
  try {
    const json = JSON.parse(text);
    delete json.apikey;
    for (const item of json.items || []) delete item.link;
    text = JSON.stringify(json);
  } catch { /* keine JSON-Antwort: unten trotzdem bereinigen */ }
  text = text.split(key).join('');
  return new Response(text, {
    status: upstream.status,
    headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=600' },
  });
}

/** GET mit festen Parametern durchreichen; einmal wiederholen, Erfolg eine Stunde cachen. */
async function passThrough(request, cors, { base, rules, accept, contentType, name }) {
  if (request.method !== 'GET') return plain('Nur Leseanfragen erlaubt.', 405, cors);
  const params = new URLSearchParams();
  for (const [key, value] of new URL(request.url).searchParams) {
    if (!allowed(rules, key, value)) return plain(`Parameter nicht freigegeben: ${key}`, 400, cors);
    params.set(key, value);
  }
  const init = {
    headers: { Accept: accept, 'Accept-Language': 'de', 'User-Agent': 'Quellensuche-Proxy (Cloudflare Worker)' },
    cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 3600, '300-599': 0 } },
  };
  let upstream = null;
  for (let attempt = 0; attempt < 2 && !upstream; attempt += 1) {
    try {
      const response = await fetch(`${base}?${params}`, init);
      if (response.status < 500 || attempt === 1) upstream = response;
    } catch {
      upstream = null;
    }
  }
  if (!upstream) return plain(`${name} ist nicht erreichbar.`, 502, cors);
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { ...cors, 'Content-Type': contentType, 'Cache-Control': 'public, max-age=600' },
  });
}

async function radar4memory(request, cors) {
  return passThrough(request, cors, {
    base: R4M_SEARCH, rules: R4M_PARAMS, accept: 'text/html', contentType: 'text/html; charset=utf-8', name: 'RADAR4Memory',
  });
}

function corsHeaders(origin, originOk) {
  if (!originOk) return { Vary: 'Origin' };
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'Access-Control-Expose-Headers': 'ETag, Last-Modified',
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
    if (!allowed(SRU_PARAMS, key, value)) return plain(`Parameter nicht freigegeben: ${key}`, 400, cors);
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

/**
 * Absender für die Begrenzung: die IP-Adresse, bei IPv6 nur das /64-Netz, weil ein
 * Anschluss darin beliebig viele Adressen hat.
 */
function clientKey(request) {
  const ip = request.headers.get('CF-Connecting-IP') || '';
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return groups.slice(0, 4).join(':');
}

/** Zu viele Anfragen dieses Absenders an diesen Pfad? Ohne Binding oder bei Störung: nein. */
async function tooMany(request, env, path) {
  if (typeof env.RATE_LIMITER?.limit !== 'function') return false;
  try {
    const { success } = await env.RATE_LIMITER.limit({ key: `${clientKey(request)}|${path}` });
    return !success;
  } catch {
    return false;
  }
}

const ROUTES = {
  '/friver/data.json': friver,
  '/kalliope/sru': kalliope,
  '/radar4memory/search': radar4memory,
  '/europeana/search': europeana,
  '/sozinianer/search': sozinianer,
};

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

    const path = new URL(request.url).pathname;
    if (!Object.hasOwn(ROUTES, path)) return plain('Pfad nicht freigegeben.', 404, cors);
    if (await tooMany(request, env, path)) {
      return plain('Zu viele Anfragen in kurzer Zeit. Bitte in einer Minute erneut versuchen.', 429, { ...cors, 'Retry-After': '60' });
    }
    return ROUTES[path](request, cors, env);
  },
};
