// Gemeinsame Normdatei (GND) über lobid-gnd (https://lobid.org/gnd, hbz, CORS-fähig).
// 1. Vorschläge beim Tippen (format=json:suggest)
// 2. Datensatz einer gewählten Person oder eines Orts mit allen Namensformen
// 3. Namensformen für die Suche in den Quellen aufbereiten

import { fetchJSON } from './util.js';

const LOBID = 'https://lobid.org/gnd';

const TYPE_FILTER = {
  person: 'type:Person',
  place: 'type:PlaceOrGeographicName',
  any: '(type:Person OR type:PlaceOrGeographicName OR type:CorporateBody)',
};

/** Art eines GND-Datensatzes: person, place, org oder other. */
export function kindFromTypes(types = []) {
  const t = new Set(types);
  if (t.has('Person') || t.has('DifferentiatedPerson')) return 'person';
  if (t.has('PlaceOrGeographicName') || t.has('TerritorialCorporateBodyOrAdministrativeUnit')) return 'place';
  if (t.has('CorporateBody') || t.has('ConferenceOrEvent')) return 'org';
  return 'other';
}

/** Art aus der Kategorie eines Vorschlags (z. B. „Individualisierte Person“). */
export function kindFromCategory(category = '') {
  if (/Person/i.test(category)) return 'person';
  if (/Geografikum|Gebietskörperschaft|Bauwerk|Land oder Staat|Ort|Verwaltungseinheit|Naturräumlich|Gewässer/i.test(category)) return 'place';
  if (/Körperschaft|Konferenz|Veranstaltung|Familie/i.test(category)) return 'org';
  return 'other';
}

export const KIND_LABELS = { person: 'Person', place: 'Ort', org: 'Körperschaft', other: 'Normdatensatz' };

export const gndIdFromUri = (uri) => String(uri || '').replace(/\/+$/, '').split('/').pop();

/**
 * Vorschläge zu einem Suchtext. Zwei Abfragen parallel: zuerst Datensätze mit
 * Wikipedia-Artikel (meist die bekannteren), dann die übrigen.
 */
export async function suggest(text, { kind = 'any', size = 7, signal } = {}) {
  const q = String(text || '').trim();
  if (q.length < 3) return [];
  const filter = TYPE_FILTER[kind] || TYPE_FILTER.any;
  const url = (f, n) => `${LOBID}/search?${new URLSearchParams({ q, filter: f, format: 'json:suggest', size: String(n) })}`;
  const [known, all] = await Promise.allSettled([
    fetchJSON(url(`${filter} AND _exists_:wikipedia`, 5), { signal, timeout: 8000 }),
    fetchJSON(url(filter, size), { signal, timeout: 8000 }),
  ]);
  if (signal?.aborted) return [];
  const list = [
    ...(known.status === 'fulfilled' && Array.isArray(known.value) ? known.value : []),
    ...(all.status === 'fulfilled' && Array.isArray(all.value) ? all.value : []),
  ];
  if (!list.length && all.status === 'rejected') throw all.reason;
  const seen = new Set();
  const out = [];
  for (const s of list) {
    const id = gndIdFromUri(s.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const [name, ...rest] = String(s.label || '').split(' | ');
    out.push({ id, name: name.trim(), info: rest.join(', ').trim(), category: s.category || '', kind: kindFromCategory(s.category) });
    if (out.length >= size) break;
  }
  return out;
}

/** Datensatz laden und für die Suche aufbereiten. */
export async function loadEntity(id, { signal } = {}) {
  const clean = String(id || '').replace(/[^0-9Xx-]/g, '');
  if (!clean) throw new Error('Ungültige GND-Nummer.');
  const json = await fetchJSON(`${LOBID}/${encodeURIComponent(clean)}.json`, { signal, timeout: 10000 });
  const dates = [json.dateOfBirth, json.dateOfDeath].flat().filter(Boolean).map((d) => String(d).slice(0, 4));
  const occupations = (json.professionOrOccupation || []).map((o) => o.label).filter(Boolean).slice(0, 2);
  return {
    id: json.gndIdentifier || clean,
    name: json.preferredName || clean,
    kind: kindFromTypes(json.type),
    info: [dates.length ? dates.join('–') : '', ...occupations].filter(Boolean).join(', '),
    names: [json.preferredName, ...(json.variantName || [])].filter(Boolean),
    // Verknüpfungen mit anderen Normdaten (VIAF, Wikidata, GeoNames …), etwa für
    // correspSearch, das Orte nur über GeoNames kennt.
    sameAs: (json.sameAs || []).map((s) => s?.id).filter(Boolean),
  };
}

/* ---------- Namensformen ---------- */

// Nur lateinische Schrift: Formen in anderen Schriften finden in den Quellen kaum etwas.
const LATIN = /^[\p{Script=Latin}\p{Mark}\p{Number}\s.,'’()\-–&/]+$/u;

/** „Stuyvesant, Petrus“ → „Petrus Stuyvesant“; Zusätze in Klammern fallen weg. */
export function naturalName(name) {
  const base = String(name || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const m = /^([^,]+),\s*([^,]+)$/.exec(base);
  return m ? `${m[2]} ${m[1]}`.trim() : base;
}

/** Ohne Klammerzusätze, Reihenfolge wie in der GND („Stuyvesant, Petrus“, „Münster“). */
export const plainName = (name) => String(name || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();

/** Familienname einer Person („Stuyvesant, Petrus“ → „Stuyvesant“). */
export function surname(name) {
  const base = plainName(name);
  return base.includes(',') ? base.split(',')[0].trim() : base.split(' ').at(-1);
}

/**
 * Namensformen für die Suche. order: 'natural' (Petrus Stuyvesant),
 * 'inverted' (Stuyvesant, Petrus) oder 'both'; max begrenzt die Anzahl.
 */
export function entityNames(entity, { order = 'both', max = 10 } = {}) {
  if (!entity?.names?.length) return [];
  const out = [];
  const seen = new Set();
  const add = (n) => {
    const v = n.trim();
    const key = v.toLowerCase();
    if (v.length < 2 || seen.has(key)) return;
    seen.add(key);
    out.push(v);
  };
  for (const raw of entity.names) {
    if (!LATIN.test(raw)) continue;
    if (order !== 'inverted') add(naturalName(raw));
    if (order !== 'natural') add(plainName(raw));
    if (out.length >= max) break;
  }
  return out.slice(0, max);
}

/** Familiennamen aller Namensformen einer Person, ohne Dubletten. */
export function entitySurnames(entity, max = 4) {
  const seen = new Set();
  const out = [];
  for (const raw of entity?.names || []) {
    if (!LATIN.test(raw)) continue;
    const s = surname(raw);
    if (s.length > 1 && !seen.has(s.toLowerCase())) { seen.add(s.toLowerCase()); out.push(s); }
    if (out.length >= max) break;
  }
  return out;
}

export const gndUri = (id) => `https://d-nb.info/gnd/${id}`;
