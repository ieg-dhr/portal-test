// Quellensuche – Oberfläche, Zustand und Ablauf der parallelen Abfragen.

import { esc, formatCount, safeUrl } from './lib/util.js';
import { allSources } from './sources/index.js';
import { createTimeline, DEFAULT_NOTE, bestandCounts, bestandEstimate, coreSpan, formatShort } from './timeline.js';
import { planFor, isField } from './lib/scope.js';
import { suggest, loadEntity, KIND_LABELS, entityNames } from './lib/gnd.js';

/* ---------- Konfiguration (aus _config.yml und _data/sources.yml) ---------- */

const configEl = document.getElementById('site-config');
let siteConfig = {};
try { siteConfig = configEl ? JSON.parse(configEl.textContent) : {}; } catch { siteConfig = {}; }

const PAGE_SIZE = Math.min(Math.max(Number(siteConfig.page_size) || 10, 5), 50);
const yamlSources = Array.isArray(siteConfig.sources) && siteConfig.sources.length
  ? siteConfig.sources
  : allSources.map((s) => ({ id: s.id }));

const sources = yamlSources
  .map((entry) => {
    const adapter = allSources.find((s) => s.id === entry.id);
    if (!adapter || entry.enabled === false) return null;
    return { ...adapter, config: entry, defaultOn: entry.default_on !== false };
  })
  .filter(Boolean);
const byId = Object.fromEntries(sources.map((s) => [s.id, s]));

/* Gruppen in Quellenauswahl, Trefferübersicht und Ergebnisabschnitten (group in
   _data/sources.yml). Quellen ohne Gruppe stehen zuerst. */
const GROUPS = { forschungsdaten: 'Forschungsdaten' };
const groupOf = (s) => (GROUPS[s?.config?.group] ? s.config.group : '');
/** Liefert die Gruppe, wenn mit dieser Quelle eine neue beginnt. */
const startsGroup = (list, i) => {
  const g = groupOf(list[i]);
  return g && (i === 0 || groupOf(list[i - 1]) !== g) ? g : '';
};

/* ---------- Zustand ---------- */

const state = {
  q: '',
  from: null,
  to: null,
  field: 'all',     // überall | title | person | place
  digital: false,
  entityId: null,   // GND-Nummer aus der URL oder aus einem Vorschlag
  entity: null,     // geladener GND-Datensatz mit Namensformen
  entityQuery: null, // Suchtext, zu dem der GND-Bezug gehört; wer ihn ändert, sucht wieder frei
  active: new Set(),
  options: {},
  filters: {},
  runs: {},
  searched: false,
  focus: null,      // Quelle, die allein gezeigt wird (Klick in „Treffer je Quelle“)
};

const defaultOptions = (src) =>
  Object.fromEntries((src.options || []).map((o) => [o.key, o.default ?? (o.type === 'checkbox' ? false : '')]));

function coerceOption(src, key, raw) {
  const def = (src.options || []).find((o) => o.key === key);
  if (!def) return undefined;
  if (def.type === 'checkbox') return raw === '1' || raw === 'true';
  return def.choices.some(([v]) => v === raw) ? raw : def.default;
}

function parseYear(value) {
  const n = parseInt(String(value ?? '').trim(), 10);
  return Number.isFinite(n) && n > -10000 && n < 10000 ? n : null;
}

const activeSources = () => sources.filter((s) => state.active.has(s.id));

/* ---------- URL <-> Zustand ---------- */

function readUrl() {
  const p = new URLSearchParams(location.search);
  state.q = (p.get('q') || '').trim();
  state.from = parseYear(p.get('von'));
  state.to = parseYear(p.get('bis'));
  if (state.from != null && state.to != null && state.from > state.to) [state.from, state.to] = [state.to, state.from];
  state.field = isField(p.get('feld')) ? p.get('feld') : 'all';
  state.digital = p.get('digital') === '1';
  const gnd = (p.get('gnd') || '').replace(/[^0-9Xx-]/g, '');
  if (gnd !== state.entityId) state.entity = null;
  state.entityId = gnd || null;
  state.entityQuery = gnd ? state.q : null;
  const nur = p.get('nur');
  state.focus = byId[nur] ? nur : null;
  const list = p.get('quellen');
  state.active = new Set(list
    ? list.split(',').filter((id) => byId[id])
    : sources.filter((s) => s.defaultOn).map((s) => s.id));
  state.options = {};
  state.filters = {};
  for (const s of sources) {
    state.options[s.id] = defaultOptions(s);
    state.filters[s.id] = [];
  }
  for (const raw of p.getAll('o')) {
    const [id, key, ...rest] = raw.split('|');
    const value = byId[id] ? coerceOption(byId[id], key, rest.join('|')) : undefined;
    if (value !== undefined) state.options[id][key] = value;
  }
  for (const raw of p.getAll('f')) {
    const [id, field, ...rest] = raw.split('|');
    if (byId[id] && field) state.filters[id].push({ field, value: rest.join('|') });
  }
}

function writeUrl(push) {
  const p = new URLSearchParams();
  if (state.q) p.set('q', state.q);
  if (state.from != null) p.set('von', state.from);
  if (state.to != null) p.set('bis', state.to);
  if (state.field !== 'all') p.set('feld', state.field);
  if (state.digital) p.set('digital', '1');
  if (state.entityId) p.set('gnd', state.entityId);
  if (state.q && state.focus) p.set('nur', state.focus);
  const defaults = sources.filter((s) => s.defaultOn).map((s) => s.id).join(',');
  const active = activeSources().map((s) => s.id).join(',');
  if (active !== defaults) p.set('quellen', active);
  for (const s of sources) {
    const defs = defaultOptions(s);
    for (const [key, value] of Object.entries(state.options[s.id] || {})) {
      if (value !== defs[key]) p.append('o', `${s.id}|${key}|${value === true ? '1' : value}`);
    }
    for (const f of state.filters[s.id] || []) p.append('f', `${s.id}|${f.field}|${f.value}`);
  }
  const query = p.toString();
  const url = `${location.pathname}${query ? `?${query}` : ''}`;
  history[push ? 'pushState' : 'replaceState'](null, '', url);
  lastSearch = location.search;
  updateTitle();
}

function updateTitle() {
  const base = document.documentElement.dataset.siteTitle || document.title.split(' – ').pop();
  document.title = state.q ? `${state.q} – ${base}` : base;
}

/* ---------- DOM-Referenzen ---------- */

const $ = (sel, root = document) => root.querySelector(sel);
const form = $('#search-form');
const input = $('#q');
const fromInput = $('#from');
const toInput = $('#to');
const toggles = $('#source-toggles');
const fieldSelect = $('#field');
const digitalBox = $('#digital');
const gndChip = $('#gnd-chip');
const gndPopup = $('#gnd-popup');
const gndList = $('#gnd-list');
const intro = $('#intro');
const resultsEl = $('#results');
const ledgerEl = $('#ledger');
const sectionsEl = $('#sections');
const statusEl = $('#search-status');
const timelineEl = $('#timeline');
const focusBar = $('#focus-bar');
const searchEl = $('.search');
const settingsToggle = $('#settings-toggle');
const settingsSummary = $('#settings-summary');
const emptyEl = $('#empty-sources');

/* ---------- Tastaturfokus ---------- */

/** Woran sich ein Bedienelement nach einem Neuaufbau wiederfinden lässt. */
function focusKey(el) {
  const d = el.dataset;
  const attr = (name, value) => `[data-${name}="${CSS.escape(value)}"]`;
  if (el.id) return `#${CSS.escape(el.id)}`;
  if (d.option) return attr('option', d.option);
  // Ein Filter wechselt beim Anklicken zwischen Facette und aktivem Filter: gleiches Feld, gleicher Wert.
  if (d.field) return attr('field', d.field) + attr('value', d.value);
  if (d.gnd) return attr('gnd', d.gnd);
  if (d.goto) return attr('goto', d.goto);
  if (d.link) return attr('link', d.link);
  if (d.action) return attr('action', d.action);
  return null;
}

/**
 * Bereich neu aufbauen, ohne den Fokus zu verlieren: Wird das Element mit dem Fokus
 * dabei ersetzt, bekommt ihn sein Nachfolger, sonst das Element aus fallback. Ohne
 * das begänne die Tabulatortaste wieder am Seitenanfang.
 */
function keepFocus(root, render, fallback) {
  const before = document.activeElement;
  const inside = before && before !== root && root.contains(before);
  const key = inside ? focusKey(before) : null;
  render();
  // Unverändert, oder render() hat den Fokus selbst gesetzt.
  if (!inside || (document.activeElement && document.activeElement !== document.body)) return;
  // Der Nachfolger kann in einem eingeklappten Bereich liegen und den Fokus nicht annehmen.
  for (const target of [key && root.querySelector(key), fallback?.()]) {
    target?.focus({ preventScroll: true });
    if (target && document.activeElement === target) return;
  }
}

