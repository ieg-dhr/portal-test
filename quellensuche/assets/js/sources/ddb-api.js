// Gemeinsame Bausteine für die Solr-Indizes der Deutschen Digitalen Bibliothek
// (API Version 2, ohne API-Schlüssel, CORS-fähig).
// Doku: https://api.deutsche-digitale-bibliothek.de/2/q/openapi

import { fetchJSON } from '../lib/util.js';

export const DDB_API = 'https://api.deutsche-digitale-bibliothek.de/2/search/index';
export const DDB_IIIF = 'https://iiif.deutsche-digitale-bibliothek.de/image/2';

/** URL für eine Solr-Abfrage bauen. Arrays werden als wiederholte Parameter gesendet. */
export function ddbSolrUrl(index, params) {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value == null || value === '') continue;
    for (const v of Array.isArray(value) ? value : [value]) sp.append(key, v);
  }
  sp.set('wt', 'json');
  return `${DDB_API}/${index}/select?${sp}`;
}

export async function ddbSolr(index, params, signal) {
  const url = ddbSolrUrl(index, params);
  const json = await fetchJSON(url, { signal });
  return { json, url };
}

/** Vorschaubild über den IIIF-Server der DDB. */
export const ddbThumb = (binaryId, size = 240) =>
  binaryId ? `${DDB_IIIF}/${binaryId}/full/!${size},${size}/0/default.jpg` : '';

// Der Such-Index speichert Zeitangaben als Tageszählung (begin_time / end_time).
// Referenzpunkt aus dem Index ermittelt: Tag 674604 = 1. Januar 1848.
const ANCHOR_DAY = 674604;
const ANCHOR_MS = Date.UTC(1848, 0, 1);
const DAY_MS = 86400000;

function utcDate(year, month, day) {
  const d = new Date(Date.UTC(2000, 0, 1));
  d.setUTCFullYear(year, month, day);
  return d.getTime();
}

export const ddbDayFromDate = (year, month = 0, day = 1) =>
  ANCHOR_DAY + Math.round((utcDate(year, month, day) - ANCHOR_MS) / DAY_MS);

export const ddbYearFromDay = (dayNumber) =>
  new Date(ANCHOR_MS + (dayNumber - ANCHOR_DAY) * DAY_MS).getUTCFullYear();

/** Filter für Objekte, deren Laufzeit den Zeitraum [from, to] berührt. */
export function ddbTimeFilter(from, to) {
  if (from == null && to == null) return null;
  const parts = [];
  if (to != null) parts.push(`begin_time:[* TO ${ddbDayFromDate(to, 11, 31)}]`);
  if (from != null) parts.push(`end_time:[${ddbDayFromDate(from, 0, 1)} TO *]`);
  return parts.join(' AND ');
}

export const DDB_SECTORS = {
  sec_01: 'Archiv',
  sec_02: 'Bibliothek',
  sec_03: 'Denkmalpflege',
  sec_04: 'Forschung',
  sec_05: 'Mediathek',
  sec_06: 'Museum',
  sec_07: 'Sonstige',
};

export const DDB_MEDIATYPES = {
  mediatype_001: 'Audio',
  mediatype_002: 'Bild',
  mediatype_003: 'Text',
  mediatype_005: 'Video',
  mediatype_007: 'Ohne Digitalisat',
  mediatype_010: '3D',
};

/** Solr-Facetten ([wert, anzahl, wert, anzahl, …]) in ein Array umwandeln. */
export function ddbFacetValues(flat = [], labels = {}) {
  const values = [];
  for (let i = 0; i < flat.length; i += 2) {
    if (flat[i + 1] > 0) values.push({ value: flat[i], label: labels[flat[i]] || flat[i], count: flat[i + 1] });
  }
  return values;
}
