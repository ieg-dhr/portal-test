// Culture Knowledge Graph (NFDI4Culture), öffentlicher SPARQL-Endpunkt.
// Durchsucht werden die Bezeichnungen (rdfs:label) der Forschungsdaten-Objekte
// (cto:CTO_0001005 "source item"), die Datenanbieter per Datenfeed liefern.

import { fetchJSON, formatPeriod, imageUrl, sparqlString } from '../lib/util.js';
import { entityNames } from '../lib/gnd.js';

const ENDPOINT = 'https://nfdi4culture.de/sparql';

const PREFIXES = `PREFIX cto: <https://nfdi4culture.de/ontology/>
PREFIX nfdi: <https://nfdi.fiz-karlsruhe.de/ontology/>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX schema: <http://schema.org/>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
`;

// Datierung (cto:CTO_0001073) ist freier Text: „1530“, „1530-1540“, „April 12, 1530“,
// „ca. 800“, ISO-Intervalle … Als Jahr gilt die erste drei- oder vierstellige Zahl.
// Ohne solche Zahl („19. century“, „None“) gilt ein Objekt als undatiert.
const yearOf = (v) => `xsd:integer(REPLACE(STR(${v}), "^.*?([0-9]{3,4}).*$", "$1"))`;

/**
 * Suchbegriffe zerlegen: "Phrasen in Anführungszeichen" bleiben zusammen,
 * NOT oder ein vorangestelltes Minus schließen den folgenden Begriff aus.
 * AND/OR werden ignoriert (alle übrigen Begriffe müssen vorkommen).
 */
function terms(q) {
  const out = [];
  const re = /(-?)"([^"]+)"|(\S+)/g;
  let negateNext = false;
  let m;
  while ((m = re.exec(q))) {
    let raw = m[2] ?? m[3];
    let negate = negateNext || m[1] === '-';
    negateNext = false;
    if (m[3]) {
      if (/^(not|nicht)$/i.test(raw)) { negateNext = true; continue; }
      if (/^(and|und|or|oder)$/i.test(raw)) continue;
      if (raw.startsWith('-') && raw.length > 1) { negate = true; raw = raw.slice(1); }
    }
    const t = raw.replace(/[*?]/g, '').trim().toLowerCase();
    if (t) out.push({ text: t, negate });
  }
  return out;
}

function matchPattern(q, withImage, entity, from = null, to = null) {
  // Mit GND-Datensatz: Eine der Namensformen muss in der Bezeichnung stehen.
  const names = entity ? entityNames(entity, { order: 'both', max: 8 }).map((n) => n.toLowerCase()) : [];
  const filters = names.length
    ? `FILTER(${names.map((n) => `CONTAINS(LCASE(STR(?label)), ${sparqlString(n)})`).join(' || ')})`
    : terms(q)
      .map((t) => `FILTER(${t.negate ? '!' : ''}CONTAINS(LCASE(STR(?label)), ${sparqlString(t.text)}))`)
      .join('\n    ');
  const image = withImage ? '\n    ?item schema:associatedMedia ?m0 . ?m0 cto:CTO_0001021 ?u0 .' : '';
  const range = [from != null ? `?yf >= ${Number(from)}` : '', to != null ? `?yf <= ${Number(to)}` : ''].filter(Boolean);
  const period = range.length
    ? `\n    ?item cto:CTO_0001073 ?pf . BIND(${yearOf('?pf')} AS ?yf) FILTER(${range.join(' && ')})`
    : '';
  return `?item a cto:CTO_0001005 ; rdfs:label ?label .
    ${filters}${image}${period}`;
}

async function sparql(query, signal, timeout) {
  const json = await fetchJSON(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/sparql-results+json',
    },
    body: new URLSearchParams({ query }),
    signal,
    timeout,
  });
  return json.results?.bindings || [];
}

const val = (b, key) => b[key]?.value || '';

/** Zahl der Treffer je Jahr (ohne Zeitraum, damit die Zeitleiste ihn erweitern kann). */
const yearCache = new Map();
function yearCounts(q, filters, global) {
  const feed = filters.find((f) => f.field === 'feed')?.value;
  const feedPattern = feed ? `\n    ?item cto:CTO_0001006 <${feed.replace(/[<>"\s]/g, '')}> .` : '';
  const query = `${PREFIXES}
SELECT ?y (COUNT(DISTINCT ?item) AS ?n) WHERE {
    ${matchPattern(q, !!global.digital, global.entity || null)}${feedPattern}
    OPTIONAL { ?item cto:CTO_0001073 ?p . BIND(${yearOf('?p')} AS ?y) }
} GROUP BY ?y`;
  if (!yearCache.has(query)) {
    if (yearCache.size > 20) yearCache.delete(yearCache.keys().next().value);
    const promise = sparql(query, undefined, 60000).then((rows) => {
      const byYear = [];
      let undated = 0;
      for (const b of rows) {
        const n = Number(val(b, 'n')) || 0;
        const y = Number.parseInt(val(b, 'y'), 10);
        if (Number.isFinite(y)) byYear.push([y, n]);
        else undated += n;
      }
      return { byYear, undated };
    });
    promise.catch(() => yearCache.delete(query));
    yearCache.set(query, promise);
  }
  return yearCache.get(query);
}

