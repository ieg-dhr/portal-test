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

// Objektarten aus dem Feld objecttype_fct, ermittelt aus den häufigsten Werten des Index (Dezember 2026).
const IMAGE_TYPES = ['Fotografie', 'Bild', 'Bild / Fotografie', 'Bilder', 'Foto', 'Positiv', 'Negativ', 'Diapositiv',
  'Glasdiapositiv', 'Kontaktbogen', 'Zeichnung', 'Skizze', 'Druckgrafik', 'Druckgraphik', 'Grafik', 'Gemälde',
  'Aquarell', 'Postkarte', 'Ansichtskarte', 'Ansichtskarte / Motivkarte', 'Illustration', 'Plakat', 'Porträt',
  'Einzelporträt', 'Karikatur', 'Lithografie', 'Lithographie', 'Kupferstich', 'Radierung', 'Holzschnitt', 'Luftbild'];
const PRINT_TYPES = ['Monografie', 'Buch', 'Druck', 'Druckschrift', 'Drucksache', 'Flugblatt', 'Flugschrift',
  'Broschüre', 'Band (Publikation)', 'Kapitel', 'Abschnitt (Publikation)', 'Aufsatz', 'Aufsatzsammlung', 'Artikel',
  'Hochschulschrift', 'Konferenzschrift', 'Handschrift', 'Noten (Musik)'];
const NEWSPAPER_TYPES = ['Zeitungsausgabe', 'Zeitung', 'Zeitschrift', 'Zeitungsausschnitt'];
const OBJECT_TYPES = ['Münze', 'Medaille', 'Objekt'];
const anyOf = (field, values) => `${field}:(${values.map(solrPhrase).join(' OR ')})`;

const GENRE_FILTERS = {
  archiv: 'sector_fct:sec_01',
  schrift: `(sector_fct:sec_02 OR ${anyOf('objecttype_fct', PRINT_TYPES)})`,
  bild: anyOf('objecttype_fct', IMAGE_TYPES),
  objekt: `+(sector_fct:sec_06 OR ${anyOf('objecttype_fct', OBJECT_TYPES)}) -${anyOf('objecttype_fct', IMAGE_TYPES)}`,
  zeitung: anyOf('objecttype_fct', NEWSPAPER_TYPES),
};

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
    options: [],
    support: {
      fields: { title: true, person: true, place: true },
      digital: 'filter',
      genres: archiveOnly
        ? { archiv: 'all', schrift: 'filter', bild: 'filter', objekt: 'filter', zeitung: 'filter' }
        : { archiv: 'filter', schrift: 'filter', bild: 'filter', objekt: 'filter', zeitung: 'filter' },
    },

    portalUrl: (q) => `${portalSearch}${encodeURIComponent(q)}`,

    /** Filter ohne Zeitraum (für Suche und Zeitleiste gemeinsam). */
    baseFilters(filters, global = {}) {
      const fq = [];
      if (archiveOnly) fq.push('sector_fct:sec_01');
      if (global.digital) fq.push('digitalisat:true');
      if (global.genre && GENRE_FILTERS[global.genre] && !(archiveOnly && global.genre === 'archiv')) {
        fq.push(GENRE_FILTERS[global.genre]);
      }
      for (const f of filters) fq.push(`${f.field}:${solrPhrase(f.value)}`);
      return fq;
    },

    /**
     * Treffer je Zeitabschnitt (nach Anfangsdatum) für die Zeitleiste.
     * bins: [[vonJahr, bisJahr], …]; zusätzlich gezählt: davor, danach.
     */
    async dateHistogram({ q, filters, global, bins, signal }) {
      const queries = bins.map(([a, b]) => `begin_time:[${ddbDayFromDate(a, 0, 1)} TO ${ddbDayFromDate(b, 11, 31)}]`);
      const before = `begin_time:[* TO ${ddbDayFromDate(bins[0][0], 0, 1) - 1}]`;
      const after = `begin_time:[${ddbDayFromDate(bins.at(-1)[1], 11, 31) + 1} TO *]`;
      const { json } = await ddbSolr('search', {
        q: ddbQuery(q, global),
        rows: 0,
        fq: this.baseFilters(filters, global),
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
      const fq = this.baseFilters(filters, global);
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