/* ---------- Formular ---------- */

function buildToggles() {
  toggles.innerHTML = sources.map((s, i) => `${startsGroup(sources, i) ? `
    <p class="toggle-group">${esc(GROUPS[groupOf(s)])}</p>` : ''}
    <label class="toggle" data-src="${s.id}">
      <input type="checkbox" name="quellen" value="${s.id}">
      <span class="toggle-text"><span class="toggle-name">${esc(s.short)}</span>${s.support?.duplicates ? '<small class="toggle-dup" hidden></small>' : ''}</span>${toggleStrip(siteConfig.bestand?.sources?.[s.id])}
    </label>`).join('');
  updateToggleStrips();
}

/* Zusatz im Schalter, solange eine Quelle Doppeltes ausblendet („DDB ohne Archivgut“),
   damit schon bei der Auswahl sichtbar ist, dass die beiden Quellen sich teilen. */
function updateDupBadges() {
  const sc = scope();
  for (const badge of toggles.querySelectorAll('.toggle-dup')) {
    const s = byId[badge.closest('.toggle').dataset.src];
    const dup = state.active.has(s.id) ? dedupeOf(s, planFor(s, sc)) : null;
    badge.hidden = !dup;
    badge.textContent = dup?.badge || '';
    badge.title = dup?.note || '';
  }
}

/* Schmaler Streifen unten in jedem Quellenschalter: Bestand je Jahrzehnt von 1450
   bis heute, je dunkler, desto mehr. Ein Zeitraum in „von/bis“ blendet den Rest ab. */
const STRIP_FROM = 1450;

function toggleStrip(data) {
  if (!data?.counts?.length) return '';
  const bins = [];
  for (let y = STRIP_FROM; y <= new Date().getFullYear(); y += 10) bins.push([y, y + 9]);
  const { counts } = bestandCounts(data, bins);
  const max = Math.max(...counts);
  if (!(max > 0)) return '';
  const rects = counts.map((c, i) => (c > 0
    ? `<rect x="${i}" y="0" width="1" height="1" data-y="${bins[i][0]}" fill-opacity="${(0.12 + 0.88 * Math.sqrt(c / max)).toFixed(2)}"/>`
    : '')).join('');
  return `<svg class="toggle-strip" viewBox="0 0 ${bins.length} 1" preserveAspectRatio="none" aria-hidden="true" focusable="false">${rects}</svg>`;
}

function updateToggleStrips() {
  const from = parseYear(fromInput.value);
  const to = parseYear(toInput.value);
  const data = siteConfig.bestand?.sources || {};
  for (const label of toggles.querySelectorAll('.toggle')) {
    const src = byId[label.dataset.src];
    const d = data[label.dataset.src];
    for (const rect of label.querySelectorAll('.toggle-strip rect')) {
      const y = Number(rect.dataset.y);
      rect.classList.toggle('out', (from != null && y + 9 < from) || (to != null && y > to));
    }
    let title = src.name;
    const span = coreSpan(d);
    if (span) {
      title += `: ${formatShort(d.total)} Einträge, 90 % der datierten ${span[0]}–${span[1]}${src.dateBasis ? ` (${src.dateBasis})` : ''}`;
      if (from != null || to != null) title += `; ${from ?? '…'}–${to ?? '…'}: etwa ${formatShort(bestandEstimate(d, from, to))}`;
    } else if (src.dateSupport === 'none') {
      title += ': ohne historische Datierung';
    }
    label.title = title;
  }
}

function syncForm() {
  input.value = state.q;
  fromInput.value = state.from ?? '';
  toInput.value = state.to ?? '';
  if (fieldSelect) fieldSelect.value = state.field;
  if (digitalBox) digitalBox.checked = state.digital;
  renderEntityChip();
  for (const box of toggles.querySelectorAll('input')) box.checked = state.active.has(box.value);
  updateToggleStrips();
  updateDupBadges();
  updateSettingsSummary();
}

/* Nach einer Suche stehen die Eingrenzungen hinter einer Zeile mit Zusammenfassung,
   damit die Treffer gleich sichtbar sind. */
function updateSettingsSummary() {
  if (!settingsSummary) return;
  const field = fieldSelect && fieldSelect.value !== 'all' ? `in ${fieldSelect.selectedOptions[0]?.textContent.trim()}` : 'überall';
  const from = parseYear(fromInput.value);
  const to = parseYear(toInput.value);
  const period = from != null || to != null ? `${from ?? '…'}–${to ?? '…'}` : 'alle Jahre';
  const n = toggles.querySelectorAll('input:checked').length;
  const quellen = n === sources.length ? 'alle Quellen' : `${n} von ${sources.length} Quellen`;
  settingsSummary.textContent = [field, digitalBox?.checked ? 'nur mit Digitalisat' : '', period, quellen].filter(Boolean).join(', ');
}

function setSettingsOpen(open) {
  searchEl.classList.toggle('settings-open', open);
  settingsToggle?.setAttribute('aria-expanded', String(open));
}

settingsToggle?.addEventListener('click', () => setSettingsOpen(!searchEl.classList.contains('settings-open')));
form.addEventListener('input', updateSettingsSummary);
form.addEventListener('change', updateSettingsSummary);

// Zeitraum von Hand eingetragen: Streifen in den Quellenschaltern und, auf der
// Startseite, die Zeitleiste mit ihrer Schätzung gleich anpassen.
for (const field of [fromInput, toInput]) {
  field.addEventListener('change', () => {
    updateToggleStrips();
    if (state.searched) return;
    let from = parseYear(fromInput.value);
    let to = parseYear(toInput.value);
    if (from != null && to != null && from > to) [from, to] = [to, from];
    state.from = from;
    state.to = to;
    timeline.setRange(from, to);
  });
}

// „alle / keine“ bei den Quellen: wie einzelnes Umschalten, Kästchen für Kästchen.
$('.toggle-all')?.addEventListener('click', (event) => {
  const button = event.target.closest('[data-all]');
  if (!button) return;
  const on = button.dataset.all === '1';
  for (const box of toggles.querySelectorAll('input')) {
    if (box.checked === on) continue;
    box.checked = on;
    box.dispatchEvent(new Event('change', { bubbles: true }));
  }
});

function readForm() {
  state.q = input.value.trim();
  // Wer den Suchtext nach der Wahl eines GND-Vorschlags ändert, sucht wieder frei.
  if (state.entityId && state.q !== state.entityQuery) clearEntity();
  if (fieldSelect) state.field = isField(fieldSelect.value) ? fieldSelect.value : 'all';
  if (digitalBox) state.digital = digitalBox.checked;
  state.from = parseYear(fromInput.value);
  state.to = parseYear(toInput.value);
  if (state.from != null && state.to != null && state.from > state.to) {
    [state.from, state.to] = [state.to, state.from];
    fromInput.value = state.from;
    toInput.value = state.to;
  }
  state.active = new Set([...toggles.querySelectorAll('input:checked')].map((b) => b.value));
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  closeSuggestions();
  const previousQuery = state.q;
  readForm();
  if (!state.q) {
    input.focus();
    statusEl.textContent = 'Bitte einen Suchbegriff eingeben.';
    return;
  }
  if (!state.active.size) {
    statusEl.textContent = 'Bitte mindestens eine Quelle wählen.';
    setSettingsOpen(true);
    return;
  }
  // Facettenfilter und die Wahl einer einzelnen Quelle gelten nur für den Suchbegriff, zu dem sie gehören.
  if (state.q !== previousQuery) {
    for (const s of sources) state.filters[s.id] = [];
    state.focus = null;
  }
  setSettingsOpen(false);
  writeUrl(true);
  runAll();
});

// Eingrenzungen gelten für alle Quellen: nach einer Suche sofort neu suchen.
for (const control of [fieldSelect, digitalBox]) {
  control?.addEventListener('change', () => {
    readForm();
    if (!state.searched || !state.q) return;
    writeUrl(true);
    runAll();
  });
}

