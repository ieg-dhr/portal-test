// Zeitleiste: Treffer je Zeitabschnitt für alle Quellen, die das anbieten
// (DDB, Archivportal-D, Zeitungsportal, Friedensverträge). Eine Spur je Quelle
// mit eigenem Maßstab auf gemeinsamer Zeitachse. Ziehen oder Klicken wählt den
// Zeitraum. Auf der Startseite zeigt sie den Gesamtbestand nach Jahrzehnten.
//
// Ablauf je Suche:
//   1. Übersicht in 50-Jahres-Schritten (500–2049) je Quelle
//   2. Ansichtsfenster: Spanne, in der 96 % der datierten Treffer liegen
//   3. Feinzählung im Fenster; Schrittweite passt sich der Breite an
// Die Zählung ignoriert den gewählten Zeitraum, damit man ihn erweitern kann.

import { esc, formatCount } from './lib/util.js';

const OVERVIEW = [];
for (let y = 500; y < 2050; y += 50) OVERVIEW.push([y, y + 49]);
const STEPS = [1, 2, 5, 10, 25, 50, 100];
export const DEFAULT_NOTE = 'Treffer nach Anfangsjahr. Ziehen oder Klicken setzt den Zeitraum der Suche.';
const LANE_H = 34;
const LANE_GAP = 10;
const AXIS_H = 22;
const SVG_NS = 'http://www.w3.org/2000/svg';

const sum = (list) => list.reduce((a, b) => a + b, 0);
const binLabel = ([a, b]) => (a === b ? String(a) : `${a}–${b}`);

