// Quellensuche – Oberfläche, Zustand und Ablauf der parallelen Abfragen.

import { esc, formatCount } from './lib/util.js';
import { allSources } from './sources/index.js';
import { prometheusAuth } from './sources/prometheus.js';
import { createTimeline } from './timeline.js';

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

/* ---------- Zustand ---------- */

const state = {
  q: '',
  from: null,
  to: null,
  active: new Set(),
  options: {},
  filters: {},
  runs: {},
  searched: false,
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
const intro = $('#intro');
const resultsEl = $('#results');
const ledgerEl = $('#ledger');
const sectionsEl = $('#sections');
const statusEl = $('#search-status');
const timelineEl = $('#timeline');

/* ---------- Formular ---------- */

function buildToggles() {
  toggles.innerHTML = sources.map((s) => `
    <label class="toggle" data-src="${s.id}">
      <input type="checkbox" name="quellen" value="${s.id}">
      <span>${esc(s.short)}</span>
    </label>`).join('');
}

function syncForm() {
  input.value = state.q;
  fromInput.value = state.from ?? '';
  toInput.value = state.to ?? '';
  for (const box of toggles.querySelectorAll('input')) box.checked = state.active.has(box.value);
}

function readForm() {
  state.q = input.value.trim();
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
  const previousQuery = state.q;
  readForm();
  if (!state.q) {
    input.focus();
    statusEl.textContent = 'Bitte einen Suchbegriff eingeben.';
    return;
  }
  // Facettenfilter gelten nur für den Suchbegriff, zu dem sie gesetzt wurden.
  if (state.q !== previousQuery) for (const s of sources) state.filters[s.id] = [];
  writeUrl(true);
  runAll();
});

toggles.addEventListener('change', (event) => {
  const box = event.target.closest('input');
  if (!box) return;
  if (box.checked) state.active.add(box.value);
  else state.active.delete(box.value);
  if (!state.searched) return;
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
  refreshTimeline();
});

// Zurück/Vor im Browser. Sprünge zu Abschnitten (#src-…) ändern nur den
// Anker und lösen in manchen Browsern ebenfalls popstate aus: ignorieren.
let lastSearch = location.search;
window.addEventListener('popstate', () => {
  if (location.search === lastSearch) return;
  lastSearch = location.search;
  readUrl();
  syncForm();
  runAll();
});

/* ---------- Ablauf ---------- */

function runAll() {
  for (const run of Object.values(state.runs)) run.controller?.abort();
  state.runs = {};
  document.body.classList.toggle('has-results', !!state.q);
  if (!state.q) {
    state.searched = false;
    timelineEl.hidden = true;
    resultsEl.hidden = true;
    intro.hidden = false;
    sectionsEl.innerHTML = '';
    ledgerEl.innerHTML = '';
    statusEl.textContent = '';
    updateTitle();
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
  statusEl.textContent = `Suche nach „${state.q}“ in ${activeSources().length} Quellen läuft.`;
  updateTitle();
  refreshTimeline();
  for (const s of activeSources()) runSource(s.id, false);
}

/* ---------- Zeitleiste ---------- */

const timeline = createTimeline({ root: timelineEl, onSelect: applyDateRange });

function refreshTimeline() {
  const lanes = activeSources().filter((s) => typeof s.dateHistogram === 'function');
  timelineEl.hidden = !state.q || !lanes.length;
  if (timelineEl.hidden) return;
  timeline.update({
    from: state.from,
    to: state.to,
    lanes: lanes.map((s) => ({
      id: s.id,
      short: s.short,
      key: JSON.stringify([state.q, state.options[s.id], state.filters[s.id]]),
      histogram: (bins) => s.dateHistogram({
        q: state.q, options: state.options[s.id], filters: state.filters[s.id] || [], bins,
      }),
    })),
  });
}

/** Zeitraum aus der Zeitleiste übernehmen: nur zeitabhängige Quellen neu abfragen. */
function applyDateRange(from, to) {
  state.from = from;
  state.to = to;
  syncForm();
  writeUrl(true);
  timeline.setRange(from, to);
  const label = from == null && to == null ? 'aufgehoben' : `${from ?? '…'}–${to ?? '…'}`;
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
        apiQuery: result.apiQuery || '',
        apiQueryLabel: result.apiQueryLabel || 'SPARQL kopieren',
        raw: result.raw || '',
        notice: result.notice || '',
        links: result.links || null,
        mode: result.status || 'ok',
      });
      result.totalPromise?.then((total) => {
        if (state.runs[id] !== run) return;
        run.total = total;
        run.totalPending = false;
        renderSection(id);
        renderLedger();
      }).catch(() => {
        if (state.runs[id] !== run) return;
        run.totalPending = false;
        renderSection(id);
        renderLedger();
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
    renderLedger();
    announceProgress();
  }
}

