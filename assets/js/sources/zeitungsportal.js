// Deutsches Zeitungsportal: Volltextsuche in Zeitungsseiten über den
// Solr-Index "newspaper-issues" der DDB-API (ein Treffer = eine Seite).

import { asArray, highlightSnippet, solrPhrase } from '../lib/util.js';
import { ddbFacetValues, ddbSolr, ddbThumb } from './ddb-api.js';
import { entityNames } from '../lib/gnd.js';

/**
 * Suchanfrage: Volltext der Seite oder, im Feld „Titel“, Titel der Zeitung.
 * Mit GND-Datensatz werden die Namensformen (in natürlicher Reihenfolge,
 * so wie sie im Zeitungstext stehen) als Phrasen verknüpft.
 */
function zpQuery(q, global = {}) {
  const field = global.field === 'title' ? 'paper_title' : 'plainpagefulltext';
  if (global.entity) {
    const names = entityNames(global.entity, { order: 'natural', max: 10 });
    if (names.length) return `${field}:(${names.map(solrPhrase).join(' OR ')})`;
  }
  return `${field}:(${q})`;
}

const FIELDS = 'id,paper_title,publication_date,pagenumber,place_of_distribution,provider,thumbnail';

function formatDate(iso) {
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso || '');
  return m ? `${m[3]}.${m[2]}.${m[1]}` : '';
}

export const zeitungsportalSource = {
  id: 'zp',
  name: 'Deutsches Zeitungsportal',
  short: 'Zeitungsportal',
  description: 'Historische Zeitungen von 1609 bis 1994, überwiegend im Volltext durchsuchbar.',
  homepage: 'https://www.deutsche-digitale-bibliothek.de/newspaper',
  dateSupport: 'full',
  options: [],
  support: {
    fields: { title: true },
    digital: 'all',
    genres: { zeitung: 'all', archiv: 'none', schrift: 'none', bild: 'none', objekt: 'none' },
  },

  portalUrl: (q) => `https://www.deutsche-digitale-bibliothek.de/newspaper/search?${new URLSearchParams({ query: q })}`,

  /** Treffer je Zeitabschnitt (Erscheinungsjahr) für die Zeitleiste. */
  async dateHistogram({ q, filters, global, bins, signal }) {
    const y = (n) => String(n).padStart(4, '0');
    const queries = bins.map(([a, b]) => `publication_date:[${y(a)} TO ${y(b)}]`);
    const before = `publication_date:[* TO ${y(bins[0][0] - 1)}]`;
    const after = `publication_date:[${y(bins.at(-1)[1] + 1)} TO *]`;
    const { json } = await ddbSolr('newspaper-issues', {
      q: zpQuery(q, global),
      rows: 0,
      fq: filters.map((f) => `${f.field}:${solrPhrase(f.value)}`),
      facet: 'true',
      'facet.query': [...queries, before, after],
    }, signal);
    const counts = json.facet_counts?.facet_queries || {};
    return {
      counts: queries.map((k) => counts[k] || 0),
      before: counts[before] || 0,
      after: counts[after] || 0,
      total: json.response?.numFound ?? 0,
    };
  },

  async search({ q, from, to, filters, cursor, pageSize, signal, global }) {
    const start = cursor?.start ?? 0;
    const fq = [];
    if (from != null || to != null) {
      const a = from != null ? `${String(from).padStart(4, '0')}-01-01T00:00:00Z` : '*';
      const b = to != null ? `${String(to).padStart(4, '0')}-12-31T23:59:59Z` : '*';
      fq.push(`publication_date:[${a} TO ${b}]`);
    }
    for (const f of filters) fq.push(`${f.field}:${solrPhrase(f.value)}`);

    const params = {
      q: zpQuery(q, global),
      rows: pageSize,
      start,
      fl: FIELDS,
      fq,
      hl: 'true',
      'hl.fl': 'plainpagefulltext',
      'hl.snippets': 2,
      'hl.fragsize': 180,
    };
    if (start === 0) {
      Object.assign(params, {
        facet: 'true',
        'facet.field': ['paper_title_fct', 'place_of_distribution'],
        'facet.limit': 8,
        'facet.mincount': 1,
      });
    }

    const { json, url } = await ddbSolr('newspaper-issues', params, signal);
    const docs = json.response?.docs || [];
    const total = json.response?.numFound ?? 0;
    const hl = json.highlighting || {};
    // Für die Hervorhebung im Portal: die Namensform, wie sie im Text steht.
    const portalQuery = global?.entity ? entityNames(global.entity, { order: 'natural', max: 1 })[0] || q : q;

    const items = docs.map((doc) => {
      // Seiten-IDs haben die Form <Ausgaben-ID>-<Dateiname>
      const issueId = String(doc.id).split('-')[0];
      const snippets = asArray(hl[doc.id]?.plainpagefulltext);
      return {
        title: doc.paper_title || '(Zeitung ohne Titel)',
        subtitle: doc.pagenumber ? `Seite ${doc.pagenumber}` : '',
        date: formatDate(doc.publication_date),
        place: asArray(doc.place_of_distribution).join(', '),
        holder: doc.provider || '',
        snippetHtml: snippets.map(highlightSnippet).join(' … '),
        thumb: ddbThumb(doc.thumbnail),
        url: `https://www.deutsche-digitale-bibliothek.de/newspaper/item/${issueId}?${new URLSearchParams({ query: portalQuery, issuepage: doc.pagenumber || 1 })}`,
      };
    });

    const facets = start === 0
      ? [
        ['paper_title_fct', 'Zeitung'],
        ['place_of_distribution', 'Verbreitungsort'],
      ].map(([field, label]) => ({
        field,
        label,
        values: ddbFacetValues(json.facet_counts?.facet_fields?.[field]),
      })).filter((f) => f.values.length > 1 || filters.some((x) => x.field === f.field))
      : undefined;

    const next = start + docs.length;
    return {
      total,
      items,
      facets,
      cursor: next < total && docs.length ? { start: next } : null,
      apiUrl: url,
    };
  },
};
