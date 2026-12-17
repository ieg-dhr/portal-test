// Deutsche Digitale Bibliothek und Archivportal-D.
// Das Archivportal-D ist das Archiv-Teilportal der DDB: Es nutzt denselben
// Such-Index, eingeschränkt auf die Sparte Archiv (sector_fct:sec_01).

import { asArray, firstOf, formatYears, solrPhrase, unique } from '../lib/util.js';
import { entityNames, gndUri } from '../lib/gnd.js';
import {
  DDB_MEDIATYPES, DDB_SECTORS, ddbDayFromDate, ddbFacetValues, ddbSolr, ddbThumb, ddbTimeFilter, ddbYearFromDay,
} from './ddb-api.js';

const FIELDS = [
  'id', 'label', 'title', 'preview_store', 'provider', 'dataprovider_fct', 'place', 'affiliate',
  'begin_time', 'end_time', 'objecttype', 'apd_reference_number', 'apd_context', 'apd_document_type',
].join(',');

function previewInfo(xml = '') {
  const pick = (re) => (re.exec(xml) || [])[1];
  return {
    thumb: pick(/<thumbnail[^>]*href="([^"]+)"/),
    subtitle: pick(/<subtitle>([^<]*)<\/subtitle>/),
  };
}

function decodeXmlEntities(s) {
  return (s || '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
}

// Archivgut, das auch das Archivportal-D zeigt. Die Markierung erlaubt, es in
// einer Facettenabfrage trotzdem zu zählen (Solr-Parameter tag/ex).
const ARCHIVE = 'sector_fct:sec_01';
const HIDE_ARCHIVE = `{!tag=dup}-${ARCHIVE}`;
const COUNT_HIDDEN = `{!ex=dup key=hidden}${ARCHIVE}`;

// Die DDB speichert GND-Verknüpfungen mit http:// statt https://.
const ddbGnd = (id) => solrPhrase(gndUri(id).replace('https://', 'http://'));

/**
 * Suchanfrage für Solr aus Suchbegriff, Feld und GND-Datensatz.
 * Mit GND-Datensatz: GND-Nummer im passenden Normdatenfeld ODER eine der Namensformen.
 */
export function ddbQuery(q, global = {}) {
  const field = global.field || 'all';
  const solrField = { title: 'title', person: 'affiliate', place: 'place' }[field];
  const e = global.entity;
  if (e) {
    const names = `(${entityNames(e, { order: 'both', max: 16 }).map(solrPhrase).join(' OR ')})`;
    const norm = {
      person: [`affiliate_fct_normdata:${ddbGnd(e.id)}`],
      place: [`place_fct_normdata:${ddbGnd(e.id)}`],
      title: [],
      all: [`affiliate_fct_normdata:${ddbGnd(e.id)}`, `place_fct_normdata:${ddbGnd(e.id)}`],
    }[field];
    return [...norm, solrField ? `${solrField}:${names}` : names].join(' OR ');
  }
  return solrField ? `${solrField}:(${q})` : q;
}

function makeDdbSource({ id, name, short, description, homepage, itemBase, portalSearch, archiveOnly }) {
  const facetFields = archiveOnly
    ? [['dataprovider_fct', 'Archiv'], ['type_fct', 'Medientyp']]
    : [['sector_fct', 'Sparte'], ['type_fct', 'Medientyp'], ['dataprovider_fct', 'Einrichtung']];
  const facetLabels = { sector_fct: DDB_SECTORS, type_fct: DDB_MEDIATYPES };

  return {
    id,
    name,
    short,
    description,
    homepage,
    dateSupport: 'full',
    dateBasis: 'Anfangsdatum',
    options: archiveOnly ? [] : [
      // Kein Kästchen: Der Hinweis über den Treffern schaltet die Option („Hier auch zeigen“).
      { key: 'archiv', label: 'Archivgut auch hier zeigen', type: 'checkbox', default: false, hidden: true },
    ],
    support: {
      fields: { title: true, person: true, place: true },
      digital: 'filter',
      ...(archiveOnly ? {} : {
        duplicates: {
          of: 'apd',
          option: 'archiv',
          label: 'Archivgut',
          badge: 'ohne Archivgut',
          note: 'DDB ohne das Archivgut, das unter Archivportal-D steht.',
          hiddenText: (n) => (n == null ? 'Archivgut steht nur unter Archivportal-D.'
            : n === 1 ? '1 Treffer aus einem Archiv steht nur unter Archivportal-D.'
              : `${new Intl.NumberFormat('de-DE').format(n)} Treffer aus Archiven stehen nur unter Archivportal-D.`),
          shownText: 'Archivgut wird hier mitgezeigt, obwohl es auch unter Archivportal-D steht.',
        },
      }),
    },

    /**
     * Doppeltes ausblenden? Nur in der DDB, wenn das Archivportal-D mitsucht,
     * die Option „Archivgut auch hier zeigen“ aus ist und kein Sparten-Filter gilt.
     * Dann fehlt hier das Archivgut, das unter Archivportal-D steht.
     */
    hidesDuplicates(filters = [], global = {}, options = {}) {
      return !archiveOnly && !!global.dedupe && !options?.archiv && !filters.some((f) => f.field === 'sector_fct');
    },

    portalUrl: (q) => `${portalSearch}${encodeURIComponent(q)}`,

    /** Filter ohne Zeitraum (für Suche und Zeitleiste gemeinsam). */
    baseFilters(filters, global = {}, options = {}) {
      const fq = [];
      if (archiveOnly) fq.push(ARCHIVE);
      if (this.hidesDuplicates(filters, global, options)) fq.push(HIDE_ARCHIVE);
      if (global.digital) fq.push('digitalisat:true');
      for (const f of filters) fq.push(`${f.field}:${solrPhrase(f.value)}`);
      return fq;
    },

    /**
     * Treffer je Zeitabschnitt (nach Anfangsdatum) für die Zeitleiste.
     * bins: [[vonJahr, bisJahr], …]; zusätzlich gezählt: davor, danach.
     */
    async dateHistogram({ q, options, filters, global, bins, signal }) {
      const queries = bins.map(([a, b]) => `begin_time:[${ddbDayFromDate(a, 0, 1)} TO ${ddbDayFromDate(b, 11, 31)}]`);
      const before = `begin_time:[* TO ${ddbDayFromDate(bins[0][0], 0, 1) - 1}]`;
      const after = `begin_time:[${ddbDayFromDate(bins.at(-1)[1], 11, 31) + 1} TO *]`;
      const { json } = await ddbSolr('search', {
        q: ddbQuery(q, global),
        rows: 0,
        fq: this.baseFilters(filters, global, options),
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

    async search({ q, from, to, options, filters, cursor, pageSize, signal, global }) {
      const start = cursor?.start ?? 0;
      const hiding = this.hidesDuplicates(filters, global, options);
      const fq = this.baseFilters(filters, global, options);
      const time = ddbTimeFilter(from, to);
      if (time) fq.push(time);

      const params = {
        q: ddbQuery(q, global),
        rows: pageSize,
        start,
        fl: FIELDS,
        fq,
      };
      if (start === 0) {
        Object.assign(params, {
          facet: 'true',
          'facet.field': facetFields.map(([field]) => field),
          'facet.limit': 8,
          'facet.mincount': 1,
        });
        if (hiding) params['facet.query'] = COUNT_HIDDEN;
      }

      const { json, url } = await ddbSolr('search', params, signal);
      const docs = json.response?.docs || [];
      const total = json.response?.numFound ?? 0;

      const items = docs.map((doc) => {
        const preview = previewInfo(doc.preview_store);
        const begin = firstOf(doc.begin_time);
        const end = firstOf(doc.end_time);
        const holder = firstOf(doc.dataprovider_fct) || asArray(doc.provider).at(-1) || '';
        // Bei Archivalien wiederholt der Vorschau-Untertitel oft Datierung,
        // Archiv und Signatur; dann lieber die Dokumentart zeigen.
        const subtitle = [firstOf(doc.apd_document_type), decodeXmlEntities(preview.subtitle), firstOf(doc.objecttype)]
          .find((s) => s && s.length < 80 && !(holder && s.includes(holder))) || '';
        return {
          title: firstOf(doc.label) || firstOf(doc.title) || '(ohne Titel)',
          subtitle,
          date: begin != null ? formatYears(ddbYearFromDay(begin), end != null ? ddbYearFromDay(end) : null) : '',
          people: unique(asArray(doc.affiliate)).slice(0, 3),
          place: unique(asArray(doc.place)).slice(0, 2).join(', '),
          holder,
          ref: firstOf(doc.apd_reference_number) || '',
          context: doc.apd_context || '',
          thumb: ddbThumb(preview.thumb),
          url: `${itemBase}${doc.id}`,
        };
      });

      const facets = start === 0
        ? facetFields
          .map(([field, label]) => ({
            field,
            label,
            values: ddbFacetValues(json.facet_counts?.facet_fields?.[field], facetLabels[field]),
          }))
          .filter((f) => f.values.length > 1 || filters.some((x) => x.field === f.field))
        : undefined;

      // Zahl der ausgeblendeten Archivalien; die Seite zeigt sie über den Treffern.
      const hidden = hiding && start === 0 ? json.facet_counts?.facet_queries?.hidden ?? null : undefined;

      const next = start + docs.length;
      return {
        total,
        items,
        facets,
        cursor: next < total && docs.length ? { start: next } : null,
        apiUrl: url,
        hidden,
      };
    },
  };
}

export const ddbSource = makeDdbSource({
  id: 'ddb',
  name: 'Deutsche Digitale Bibliothek',
  short: 'DDB',
  description: 'Objekte aus Archiven, Bibliotheken, Museen, Mediatheken und Forschungseinrichtungen.',
  homepage: 'https://www.deutsche-digitale-bibliothek.de/',
  itemBase: 'https://www.deutsche-digitale-bibliothek.de/item/',
  portalSearch: 'https://www.deutsche-digitale-bibliothek.de/searchresults?query=',
  archiveOnly: false,
});

export const apdSource = makeDdbSource({
  id: 'apd',
  name: 'Archivportal-D',
  short: 'Archivportal-D',
  description: 'Erschließungsdaten und Digitalisate deutscher Archive (Archiv-Sparte der DDB).',
  homepage: 'https://www.archivportal-d.de/',
  itemBase: 'https://www.archivportal-d.de/item/',
  portalSearch: 'https://www.archivportal-d.de/objekte?query=',
  archiveOnly: true,
});