function announceProgress() {
  const runs = activeSources().map((s) => state.runs[s.id]).filter(Boolean);
  if (runs.some((r) => r.status === 'loading')) return;
  const failed = runs.filter((r) => r.status === 'error').length;
  statusEl.textContent = `Suche nach „${state.q}“ abgeschlossen.${failed ? ` ${failed} Quelle${failed > 1 ? 'n' : ''} nicht erreichbar.` : ''}`;
}

/* ---------- Trefferübersicht (linke Spalte) ---------- */

function ledgerCount(run) {
  if (!run || run.status === 'loading') return { text: 'sucht …', value: null };
  if (run.status === 'error') return { text: 'Fehler', value: null };
  if (run.mode === 'linkout') return { text: 'extern', value: null };
  if (run.total == null) return { text: run.totalPending ? 'zählt …' : '–', value: null };
  return { text: `${run.totalApprox ? '≥ ' : ''}${formatCount(run.total)}`, value: run.total };
}

function renderLedger() {
  const rows = activeSources().map((s) => ({ s, run: state.runs[s.id], count: ledgerCount(state.runs[s.id]) }));
  const max = Math.max(1, ...rows.map((r) => r.count.value || 0));
  const scale = (v) => (v ? Math.max(0.03, Math.log10(v + 1) / Math.log10(max + 1)) : 0);
  ledgerEl.innerHTML = rows.map(({ s, run, count }) => `
    <li class="ledger-row" data-src="${s.id}" data-status="${run?.status || 'loading'}">
      <a href="#src-${s.id}">
        <span class="ledger-name">${esc(s.short)}</span>
        <span class="ledger-count">${esc(count.text)}</span>
        <span class="ledger-bar" aria-hidden="true"><span style="--w:${scale(count.value)}"></span></span>
      </a>
    </li>`).join('');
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
      el.setAttribute('aria-labelledby', `h-${id}`);
      el.innerHTML = `
        <header class="source-head"></header>
        <div class="source-controls"></div>
        <div class="source-body" aria-live="polite"></div>
        <ol class="hits"></ol>
        <div class="source-foot"></div>`;
    }
    if (sectionsEl.children[index] !== el) sectionsEl.insertBefore(el, sectionsEl.children[index] || null);
  });
}

function headCountText(run) {
  if (!run || run.status === 'loading') return 'Suche läuft …';
  if (run.status === 'error') return 'Abfrage fehlgeschlagen';
  if (run.mode === 'linkout') return 'Suche im Portal';
  if (run.total == null) {
    if (run.totalPending) return 'Treffer werden gezählt …';
    return run.items.length ? 'Trefferzahl nicht ermittelt' : '';
  }
  const n = `${run.totalApprox ? 'mindestens ' : ''}${formatCount(run.total)} Treffer`;
  return run.totalNote ? `${n} (${run.totalNote})` : n;
}