toggles.addEventListener('change', (event) => {
  const box = event.target.closest('input');
  if (!box) return;
  if (box.checked) state.active.add(box.value);
  else state.active.delete(box.value);
  if (state.focus && !state.active.has(state.focus)) state.focus = null;
  updateDupBadges();
  if (!state.searched) { refreshTimeline(); return; }
  writeUrl(false);
  if (box.checked) {
    layoutResults();
    runSource(box.value, false);
  } else {
    state.runs[box.value]?.controller?.abort();
    delete state.runs[box.value];
    layoutResults();
    renderLedger();
  }
  if (!state.active.size) statusEl.textContent = 'Keine Quelle gewählt.';
  // Quellen, die Doppeltes mit der umgeschalteten Quelle ausblenden (DDB ↔ Archivportal-D), neu suchen.
  for (const s of activeSources()) {
    if (s.id !== box.value && s.support?.duplicates?.of === box.value) runSource(s.id, false);
  }
  refreshTimeline();
});

// Zurück/Vor im Browser. Sprünge zu Abschnitten (#src-…) ändern nur den
// Anker und lösen in manchen Browsern ebenfalls popstate aus: ignorieren.
let lastSearch = location.search;
window.addEventListener('popstate', () => {
  if (location.search === lastSearch) return;
  // Nur die gezeigte Quelle hat sich geändert: nicht neu suchen.
  const withoutFocus = (search) => { const p = new URLSearchParams(search); p.delete('nur'); return p.toString(); };
  if (state.searched && withoutFocus(location.search) === withoutFocus(lastSearch)) {
    lastSearch = location.search;
    const nur = new URLSearchParams(location.search).get('nur');
    state.focus = byId[nur] ? nur : null;
    applyFocus();
    return;
  }
  lastSearch = location.search;
  readUrl();
  syncForm();
  runAll();
});

/* ---------- Ablauf ---------- */

let entityLoad = null;

/** GND-Datensatz zur Nummer in der URL laden, falls noch nicht geschehen. */
async function ensureEntity() {
  if (!state.entityId) { state.entity = null; return; }
  if (state.entity?.id === state.entityId) return;
  const id = state.entityId;
  statusEl.textContent = `Namensformen aus der GND werden geladen (${id}) …`;
  try {
    entityLoad = loadEntity(id);
    const entity = await entityLoad;
    if (state.entityId === id) state.entity = entity;
  } catch {
    if (state.entityId === id) {
      state.entity = null;
      state.entityId = null;
      state.entityQuery = null;
      statusEl.textContent = `Der GND-Datensatz ${id} ließ sich nicht laden; gesucht wird nur nach dem eingegebenen Text.`;
    }
  }
  renderEntityChip();
}

async function runAll() {
  for (const run of Object.values(state.runs)) run.controller?.abort();
  state.runs = {};
  const token = Symbol('run');
  runAll.token = token;
  if (state.q && state.entityId && state.entity?.id !== state.entityId) {
    await ensureEntity();
    if (runAll.token !== token) return;
  }
  document.body.classList.toggle('has-results', !!state.q);
  if (!state.q) {
    state.searched = false;
    resultsEl.hidden = true;
    intro.hidden = false;
    sectionsEl.innerHTML = '';
    ledgerEl.innerHTML = '';
    state.focus = null;
    applyFocus();
    statusEl.textContent = '';
    updateTitle();
    refreshTimeline();
    return;
  }
  state.searched = true;
  intro.hidden = true;
  resultsEl.hidden = false;
  sectionsEl.innerHTML = '';
  layoutResults();
  if (!activeSources().length) {
    timelineEl.hidden = true;
    statusEl.textContent = 'Keine Quelle ausgewählt. Wählen Sie oben mindestens eine Quelle aus.';
    return;
  }
  statusEl.textContent = `Suche nach „${state.q}“${state.entity ? ' mit allen Namensformen aus der GND' : ''} in ${activeSources().length} Quellen läuft.`;
  updateTitle();
  refreshTimeline();
  for (const s of activeSources()) runSource(s.id, false);
}

/* ---------- Zeitleiste ---------- */

const timeline = createTimeline({ root: timelineEl, onSelect: applyDateRange });

/* Zeitleiste der Startseite: Gesamtbestand je Jahrzehnt aus _data/bestand.json. */
const bestand = siteConfig.bestand?.sources || {};
const homeSlot = $('#home-timeline');
const resultsMain = $('.results-main');

/** Bestand einer Quelle ohne den Teil, den eine andere Quelle zeigt (DDB ohne Archivgut). */
function bestandWithout(data, other) {
  const step = data.step || 10;
  const counts = data.counts.map((n, i) => {
    const j = (data.start + i * step - other.start) / (other.step || 10);
    return Math.max(0, n - (Number.isInteger(j) ? other.counts[j] || 0 : 0));
  });
  return {
    ...data,
    counts,
    before: Math.max(0, (data.before || 0) - (other.before || 0)),
    after: Math.max(0, (data.after || 0) - (other.after || 0)),
    total: Math.max(0, data.total - other.total),
  };
}

/** Wird bei dieser Quelle gerade etwas ausgeblendet, das eine andere Quelle zeigt? */
function dedupeOf(s, plan = planFor(s, scope())) {
  const of = plan.global.dedupe;
  if (!of) return null;
  if (s.hidesDuplicates && !s.hidesDuplicates(state.filters[s.id] || [], plan.global, state.options[s.id] || {})) return null;
  return { ...s.support.duplicates, of };
}

/** Satz für die Zeitleiste, wenn eine Spur ohne Doppeltes zählt. */
function dedupeNote(list) {
  return list
    .filter(({ dup }) => dup)
    .map(({ s, dup }) => ` ${dup.note || `${s.short} ohne ${dup.label}, das unter ${byId[dup.of]?.short || dup.of} steht.`}`)
    .join('');
}

/**
 * Bestand einer Quelle für die Zeitleiste, ohne Doppeltes, wenn die Quelle es gerade
 * ausblendet. Liegt eine eigene Zählung ohne den doppelten Teil vor (Europeana ohne
 * die Objekte aus der DDB: without.ddb), gilt sie; sonst wird der Bestand der anderen
 * Quelle abgezogen (DDB ohne Archivportal-D, das ganz in der DDB enthalten ist).
 */
function bestandFor(s, dup) {
  const data = bestand[s.id];
  if (!data?.counts?.length) return null;
  if (!dup) return data;
  if (data.without?.[dup.of]?.counts?.length) return { ...data.without[dup.of] };
  return bestand[dup.of] ? bestandWithout(data, bestand[dup.of]) : data;
}

/** Zeilen alphabetisch nach Kurznamen; die Gruppe „Forschungsdaten“ wie überall auf der Seite am Ende. */
function byName(a, b) {
  const ga = groupOf(byId[a.id]) ? 1 : 0;
  const gb = groupOf(byId[b.id]) ? 1 : 0;
  return (ga - gb) || a.short.localeCompare(b.short, 'de');
}

/** Kann die Quelle ihre Treffer je Zeitabschnitt zählen (bei diesen Eingrenzungen)? */
const canCount = (s, global) => typeof s.dateHistogram === 'function' && s.canHistogram?.(global) !== false;

/** Warum eine Zeile keine Zeitverteilung zeigt. */
function noDistributionReason(s, plan) {
  if (s.dateSupport === 'none') return 'ohne historische Datierung';
  if (plan?.skip) return 'nicht durchsucht';
  return s.histogramReason?.(plan?.global) || 'Verteilung nicht abrufbar';
}

function refreshHomeTimeline() {
  homeSlot?.append(timelineEl);
  // Auf der Startseite alle Quellen, auch die nicht ausgewählten (blass): Die
  // Zeitleiste soll zeigen, welche Zeiträume jede Quelle abdeckt, bevor man wählt.
  const rows = sources.map((s) => {
    const d = dedupeOf(s);
    const dup = d && (bestand[d.of] || bestand[s.id]?.without?.[d.of]) ? d : null;
    const data = bestandFor(s, dup);
    return {
      s,
      dup: data ? dup : null,
      lane: {
        id: s.id,
        short: s.short,
        basis: s.dateBasis || '',
        bestand: data,
        key: `bestand|${siteConfig.bestand?.stand}|${dup?.of || ''}`,
        histogram: data ? (bins) => Promise.resolve(bestandCounts(data, bins)) : null,
        reason: data ? '' : s.dateSupport === 'none' ? 'ohne historische Datierung' : 'Bestand nicht gezählt',
        selected: state.active.has(s.id),
      },
    };
  });
  const off = rows.filter(({ lane }) => !lane.selected).length;
  timelineEl.hidden = !rows.some(({ lane }) => lane.bestand) || !homeSlot;
  if (timelineEl.hidden) return;
  timeline.update({
    mode: 'bestand',
    from: state.from,
    to: state.to,
    note: `Bestand je Jahrzehnt, Stand ${siteConfig.bestand.stand}: je dunkler, desto mehr Material in der Quelle; je höher die Zeile, desto größer die Quelle insgesamt. Rechts Umfang und Kernzeitraum mit 90 % der datierten Objekte, bei gewähltem Zeitraum eine Schätzung, wie viel hineinfällt. Ziehen oder Klicken wählt den Zeitraum der Suche.${off ? ' Blasse Zeilen: Quellen, die nicht ausgewählt sind.' : ''}${dedupeNote(rows.filter(({ lane }) => lane.selected))}`,
    steps: [10, 50, 100],
    // Fest auf die Neuzeit: Einzelne sehr frühe Datierungen (etwa im Culture KG)
    // würden die Ansicht sonst bis ins Mittelalter dehnen und vergröbern.
    window: { start: 1450, end: new Date().getFullYear() },
    lanes: rows.map(({ lane }) => lane).sort(byName),
  });
}

