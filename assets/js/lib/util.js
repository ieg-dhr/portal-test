// Kleine Hilfsfunktionen, die von allen Quellen-Adaptern genutzt werden.

/** HTML-Sonderzeichen maskieren. */
export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

/**
 * Nur http(s)-Adressen als Link zulassen. Links in Treffern stammen aus Daten
 * Dritter (Datenfeeds, MODS-Datensätze); esc() allein verhindert kein
 * „javascript:“. Gibt die Adresse oder einen leeren String zurück.
 */
export function safeUrl(url) {
  const s = String(url ?? '').trim();
  return /^https?:\/\//i.test(s) ? s : '';
}

/** Solr-Highlighting (<em>…</em>) sicher in <mark>…</mark> umwandeln. */
export function highlightSnippet(snippet) {
  let open = false;
  return String(snippet ?? '')
    .split(/(<em>|<\/em>)/)
    .map((part) => {
      if (part === '<em>') { open = true; return '<mark>'; }
      if (part === '</em>') { open = false; return '</mark>'; }
      return esc(part);
    })
    .join('') + (open ? '</mark>' : '');
}

export const asArray = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
export const firstOf = (v) => asArray(v)[0];
export const unique = (list) => [...new Set(list.filter(Boolean))];

export const formatCount = (n) => new Intl.NumberFormat('de-DE').format(n);

/** Fehler, der in der Oberfläche verständlich angezeigt werden kann. */
export class SourceError extends Error {
  constructor(message, { status, detail, code } = {}) {
    super(message);
    this.status = status;
    this.detail = detail;
    this.code = code;
  }
}

const TOO_MANY = 'Zu viele Anfragen in kurzer Zeit. Bitte in einer Minute erneut versuchen.';

function combineSignals(signal, timeout) {
  const timeoutSignal = AbortSignal.timeout ? AbortSignal.timeout(timeout) : undefined;
  if (!signal) return timeoutSignal;
  if (!timeoutSignal) return signal;
  if (AbortSignal.any) return AbortSignal.any([signal, timeoutSignal]);
  return signal;
}

/**
 * fetch + JSON mit verständlichen Fehlermeldungen.
 * Wirft AbortError unverändert weiter, damit abgebrochene Suchen still enden.
 */
export async function fetchJSON(url, { signal, timeout = 30000, ...init } = {}) {
  let response;
  try {
    response = await fetch(url, { ...init, signal: combineSignals(signal, timeout) });
  } catch (error) {
    if (signal?.aborted) throw error;
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      throw new SourceError('Die Quelle hat nicht rechtzeitig geantwortet.');
    }
    throw new SourceError('Die Quelle ist nicht erreichbar oder erlaubt keine Abfrage aus dem Browser.', { detail: error.message });
  }
  const text = await response.text();
  if (!response.ok) {
    if (response.status === 429) throw new SourceError(TOO_MANY, { status: 429 });
    if (/Proxy nicht freigegeben/.test(text)) throw new SourceError(text.trim(), { status: response.status });
    const hint = response.status === 401 || response.status === 403
      ? 'Die Quelle verlangt eine Anmeldung.'
      : response.status >= 500
        ? 'Die Quelle meldet einen Serverfehler. Oft hilft eine einfachere Suchanfrage.'
        : 'Die Quelle hat die Anfrage abgelehnt.';
    throw new SourceError(hint, { status: response.status, detail: text.slice(0, 400) });
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new SourceError('Die Antwort der Quelle war kein gültiges JSON.', { detail: text.slice(0, 200) });
  }
}

/**
 * fetch + Text (HTML, XML) mit denselben verständlichen Fehlermeldungen wie fetchJSON.
 */
export async function fetchText(url, { signal, timeout = 30000, ...init } = {}) {
  let response;
  try {
    response = await fetch(url, { ...init, signal: combineSignals(signal, timeout) });
  } catch (error) {
    if (signal?.aborted) throw error;
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      throw new SourceError('Die Quelle hat nicht rechtzeitig geantwortet.');
    }
    throw new SourceError('Die Quelle ist nicht erreichbar oder erlaubt keine Abfrage aus dem Browser.', { detail: error.message });
  }
  const text = await response.text();
  if (!response.ok) {
    if (response.status === 429) throw new SourceError(TOO_MANY, { status: 429 });
    if (/Proxy nicht freigegeben|nicht freigegeben/.test(text)) throw new SourceError(text.trim(), { status: response.status });
    const hint = response.status >= 500
      ? 'Die Quelle meldet einen Serverfehler. Oft hilft es, die Suche zu wiederholen.'
      : 'Die Quelle hat die Anfrage abgelehnt.';
    throw new SourceError(hint, { status: response.status, detail: text.slice(0, 400) });
  }
  return text;
}

/** Wert für eine Solr-Phrase ("…") maskieren. */
export const solrPhrase = (s) => `"${String(s).replace(/(["\\])/g, '\\$1')}"`;

/** Zeichenkette für ein SPARQL-Literal maskieren. */
export const sparqlString = (s) => `"${String(s).replace(/(["\\])/g, '\\$1').replace(/\n/g, ' ')}"`;

/** Jahresangabe als Spanne formatieren. */
export function formatYears(from, to) {
  if (from == null && to == null) return '';
  if (from == null || to == null || from === to) return String(from ?? to);
  return `${from}–${to}`;
}

/** ISO-Intervalle wie "1237-01-01T00:00:00Z/1254-12-31T23:59:59Z" lesbar machen. */
export function formatPeriod(value) {
  if (!value || value === 'None') return '';
  const parts = String(value).split('/');
  const year = (p) => {
    const m = /^(-?\d{1,4})-\d\d-\d\d/.exec(p.trim());
    return m ? String(parseInt(m[1], 10)) : p.trim();
  };
  if (parts.length === 2) {
    const a = year(parts[0]);
    const b = year(parts[1]);
    return a === b ? a : `${a}–${b}`;
  }
  return year(value);
}

/**
 * Bild-URL heuristisch prüfen (manche Quellen liefern Webseiten statt Bildern)
 * und auf https heben, weil Browser http-Bilder auf https-Seiten blockieren.
 * Gibt die nutzbare URL oder einen leeren String zurück.
 */
export function imageUrl(url) {
  const https = String(url || '').replace(/^http:\/\//, 'https://');
  return /^https:\/\//.test(https) &&
    /(\.(jpe?g|png|gif|webp|tiff?)(\?|$))|\/iiif\/|\/full\/|\/bilder\/|\/digital-asset\/|default\.jpg/i.test(https)
    ? https
    : '';
}
