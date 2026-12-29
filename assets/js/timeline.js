// Zeitleiste: eine Zeile je gewählter Quelle auf gemeinsamer Zeitachse. Ziehen
// oder Klicken wählt den Zeitraum der Suche.
//
// Startseite (mode 'bestand'): Bestand je Jahrzehnt als Farbstreifen; je dunkler,
// desto mehr Material innerhalb dieser Quelle. Die Höhe des Streifens zeigt in
// vier Stufen, wie groß die Quelle insgesamt ist (SIZE_STEPS), damit eine kleine
// Quelle nicht so gewichtig wirkt wie eine große. Rechts stehen Umfang und
// Kernzeitraum (90 % der datierten Objekte), bei gewähltem Zeitraum eine
// Schätzung, wie viel davon hineinfällt.
//
// Nach einer Suche (mode 'hits'): Treffer je Abschnitt als Balken, blass dahinter
// der Bestand der Quelle. Rechts Trefferzahl und Anteil mit Jahresangabe. Quellen
// ohne Zählung je Abschnitt und Quellen ohne Treffer behalten ihre Zeile, mit
// Grund und Trefferzahl, damit eine leere Zeile nicht mit „nichts gefunden“
// verwechselt wird.
//
// Ablauf je Suche:
//   1. Übersicht je Quelle mit Zählung: ein Abschnitt 500–1449, danach Jahrzehnte
//      bis 2049
//   2. Ansichtsfenster: Spanne, in der 96 % der datierten Treffer liegen
//   3. Ansicht im Fenster in Jahrzehnten (oder 50, 100 Jahren). Zählt eine Quelle
//      jeden Treffer in genau einem Abschnitt, wird die Ansicht aus der Übersicht
//      zusammengezählt, ohne neue Anfrage. Feinere Schritte (1, 2, 5, 25 Jahre)
//      erst nach „Auf Zeitraum vergrößern“; dann wird eigens gezählt.
// Die Zählung ignoriert den gewählten Zeitraum, damit man ihn erweitern kann.
//
// Nach einer Suche ist die Zeitleiste zunächst eingeklappt und zählt erst, wenn
// sie aufgeklappt wird; die Wahl gilt dann für weitere Suchen auf der Seite.
// Quellen ohne Treffer stehen dort als schmale Zeile an ihrem Platz.

import { esc, formatCount } from './lib/util.js';

const DECADE_START = 1450;
const OVERVIEW_END = 2049;
const OVERVIEW = [[500, DECADE_START - 1]];
for (let y = DECADE_START; y <= OVERVIEW_END; y += 10) OVERVIEW.push([y, y + 9]);
const STEPS = [1, 2, 5, 10, 25, 50, 100];
const THIN_H = 14;         // Zeile einer Quelle ohne Treffer (nach einer Suche)
const THIN_GAP = 4;
export const DEFAULT_NOTE = 'Treffer je Zeitabschnitt als Balken, blass dahinter der Bestand der Quelle. Ziehen oder Klicken setzt den Zeitraum der Suche.';
const COLLAPSED_NOTE = 'Treffer je Zeitabschnitt für jede Quelle; dort lässt sich auch ein Zeitraum wählen.';
const LANE_H = 34;
const LANE_GAP = 10;
const AXIS_H = 22;
const CORE = 0.9;          // Kernzeitraum: Anteil der datierten Objekte
const SVG_NS = 'http://www.w3.org/2000/svg';

// Startseite: Höhe des Farbstreifens (in px, höchstens LANE_H) nach dem Umfang der
// Quelle. Die Mengen reichen über sechs Zehnerpotenzen (gut 100 bis rund 60 Mio.);
// feste Stufen sind leichter zu lesen als eine stufenlose, logarithmische Höhe.
// Die Zeilen selbst bleiben gleich hoch, damit Namen, Zahlen und Auswahl fluchten.
export const SIZE_STEPS = [
  { max: 1e4, height: 6, label: 'bis 10.000' },
  { max: 1e6, height: 14, label: 'bis 1 Mio.' },
  { max: 1e7, height: 22, label: 'bis 10 Mio.' },
  { max: Infinity, height: 32, label: 'über 10 Mio.' },
];
const sizeStep = (total) => SIZE_STEPS.find((s) => total <= s.max) || SIZE_STEPS.at(-1);

const sum = (list) => list.reduce((a, b) => a + b, 0);
const binLabel = ([a, b]) => (a === b ? String(a) : `${a}–${b}`);

/** Große Zahlen knapp: 63,9 Mio., 640 Tsd., 12.345. */
export function formatShort(value) {
  const n = Math.round(value);
  if (n >= 1e6) return `${new Intl.NumberFormat('de-DE', { maximumFractionDigits: n >= 1e7 ? 0 : 1 }).format(n / 1e6)} Mio.`;
  if (n >= 1e5) return `${formatCount(Math.round(n / 1e3))} Tsd.`;
  return formatCount(n);
}

/* ---------- Bestand (aus _data/bestand.json) ---------- */

/** Anteil des Abschnitts [y, y + step − 1], der in [a, b] liegt (0 bis 1). */
function overlap(y, step, a, b) {
  const lo = Math.max(y, a);
  const hi = Math.min(y + step - 1, b);
  return hi < lo ? 0 : (hi - lo + 1) / step;
}