function refreshTimeline() {
  if (!state.q) { refreshHomeTimeline(); return; }
  if (resultsMain && timelineEl.parentElement !== resultsMain) resultsMain.prepend(timelineEl);
  // Jede gewählte Quelle bekommt eine Zeile, auch ohne Zählung je Abschnitt:
  // Dann steht dort der Grund und die Trefferzahl aus der Übersicht links.
  const rows = activeSources().map((s) => {
    const plan = planFor(s, scope());
    const d = plan.skip ? null : dedupeOf(s, plan);
    const counts = !plan.skip && s.dateSupport !== 'none' && canCount(s, plan.global);
    return {
      s,
      dup: d,
      lane: {
        id: s.id,
        short: s.short,
        basis: s.dateBasis || '',
        bestand: bestandFor(s, d && (bestand[d.of] || bestand[s.id]?.without?.[d.of]) ? d : null),
        key: counts ? JSON.stringify([state.q, state.options[s.id], state.filters[s.id], plan.global.field, plan.global.digital, plan.global.entity?.id, plan.global.dedupe]) : '',
        histogram: counts
          ? (bins) => s.dateHistogram({
            q: state.q, options: state.options[s.id], filters: state.filters[s.id] || [], global: plan.global, bins,
          })
          : null,
        reason: counts ? '' : noDistributionReason(s, plan),
        // Zählt die Quelle jeden Treffer in genau einem Abschnitt? Dann setzt die
        // Zeitleiste die Ansicht aus ihrer Übersicht zusammen (eine Anfrage weniger).
        additive: s.histogramAdditive !== false,
        status: () => ledgerCount(state.runs[s.id]),
      },
    };
  });
  timelineEl.hidden = !rows.some(({ lane }) => lane.histogram);
  if (timelineEl.hidden) return;
  timeline.update({
    mode: 'hits',
    from: state.from,
    to: state.to,
    note: DEFAULT_NOTE + dedupeNote(rows),
    lanes: rows.map(({ lane }) => lane).sort(byName),
  });
}

/** Zeitraum aus der Zeitleiste übernehmen: nur zeitabhängige Quellen neu abfragen. */
function applyDateRange(from, to) {
  state.from = from;
  state.to = to;
  syncForm();
  writeUrl(!!state.q); // auf der Startseite keinen neuen Verlaufseintrag
  timeline.setRange(from, to);
  const label = from == null && to == null ? 'aufgehoben' : `${from ?? '…'}–${to ?? '…'}`;
  if (!state.q) {
    statusEl.textContent = from == null && to == null
      ? 'Zeitraum aufgehoben.'
      : `Zeitraum ${label} gewählt. Er gilt für die nächste Suche.`;
    return;
  }
  statusEl.textContent = `Zeitraum ${label}. Die Treffer werden aktualisiert.`;
  for (const s of activeSources()) {
    if (s.dateSupport && s.dateSupport !== 'none') runSource(s.id, false);
    else renderSection(s.id);
  }
}

async function runSource(id, append) {
  const src = byId[id];
  let run = state.runs[id];
  if (!append) {
    run?.controller?.abort();
    run = { status: 'loading', items: [], rendered: 0 };
    state.runs[id] = run;
  } else if (!run?.cursor) {
    return;
  }
  const plan = planFor(src, scope());
  if (plan.skip) {
    Object.assign(run, { status: 'done', mode: 'skip', items: [], total: null, cursor: null, notices: plan.notices });
    renderSection(id);
    renderLedger();
    announceProgress();
    return;
  }
  const controller = new AbortController();
  run.controller = controller;
  run.loadingMore = append;
  run.moreError = null;
  renderSection(id);
  renderLedger();

  try {
    const result = await src.search({
      q: state.q,
      from: state.from,
      to: state.to,
      options: state.options[id],
      filters: state.filters[id] || [],
      cursor: append ? run.cursor : null,
      pageSize: PAGE_SIZE,
      signal: controller.signal,
      config: src.config,
      global: plan.global,
    });
    if (controller.signal.aborted || state.runs[id] !== run) return;

    run.items = append ? run.items.concat(result.items) : result.items;
    run.cursor = result.cursor;
    run.loadingMore = false;
    if (!append) {
      Object.assign(run, {
        status: 'done',
        total: result.total,
        totalApprox: !!result.totalApprox,
        totalNote: result.totalNote || '',
        facets: result.facets || null,
        facetsPending: !!result.facetsPromise,
        totalPending: result.total == null && !!result.totalPromise,
        apiUrl: result.apiUrl || '',
        apiUrlLabel: result.apiUrlLabel || 'API-Anfrage',
        apiQuery: result.apiQuery || '',
        apiQueryLabel: result.apiQueryLabel || 'SPARQL kopieren',
        raw: result.raw || '',
        notices: [...plan.notices, ...[].concat(result.notice || [])],
        links: result.links || null,
        choices: result.choices || null,
        choicesLabel: result.choicesLabel || '',
        statusLabel: result.statusLabel || '',
        emptyText: result.emptyText ?? null,
        portalUrl: result.portalUrl || '',
        hidden: result.hidden,
        mode: result.status || 'ok',
      });
      result.totalPromise?.then((total) => {
        if (state.runs[id] !== run) return;
        run.total = total;
        run.totalPending = false;
        renderSection(id);
        renderLedger();
        updateDoneMessage();
      }).catch(() => {
        if (state.runs[id] !== run) return;
        run.totalPending = false;
        renderSection(id);
        renderLedger();
        updateDoneMessage();
      });
      result.facetsPromise?.then((facets) => {
        if (state.runs[id] !== run) return;
        run.facets = facets;
        run.facetsPending = false;
        renderSection(id);
      }).catch(() => {
        if (state.runs[id] !== run) return;
        run.facetsPending = false;
        run.facetsFailed = true;
        renderSection(id);
      });
    }
    renderSection(id, { focusNew: append });
    renderLedger();
    announceProgress();
  } catch (error) {
    if (controller.signal.aborted || error.name === 'AbortError' || state.runs[id] !== run) return;
    run.loadingMore = false;
    if (append) run.moreError = error;
    else Object.assign(run, { status: 'error', error });
    renderSection(id);
    // Während des Ladens war der Knopf gesperrt und hat den Fokus abgegeben.
    if (append && document.activeElement === document.body) $(`#src-${id} [data-action="more"]`)?.focus({ preventScroll: true });
    renderLedger();
    announceProgress();
  }
}

function announceProgress() {
  const runs = activeSources().map((s) => state.runs[s.id]).filter(Boolean);
  if (runs.some((r) => r.status === 'loading')) return;
  const failed = runs.filter((r) => r.status === 'error').length;
  const found = runs.filter((r) => r.status === 'done' && (r.total > 0 || r.items.length));
  const sum = found.reduce((n, r) => n + (r.total ?? r.items.length), 0);
  // Untergrenze: Eine Quelle schätzt, zählt noch oder konnte nicht zählen.
  const atLeast = found.some((r) => r.totalApprox || r.total == null);
  const result = sum
    ? `${atLeast ? 'mindestens ' : ''}${formatCount(sum)} Treffer in ${found.length} von ${runs.length} Quellen`
    : 'keine Treffer';
  doneMessage = `Suche nach „${state.q}“ abgeschlossen: ${result}.${failed ? ` ${failed} Quelle${failed > 1 ? 'n' : ''} nicht erreichbar.` : ''}`;
  statusEl.textContent = doneMessage;
}

let doneMessage = '';

/** Zahl nachtragen, wenn eine Quelle erst nach dem Abschluss fertig zählt und die Meldung noch steht. */
function updateDoneMessage() {
  if (doneMessage && statusEl.textContent === doneMessage) announceProgress();
}

/* ---------- Trefferübersicht (linke Spalte) ---------- */