export const ckgSource = {
  id: 'ckg',
  name: 'Culture Knowledge Graph',
  short: 'Culture KG',
  description: 'Forschungsdaten aus den Datenfeeds der NFDI4Culture-Community (SPARQL).',
  homepage: 'https://nfdi4culture.de/resources/knowledge-graph.html',
  dateSupport: 'full',
  dateBasis: 'Datierung',
  options: [],
  // Durchsucht wird nur die Bezeichnung; sie entspricht dem Titel.
  // „Nur mit Digitalisat“ heißt hier: mit verknüpfter Abbildung.
  support: { fields: { title: true }, digital: 'filter' },

  portalUrl: () => 'https://nfdi4culture.de/resources/knowledge-graph.html',

  /**
   * Treffer je Jahr in einer einzigen Abfrage; daraus bildet die Zeitleiste
   * beliebige Abschnitte. Das Ergebnis wird je Suche zwischengespeichert,
   * weil die Zeitleiste erst eine Übersicht und dann feinere Abschnitte anfordert.
   */
  async dateHistogram({ q, filters = [], global = {}, bins }) {
    // Nur Operatoren, kein Suchwort: nicht den ganzen Graphen zählen.
    if (!global.entity && !terms(q).some((t) => !t.negate)) return { counts: bins.map(() => 0), before: 0, after: 0, total: 0 };
    const years = await yearCounts(q, filters, global);
    const counts = bins.map(() => 0);
    let before = 0;
    let after = 0;
    let total = years.undated;
    for (const [y, n] of years.byYear) {
      total += n;
      if (y < bins[0][0]) before += n;
      else if (y > bins.at(-1)[1]) after += n;
      else {
        const i = bins.findIndex(([a, b]) => y >= a && y <= b);
        if (i !== -1) counts[i] += n;
      }
    }
    return { counts, before, after, total };
  },

  async search({ q, from, to, filters, cursor, pageSize, signal, global = {} }) {
    const withImage = !!global.digital;
    const entity = global.entity || null;
    if (!entity && !terms(q).some((t) => !t.negate)) {
      return { total: 0, items: [], cursor: null, notice: 'Bitte einen Suchbegriff eingeben, der nicht nur aus Operatoren besteht.' };
    }
    const offset = cursor?.offset ?? 0;
    const feed = filters.find((f) => f.field === 'feed')?.value;
    const feedPattern = feed ? `\n    ?item cto:CTO_0001006 <${feed.replace(/[<>"\s]/g, '')}> .` : '';
    const match = matchPattern(q, withImage, entity, from, to) + feedPattern;

    const query = `${PREFIXES}
SELECT ?item ?label (SAMPLE(?url_) AS ?url) (SAMPLE(?feedLabel_) AS ?feedLabel)
       (SAMPLE(?period_) AS ?period) (SAMPLE(?img_) AS ?img)
WHERE {
  { SELECT DISTINCT ?item ?label WHERE {
    ${match}
  } LIMIT ${pageSize + 1} OFFSET ${offset} }
  OPTIONAL { ?item nfdi:NFDI_0001008 ?url_ }
  OPTIONAL { ?item cto:CTO_0001006 ?feed_ . ?feed_ rdfs:label ?feedLabel_ }
  OPTIONAL { ?item cto:CTO_0001073 ?period_ }
  OPTIONAL { ?item schema:associatedMedia ?m . ?m cto:CTO_0001021 ?img_ }
}
GROUP BY ?item ?label`;

    const rows = await sparql(query, signal, 45000);
    const hasMore = rows.length > pageSize;
    const items = rows.slice(0, pageSize).map((b) => {
      return {
        title: val(b, 'label') || val(b, 'item'),
        date: formatPeriod(val(b, 'period')),
        context: val(b, 'feedLabel'),
        thumb: imageUrl(val(b, 'img')),
        url: val(b, 'url') || val(b, 'item'),
        ref: val(b, 'item'),
      };
    });

    const result = {
      total: null,
      items,
      cursor: hasMore ? { offset: offset + pageSize } : null,
      apiUrl: `${ENDPOINT}?query=${encodeURIComponent(query)}`,
      apiQuery: query,
    };

    if (offset === 0) {
      // Zählung je Datenfeed: liefert Gesamtzahl und Facette. Kann bei
      // sehr häufigen Wörtern einige Sekunden dauern, daher nachgelagert.
      const countQuery = `${PREFIXES}
SELECT ?feed (SAMPLE(?fl) AS ?feedLabel) (COUNT(DISTINCT ?item) AS ?n) WHERE {
    ${matchPattern(q, withImage, entity, from, to)}
    OPTIONAL { ?item cto:CTO_0001006 ?feed . OPTIONAL { ?feed rdfs:label ?fl } }
} GROUP BY ?feed ORDER BY DESC(?n)`;
      const counts = sparql(countQuery, signal, 60000).then((bindings) =>
        bindings.map((b) => ({
          value: val(b, 'feed'),
          label: val(b, 'feedLabel') || val(b, 'feed') || 'ohne Datenfeed',
          count: Number(val(b, 'n')) || 0,
        })));
      result.totalPromise = counts.then((values) =>
        feed
          ? values.find((v) => v.value === feed)?.count ?? items.length
          : values.reduce((sum, v) => sum + v.count, 0));
      result.facetsPromise = counts.then((values) => {
        const usable = values.filter((v) => v.value);
        return usable.length > 1 || feed
          ? [{ field: 'feed', label: 'Datenfeed', values: usable.slice(0, 12) }]
          : [];
      });
    }
    return result;
  },
};