/** Bestand auf beliebige Zeitabschnitte verteilt, gleichmäßig innerhalb eines Jahrzehnts. */
export function bestandCounts(data, bins) {
  const step = data.step || 10;
  const first = bins[0][0];
  const last = bins.at(-1)[1];
  const counts = bins.map(() => 0);
  let before = data.before || 0;
  let after = data.after || 0;
  data.counts.forEach((n, i) => {
    if (!n) return;
    const y = data.start + i * step;
    before += n * overlap(y, step, -Infinity, first - 1);
    after += n * overlap(y, step, last + 1, Infinity);
    bins.forEach(([a, b], j) => {
      if (b >= y && a <= y + step - 1) counts[j] += n * overlap(y, step, a, b);
    });
  });
  return { counts, before, after, total: data.total };
}

/**
 * Mittlere Mehrfachzählung, geteilt durch höchstens die Zahl der Abschnitte im
 * Zeitraum: Zählt eine Quelle einen Eintrag in jedem Jahrzehnt, das er betrifft
 * (EGO, Kalliope), ist die Summe über mehrere Abschnitte größer als die Zahl der
 * Einträge. Bei Quellen ohne Mehrfachzählung bleibt der Teiler 1.
 */
const multiplicity = (counted, distinct, sections) => (counted > distinct && distinct > 0
  ? Math.max(1, Math.min(counted / distinct, sections))
  : 1);

/** Wie viel vom Bestand etwa in den Zeitraum [from, to] fällt (offene Enden erlaubt). */
export function bestandEstimate(data, from, to) {
  const step = data.step || 10;
  let n = (from == null ? data.before || 0 : 0) + (to == null ? data.after || 0 : 0);
  let sections = 0;
  data.counts.forEach((c, i) => {
    const part = overlap(data.start + i * step, step, from ?? -Infinity, to ?? Infinity);
    sections += part;
    if (c) n += c * part;
  });
  const counted = (data.before || 0) + sum(data.counts) + (data.after || 0);
  return Math.min(n / multiplicity(counted, data.total, sections), data.total);
}

/** Kernzeitraum [von, bis]: die Jahrzehnte, in denen 90 % der datierten Objekte liegen. */
export function coreSpan(data) {
  if (!data?.counts?.length) return null;
  const step = data.step || 10;
  const total = (data.before || 0) + sum(data.counts) + (data.after || 0);
  if (!total) return null;
  const cut = (total * (1 - CORE)) / 2;
  let acc = data.before || 0;
  let lo = 0;
  while (lo < data.counts.length - 1 && acc + data.counts[lo] <= cut) acc += data.counts[lo++];
  acc = data.after || 0;
  let hi = data.counts.length - 1;
  while (hi > lo && acc + data.counts[hi] <= cut) acc += data.counts[hi--];
  return [data.start + lo * step, Math.min(data.start + hi * step + step - 1, new Date().getFullYear())];
}

/** Treffer mit Jahresangabe; EGO zählt mehrfach und liefert die Summe selbst. */
const datedOf = (d) => d.dated ?? sum(d.counts) + d.before + d.after;
const outsideOf = (d) => d.outside ?? d.before + d.after;

/**
 * Ansicht aus der Übersicht zusammenzählen, ohne neue Anfrage. Nur für Quellen, die
 * jeden Treffer in genau einem Abschnitt zählen, und nur für Abschnitte aus ganzen
 * Jahrzehnten ab 1450; sonst null (dann wird eigens gezählt).
 */
export function deriveFromOverview(ov, list) {
  if (!ov || ov.counts?.length !== OVERVIEW.length || !list.length) return null;
  const a0 = list[0][0];
  const b1 = list.at(-1)[1];
  if (a0 < DECADE_START || b1 > OVERVIEW_END) return null;
  if (!list.every(([a, b]) => a % 10 === 0 && (b + 1) % 10 === 0)) return null;
  const decade = (y) => ov.counts[1 + (y - DECADE_START) / 10] || 0;
  const counts = list.map(([a, b]) => {
    let n = 0;
    for (let y = a; y <= b; y += 10) n += decade(y);
    return n;
  });
  let before = (ov.before || 0) + ov.counts[0];
  for (let y = DECADE_START; y < a0; y += 10) before += decade(y);
  let after = ov.after || 0;
  for (let y = b1 + 1; y <= OVERVIEW_END; y += 10) after += decade(y);
  const out = { counts, before, after, total: ov.total, outside: before + after };
  if (ov.dated != null) out.dated = ov.dated;
  return out;
}

/**
 * Spuren (lanes): { id, short, basis, bestand, key, histogram, status, reason }
 *   basis      wonach die Quelle datiert (Anfangsdatum, Erscheinungsdatum …)
 *   bestand    Eintrag aus bestand.json: Hintergrund, Umfang, Kernzeitraum
 *   histogram  (bins) => Promise<{ counts, before, after, total, dated?, outside? }>;
 *              fehlt er, zeigt die Zeile nur reason und status
 *   status     () => { text, value }: Trefferzahl aus der Übersicht links
 *   selected   false: Quelle ist nicht ausgewählt (Startseite), Zeile blass
 */