function ledgerCount(run) {
  if (!run || run.status === 'loading') return { text: 'sucht …', value: null };
  if (run.status === 'error') return { text: 'Fehler', value: null };
  if (run.mode === 'linkout') return { text: 'extern', value: null };
  if (run.mode === 'skip') return { text: '–', value: null };
  if (run.total == null) return { text: run.totalPending ? 'zählt …' : '–', value: null };
  return { text: `${run.totalApprox ? '≥ ' : ''}${formatCount(run.total)}`, value: run.total };
}

/** Ausgeblendete Treffer einer Quelle, die eine andere Quelle zeigt (für Balken und Zeile darunter). */
function hiddenDup(s, run) {
  if (run?.status !== 'done' || run.mode !== 'ok' || !(run.hidden > 0)) return null;
  const dup = dedupeOf(s);
  return dup && state.active.has(dup.of) ? { of: dup.of, n: run.hidden } : null;
}

function renderLedger() {
  const active = activeSources();
  const rows = active.map((s) => {
    const run = state.runs[s.id];
    const count = ledgerCount(run);
    return { s, run, count, dup: count.value != null ? hiddenDup(s, run) : null };
  });
  const max = Math.max(1, ...rows.map((r) => (r.count.value || 0) + (r.dup?.n || 0)));
  const scale = (v) => (v ? Math.max(0.03, Math.log10(v + 1) / Math.log10(max + 1)) : 0);
  // Der ausgeblendete Teil verlängert den Balken schraffiert in der Farbe der Quelle,
  // unter der er steht; die Zeile darunter springt dorthin.
  const dupFill = ({ count, dup }) => (dup
    ? `<span class="ledger-dup-fill" style="--w:${scale(count.value + dup.n) - scale(count.value)};--d:var(--c-${dup.of})"></span>`
    : '');
  const html = rows.map(({ s, run, count, dup }, i) => `${startsGroup(active, i) ? `
    <li class="ledger-group">${esc(GROUPS[groupOf(s)])}</li>` : ''}
    <li class="ledger-row${count.value === 0 ? ' is-zero' : ''}${state.focus === s.id ? ' is-focus' : ''}${dup ? ' has-dup' : ''}" data-src="${s.id}" data-status="${run?.status || 'loading'}">
      <a href="#src-${s.id}" data-link="${s.id}"${state.focus === s.id ? ' aria-current="true"' : ''} title="${state.focus === s.id ? 'Wieder alle Quellen zeigen' : `Nur ${esc(s.name)} zeigen`}">
        <span class="ledger-name">${esc(s.short)}</span>
        <span class="ledger-count">${esc(count.text)}</span>
        <span class="ledger-bar" aria-hidden="true"><span style="--w:${scale(count.value)}"></span>${dupFill({ count, dup })}</span>
      </a>${dup ? `
      <button type="button" class="ledger-dup" data-goto="${dup.of}" title="Diese Treffer stehen unter ${esc(byId[dup.of].name)}. Zum Abschnitt springen">+ ${formatCount(dup.n)} unter ${esc(byId[dup.of].short)}</button>` : ''}
    </li>`).join('');
  keepFocus(ledgerEl, () => { ledgerEl.innerHTML = html; });
  applyFocus();
  updateDupBadges();
  timeline.refresh();
}

/* ---------- Eine Quelle allein zeigen, Quellen ohne Treffer zusammenfassen ---------- */

/** Ohne Treffer und ohne eigene Einstellungen: genügt eine Erwähnung in einer Zeile. */
function isQuietEmpty(id) {
  const run = state.runs[id];
  if (!run || run.status !== 'done' || run.mode === 'linkout' || run.mode === 'skip') return false;
  if (run.total !== 0 || run.items.length) return false;
  if ((state.filters[id] || []).length) return false;
  const defs = defaultOptions(byId[id]);
  return Object.entries(state.options[id] || {}).every(([k, v]) => v === defs[k]);
}

function setHtml(el, html) {
  if (el.innerHTML !== html) el.innerHTML = html;
}

function applyFocus() {
  if (state.focus && !state.active.has(state.focus)) state.focus = null;
  const empty = [];
  for (const el of sectionsEl.children) {
    const id = el.dataset.src;
    const quiet = isQuietEmpty(id);
    if (quiet) empty.push(id);
    el.hidden = state.focus ? id !== state.focus : quiet;
  }
  // Überschrift einer Gruppe („Forschungsdaten“) über ihrem ersten sichtbaren Abschnitt,
  // nicht wenn nur eine Quelle gezeigt wird.
  let previous = '';
  for (const el of sectionsEl.children) {
    const group = el.hidden ? previous : el.dataset.group || '';
    if (!el.hidden && group && group !== previous && !state.focus) el.dataset.groupStart = GROUPS[group];
    else delete el.dataset.groupStart;
    previous = group;
  }
  focusBar.hidden = !state.focus;
  setHtml(focusBar, state.focus
    ? `<span>Gezeigt wird nur <strong>${esc(byId[state.focus].name)}</strong>.</span> <button type="button" class="linklike" data-focus="">Alle Quellen zeigen</button>`
    : '');
  const showEmpty = !state.focus && empty.length > 0;
  emptyEl.hidden = !showEmpty;
  setHtml(emptyEl, showEmpty
    ? `Keine Treffer in ${empty.map((id) => `<button type="button" class="linklike" data-focus="${id}" title="Abschnitt zeigen">${esc(byId[id].short)}</button>`).join(', ')}.`
    : '');
}

function setFocus(id) {
  state.focus = id && state.active.has(id) ? id : null;
  writeUrl(true);
  renderLedger();
  statusEl.textContent = state.focus ? `Gezeigt wird nur ${byId[state.focus].name}.` : 'Gezeigt werden alle Quellen.';
  const target = state.focus ? document.getElementById(`src-${state.focus}`) : sectionsEl;
  const top = (state.focus ? focusBar : target).getBoundingClientRect().top;
  if (top < 0 || top > window.innerHeight * 0.6) (state.focus ? focusBar : target).scrollIntoView({ block: 'start' });
}

/** Zum Abschnitt einer Quelle springen, etwa von „+ 6.509 unter DDB“ aus. */
function gotoSource(id) {
  if (!state.active.has(id)) return;
  let el = document.getElementById(`src-${id}`);
  if ((state.focus && state.focus !== id) || !el || el.hidden) {
    setFocus(id);
    el = document.getElementById(`src-${id}`);
  } else {
    el.scrollIntoView({ block: 'start' });
  }
  if (!el) return;
  $(`#h-${id}`, el)?.focus({ preventScroll: true });
  el.classList.remove('is-target');
  void el.offsetWidth; // Hervorhebung bei erneutem Sprung neu starten
  el.classList.add('is-target');
  setTimeout(() => el.classList.remove('is-target'), 1600);
}

ledgerEl.addEventListener('click', (event) => {
  const goto = event.target.closest('[data-goto]');
  if (goto) { gotoSource(goto.dataset.goto); return; }
  const link = event.target.closest('.ledger-row a');
  if (!link) return;
  event.preventDefault();
  const id = link.closest('.ledger-row').dataset.src;
  setFocus(state.focus === id ? null : id);
});

for (const el of [focusBar, emptyEl]) {
  el.addEventListener('click', (event) => {
    const button = event.target.closest('[data-focus]');
    if (!button) return;
    const id = button.dataset.focus || null;
    const before = state.focus;
    setFocus(id);
    // Der Knopf verschwindet mit dem Klick: weiter bei der Überschrift der Quelle bzw.
    // bei der Zeile in „Treffer je Quelle“, von der aus sie allein gezeigt wurde.
    const next = id ? document.getElementById(`h-${id}`) : $(`[data-link="${before}"]`, ledgerEl);
    next?.focus({ preventScroll: true });
  });
}

/* ---------- Abschnitte je Quelle ---------- */

function layoutResults() {
  renderLedger();
  const wanted = activeSources().map((s) => s.id);
  for (const el of [...sectionsEl.children]) {
    if (!wanted.includes(el.dataset.src)) el.remove();
  }
  wanted.forEach((id, index) => {
    let el = document.getElementById(`src-${id}`);
    if (!el) {
      el = document.createElement('section');
      el.className = 'source';
      el.id = `src-${id}`;
      el.dataset.src = id;
      if (groupOf(byId[id])) el.dataset.group = groupOf(byId[id]);
      el.setAttribute('aria-labelledby', `h-${id}`);
      el.innerHTML = `
        <header class="source-head"></header>
        <div class="source-dup"></div>
        <div class="source-controls"></div>
        <div class="source-body" aria-live="polite"></div>
        <ol class="hits"></ol>
        <div class="source-foot"></div>`;
    }
    if (sectionsEl.children[index] !== el) sectionsEl.insertBefore(el, sectionsEl.children[index] || null);
  });
  applyFocus();
}

