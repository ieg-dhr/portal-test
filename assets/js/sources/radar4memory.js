// RADAR4Memory (FIZ Karlsruhe, NFDI4Memory): Forschungsdaten aus der
// historisch arbeitenden Forschung und aus Gedächtnisinstitutionen.
//
// Abgefragt wird die Suche der Weboberfläche (/radar/ajax/searchEntities). Sie
// liefert nur Datensätze von RADAR4Memory und sucht im Freitext; die REST-API
// von RADAR durchsucht dagegen alle RADAR-Instanzen und kennt keine Freitextsuche
// (geprüft Dezember 2026). Die Antwort ist ein HTML-Ausschnitt, den die Seite
// ausliest. Weil RADAR keine CORS-Header sendet, läuft die Abfrage über den Proxy
// (Route /radar4memory/search).

import { SourceError, esc, fetchText, unique } from '../lib/util.js';
import { entityNames } from '../lib/gnd.js';

const HOST = 'https://radar4memory.radar-service.eu';
const PORTAL = `${HOST}/radar/de`;
const PAGE_SIZES = [10, 20, 50, 100];
const SORT_DATE = 'technicalMetadata.archiveDate/sort.descending';

/**
 * Suchtext für RADAR. AND, OR und NOT beantwortet die Suche mit einem Fehler;
 * mehrere Wörter verknüpft sie ohnehin mit UND. Mit GND-Datensatz: der Name
 * in natürlicher Reihenfolge.
 */
export function r4mQuery(q, global = {}) {
  if (global.entity) {
    const name = entityNames(global.entity, { order: 'natural', max: 1 })[0];
    if (name) return name;
  }
  return String(q).replace(/\b(AND|OR|NOT)\b/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Parameter der Suche (Seiten zählen ab 1, offset ab 0). */
export function r4mParams({ q, global = {}, options = {}, page = 1, pageSize = 10 }) {
  const size = PAGE_SIZES.includes(pageSize) ? pageSize : 10;
  const p = new URLSearchParams({
    query: r4mQuery(q, global),
    maxNumOfRecords: String(size),
    selectedPage: String(page),
    offset: String((page - 1) * size),
  });
  if (options.sort === 'date') p.set('sort', SORT_DATE);
  return p;
}

const text = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();

function formatDate(iso) {
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso || '');
  return m ? `${m[3]}.${m[2]}.${m[1]}` : iso || '';
}

/**
 * Trefferliste aus dem HTML-Ausschnitt der RADAR-Suche.
 * doc: ein mit DOMParser gelesenes Dokument.
 */
export function parseR4m(doc) {
  const body = text(doc.body);
  const count = /(?:von|of)\s+([\d.,]+)\s+(?:Einträgen|entries)/i.exec(body);
  const items = [];
  for (const a of doc.querySelectorAll('a[href*="/dataset/"]')) {
    const title = text(a.querySelector('h2, .title')) || text(a);
    if (!title) continue;
    const box = a.closest('.dataset-box-left') || a.parentElement;
    const fields = {};
    for (const row of box.querySelectorAll('.dataset-row')) {
      const label = text(row.querySelector('.dataset-row-item-left')).replace(/:$/, '').toLowerCase();
      fields[label] = text(row.querySelector('.dataset-row-item-right'));
    }
    const pick = (re) => Object.entries(fields).find(([k]) => re.test(k))?.[1] || '';
    const creators = unique(pick(/ersteller|creator/).split(/\s+,\s+/).map((s) => s.trim()));
    const published = pick(/publikationsdatum|publication date/);
    const description = pick(/beschreibung|description/);
    items.push({
      title,
      subtitle: pick(/fachgebiet|subject/),
      people: creators.length > 4 ? [`${creators.slice(0, 4).join('; ')} u. a.`] : creators.length ? [creators.join('; ')] : [],
      context: published ? `Datenpublikation vom ${formatDate(published)}` : '',
      snippet: description.length > 260 ? `${description.slice(0, 257)} …` : description,
      url: new URL(a.getAttribute('href'), HOST).href,
    });
  }
  if (!count && !items.length) {
    if (/keine Ergebnisse|no results/i.test(body)) return { total: 0, items };
    throw new SourceError('Die Antwort von RADAR4Memory hat ein unbekanntes Format; die Treffer lassen sich nicht auslesen.');
  }
  const total = count ? Number(count[1].replace(/[.,]/g, '')) : items.length;
  return { total, items };
}

export const radar4memorySource = {
  id: 'r4m',
  name: 'RADAR4Memory',
  short: 'RADAR4Memory',
  description: 'Forschungsdaten der historisch arbeitenden Wissenschaften und der Gedächtnisinstitutionen (FIZ Karlsruhe, NFDI4Memory).',
  homepage: `${PORTAL}/home`,
  dateSupport: 'none',
  options: [
    { key: 'sort', label: 'Sortierung', type: 'select', default: 'relevance', choices: [['relevance', 'Relevanz'], ['date', 'neueste zuerst']] },
  ],
  // Eine Feldsuche bietet die Oberfläche nicht; alle Datensätze sind digital.
  support: { fields: {}, digital: 'all' },

  portalUrl: (q) => `${PORTAL}/search?${new URLSearchParams({ query: q })}`,

  async search({ q, options = {}, cursor, pageSize, signal, config, global = {} }) {
    const proxy = String(config?.proxy || '').replace(/\/+$/, '');
    if (!proxy) {
      return {
        total: null,
        items: [],
        cursor: null,
        status: 'linkout',
        notice: 'RADAR4Memory erlaubt keine Abfragen von anderen Websites aus. Mit dem Proxy aus dem Repository erscheinen die Treffer hier; bis dahin öffnet sich die Suche im Repositorium.',
        links: [{ label: `„${q}“ in RADAR4Memory suchen`, url: this.portalUrl(q) }],
      };
    }
    const page = cursor?.page ?? 1;
    const params = r4mParams({ q, global, options, page, pageSize });
    const html = await fetchText(`${proxy}/radar4memory/search?${params}`, { signal, timeout: 40000 });
    const { total, items } = parseR4m(new DOMParser().parseFromString(html, 'text/html'));
    const size = Number(params.get('maxNumOfRecords'));
    const notice = [];
    if (page === 1 && global.entity) notice.push(`Gesucht wird im Freitext nach „${params.get('query')}“; GND-Nummern kennt RADAR4Memory nicht.`);
    else if (page === 1 && /\b(AND|OR|NOT)\b/.test(q)) notice.push('AND, OR und NOT kennt die Suche von RADAR4Memory nicht; gesucht wird nach allen Wörtern.');
    return {
      total,
      items: items.map(({ snippet, ...rest }) => ({ ...rest, snippetHtml: snippet ? esc(snippet) : '' })),
      cursor: page * size < total && items.length ? { page: page + 1 } : null,
      apiUrl: `${HOST}/radar/ajax/searchEntities?${params}`,
      apiUrlLabel: 'Abfrage',
      notice,
    };
  },
};
