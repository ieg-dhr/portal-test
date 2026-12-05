// prometheus – Das verteilte digitale Bildarchiv für Forschung & Lehre.
// API-Doku: https://prometheus.uni-koeln.de/en/api
//
// Die API sendet keine CORS-Header; Browser dürfen sie von einer fremden
// Website aus nicht direkt abfragen. Außerdem verlangt die Trefferliste ein
// prometheus-Konto. Deshalb gibt es drei Stufen:
//   1. ohne Proxy:   Link zur Suche in prometheus
//   2. mit Proxy:    Trefferzahl (anonym abfragbar)
//   3. Proxy + Konto: Trefferliste mit Vorschaubildern
// Den Proxy (Cloudflare Worker) finden Sie im Ordner proxy/ des Repositorys.

import { asArray, fetchJSON } from '../lib/util.js';

const BASE = 'https://prometheus.uni-koeln.de';
const STORE_KEY = 'quellensuche.prometheus.auth';

export const prometheusAuth = {
  get() {
    try {
      return sessionStorage.getItem(STORE_KEY) || localStorage.getItem(STORE_KEY) || '';
    } catch { return ''; }
  },
  set(user, password, remember) {
    const token = btoa(unescape(encodeURIComponent(`${user}:${password}`)));
    try {
      this.clear();
      (remember ? localStorage : sessionStorage).setItem(STORE_KEY, token);
    } catch { /* Speicher gesperrt: Anmeldung gilt nur bis zum Neuladen */ }
    this.memory = token;
  },
  clear() {
    this.memory = '';
    try {
      sessionStorage.removeItem(STORE_KEY);
      localStorage.removeItem(STORE_KEY);
    } catch { /* ignorieren */ }
  },
  memory: '',
  token() { return this.memory || this.get(); },
};

const text = (v) => asArray(v).filter((x) => typeof x === 'string').join(', ');

function mapRecord(r) {
  const pid = typeof r === 'string' ? r : r.pid || r.id;
  const rec = typeof r === 'object' ? r : {};
  return {
    title: text(rec.title) || text(rec.descriptive_title) || pid,
    people: asArray(rec.artist).filter((x) => typeof x === 'string').slice(0, 3),
    date: text(rec.date).split(',').pop()?.trim() || '',
    place: text(rec.location),
    holder: rec.source?.fulltitle || rec.source?.title || (typeof rec.source === 'string' ? rec.source : ''),
    ref: text(rec.credits),
    thumb: pid ? `${BASE}/api/v1/blob/image/small/${encodeURIComponent(pid)}` : '',
    url: rec.link || `${BASE}/de/image/${encodeURIComponent(pid)}`,
  };
}

export const prometheusSource = {
  id: 'prometheus',
  name: 'prometheus-Bildarchiv',
  short: 'prometheus',
  description: 'Bildarchiv für Kunst- und Kulturwissenschaften; Trefferliste nur mit Konto.',
  homepage: 'https://prometheus-bildarchiv.de/',
  dateSupport: 'none',
  options: [
    {
      key: 'field',
      label: 'Suchen in',
      type: 'select',
      default: 'all',
      choices: [['all', 'Allen Feldern'], ['artist', 'Künstler:in'], ['title', 'Titel'], ['location', 'Standort'], ['keyword', 'Schlagwort']],
    },
  ],

  portalUrl: (q) => `${BASE}/de/searches?${new URLSearchParams({ 'search_value[0]': q })}`,

  async search({ q, options, cursor, pageSize, signal, config }) {
    const proxy = (config?.proxy || '').replace(/\/+$/, '');
    const field = options.field || 'all';
    if (!proxy) {
      return {
        total: null,
        items: [],
        cursor: null,
        status: 'linkout',
        notice: 'prometheus erlaubt keine direkten Abfragen aus dem Browser und zeigt Treffer nur mit Konto. Öffnen Sie die Suche direkt in prometheus. Für Treffer auf dieser Seite muss ein Proxy eingerichtet werden (siehe Anleitung im Repository).',
        links: [{ label: `„${q}“ in prometheus suchen`, url: this.portalUrl(q) }],
      };
    }

    const token = prometheusAuth.token();
    if (!token) {
      const path = `/api/v1/json/search/hits?${new URLSearchParams({ term: q, field })}`;
      const json = await fetchJSON(proxy + path, { signal });
      return {
        total: json.count ?? null,
        items: [],
        cursor: null,
        status: 'login',
        notice: 'Für die Trefferliste melden Sie sich mit Ihrem prometheus-Konto an.',
        apiUrl: BASE + path,
      };
    }

    const page = cursor?.page ?? 1;
    const path = `/api/v1/json/search/index?${new URLSearchParams({ term: q, field, page, per_page: pageSize })}`;
    let json;
    try {
      json = await fetchJSON(proxy + path, { signal, headers: { Authorization: `Basic ${token}` } });
    } catch (error) {
      if (error.status === 401 || error.status === 403) {
        prometheusAuth.clear();
        return {
          total: null, items: [], cursor: null, status: 'login',
          notice: 'prometheus hat die Anmeldung abgelehnt. Bitte Benutzername und Passwort prüfen.',
        };
      }
      throw error;
    }

    const list = asArray(json.results || json.result || json.images || json.search?.results);
    const items = list.map(mapRecord);
    const total = Number(json.count ?? json.search?.count ?? json.total ?? items.length);
    return {
      total,
      items,
      cursor: page * pageSize < total && items.length ? { page: page + 1 } : null,
      status: 'ok',
      apiUrl: BASE + path,
    };
  },
};