function headCountText(run) {
  if (!run || run.status === 'loading') return 'Suche läuft …';
  if (run.status === 'error') return 'Abfrage fehlgeschlagen';
  if (run.mode === 'linkout') return 'Suche im Portal';
  if (run.mode === 'skip') return run.statusLabel || 'nicht durchsucht';
  if (run.total == null) {
    if (run.totalPending) return 'Treffer werden gezählt …';
    return run.items.length ? 'Trefferzahl nicht ermittelt' : '';
  }
  const n = `${run.totalApprox ? 'mindestens ' : ''}${formatCount(run.total)} Treffer`;
  return run.totalNote ? `${n} (${run.totalNote})` : n;
}

let dupFocus = null;

/** Quellen, deren Filter auf schmalen Bildschirmen aufgeklappt sind. */
const facetsOpen = new Set();

/** Beschriftungen der aktiven Filter, solange die Facetten einer neuen Abfrage noch fehlen. */
const filterLabels = new Map();

function renderSection(id, options = {}) {
  const el = document.getElementById(`src-${id}`);
  if (el) keepFocus(el, () => drawSection(el, id, options), () => $(`#h-${id}`, el));
}

function drawSection(el, id, { focusNew = false } = {}) {
  const src = byId[id];
  const run = state.runs[id];
  el.setAttribute('aria-busy', run?.status === 'loading' || run?.loadingMore ? 'true' : 'false');

  // Kopf
  const portalLabel = { europeana: 'Bei Europeana öffnen', apd: 'Im Archivportal-D öffnen', ckg: 'SPARQL-Endpunkt öffnen', correspsearch: 'In correspSearch öffnen', ddb: 'In der DDB öffnen', friver: 'In den Friedensverträgen öffnen', kalliope: 'In Kalliope öffnen', r4m: 'In RADAR4Memory öffnen', rijks: 'Beim Rijksmuseum öffnen', zp: 'Im Zeitungsportal öffnen', ego: 'In EGO öffnen', eured: 'Volltextsuche der Edition öffnen', datacite: 'In DataCite Commons öffnen' }[id] || 'Im Portal öffnen';
  $('.source-head', el).innerHTML = `
    <h2 id="h-${id}" tabindex="-1">${esc(src.name)}</h2>
    <p class="source-count">${esc(headCountText(run))}</p>
    <p class="source-links">
      <a data-link="portal" href="${esc(safeUrl(run?.portalUrl) || src.portalUrl(state.q))}" target="_blank" rel="noopener">${esc(portalLabel)}</a>
      ${run?.apiUrl ? `<a data-link="api" href="${esc(run.apiUrl)}" target="_blank" rel="noopener">${esc(run.apiUrlLabel || 'API-Anfrage')}</a>` : ''}
      ${run?.apiQuery ? `<button type="button" class="linklike" data-action="copy-query">${esc(run.apiQueryLabel)}</button>` : ''}
    </p>`;

  // Geteilter Bestand mit einer anderen ausgewählten Quelle; ein Knopf darin behält den Fokus.
  const dupEl = $('.source-dup', el);
  const focused = dupEl.contains(document.activeElement) ? document.activeElement.dataset.action : null;
  setHtml(dupEl, renderDupBar(src, run));
  if (dupFocus === id) {
    dupFocus = null;
    $('button', dupEl)?.focus({ preventScroll: true });
  } else if (focused && !dupEl.contains(document.activeElement)) {
    $(`[data-action="${focused}"]`, dupEl)?.focus({ preventScroll: true });
  }

  // Optionen, aktive Filter, Facetten
  $('.source-controls', el).innerHTML = renderControls(src, run);

  // Hinweise, Fehler, Login
  $('.source-body', el).innerHTML = renderBody(src, run);

  // Trefferliste
  const list = $('.hits', el);
  if (!run || run.status !== 'done') {
    list.innerHTML = '';
    if (run) run.rendered = 0;
  } else {
    if (list.children.length !== run.rendered) { list.innerHTML = ''; run.rendered = 0; }
    const fresh = run.items.slice(run.rendered);
    list.insertAdjacentHTML('beforeend', fresh.map((item) => renderHit(item)).join(''));
    if (focusNew && fresh.length) list.children[run.rendered]?.querySelector('.hit-title a')?.focus();
    run.rendered = run.items.length;
  }

  // Fuß: weitere laden
  const foot = $('.source-foot', el);
  if (run?.status === 'done' && run.cursor) {
    foot.innerHTML = `
      ${run.moreError ? `<p class="error-text">${esc(run.moreError.message)}</p>` : ''}
      <button type="button" class="more" data-action="more" ${run.loadingMore ? 'disabled' : ''}>
        ${run.loadingMore ? 'Lädt …' : `Weitere ${PAGE_SIZE} Treffer laden`}
      </button>`;
  } else {
    foot.innerHTML = '';
  }
}