export function createTimeline({ root, onSelect }) {
  root.innerHTML = `
    <div class="tl-head">
      <h2 id="tl-heading">Zeitleiste</h2>
      <p class="tl-note">${DEFAULT_NOTE}</p>
      <p class="tl-toggle-wrap" hidden><button type="button" class="tl-toggle" aria-expanded="true" aria-controls="tl-body">Zeitleiste ausblenden</button></p>
      <p class="tl-actions">
        <button type="button" class="linklike" data-tl="zoom">Auf Zeitraum vergrößern</button>
        <button type="button" class="linklike" data-tl="overview">Gesamte Zeitspanne zeigen</button>
        <button type="button" class="linklike" data-tl="clear">Zeitraum aufheben</button>
      </p>
      <p class="tl-legend" hidden>
        <span class="tl-legend-title">Höhe der Zeile: Umfang der Quelle</span>
        ${SIZE_STEPS.map((s) => `<span class="tl-legend-item"><span class="tl-legend-bar" style="height:${s.height}px"></span>${s.label}</span>`).join('')}
      </p>
    </div>
    <div class="tl-body" id="tl-body">
    <div class="tl-grid">
      <div class="tl-labels" aria-hidden="true"></div>
      <div class="tl-plot" tabindex="0" role="group" aria-labelledby="tl-heading" aria-describedby="tl-help">
        <svg xmlns="${SVG_NS}" focusable="false"></svg>
      </div>
      <div class="tl-info" aria-hidden="true"></div>
    </div>
    <p class="tl-readout" aria-live="polite"></p>
    <details class="tl-numbers" hidden>
      <summary>Zahlen je Quelle</summary>
      <table>
        <thead><tr><th scope="col">Quelle</th><th scope="col">datiert nach</th><th scope="col">mit Jahresangabe</th><th scope="col">davon außerhalb der Ansicht</th><th scope="col">ohne Jahresangabe</th></tr></thead>
        <tbody></tbody>
      </table>
    </details>
    <p id="tl-help" class="visually-hidden">Pfeiltasten wählen einen Zeitabschnitt, Umschalttaste und Pfeiltaste erweitern die Auswahl, die Eingabetaste übernimmt sie als Zeitraum der Suche.</p>
    </div>`;

  const labelsEl = root.querySelector('.tl-labels');
  const infoEl = root.querySelector('.tl-info');
  const plot = root.querySelector('.tl-plot');
  const svg = root.querySelector('svg');
  const readout = root.querySelector('.tl-readout');
  const numbers = root.querySelector('.tl-numbers');
  const numbersBody = numbers.querySelector('tbody');
  const noteEl = root.querySelector('.tl-note');
  const legendEl = root.querySelector('.tl-legend');
  const toggleWrap = root.querySelector('.tl-toggle-wrap');
  const toggleBtn = toggleWrap.querySelector('button');
  let steps = STEPS;      // erlaubte Schrittweiten in Jahren
  let note = DEFAULT_NOTE;
  // Nach einer Suche zunächst eingeklappt; wer aufklappt, behält sie offen.
  let collapsed = true;
  let deferred = null;     // Zählung, die erst beim Aufklappen startet { token, fixed }
  const buttons = Object.fromEntries([...root.querySelectorAll('[data-tl]')].map((b) => [b.dataset.tl, b]));

  const cache = new Map();
  let mode = 'hits';
  let lanes = [];          // wie oben, dazu overview, detail, error
  let signature = '';
  let auto = null;         // automatisches Fenster { start, end }
  let zoom = null;         // vom Nutzer gewähltes Fenster
  let bins = [];           // aktuelle Zeitabschnitte [[a, b], …]
  let range = { from: null, to: null };
  let width = 0;
  let token = 0;           // Generation der Spuren (neue Suche, neue Filter)
  let detailToken = 0;     // Generation der Zeitabschnitte (Fenster, Vergrößern)
  let drag = null;
  let hover = null;
  let cursor = null;
  let anchor = null;
  let loading = false;

  const counted = () => lanes.filter((l) => l.histogram);

  // Zählungen werden nicht abgebrochen, sondern zwischengespeichert: Wer die
  // Suche ändert und zurückkehrt, bekommt die Zeitleiste ohne neue Anfrage.
  function cached(lane, binsKey, list) {
    const key = `${lane.id}|${lane.key}|${binsKey}`;
    if (!cache.has(key)) {
      const promise = lane.histogram(list).catch((error) => {
        cache.delete(key);
        throw error;
      });
      cache.set(key, promise);
      if (cache.size > 200) cache.delete(cache.keys().next().value);
    }
    return cache.get(key);
  }

  function autoWindow() {
    let lo = Infinity;
    let hi = -Infinity;
    for (const lane of lanes) {
      const counts = lane.overview?.counts;
      const total = counts ? sum(counts) : 0;
      if (!total) continue;
      let acc = 0;
      let first = null;
      let last = null;
      counts.forEach((c, i) => {
        acc += c;
        if (first == null && acc >= total * 0.02) first = i;
        if (last == null && acc >= total * 0.98) last = i;
      });
      lo = Math.min(lo, OVERVIEW[first][0]);
      hi = Math.max(hi, OVERVIEW[last][1]);
    }
    if (!Number.isFinite(lo)) return null;
    return { start: lo, end: Math.min(hi, new Date().getFullYear()) };
  }

  function makeBins(win) {
    const span = win.end - win.start + 1;
    const maxBins = Math.max(12, Math.min(60, Math.floor((width || 600) / 9)));
    // Ohne eigenes Vergrößern nur Schritte aus ganzen Jahrzehnten: Dann lässt sich
    // die Ansicht aus der Übersicht zusammenzählen (siehe deriveFromOverview).
    const decadal = steps.filter((s) => s % 10 === 0);
    const allowed = zoom || !decadal.length ? steps : decadal;
    const size = allowed.find((s) => Math.ceil(span / s) <= maxBins) || allowed.at(-1);
    const start = Math.floor(win.start / size) * size;
    const end = Math.ceil((win.end + 1) / size) * size - 1;
    const list = [];
    for (let y = start; y <= end; y += size) list.push([y, y + size - 1]);
    return list;
  }

  /**
   * Zählung einer Spur für die Abschnitte list: aus der Übersicht zusammengezählt,
   * wo das genau geht (die Übersicht wird dafür abgewartet, statt doppelt zu
   * fragen), sonst eigens bei der Quelle.
   */
  async function detailFor(lane, binsKey, list) {
    const overview = lane.additive !== false ? cache.get(`${lane.id}|${lane.key}|overview`) : null;
    if (overview) {
      try {
        const derived = deriveFromOverview(await overview, list);
        if (derived) return derived;
      } catch { /* dann eigens zählen */ }
    }
    return cached(lane, binsKey, list);
  }

  async function loadDetail() {
    const win = zoom || auto;
    if (!win) { bins = []; loading = false; render(); return; }
    // Eigene Generation: Kommt eine Zählung für ein früheres Fenster später an
    // (etwa weil eine langsame Übersicht das Fenster verschoben hat), passt sie
    // nicht mehr zu den Abschnitten und wird verworfen.
    const my = ++detailToken;
    const next = makeBins(win);
    const binsKey = `${next[0][0]}-${next.at(-1)[1]}-${next[0][1] - next[0][0] + 1}`;
    // Jede Spur erscheint, sobald ihre Zählung da ist; langsame Quellen
    // (etwa der Culture Knowledge Graph) halten die übrigen nicht auf.
    bins = next;
    for (const lane of lanes) lane.detail = null;
    const list = counted();
    loading = list.length > 0;
    cursor = null;
    anchor = null;
    render();
    let pending = list.length;
    await Promise.allSettled(list.map((lane) => detailFor(lane, binsKey, next)
      .then(
        (value) => { if (my === detailToken) { lane.detail = value; lane.error = null; } },
        (error) => { if (my === detailToken) { lane.detail = null; lane.error = error; } },
      )
      .finally(() => {
        if (my !== detailToken) return;
        pending -= 1;
        loading = pending > 0;
        render();
      })));
  }

  /**
   * Neue Suche oder geänderte Filter: Spuren (neu) laden.
   * mode: 'bestand' (Startseite) oder 'hits' (nach einer Suche).
   * window: festes Ansichtsfenster { start, end } statt der automatischen Spanne.
   */
  async function update({ lanes: nextLanes, from, to, note: nextNote = DEFAULT_NOTE, steps: nextSteps = STEPS, window: fixed = null, mode: nextMode = 'hits' }) {
    range = { from, to };
    note = nextNote;
    steps = nextSteps;
    const nextSignature = nextMode + '##' + nextLanes.map((l) => `${l.id}|${l.key || ''}|${l.histogram ? 1 : 0}|${l.reason || ''}`).join('||');
    if (nextSignature === signature) {
      // Gleiche Spuren: nur Angaben übernehmen, die sich ändern können (Trefferzahl, Bestand).
      nextLanes.forEach((l, i) => { Object.assign(lanes[i], { status: l.status, bestand: l.bestand, basis: l.basis, selected: l.selected }); });
      render();
      return;
    }
    signature = nextSignature;
    mode = nextMode;
    const my = ++token;
    detailToken++;
    lanes = nextLanes.map((l) => ({ ...l, overview: null, detail: null, error: null }));
    zoom = null;
    bins = [];
    // Eingeklappt: noch nichts zählen, erst beim Aufklappen (spart Anfragen).
    if (mode === 'hits' && collapsed) {
      deferred = { token: my, fixed };
      loading = false;
      render();
      return;
    }
    deferred = null;
    await load(my, fixed);
  }

  /** Übersicht, Fenster und Ansicht laden (Generation my). */
  async function load(my, fixed) {
    loading = counted().length > 0;
    render();
    if (!fixed && counted().length) {
      // Übersicht für die automatische Spanne. Höchstens 2,5 Sekunden auf langsame
      // Spuren warten; sie erscheinen dann später im schon gewählten Fenster.
      const all = Promise.allSettled(counted().map((lane) => cached(lane, 'overview', OVERVIEW).then(
        (value) => { lane.overview = value; },
        (error) => { lane.error = error; },
      )));
      await Promise.race([all, new Promise((resolve) => { setTimeout(resolve, 2500); })]);
      if (my !== token) return;
      if (!lanes.some((l) => l.overview)) await all;
      if (my !== token) return;
      // Kommt eine Übersicht später und verschiebt die Spanne, neu einteilen
      // (sofern niemand inzwischen selbst vergrößert hat).
      all.then(() => {
        if (my !== token || zoom || fixed) return;
        const later = autoWindow();
        if (later && auto && (later.start !== auto.start || later.end !== auto.end)) {
          auto = later;
          loadDetail();
        }
      });
    }
    if (my !== token) return;
    auto = fixed || autoWindow();
    await loadDetail();
  }

  function setRange(from, to) {
    range = { from, to };
    render();
  }

  /** Nach einer Suche: Zeitleiste auf- oder zuklappen. Beim ersten Aufklappen wird gezählt. */
  function setCollapsed(next) {
    collapsed = next;
    render();
    if (!collapsed && deferred && deferred.token === token) {
      const { fixed } = deferred;
      deferred = null;
      load(token, fixed);
    }
  }
  toggleBtn.addEventListener('click', () => setCollapsed(!collapsed));

  /* ---------- Darstellung ---------- */

  const firstYear = () => bins[0][0];
  const lastYear = () => bins.at(-1)[1];
  const xOf = (year) => ((year - firstYear()) / (lastYear() + 1 - firstYear())) * width;
  const binAt = (px) => Math.max(0, Math.min(bins.length - 1, Math.floor((px / width) * bins.length)));
  const hasRange = (r = range) => r.from != null || r.to != null;
  const isOutside = ([a, b], r = range) => hasRange(r) && ((r.to != null && a > r.to) || (r.from != null && b < r.from));

  function el(name, attrs = {}, parent = svg) {
    const node = document.createElementNS(SVG_NS, name);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    parent.append(node);
    return node;
  }

  /** HTML nur austauschen, wenn es sich geändert hat (sonst flackern Tooltips). */
  function setHtml(node, html) {
    if (node.dataset.html === html) return;
    node.dataset.html = html;
    node.innerHTML = html;
  }

  function selection() {
    if (drag) return [Math.min(drag.a, drag.b), Math.max(drag.a, drag.b)];
    if (cursor != null) return anchor != null ? [Math.min(anchor, cursor), Math.max(anchor, cursor)] : [cursor, cursor];
    return null;
  }

  /** Zeitraum, für den die Angaben rechts gelten: laufende Auswahl, sonst der gewählte. */
  function effectiveRange() {
    const sel = bins.length ? selection() : null;
    return sel ? { from: bins[sel[0]][0], to: bins[sel[1]][1] } : range;
  }

  /** Bestand im aktuellen Fenster, je Spur zwischengespeichert. */
  function background(lane) {
    if (!lane.bestand || !bins.length) return null;
    const key = `${bins[0][0]}-${bins.at(-1)[1]}-${bins.length}`;
    if (lane.bg?.key !== key || lane.bg.data !== lane.bestand) {
      lane.bg = { key, data: lane.bestand, counts: bestandCounts(lane.bestand, bins).counts };
    }
    return lane.bg.counts;
  }

  /**
   * Farbstreifen: Deckkraft nach Anteil am größten Abschnitt der Spur (Wurzel, damit
   * Kleines sichtbar bleibt). h: Höhe des Streifens, mittig in der Zeile.
   */
  function strip(g, counts, y0, base, span, dimOutside, h = LANE_H) {
    const max = Math.max(...counts);
    if (!(max > 0)) return;
    const top = y0 + (LANE_H - h) / 2;
    counts.forEach((c, j) => {
      if (!(c > 0)) return;
      const x0 = xOf(bins[j][0]);
      const x1 = xOf(bins[j][1] + 1);
      let opacity = base + span * Math.sqrt(c / max);
      if (dimOutside && isOutside(bins[j])) opacity *= 0.35;
      el('rect', { x: x0, y: top, width: x1 - x0, height: h, class: 'tl-strip', 'fill-opacity': opacity.toFixed(3) }, g);
    });
  }

  /**
   * Text in einer Zeile der Zeitleiste. Reicht die Breite nicht (schmale Bildschirme),
   * steht er kleiner in zwei Zeilen; was auch dann nicht passt, endet mit „…“. Der volle
   * Text steht als Hinweis am Element und in der Tabelle „Zahlen je Quelle“.
   */
  function message(g, y0, text) {
    const t = el('text', { x: 6, y: y0 + LANE_H / 2 + 5, class: 'tl-msg' }, g);
    t.textContent = text;
    const room = width - 8;
    if (t.getComputedTextLength() <= room) return;
    const words = text.split(' ');
    const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
    const longest = (pair) => Math.max(...pair.map((s) => s.length));
    const lines = splits.length ? splits.reduce((a, b) => (longest(b) < longest(a) ? b : a)) : [text];
    t.textContent = '';
    t.classList.add('is-small');
    lines.forEach((line, i) => {
      const y = lines.length === 1 ? y0 + LANE_H / 2 + 4 : y0 + LANE_H / 2 - 3 + i * 14;
      const span = el('tspan', { x: 6, y }, t);
      span.textContent = line;
      for (let n = line.length - 1; n > 0 && span.getComputedTextLength() > room; n -= 1) span.textContent = `${line.slice(0, n).trimEnd()}…`;
    });
    el('title', {}, t).textContent = text;
  }

  /**
   * Nach einer Suche: Quelle ganz ohne Treffer (schmale Zeile an ihrem Platz). Die
   * Zählung je Abschnitt ignoriert den gewählten Zeitraum; liegt sie vor, entscheidet
   * sie. Ist ein Zeitraum gewählt, kann eine Quelle außerhalb davon Treffer haben:
   * Dann bleibt die Zeile voll, bis ihre Zählung da ist, und zeigt „keine im Zeitraum“.
   */
  const isThin = (lane) => {
    if (mode !== 'hits') return false;
    if (lane.histogram && lane.detail) return lane.detail.total === 0;
    if (lane.histogram && hasRange()) return false;
    return lane.status?.()?.value === 0;
  };
  const laneClass = (lane) => {
    const c = [lane.selected === false ? 'is-off' : '', isThin(lane) ? 'is-thin' : ''].filter(Boolean).join(' ');
    return c ? ` class="${c}"` : '';
  };

  function render() {
    const fold = mode === 'hits' && collapsed;
    root.classList.toggle('is-collapsed', fold);
    toggleWrap.hidden = mode !== 'hits';
    toggleBtn.textContent = fold ? 'Zeitleiste zeigen' : 'Zeitleiste ausblenden';
    toggleBtn.setAttribute('aria-expanded', String(!fold));
    noteEl.textContent = fold ? COLLAPSED_NOTE : note;
    width = plot.clientWidth || width;
    // Höhe und Abstand je Zeile; Quellen ohne Treffer schmal.
    const geo = lanes.map((l) => (isThin(l) ? { h: THIN_H, gap: THIN_GAP } : { h: LANE_H, gap: LANE_GAP }));
    let acc = 0;
    for (const g of geo) { g.y = acc; acc += g.h + g.gap; }
    const plotH = Math.max(0, acc - (geo.at(-1)?.gap || 0));
    const height = plotH + LANE_GAP + AXIS_H;
    root.style.setProperty('--lane-h', `${LANE_H}px`);
    root.style.setProperty('--lane-gap', `${LANE_GAP}px`);
    root.style.setProperty('--thin-h', `${THIN_H}px`);
    root.style.setProperty('--thin-gap', `${THIN_GAP}px`);
    root.dataset.mode = mode;
    legendEl.hidden = mode !== 'bestand';
    setHtml(labelsEl, lanes.map((l) => `<div data-src="${esc(l.id)}"${laneClass(l)}><span>${esc(l.short)}</span>${l.basis ? `<small>${esc(l.basis)}</small>` : ''}</div>`).join(''));
    setHtml(infoEl, lanes.map(laneInfo).join(''));
    svg.setAttribute('viewBox', `0 0 ${Math.max(width, 1)} ${height}`);
    svg.setAttribute('height', height);
    svg.replaceChildren();
    const pattern = el('pattern', { id: 'tl-hatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, el('defs'));
    el('line', { x1: 0, y1: 0, x2: 0, y2: 6, class: 'tl-hatch-line' }, pattern);

    const hasBins = bins.length > 0 && width > 0;
    const sel = hasBins ? selection() : null;

    lanes.forEach((lane, i) => {
      const y0 = geo[i].y;
      const g = el('g', { 'data-src': lane.id, ...(lane.selected === false ? { class: 'tl-off' } : {}) });
      if (isThin(lane)) {
        // Keine Treffer: nur eine Linie; rechts steht „keine Treffer“.
        el('line', { x1: 0, x2: width, y1: y0 + THIN_H / 2 + 0.5, y2: y0 + THIN_H / 2 + 0.5, class: 'tl-base' }, g);
        return;
      }
      el('line', { x1: 0, x2: width, y1: y0 + LANE_H + 0.5, y2: y0 + LANE_H + 0.5, class: 'tl-base' }, g);
      if (!hasBins) {
        if (lane.histogram && loading && !lane.error) {
          el('rect', { x: 0, y: y0 + LANE_H - 4, width: Math.max(width * 0.25, 40), height: 3, class: 'tl-loading' }, g);
        }
        return;
      }
      // Ohne Zählung je Abschnitt: schraffiert, mit Grund (nach einer Suche über dem Bestand).
      if (!lane.histogram) {
        const bg = mode === 'hits' ? background(lane) : null;
        if (bg) strip(g, bg, y0, 0.04, 0.2, false);
        // Ohne Treffer ist der Grund gleichgültig: dann wie bei den übrigen Quellen.
        const none = mode === 'hits' && lane.status?.()?.value === 0;
        if (!none) el('rect', { x: 0, y: y0, width, height: LANE_H, fill: 'url(#tl-hatch)' }, g);
        message(g, y0, none ? 'keine Treffer' : lane.reason || 'keine Zeitverteilung');
        return;
      }
      if (mode === 'bestand') {
        const h = lane.bestand?.total ? sizeStep(lane.bestand.total).height : LANE_H;
        if (lane.detail?.counts.length === bins.length) strip(g, lane.detail.counts, y0, 0.07, 0.88, true, h);
        else if (lane.error) message(g, y0, 'Zählung nicht verfügbar');
        else if (loading) el('rect', { x: 0, y: y0 + LANE_H - 4, width: Math.max(width * 0.25, 40), height: 3, class: 'tl-loading' }, g);
        return;
      }
      const bg = background(lane);
      if (bg) strip(g, bg, y0, 0.04, 0.2, false);
      if (!lane.detail) {
        if (lane.error) message(g, y0, 'Zählung nicht verfügbar');
        else if (loading) el('rect', { x: 0, y: y0 + LANE_H - 4, width: Math.max(width * 0.25, 40), height: 3, class: 'tl-loading' }, g);
        return;
      }
      if (!lane.detail.total) { message(g, y0, 'keine Treffer'); return; }
      const counts = lane.detail.counts;
      if (counts.length !== bins.length) return;
      const max = Math.max(1, ...counts);
      counts.forEach((c, j) => {
        if (!c) return;
        const x0 = xOf(bins[j][0]);
        const x1 = xOf(bins[j][1] + 1);
        const w = Math.max(1, x1 - x0 - (x1 - x0 > 4 ? 1 : 0));
        const h = Math.max(2, (c / max) * (LANE_H - 4));
        el('rect', { x: x0, y: y0 + LANE_H - h, width: w, height: h, class: `tl-bar${isOutside(bins[j]) ? ' tl-dim' : ''}` }, g);
      });
      if (lane.detail.total && !datedOf(lane.detail)) message(g, y0, 'keine Treffer mit Jahresangabe');
    });

    if (hasBins) {
      // gewählter Zeitraum der Suche
      if (hasRange()) {
        const a = Math.max(range.from ?? firstYear(), firstYear());
        const b = Math.min(range.to ?? lastYear(), lastYear());
        if (a <= b) {
          el('rect', { x: xOf(a), y: 0, width: Math.max(2, xOf(b + 1) - xOf(a)), height: plotH, class: 'tl-sel' });
        }
      }
      // laufende Auswahl (Maus oder Tastatur)
      if (sel) {
        const x0 = xOf(bins[sel[0]][0]);
        el('rect', { x: x0, y: 0, width: Math.max(2, xOf(bins[sel[1]][1] + 1) - x0), height: plotH, class: 'tl-pending' });
      } else if (hover != null) {
        const x0 = xOf(bins[hover][0]);
        el('rect', { x: x0, y: 0, width: Math.max(2, xOf(bins[hover][1] + 1) - x0), height: plotH, class: 'tl-hover' });
      }
      drawAxis(plotH + LANE_GAP);
    }

    const zoomedToRange = zoom && zoom.from === range.from && zoom.to === range.to;
    buttons.zoom.hidden = !(range.from != null && range.to != null && hasBins) || zoomedToRange;
    buttons.overview.hidden = !zoom;
    buttons.clear.hidden = !hasRange();
    renderReadout();
  }

  /** Angaben rechts neben einer Spur: zwei kurze Zeilen. */
  function laneInfo(lane) {
    let main = '';
    let sub = '';
    let title = '';
    const r = effectiveRange();
    const period = `${r.from ?? '…'}–${r.to ?? '…'}`;
    if (mode === 'bestand') {
      const data = lane.bestand;
      if (data && hasRange(r)) {
        const n = bestandEstimate(data, r.from, r.to);
        main = n >= 0.5 ? `≈ ${formatShort(n)}` : 'nichts';
        sub = 'im Zeitraum';
        title = `${lane.short}: etwa ${formatCount(Math.round(n))} Einträge in ${period} (aus dem Bestand je Jahrzehnt geschätzt)`;
      } else if (data) {
        const span = coreSpan(data);
        main = formatShort(data.total);
        sub = span ? `${span[0]}–${span[1]}` : '';
        title = `${lane.short}: ${formatCount(data.total)} Einträge${span ? `, 90 % der datierten ${span[0]}–${span[1]}` : ''}`;
      }
    } else if (isThin(lane)) {
      main = 'keine <span class="tl-unit">Treffer</span>';
      title = `${lane.short}: keine Treffer`;
    } else if (!lane.histogram) {
      const s = lane.status?.();
      if (s?.value === 0) main = 'keine <span class="tl-unit">Treffer</span>';
      else if (s) main = `${esc(s.text)}${s.value != null ? ' <span class="tl-unit">Treffer</span>' : ''}`;
      title = `${lane.short}: ${lane.reason || ''}`;
    } else if (lane.detail) {
      const d = lane.detail;
      const dated = datedOf(d);
      const pct = d.total ? Math.round((100 * dated) / d.total) : 0;
      const bar = d.total ? `<span class="tl-share"><span style="width:${pct}%"></span></span>` : '';
      if (!d.total) {
        main = 'keine <span class="tl-unit">Treffer</span>';
      } else if (hasRange(r)) {
        // Schätzung aus den Abschnitten der Ansicht; Abschnitte am Rand anteilig.
        let n = 0;
        let sections = 0;
        d.counts.forEach((c, j) => {
          const [a, b] = bins[j];
          const part = overlap(a, b - a + 1, r.from ?? -Infinity, r.to ?? Infinity);
          sections += part;
          if (c) n += c * part;
        });
        if (r.from == null) n += d.before;
        if (r.to == null) n += d.after;
        n = Math.min(n / multiplicity(sum(d.counts) + d.before + d.after, dated, sections), dated);
        main = `${n >= 0.5 ? `≈ ${formatShort(n)}` : 'keine'} <span class="tl-unit">im Zeitraum</span>`;
        sub = `${bar}von ${formatShort(d.total)}`;
        title = `${lane.short}: etwa ${formatCount(Math.round(n))} von ${formatCount(d.total)} Treffern in ${period}; ${pct} % der Treffer haben eine Jahresangabe`;
      } else {
        main = `${formatShort(d.total)} <span class="tl-unit">Treffer</span>`;
        sub = `${bar}${pct} % datiert`;
        title = `${lane.short}: ${formatCount(d.total)} Treffer in allen Jahren, ${formatCount(dated)} davon mit Jahresangabe (${pct} %)`;
      }
    } else if (lane.error) {
      main = '–';
      title = `${lane.short}: Zählung nicht verfügbar`;
    } else if (loading) {
      main = 'zählt …';
    }
    if (lane.selected === false) title = `${title || lane.short} – nicht ausgewählt; unter „Quellen“ anhaken, um sie zu durchsuchen`;
    return `<div data-src="${esc(lane.id)}"${laneClass(lane)}${title ? ` title="${esc(title)}"` : ''}><span class="tl-main">${main}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
  }

  function drawAxis(y) {
    const span = lastYear() + 1 - firstYear();
    const axisSteps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500];
    const step = axisSteps.find((s) => (span / s) * 64 <= width) || 500;
    const g = el('g', { class: 'tl-axis' });
    for (let year = Math.ceil(firstYear() / step) * step; year <= lastYear() + 1; year += step) {
      const x = xOf(year);
      el('line', { x1: x, x2: x, y1: y - LANE_GAP + 2, y2: y + 3 }, g);
      const t = el('text', { x: Math.min(Math.max(x, 14), width - 14), y: y + 15, 'text-anchor': 'middle' }, g);
      t.textContent = year;
    }
  }

  function renderReadout() {
    renderNumbers();
    const sel = bins.length ? selection() : null;
    const idx = sel || (hover != null ? [hover, hover] : null);
    if (idx) {
      const [a, b] = idx;
      const label = binLabel([bins[a][0], bins[b][1]]);
      const parts = counted().map((l) => {
        const n = l.detail ? sum(l.detail.counts.slice(a, b + 1)) : null;
        return `${l.short} ${n == null ? '–' : formatCount(Math.round(n))}`;
      });
      const hint = drag ? ' Loslassen übernimmt den Zeitraum.' : cursor != null ? ' Eingabetaste übernimmt den Zeitraum.' : '';
      readout.textContent = `${label}: ${parts.join(', ')}.${hint}`;
      return;
    }
    if (loading && !bins.length) { readout.textContent = 'Zeitleiste wird gezählt …'; return; }
    // Ohne Auswahl: kurzer Hinweis; die Zahlen je Quelle stehen in der Tabelle darunter.
    const chosen = hasRange() ? `Gewählter Zeitraum: ${range.from ?? '…'}–${range.to ?? '…'}.` : '';
    const any = lanes.some((l) => l.detail);
    readout.textContent = any
      ? `${chosen}${chosen ? ' ' : ''}Zahlen je Abschnitt erscheinen beim Zeigen auf die Zeitleiste.`
      : (lanes.some((l) => l.error) ? 'Die Zeitleiste konnte nicht gezählt werden.' : chosen);
  }

  function renderNumbers() {
    const rows = lanes.map((l) => {
      const head = `<th scope="row">${esc(l.short)}${l.selected === false ? ' <span class="tl-why">(nicht ausgewählt)</span>' : ''}</th><td>${esc(l.basis || '–')}</td>`;
      if (!l.histogram) {
        const s = mode === 'hits' ? l.status?.() : null;
        const count = s && s.value != null ? `, ${s.text} Treffer` : '';
        return `<tr>${head}<td colspan="3" class="tl-why">${esc(l.reason || '')}${esc(count)}</td></tr>`;
      }
      if (!l.detail) return '';
      const d = l.detail;
      // Zählt eine Quelle einen Treffer in mehreren Abschnitten (EGO: jedes behandelte
      // Jahrzehnt), liefert sie die richtigen Summen als dated und outside mit.
      const dated = datedOf(d);
      const outside = outsideOf(d);
      const undated = Math.max(0, d.total - dated);
      return `<tr>${head}<td>${formatCount(Math.round(dated))}</td><td>${formatCount(Math.round(outside))}</td><td>${formatCount(Math.round(undated))}</td></tr>`;
    }).join('');
    numbers.hidden = !lanes.some((l) => l.detail);
    setHtml(numbersBody, rows);
  }

  /* ---------- Bedienung ---------- */

  function commit(a, b) {
    const from = bins[Math.min(a, b)][0];
    const to = bins[Math.max(a, b)][1];
    drag = null;
    cursor = null;
    anchor = null;
    onSelect(from, to);
  }

  const localX = (event) => event.clientX - plot.getBoundingClientRect().left;

  plot.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !bins.length) return;
    const i = binAt(localX(event));
    drag = { a: i, b: i };
    plot.setPointerCapture(event.pointerId);
    render();
  });
  plot.addEventListener('pointermove', (event) => {
    if (!bins.length) return;
    const i = binAt(localX(event));
    if (drag) {
      if (drag.b !== i) { drag.b = i; render(); }
    } else if (hover !== i) {
      hover = i;
      render();
    }
  });
  plot.addEventListener('pointerup', () => {
    if (drag) commit(drag.a, drag.b);
  });
  plot.addEventListener('pointercancel', () => { drag = null; render(); });
  plot.addEventListener('pointerleave', () => {
    if (!drag && hover != null) { hover = null; render(); }
  });

  plot.addEventListener('focus', () => {
    if (!bins.length || cursor != null) return;
    const i = range.from != null ? bins.findIndex((bin) => bin[1] >= range.from) : 0;
    cursor = Math.max(0, i);
    render();
  });
  plot.addEventListener('blur', () => { cursor = null; anchor = null; render(); });
  plot.addEventListener('keydown', (event) => {
    if (!bins.length) return;
    const last = bins.length - 1;
    const move = { ArrowLeft: -1, ArrowRight: 1, PageDown: -10, PageUp: 10 }[event.key];
    if (move != null || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      if (event.shiftKey && anchor == null) anchor = cursor ?? 0;
      if (!event.shiftKey) anchor = null;
      const base = cursor ?? 0;
      cursor = event.key === 'Home' ? 0 : event.key === 'End' ? last : Math.max(0, Math.min(last, base + move));
      render();
    } else if ((event.key === 'Enter' || event.key === ' ') && cursor != null) {
      event.preventDefault();
      commit(anchor ?? cursor, cursor);
    } else if (event.key === 'Escape') {
      anchor = null;
      render();
    }
  });

  buttons.zoom.addEventListener('click', () => {
    if (range.from == null || range.to == null) return;
    const span = range.to - range.from + 1;
    const pad = Math.max(1, Math.round(span * 0.15));
    zoom = { start: range.from - pad, end: range.to + pad, from: range.from, to: range.to };
    token++;
    loadDetail();
  });
  buttons.overview.addEventListener('click', () => { zoom = null; token++; loadDetail(); });
  buttons.clear.addEventListener('click', () => onSelect(null, null));

  let resizeTimer;
  new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const w = plot.clientWidth;
      if (!w || Math.abs(w - width) < 2) return;
      const before = bins.length && (zoom || auto) ? makeBins(zoom || auto).length : 0;
      width = w;
      const after = bins.length && (zoom || auto) ? makeBins(zoom || auto).length : 0;
      if (before !== after) loadDetail();
      else render();
    }, 150);
  }).observe(plot);

  // refresh: neu zeichnen, etwa wenn eine Trefferzahl in der Übersicht eingetroffen ist.
  return { update, setRange, refresh: () => render() };
}