export function createTimeline({ root, onSelect }) {
  root.innerHTML = `
    <div class="tl-head">
      <h2 id="tl-heading">Zeitleiste</h2>
      <p class="tl-note">${DEFAULT_NOTE}</p>
      <p class="tl-actions">
        <button type="button" class="linklike" data-tl="zoom">Auf Zeitraum vergrößern</button>
        <button type="button" class="linklike" data-tl="overview">Gesamte Zeitspanne zeigen</button>
        <button type="button" class="linklike" data-tl="clear">Zeitraum aufheben</button>
      </p>
    </div>
    <div class="tl-grid">
      <div class="tl-labels" aria-hidden="true"></div>
      <div class="tl-plot" tabindex="0" role="group" aria-labelledby="tl-heading" aria-describedby="tl-help">
        <svg xmlns="${SVG_NS}" focusable="false"></svg>
      </div>
    </div>
    <p class="tl-readout" aria-live="polite"></p>
    <details class="tl-numbers" hidden>
      <summary>Zahlen je Quelle</summary>
      <table>
        <thead><tr><th scope="col">Quelle</th><th scope="col">mit Jahresangabe</th><th scope="col">davon außerhalb der Ansicht</th><th scope="col">ohne Jahresangabe</th></tr></thead>
        <tbody></tbody>
      </table>
    </details>
    <p id="tl-help" class="visually-hidden">Pfeiltasten wählen einen Zeitabschnitt, Umschalttaste und Pfeiltaste erweitern die Auswahl, die Eingabetaste übernimmt sie als Zeitraum der Suche.</p>`;

  const labelsEl = root.querySelector('.tl-labels');
  const plot = root.querySelector('.tl-plot');
  const svg = root.querySelector('svg');
  const readout = root.querySelector('.tl-readout');
  const numbers = root.querySelector('.tl-numbers');
  const numbersBody = numbers.querySelector('tbody');
  const noteEl = root.querySelector('.tl-note');
  let steps = STEPS;       // erlaubte Schrittweiten in Jahren
  const buttons = Object.fromEntries([...root.querySelectorAll('[data-tl]')].map((b) => [b.dataset.tl, b]));

  const cache = new Map();
  let lanes = [];          // { id, short, name, key, histogram, overview, detail, error }
  let signature = '';
  let auto = null;         // automatisches Fenster { start, end }
  let zoom = null;         // vom Nutzer gewähltes Fenster
  let bins = [];           // aktuelle Zeitabschnitte [[a, b], …]
  let range = { from: null, to: null };
  let width = 0;
  let token = 0;
  let drag = null;
  let hover = null;
  let cursor = null;
  let anchor = null;
  let loading = false;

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
    const size = steps.find((s) => Math.ceil(span / s) <= maxBins) || steps.at(-1);
    const start = Math.floor(win.start / size) * size;
    const end = Math.ceil((win.end + 1) / size) * size - 1;
    const list = [];
    for (let y = start; y <= end; y += size) list.push([y, y + size - 1]);
    return list;
  }

  async function loadDetail() {
    const win = zoom || auto;
    if (!win) { bins = []; loading = false; render(); return; }
    const my = token;
    const next = makeBins(win);
    const binsKey = `${next[0][0]}-${next.at(-1)[1]}-${next[0][1] - next[0][0] + 1}`;
    // Jede Spur erscheint, sobald ihre Zählung da ist; langsame Quellen
    // (etwa der Culture Knowledge Graph) halten die übrigen nicht auf.
    bins = next;
    for (const lane of lanes) lane.detail = null;
    loading = true;
    cursor = null;
    anchor = null;
    render();
    let pending = lanes.length;
    await Promise.allSettled(lanes.map((lane) => cached(lane, binsKey, next)
      .then(
        (value) => { if (my === token) { lane.detail = value; lane.error = null; } },
        (error) => { if (my === token) { lane.detail = null; lane.error = error; } },
      )
      .finally(() => {
        if (my !== token) return;
        pending -= 1;
        loading = pending > 0;
        render();
      })));
  }

  /**
   * Neue Suche oder geänderte Filter: Spuren (neu) laden.
   * window: festes Ansichtsfenster { start, end } statt der automatischen Spanne.
   */
  async function update({ lanes: nextLanes, from, to, note = DEFAULT_NOTE, steps: nextSteps = STEPS, window: fixed = null }) {
    range = { from, to };
    noteEl.textContent = note;
    steps = nextSteps;
    const nextSignature = nextLanes.map((l) => `${l.id}|${l.key}`).join('||');
    if (nextSignature === signature) { render(); return; }
    signature = nextSignature;
    const my = ++token;
    lanes = nextLanes.map((l) => ({ ...l, overview: null, detail: null, error: null }));
    zoom = null;
    bins = [];
    loading = true;
    render();
    if (!fixed) {
      // Übersicht für die automatische Spanne. Höchstens 2,5 Sekunden auf langsame
      // Spuren warten; sie erscheinen dann später im schon gewählten Fenster.
      const all = Promise.allSettled(lanes.map((lane) => cached(lane, 'overview', OVERVIEW).then(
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
    auto = fixed || autoWindow();
    await loadDetail();
  }

  function setRange(from, to) {
    range = { from, to };
    render();
  }

  /* ---------- Darstellung ---------- */

  const firstYear = () => bins[0][0];
  const lastYear = () => bins.at(-1)[1];
  const xOf = (year) => ((year - firstYear()) / (lastYear() + 1 - firstYear())) * width;
  const binAt = (px) => Math.max(0, Math.min(bins.length - 1, Math.floor((px / width) * bins.length)));

  function el(name, attrs = {}, parent = svg) {
    const node = document.createElementNS(SVG_NS, name);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    parent.append(node);
    return node;
  }

  function selection() {
    if (drag) return [Math.min(drag.a, drag.b), Math.max(drag.a, drag.b)];
    if (cursor != null) return anchor != null ? [Math.min(anchor, cursor), Math.max(anchor, cursor)] : [cursor, cursor];
    return null;
  }

  /** Spuren ohne einen einzigen Treffer (Gesamtzahl 0) werden nicht gezeichnet. */
  const isEmptyLane = (l) => !l.error && ((l.detail && l.detail.total === 0) || (!l.detail && l.overview && l.overview.total === 0));
  const shownLanes = () => lanes.filter((l) => !isEmptyLane(l));

  function render() {
    width = plot.clientWidth || width;
    const lanesShown = shownLanes();
    const height = lanesShown.length * (LANE_H + LANE_GAP) + AXIS_H;
    root.style.setProperty('--lane-h', `${LANE_H}px`);
    root.style.setProperty('--lane-gap', `${LANE_GAP}px`);
    labelsEl.innerHTML = lanesShown.map((l) => `<div data-src="${esc(l.id)}">${esc(l.short)}</div>`).join('');
    svg.setAttribute('viewBox', `0 0 ${Math.max(width, 1)} ${height}`);
    svg.setAttribute('height', height);
    svg.replaceChildren();

    const hasBins = bins.length > 0 && width > 0;
    const sel = hasBins ? selection() : null;

    lanesShown.forEach((lane, i) => {
      const y0 = i * (LANE_H + LANE_GAP);
      const g = el('g', { 'data-src': lane.id });
      el('line', { x1: 0, x2: width, y1: y0 + LANE_H + 0.5, y2: y0 + LANE_H + 0.5, class: 'tl-base' }, g);
      if (!lane.detail || !hasBins) {
        if (loading && !lane.error) {
          el('rect', { x: 0, y: y0 + LANE_H - 4, width: Math.max(width * 0.25, 40), height: 3, class: 'tl-loading' }, g);
        } else if (lane.error) {
          const t = el('text', { x: 4, y: y0 + LANE_H - 8, class: 'tl-msg' }, g);
          t.textContent = 'Zählung nicht verfügbar';
        }
        return;
      }
      const counts = lane.detail.counts;
      const max = Math.max(1, ...counts);
      counts.forEach((c, j) => {
        if (!c) return;
        const x0 = xOf(bins[j][0]);
        const x1 = xOf(bins[j][1] + 1);
        const w = Math.max(1, x1 - x0 - (x1 - x0 > 4 ? 1 : 0));
        const h = Math.max(2, (c / max) * (LANE_H - 4));
        const outside = range.from != null || range.to != null
          ? (range.to != null && bins[j][0] > range.to) || (range.from != null && bins[j][1] < range.from)
          : false;
        el('rect', { x: x0, y: y0 + LANE_H - h, width: w, height: h, class: `tl-bar${outside ? ' tl-dim' : ''}` }, g);
      });
    });

    if (hasBins) {
      const plotH = lanesShown.length * (LANE_H + LANE_GAP) - LANE_GAP;
      // gewählter Zeitraum der Suche
      if (range.from != null || range.to != null) {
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
    buttons.clear.hidden = range.from == null && range.to == null;
    renderReadout();
  }

  function drawAxis(y) {
    const span = lastYear() + 1 - firstYear();
    const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500];
    const step = steps.find((s) => (span / s) * 64 <= width) || 500;
    const g = el('g', { class: 'tl-axis' });
    for (let year = Math.ceil(firstYear() / step) * step; year <= lastYear() + 1; year += step) {
      const x = xOf(year);
      el('line', { x1: x, x2: x, y1: y - LANE_GAP + 2, y2: y + 3 }, g);
      const t = el('text', { x: Math.min(Math.max(x, 14), width - 14), y: y + 15, 'text-anchor': 'middle' }, g);
      t.textContent = year;
    }
  }

  function renderReadout() {
    const lanesShown = shownLanes();
    renderNumbers(lanesShown);
    const sel = bins.length ? selection() : null;
    const idx = sel || (hover != null ? [hover, hover] : null);
    if (idx) {
      const [a, b] = idx;
      const label = binLabel([bins[a][0], bins[b][1]]);
      const parts = lanesShown.map((l) => {
        const n = l.detail ? sum(l.detail.counts.slice(a, b + 1)) : null;
        return `${l.short} ${n == null ? '–' : formatCount(n)}`;
      });
      const hint = drag ? ' Loslassen übernimmt den Zeitraum.' : cursor != null ? ' Eingabetaste übernimmt den Zeitraum.' : '';
      readout.textContent = `${label}: ${parts.join(', ')}.${hint}`;
      return;
    }
    if (loading && !bins.length) { readout.textContent = 'Zeitleiste wird gezählt …'; return; }
    // Ohne Auswahl: kurzer Hinweis; die Zahlen je Quelle stehen in der Tabelle darunter.
    const chosen = range.from != null || range.to != null
      ? `Gewählter Zeitraum: ${range.from ?? '…'}–${range.to ?? '…'}.`
      : '';
    const counted = lanesShown.some((l) => l.detail);
    readout.textContent = counted
      ? `${chosen}${chosen ? ' ' : ''}Zahlen je Abschnitt erscheinen beim Zeigen auf die Balken.`
      : (lanesShown.some((l) => l.error) ? 'Die Zeitleiste konnte nicht gezählt werden.' : chosen);
  }

  function renderNumbers(lanesShown) {
    const rows = lanesShown.filter((l) => l.detail).map((l) => {
      const d = l.detail;
      // Zählt eine Quelle einen Treffer in mehreren Abschnitten (EGO: jedes behandelte
      // Jahrzehnt), liefert sie die richtigen Summen als dated und outside mit.
      const dated = d.dated ?? sum(d.counts) + d.before + d.after;
      const outside = d.outside ?? d.before + d.after;
      const undated = Math.max(0, d.total - dated);
      return `<tr><th scope="row">${esc(l.short)}</th><td>${formatCount(dated)}</td><td>${formatCount(outside)}</td><td>${formatCount(undated)}</td></tr>`;
    }).join('');
    numbers.hidden = !rows;
    if (numbersBody.innerHTML !== rows) numbersBody.innerHTML = rows;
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

  return { update, setRange };
}