function renderControls(src, run) {
  // Quellen, die nur ins Portal verlinken, brauchen keine Bedienelemente.
  if (run?.mode === 'linkout' || run?.mode === 'skip') return '';
  const global = planFor(src, scope()).global;
  const opts = (src.options || []).filter((o) => !o.hidden && (!o.when || o.when(state.options[src.id], global))).map((o) => {
    const value = state.options[src.id][o.key];
    if (o.type === 'checkbox') {
      return `<label class="opt"><input type="checkbox" data-option="${o.key}" ${value ? 'checked' : ''}> ${esc(o.label)}</label>`;
    }
    return `<label class="opt">${esc(o.label)}
      <select data-option="${o.key}">${o.choices.map(([v, l]) => `<option value="${esc(v)}" ${v === value ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
    </label>`;
  }).join('');

  const date = (state.from != null || state.to != null)
    ? { full: '', partial: '', none: '<span class="opt-note">Zeitraum wird hier nicht angewendet.</span>' }[src.dateSupport || 'none'] || ''
    : '';

  const active = state.filters[src.id] || [];
  const facetLabel = (field, value) => {
    const f = run?.facets?.find((x) => x.field === field);
    const v = f?.values.find((x) => x.value === value);
    // Während der neuen Abfrage fehlen die Facetten: Beschriftung von vorher weiterzeigen.
    const key = JSON.stringify([src.id, field, value]);
    const before = filterLabels.get(key);
    const label = { group: f?.activeLabel || f?.label || before?.group || 'Filter', label: v?.label || before?.label || value };
    if (f) filterLabels.set(key, label);
    return label;
  };
  const activeHtml = active.length
    ? `<div class="filters-active">${active.map((f, i) => {
      const l = facetLabel(f.field, f.value);
      return `<button type="button" class="chip chip-active" data-action="unfilter" data-index="${i}" data-field="${esc(f.field)}" data-value="${esc(f.value)}" aria-label="Filter entfernen: ${esc(l.group)} ${esc(l.label)}">${esc(l.group)}: ${esc(l.label)} <span aria-hidden="true">×</span></button>`;
    }).join('')}</div>`
    : '';

  let facetsHtml = '';
  if (run?.status === 'done' && run.facets?.length) {
    const labels = [];
    const groups = run.facets.map((f) => {
      const values = f.values.filter((v) => !active.some((a) => a.field === f.field && a.value === v.value));
      if (!values.length) return '';
      labels.push(f.label);
      return `<div class="facet">
        <span class="facet-label">${esc(f.label)}</span>
        ${values.map((v) => `<button type="button" class="chip" data-action="filter" data-field="${esc(f.field)}" data-value="${esc(v.value)}">${esc(v.label)} <span class="chip-count">${formatCount(v.count)}</span></button>`).join('')}
      </div>`;
    }).join('');
    // Auf schmalen Bildschirmen eingeklappt (style.css), sonst stünden die Treffer weit unten.
    const open = facetsOpen.has(src.id);
    if (groups) {
      facetsHtml = `<button type="button" class="facets-toggle" data-action="facets" aria-expanded="${open}" aria-controls="facets-${src.id}"><span class="facets-toggle-label">Filtern</span> <span class="facets-toggle-names">nach ${esc(labels.join(', '))}</span></button>
        <div id="facets-${src.id}" class="facets${open ? ' is-open' : ''}">${groups}</div>`;
    }
  } else if (run?.status === 'done' && run.facetsPending) {
    facetsHtml = '<p class="facet-pending">Datenfeeds werden gezählt …</p>';
  }

  if (!opts && !date && !activeHtml && !facetsHtml) return '';
  return `${opts || date ? `<div class="opts">${opts}${date}</div>` : ''}${activeHtml}${facetsHtml}`;
}

function renderBody(src, run) {
  if (!run || run.status === 'loading') {
    return '<p class="loading"><span class="loading-bar" aria-hidden="true"></span>Suche läuft …</p>';
  }
  if (run.status === 'error') {
    const detail = run.error?.status ? ` (HTTP ${run.error.status})` : '';
    return `<div class="error">
      <p>${esc(run.error?.message || 'Unbekannter Fehler.')}${esc(detail)}</p>
      <button type="button" data-action="retry">Erneut versuchen</button>
    </div>`;
  }
  let html = '';
  for (const notice of run.notices || []) html += `<p class="notice">${esc(notice)}</p>`;
  if (run.mode === 'linkout') {
    const links = run.links?.length ? run.links : [{ label: `„${state.q}“ im Portal suchen`, url: src.portalUrl(state.q) }];
    html += `<p class="linkouts">${links.map((l) => `<a class="button-link" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join('')}</p>`;
  }
  // Vorschläge aus der GND (correspSearch sucht nur über Normdaten): ein Klick wählt
  // den Datensatz für die ganze Suche, wie ein Vorschlag unter dem Suchfeld.
  if (run.choices?.length) {
    html += `<div class="choices">${run.choicesLabel ? `<span class="facet-label">${esc(run.choicesLabel)}</span>` : ''}
      ${run.choices.map((c) => `<button type="button" class="chip" data-action="choose-entity" data-gnd="${esc(c.id)}" data-name="${esc(c.name)}">${esc(c.label)}${c.note ? ` <span class="chip-count">${esc(c.note)}</span>` : ''}</button>`).join('')}
    </div>`;
  }
  if (run.raw) html += `<pre class="raw">${esc(run.raw.slice(0, 6000))}</pre>`;
  if (run.mode === 'ok' && !run.items.length && !run.raw) {
    const empty = run.emptyText ?? 'Keine Treffer. Versuchen Sie einen anderen Begriff, eine Trunkierung mit * oder entfernen Sie Filter.';
    if (empty) html += `<p class="empty">${esc(empty)}</p>`;
  }
  return html;
}

/**
 * Hinweis unter der Trefferzahl, wenn sich zwei ausgewählte Quellen Bestand teilen:
 * wie viel hier ausgeblendet ist und wo es steht, mit „Hier auch zeigen“; ist es
 * eingeblendet, „Wieder ausblenden“.
 */
function renderDupBar(src, run) {
  const def = src.support?.duplicates;
  if (!def?.option || !run || run.status === 'error' || (run.status === 'done' && run.mode !== 'ok')) return '';
  const plan = planFor(src, scope());
  if (!plan.global.dedupe) return '';
  const other = byId[def.of];
  const help = siteConfig.help ? `<a href="${esc(siteConfig.help)}#doppelte-treffer">Wie hängen die Quellen zusammen?</a>` : '';
  const swatch = `<span class="dup-swatch" aria-hidden="true"></span>`;
  if (state.options[src.id]?.[def.option]) {
    return `<div class="dup-bar is-shown" style="--d:var(--c-${def.of})">
      <p>${swatch}${esc(def.shownText)}</p>
      <p class="dup-actions"><button type="button" data-action="dup-hide">Wieder ausblenden</button>${help}</p>
    </div>`;
  }
  const dup = dedupeOf(src, plan);
  // Während der Suche ohne Zahl, damit der Hinweis stehen bleibt; nichts ausgeblendet: kein Hinweis.
  const hidden = run.status === 'loading' ? null : run.hidden;
  if (!dup || hidden === 0 || hidden === undefined) return '';
  return `<div class="dup-bar" style="--d:var(--c-${def.of})">
    <p>${swatch}${esc(def.hiddenText(hidden))}</p>
    <p class="dup-actions"><button type="button" data-action="dup-show">Hier auch zeigen</button><button type="button" class="linklike" data-action="dup-goto" data-of="${def.of}">Zum Abschnitt ${esc(other.short)}</button>${help}</p>
  </div>`;
}

function renderHit(item) {
  const href = safeUrl(item.url);
  const link = (inner) => (href ? `<a href="${esc(href)}" target="_blank" rel="noopener">${inner}</a>` : inner);
  // Treffer ohne Bild beginnen links; nur Treffer mit Bild bekommen die Bildspalte.
  const thumb = item.thumb
    ? `<div class="hit-thumb"><img src="${esc(item.thumb)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></div>`
    : '';
  const first = [item.date, item.subtitle].filter(Boolean).map(esc).join(', ');
  const people = (item.people || []).filter(Boolean).map(esc).join('; ');
  const where = [item.holder, item.place].filter(Boolean).map(esc).join(', ');
  return `<li class="hit${thumb ? '' : ' hit-nothumb'}">
    ${thumb}
    <div class="hit-body">
      <h3 class="hit-title">${link(esc(item.title))}</h3>
      ${first ? `<p class="hit-first">${first}</p>` : ''}
      ${people ? `<p class="hit-people">${people}</p>` : ''}
      ${where ? `<p class="hit-where">${where}</p>` : ''}
      ${item.ref && !/^https?:/.test(item.ref) ? `<p class="hit-ref">${esc(item.ref)}</p>` : ''}
      ${item.context ? `<p class="hit-context">${esc(item.context)}</p>` : ''}
      ${item.snippetHtml ? `<p class="hit-snippet">${item.snippetHtml}</p>` : ''}
    </div>
  </li>`;
}

/* ---------- Interaktion in den Abschnitten ---------- */

sectionsEl.addEventListener('click', async (event) => {
  const target = event.target.closest('[data-action]');
  if (!target || target.tagName === 'FORM') return;
  const id = target.closest('.source')?.dataset.src;
  if (!id) return;
  const action = target.dataset.action;
  if (action === 'more') runSource(id, true);
  if (action === 'retry') runSource(id, false);
  if (action === 'choose-entity') selectEntity({ id: target.dataset.gnd, name: target.dataset.name });
  if (action === 'dup-goto') gotoSource(target.dataset.of);
  if (action === 'facets') {
    const open = !facetsOpen.has(id);
    if (open) facetsOpen.add(id); else facetsOpen.delete(id);
    target.setAttribute('aria-expanded', String(open));
    document.getElementById(`facets-${id}`)?.classList.toggle('is-open', open);
  }
  if (action === 'dup-show' || action === 'dup-hide') {
    const option = byId[id].support?.duplicates?.option;
    if (!option) return;
    state.options[id][option] = action === 'dup-show';
    dupFocus = id;
    writeUrl(false);
    runSource(id, false);
    refreshTimeline();
  }
  if (action === 'filter') {
    const field = target.dataset.field;
    // Facetten mit single: true erlauben nur einen Wert (z. B. eine Schreibweise statt des Suchworts).
    const facet = state.runs[id]?.facets?.find((f) => f.field === field);
    if (facet?.single) state.filters[id] = state.filters[id].filter((f) => f.field !== field);
    if (facet) {
      const value = facet.values.find((v) => v.value === target.dataset.value);
      filterLabels.set(JSON.stringify([id, field, target.dataset.value]), { group: facet.activeLabel || facet.label, label: value?.label || target.dataset.value });
    }
    state.filters[id].push({ field, value: target.dataset.value });
    writeUrl(true);
    runSource(id, false);
    refreshTimeline();
  }
  if (action === 'unfilter') {
    state.filters[id].splice(Number(target.dataset.index), 1);
    writeUrl(true);
    runSource(id, false);
    refreshTimeline();
  }
  if (action === 'copy-query') {
    const query = state.runs[id]?.apiQuery;
    if (query) {
      try {
        await navigator.clipboard.writeText(query);
        target.textContent = 'Kopiert';
      } catch {
        target.textContent = 'Kopieren nicht möglich';
      }
      setTimeout(() => { target.textContent = state.runs[id]?.apiQueryLabel || 'Abfrage kopieren'; }, 2000);
    }
  }
});

sectionsEl.addEventListener('change', (event) => {
  const control = event.target.closest('[data-option]');
  if (!control) return;
  const id = control.closest('.source')?.dataset.src;
  if (!id) return;
  state.options[id][control.dataset.option] = control.type === 'checkbox' ? control.checked : control.value;
  // Optionen, die die Art der Suche wechseln, machen die bisherigen Facettenfilter sinnlos.
  const def = sources.find((s) => s.id === id)?.options?.find((o) => o.key === control.dataset.option);
  if (def?.resetsFilters) state.filters[id] = [];
  writeUrl(false);
  runSource(id, false);
  refreshTimeline();
});

// Bilder, die nicht laden, ausblenden statt ein kaputtes Symbol zu zeigen.
sectionsEl.addEventListener('error', (event) => {
  if (event.target.tagName !== 'IMG') return;
  const box = event.target.closest('.hit-thumb');
  box?.closest('.hit')?.classList.add('hit-nothumb');
  box?.remove();
}, true);

/* ---------- Export und Link ---------- */

$('#export-csv')?.addEventListener('click', () => {
  const header = ['Quelle', 'Titel', 'Datierung', 'Typ/Zusatz', 'Personen', 'Einrichtung', 'Ort', 'Signatur/Kennung', 'Kontext', 'Link', 'Bild'];
  const rows = [header];
  for (const s of activeSources()) {
    for (const item of state.runs[s.id]?.items || []) {
      rows.push([s.name, item.title, item.date, item.subtitle, (item.people || []).join('; '), item.holder, item.place,
        item.ref, item.context, item.url, item.thumb]);
    }
  }
  // Excel und LibreOffice werten Zellen, die mit =, +, -, @ beginnen, als Formel aus.
  // Ein vorangestelltes Apostroph macht sie zu Text (negative Zahlen wie -500 bleiben).
  const cell = (v) => {
    let t = String(v ?? '').replace(/\s+/g, ' ').trim();
    if (/^[=+@]/.test(t) || (/^-/.test(t) && !/^-\d+([.,]\d+)?$/.test(t))) t = `'${t}`;
    return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const csv = `﻿${rows.map((r) => r.map(cell).join(';')).join('\r\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const slug = state.q.toLowerCase().replace(/[^a-z0-9äöüß]+/gi, '-').replace(/^-|-$/g, '').slice(0, 40) || 'suche';
  a.download = `quellensuche-${slug}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

$('#copy-link')?.addEventListener('click', async (event) => {
  const button = event.currentTarget;
  try {
    await navigator.clipboard.writeText(location.href);
    button.textContent = 'Link kopiert';
  } catch {
    button.textContent = 'Kopieren nicht möglich';
  }
  setTimeout(() => { button.textContent = 'Link zur Suche kopieren'; }, 2000);
});

/* ---------- GND: Vorschläge beim Tippen und gewählter Datensatz ---------- */

const scope = () => ({ field: state.field, digital: state.digital, entity: state.entity, active: activeSources().map((s) => s.id) });

function clearEntity() {
  state.entity = null;
  state.entityId = null;
  state.entityQuery = null;
  renderEntityChip();
}

function renderEntityChip() {
  if (!gndChip) return;
  const e = state.entity;
  if (!e) {
    gndChip.hidden = true;
    gndChip.innerHTML = '';
    return;
  }
  const forms = entityNames(e, { order: 'inverted', max: 500 }).length;
  gndChip.hidden = false;
  gndChip.innerHTML = `<span class="gnd-chip-kind">${e.kind === 'other' ? 'GND' : `GND-${esc(KIND_LABELS[e.kind])}`}</span>
    <a href="https://d-nb.info/gnd/${esc(e.id)}" target="_blank" rel="noopener">${esc(e.name)}</a>${e.info ? ` <span class="gnd-chip-info">(${esc(e.info)})</span>` : ''}
    <span class="gnd-chip-note">Gesucht wird nach ${forms > 1 ? `${formatCount(forms)} Namensformen` : 'dieser Namensform'} und, wo die Quelle sie kennt, nach der GND-Nummer.</span>
    <button type="button" class="linklike" data-action="clear-entity">GND-Bezug entfernen</button>`;
}

gndChip?.addEventListener('click', (event) => {
  if (!event.target.closest('[data-action="clear-entity"]')) return;
  clearEntity();
  input.focus();
  if (!state.searched || !state.q) return;
  writeUrl(true);
  runAll();
});

let suggestTimer = null;
let suggestController = null;
let suggestions = [];
let activeIndex = -1;

function closeSuggestions() {
  clearTimeout(suggestTimer);
  suggestController?.abort();
  suggestions = [];
  activeIndex = -1;
  if (!gndPopup) return;
  gndPopup.hidden = true;
  input.setAttribute('aria-expanded', 'false');
  input.removeAttribute('aria-activedescendant');
}

function showSuggestions(list) {
  suggestions = list;
  activeIndex = -1;
  if (!list.length) { closeSuggestions(); return; }
  gndList.innerHTML = list.map((item, i) => `
    <li id="gnd-opt-${i}" role="option" aria-selected="false" data-index="${i}">
      <span class="gnd-name">${esc(item.name)}</span>
      <span class="gnd-meta">${esc([KIND_LABELS[item.kind], item.info].filter(Boolean).join(', '))}</span>
    </li>`).join('');
  gndPopup.hidden = false;
  input.setAttribute('aria-expanded', 'true');
}

function highlightSuggestion(index) {
  activeIndex = index;
  for (const li of gndList.children) li.setAttribute('aria-selected', String(Number(li.dataset.index) === index));
  if (index >= 0) {
    input.setAttribute('aria-activedescendant', `gnd-opt-${index}`);
    gndList.children[index]?.scrollIntoView({ block: 'nearest' });
  } else {
    input.removeAttribute('aria-activedescendant');
  }
}

async function fetchSuggestions(text) {
  suggestController?.abort();
  const controller = new AbortController();
  suggestController = controller;
  const field = fieldSelect?.value;
  const kind = field === 'person' ? 'person' : field === 'place' ? 'place' : 'any';
  try {
    const list = await suggest(text, { kind, signal: controller.signal });
    if (controller.signal.aborted || input.value.trim() !== text || document.activeElement !== input) return;
    showSuggestions(list);
  } catch {
    if (!controller.signal.aborted) closeSuggestions();
  }
}

function pickSuggestion(index) {
  const item = suggestions[index];
  closeSuggestions();
  if (item) selectEntity(item);
}

/** GND-Datensatz für die Suche wählen (aus den Vorschlägen oder aus einem Abschnitt). */
async function selectEntity(item) {
  if (!item?.id) return;
  input.value = item.name;
  state.entityId = item.id;
  state.entityQuery = item.name;
  state.entity = null;
  if (gndChip) {
    gndChip.hidden = false;
    gndChip.textContent = `${item.name}: Namensformen werden aus der GND geladen …`;
  }
  try {
    const entity = await loadEntity(item.id);
    if (state.entityId !== item.id) return;
    state.entity = entity;
    input.value = entity.name;
    state.entityQuery = entity.name;
  } catch {
    state.entityId = null;
    statusEl.textContent = 'Der GND-Datensatz ließ sich nicht laden; gesucht wird nur nach dem eingegebenen Text.';
  }
  renderEntityChip();
  form.requestSubmit();
}

if (gndPopup) {
  input.addEventListener('input', () => {
    if (state.entityId && input.value.trim() !== state.entityQuery) clearEntity();
    clearTimeout(suggestTimer);
    const text = input.value.trim();
    if (text.length < 3) { closeSuggestions(); return; }
    suggestTimer = setTimeout(() => fetchSuggestions(text), 300);
  });

  input.addEventListener('keydown', (event) => {
    if (gndPopup.hidden || !suggestions.length) return;
    const n = suggestions.length;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      highlightSuggestion((activeIndex + 1) % n);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      highlightSuggestion(activeIndex <= 0 ? n - 1 : activeIndex - 1);
    } else if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault();
      pickSuggestion(activeIndex);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeSuggestions();
    }
  });

  // mousedown statt click: sonst schließt das Verlassen des Eingabefelds die Liste zuerst.
  gndList.addEventListener('mousedown', (event) => {
    const li = event.target.closest('[data-index]');
    if (!li) return;
    event.preventDefault();
    pickSuggestion(Number(li.dataset.index));
  });

  input.addEventListener('blur', () => setTimeout(() => {
    if (document.activeElement !== input) closeSuggestions();
  }, 150));
}

/* ---------- Startseite: Quellenliste ---------- */

function buildIntroSources() {
  const list = $('#intro-sources');
  if (!list) return;
  // Alphabetisch nach Namen; Kästchen und Abschnitte behalten die Reihenfolge aus _data/sources.yml.
  // Forschungsdaten stehen in einer eigenen Liste darunter.
  const byName = (group) => sources
    .filter((s) => groupOf(s) === group)
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
    .map((s) => `
    <li data-src="${s.id}">
      <a href="${esc(s.homepage)}" target="_blank" rel="noopener">${esc(s.name)}</a>
      <span>${esc(s.description)}</span>
    </li>`).join('');
  list.innerHTML = byName('');
  const data = $('#intro-data');
  if (data) {
    data.innerHTML = byName('forschungsdaten');
    data.hidden = !data.innerHTML;
    $('#intro-data-heading').hidden = data.hidden;
  }
}

/* ---------- Start ---------- */

document.documentElement.dataset.siteTitle = document.title;
buildToggles();
buildIntroSources();
readUrl();
syncForm();
runAll();