function renderSection(id, { focusNew = false } = {}) {
  const el = document.getElementById(`src-${id}`);
  if (!el) return;
  const src = byId[id];
  const run = state.runs[id];
  el.setAttribute('aria-busy', run?.status === 'loading' || run?.loadingMore ? 'true' : 'false');

  // Kopf
  const portalLabel = { ddb: 'In der DDB öffnen', apd: 'Im Archivportal-D öffnen', zp: 'Im Zeitungsportal öffnen', ckg: 'SPARQL-Endpunkt öffnen', rijks: 'Beim Rijksmuseum öffnen', prometheus: 'In prometheus suchen', das: 'Bei Dutch Atlantic Sources öffnen' }[id] || 'Im Portal öffnen';
  $('.source-head', el).innerHTML = `
    <h2 id="h-${id}">${esc(src.name)}</h2>
    <p class="source-count">${esc(headCountText(run))}</p>
    <p class="source-links">
      <a href="${esc(src.portalUrl(state.q))}" target="_blank" rel="noopener">${esc(portalLabel)}</a>
      ${run?.apiUrl ? `<a href="${esc(run.apiUrl)}" target="_blank" rel="noopener">API-Anfrage</a>` : ''}
      ${run?.apiQuery ? `<button type="button" class="linklike" data-action="copy-query">${esc(run.apiQueryLabel)}</button>` : ''}
    </p>`;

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
    // Reine Textquellen (z. B. Transkriptionen) brauchen keine leere Bildspalte.
    list.classList.toggle('hits-text', run.items.length > 0 && !run.items.some((item) => item.thumb));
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
  if (run?.mode === 'linkout') return '';
  const opts = (src.options || []).filter((o) => !o.when || o.when(state.options[src.id])).map((o) => {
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
    return { group: f?.activeLabel || f?.label || field, label: v?.label || value };
  };
  const activeHtml = active.length
    ? `<div class="filters-active">${active.map((f, i) => {
      const l = facetLabel(f.field, f.value);
      return `<button type="button" class="chip chip-active" data-action="unfilter" data-index="${i}" aria-label="Filter entfernen: ${esc(l.group)} ${esc(l.label)}">${esc(l.group)}: ${esc(l.label)} <span aria-hidden="true">×</span></button>`;
    }).join('')}</div>`
    : '';

  let facetsHtml = '';
  if (run?.status === 'done' && run.facets?.length) {
    facetsHtml = run.facets.map((f) => {
      const values = f.values.filter((v) => !active.some((a) => a.field === f.field && a.value === v.value));
      if (!values.length) return '';
      return `<div class="facet">
        <span class="facet-label">${esc(f.label)}</span>
        ${values.map((v) => `<button type="button" class="chip" data-action="filter" data-field="${esc(f.field)}" data-value="${esc(v.value)}">${esc(v.label)} <span class="chip-count">${formatCount(v.count)}</span></button>`).join('')}
      </div>`;
    }).join('');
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
  if (run.notice) html += `<p class="notice">${esc(run.notice)}</p>`;
  if (run.mode === 'linkout') {
    const links = run.links?.length ? run.links : [{ label: `„${state.q}“ im Portal suchen`, url: src.portalUrl(state.q) }];
    html += `<p class="linkouts">${links.map((l) => `<a class="button-link" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}</a>`).join('')}</p>`;
  }
  if (run.mode === 'login') html += loginForm();
  if (src.id === 'prometheus' && run.mode === 'ok') {
    html += '<p class="small"><button type="button" class="linklike" data-action="logout">Von prometheus abmelden</button></p>';
  }
  if (run.raw) html += `<pre class="raw">${esc(run.raw.slice(0, 6000))}</pre>`;
  if (run.mode === 'ok' && !run.items.length && !run.raw) {
    html += '<p class="empty">Keine Treffer. Versuchen Sie einen anderen Begriff, eine Trunkierung mit * oder entfernen Sie Filter.</p>';
  }
  return html;
}

function loginForm() {
  return `<form class="login" data-action="login">
    <p>Die Zugangsdaten werden nur an Ihren eigenen Proxy und von dort an prometheus gesendet.</p>
    <label>Benutzername <input name="user" autocomplete="username" required></label>
    <label>Passwort <input name="password" type="password" autocomplete="current-password" required></label>
    <label class="opt"><input type="checkbox" name="remember"> Auf diesem Gerät merken</label>
    <button type="submit">Bei prometheus anmelden</button>
  </form>`;
}

function renderHit(item) {
  const link = (inner) => (item.url ? `<a href="${esc(item.url)}" target="_blank" rel="noopener">${inner}</a>` : inner);
  const thumb = item.thumb
    ? `<div class="hit-thumb"><img src="${esc(item.thumb)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></div>`
    : '<div class="hit-thumb hit-thumb-empty" aria-hidden="true"></div>';
  const first = [item.date, item.subtitle].filter(Boolean).map(esc).join(', ');
  const people = (item.people || []).filter(Boolean).map(esc).join('; ');
  const where = [item.holder, item.place].filter(Boolean).map(esc).join(', ');
  return `<li class="hit">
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
  if (action === 'filter') {
    const field = target.dataset.field;
    // Facetten mit single: true erlauben nur einen Wert (z. B. eine Schreibweise statt des Suchworts).
    if (state.runs[id]?.facets?.find((f) => f.field === field)?.single) {
      state.filters[id] = state.filters[id].filter((f) => f.field !== field);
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
  if (action === 'logout') {
    prometheusAuth.clear();
    runSource(id, false);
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

sectionsEl.addEventListener('submit', (event) => {
  const formEl = event.target.closest('form[data-action="login"]');
  if (!formEl) return;
  event.preventDefault();
  const data = new FormData(formEl);
  prometheusAuth.set(String(data.get('user')), String(data.get('password')), data.get('remember') === 'on');
  runSource(formEl.closest('.source').dataset.src, false);
});

// Bilder, die nicht laden, ausblenden statt ein kaputtes Symbol zu zeigen.
sectionsEl.addEventListener('error', (event) => {
  if (event.target.tagName === 'IMG') event.target.closest('.hit-thumb')?.classList.add('hit-thumb-empty');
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
  const cell = (v) => {
    const t = String(v ?? '').replace(/\s+/g, ' ').trim();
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

/* ---------- Startseite: Quellenliste ---------- */

function buildIntroSources() {
  const list = $('#intro-sources');
  if (!list) return;
  list.innerHTML = sources.map((s) => `
    <li data-src="${s.id}">
      <a href="${esc(s.homepage)}" target="_blank" rel="noopener">${esc(s.name)}</a>
      <span>${esc(s.description)}</span>
    </li>`).join('');
}

/* ---------- Start ---------- */

document.documentElement.dataset.siteTitle = document.title;
buildToggles();
buildIntroSources();
readUrl();
syncForm();
runAll();
