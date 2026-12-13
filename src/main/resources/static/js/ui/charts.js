/**
 * Dependency-free charts: score scale, similarity matrix, bar lists and the history trend.
 * SVG charts are drawn at the container's real width (re-drawn on resize) so text stays crisp.
 */
import { h, s, formatPercent, formatDateTime, parseServerDate } from '../lib/dom.js';
import { BANDS, docLetter } from '../lib/analysis.js';
import { showTooltip, hideTooltip } from './feedback.js';
import { currentTheme } from './theme.js';
import { on } from '../state.js';

/** The page's text-size factor (1 = 100%). SVG geometry is multiplied by it so charts grow with the text. */
export const textScale = () => (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16;

/** Calls draw(width) now, whenever the container's width changes, and when the text size changes. */
export function responsive(container, draw) {
  let last = 0;
  const render = () => {
    const width = Math.round(container.clientWidth);
    if (width && width !== last) { last = width; draw(width); }
  };
  const redraw = () => { last = 0; render(); };
  const observer = new ResizeObserver(render);
  observer.observe(container);
  const stop = on('textsize', redraw);
  render();
  return { redraw, disconnect: () => { observer.disconnect(); stop(); } };
}

/* ---------- Colour helpers ---------- */
// Sequential "ink density" ramp: one hue, light to dark (dark theme: dark to light).
const RAMPS = {
  light: ['#eef2f8', '#c9d4e7', '#96a9cd', '#5c78ad', '#253c6e'],
  dark: ['#1d2843', '#2c3e68', '#41609b', '#7090cc', '#bccdf3'],
};
const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const rgbToHex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
function luminance([r, g, b]) {
  const c = [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

export function rampColor(value, theme = currentTheme()) {
  const stops = RAMPS[theme] || RAMPS.light;
  const t = Math.min(Math.max(value / 100, 0), 1) * (stops.length - 1);
  const i = Math.min(Math.floor(t), stops.length - 2);
  const a = hexToRgb(stops[i]), b = hexToRgb(stops[i + 1]);
  return rgbToHex(a.map((v, k) => v + (b[k] - v) * (t - i)));
}

/** Dark ink or white, whichever contrasts more with the background. */
export function textOn(background) {
  const l = luminance(hexToRgb(background));
  return contrast(l, luminance([22, 35, 59])) >= contrast(l, 1) ? '#16233b' : '#ffffff';
}

export const rampGradient = (theme = currentTheme()) => `linear-gradient(90deg, ${RAMPS[theme].join(', ')})`;

/* ---------- Score scale ---------- */
/**
 * One 0–100 axis with both averages: all words (filled circle) and content words (hollow diamond),
 * over the display bands. Labels sit on separate rows so they never collide.
 */
export function drawScoreScale(container, raw, content) {
  return responsive(container, (width) => {
    const k = textScale();
    const pad = 6 * k;
    const x = (v) => pad + (Math.min(Math.max(v, 0), 100) / 100) * (width - pad * 2);
    const hasContent = content !== null && content !== undefined;
    const trackY = (hasContent ? 64 : 42) * k;
    const height = trackY + 48 * k;
    const svg = s('svg', { class: 'scale-svg', width, height, viewBox: `0 0 ${width} ${height}`, role: 'img',
      'aria-label': `Similarity on a 0 to 100 scale. All words ${raw.toFixed(1)} percent${hasContent ? `, content words ${content.toFixed(1)} percent` : ''}.` });

    // Band segments, low to high, with a 2px gap between them.
    const bands = BANDS.slice().reverse();
    bands.forEach((band, i) => {
      const from = band.min, to = i + 1 < bands.length ? bands[i + 1].min : 100;
      const x1 = x(from) + (i ? 1 : 0), x2 = x(to) - (i + 1 < bands.length ? 1 : 0);
      svg.append(s('rect', { class: `band-${band.id}`, x: x1, y: trackY - 4 * k, width: Math.max(0, x2 - x1), height: 8 * k, rx: i === 0 || i === bands.length - 1 ? 4 * k : 0 }));
      svg.append(s('text', { x: (x(from) + x(to)) / 2, y: trackY + 40 * k, 'text-anchor': 'middle' }, band.short));
    });
    [0, 50, 75, 100].forEach((v, i, all) => {
      svg.append(s('text', { x: x(v), y: trackY + 22 * k, 'text-anchor': i === 0 ? 'start' : i === all.length - 1 ? 'end' : 'middle' }, String(v)));
    });

    const label = (value, row, title) => {
      const vx = x(value);
      const anchor = vx < 90 * k ? 'start' : vx > width - 90 * k ? 'end' : 'middle';
      const lx = anchor === 'start' ? Math.max(vx - 6 * k, 0) : anchor === 'end' ? Math.min(vx + 6 * k, width) : vx;
      const ly = (row === 0 ? 14 : 38) * k;
      svg.append(s('line', { class: 'leader', x1: vx, x2: vx, y1: ly + 6 * k, y2: trackY - 8 * k }));
      svg.append(s('text', { x: lx, y: ly, 'text-anchor': anchor },
        s('tspan', {}, `${title} `), s('tspan', { class: 'lbl-strong' }, `${value.toFixed(1)}%`)));
    };
    label(raw, 0, 'All words');
    if (hasContent) label(content, 1, 'Content words');

    if (hasContent) {
      const cx = x(content);
      const d = 8 * k;
      svg.append(s('path', { class: 'mk-content', d: `M${cx} ${trackY - d} L${cx + d} ${trackY} L${cx} ${trackY + d} L${cx - d} ${trackY} Z` }));
    }
    svg.append(s('circle', { class: 'mk-raw', cx: x(raw), cy: trackY, r: 7 * k }));
    container.replaceChildren(svg);
  });
}

/* ---------- Similarity matrix ---------- */
/**
 * Lower-triangle matrix of pairwise similarity (each pair shown once).
 * Cells are buttons: hover shows details, click calls onSelect(i, j).
 */
export function similarityMatrix(report, mode, onSelect) {
  const n = report.documents.length;
  const key = { content: 'contentSimilarity', phrase: 'phraseSimilarity' }[mode] || 'similarity';
  const theme = currentTheme();
  // With six or more documents, rows show just the letter badge (name on hover) so the matrix fits.
  const dense = n >= 6;
  const grid = h('div', { class: `matrix${dense ? ' is-dense' : ''}`,
    style: { gridTemplateColumns: `${dense ? 'auto' : 'minmax(6rem, 1.3fr)'} repeat(${n - 1}, minmax(${dense ? '2.75rem' : '3rem'}, 1fr))` } });
  const lookup = new Map(report.pairwiseSimilarities.map((p) => [`${p.firstIndex}-${p.secondIndex}`, p]));
  const rowLabels = [], colLabels = [];

  grid.append(h('div', { class: 'matrix-corner' }));
  for (let j = 0; j < n - 1; j++) {
    const label = h('div', { class: 'matrix-label col', title: report.documents[j].name },
      h('span', { class: 'badge sm', 'data-doc': j }, docLetter(j)));
    colLabels.push(label);
    grid.append(label);
  }
  for (let i = 1; i < n; i++) {
    const label = h('div', { class: 'matrix-label', title: report.documents[i].name },
      h('span', { class: 'badge sm', 'data-doc': i }, docLetter(i)), h('span', { class: 'name' }, report.documents[i].name));
    rowLabels[i] = label;
    grid.append(label);
    for (let j = 0; j < n - 1; j++) {
      if (j >= i) { grid.append(h('div')); continue; }
      const pair = lookup.get(`${j}-${i}`);
      const value = pair ? pair[key] : null;
      if (value === null || value === undefined) {
        grid.append(h('div', { class: 'matrix-cell diag' }, '—'));
        continue;
      }
      const bg = rampColor(value, theme);
      const a = report.documents[j], b = report.documents[i];
      const cell = h('button', {
        type: 'button', class: 'matrix-cell',
        style: { background: bg, color: textOn(bg) },
        'aria-label': `${docLetter(j)} ${a.name} and ${docLetter(i)} ${b.name}: ${value.toFixed(1)} percent. Open in overlap viewer.`,
        onclick: () => onSelect(j, i),
      }, value.toFixed(0));
      const hot = (on) => { rowLabels[i].classList.toggle('is-hot', on); colLabels[j].classList.toggle('is-hot', on); };
      cell.addEventListener('pointerenter', () => hot(true));
      cell.addEventListener('pointerleave', () => { hot(false); hideTooltip(); });
      cell.addEventListener('pointermove', (e) => showTooltip([
        h('b', {}, `${docLetter(j)} and ${docLetter(i)}`),
        h('div', {}, `All words ${formatPercent(pair.similarity)}`),
        h('div', {}, `Content words ${formatPercent(pair.contentSimilarity)}`),
        h('div', {}, `Word sequences ${formatPercent(pair.phraseSimilarity)}`),
        h('div', {}, `${pair.sharedWordCount.toLocaleString()} shared words`),
      ], e.clientX, e.clientY));
      cell.addEventListener('focus', () => hot(true));
      cell.addEventListener('blur', () => hot(false));
      grid.append(cell);
    }
  }
  const legend = h('div', { class: 'matrix-legend' },
    h('span', {}, '0%'), h('span', { class: 'ramp', style: { background: rampGradient(theme) } }), h('span', {}, '100%'));
  return h('div', {}, grid, legend);
}

/* ---------- Horizontal bars (top words) ---------- */
export function barList(items, docIndex) {
  const max = items.reduce((m, item) => Math.max(m, item.frequency), 0) || 1;
  if (!items.length) return h('p', { class: 'chips-empty' }, 'No words left after hiding stop words.');
  return h('div', { class: 'bars', 'data-doc': docIndex },
    items.map((item, k) => h('div', { class: 'bar-row' },
      h('span', { class: 'w', title: item.word }, item.word),
      h('span', { class: 'track' }, h('span', { class: 'fill', style: { width: `${(item.frequency / max) * 100}%`, animationDelay: `${k * 25}ms` } })),
      h('b', {}, item.frequency.toLocaleString()))));
}

/* ---------- History trend ---------- */
/** Similarity of saved reports in the order they were created. One series, so no legend. */
export function drawTrend(container, reports, onSelect) {
  return responsive(container, (width) => {
    const k = textScale();
    const height = 220 * k;
    const m = { top: 14 * k, right: 72 * k, bottom: 30 * k, left: 36 * k };
    const w = width - m.left - m.right, plotH = height - m.top - m.bottom;
    const n = reports.length;
    const x = (i) => m.left + (n === 1 ? w / 2 : (i / (n - 1)) * w);
    const y = (v) => m.top + plotH - (Math.min(Math.max(v, 0), 100) / 100) * plotH;
    const svg = s('svg', { class: 'trend-svg', width, height, viewBox: `0 0 ${width} ${height}`, role: 'img',
      'aria-label': `Line chart of similarity for the last ${n} reports, oldest to newest. Use the list below for details.` });

    [0, 25, 50, 75, 100].forEach((v) => {
      svg.append(s('line', { class: 'grid', x1: m.left, x2: m.left + w, y1: y(v), y2: y(v) }));
      svg.append(s('text', { x: m.left - 8 * k, y: y(v) + 4 * k, 'text-anchor': 'end' }, String(v)));
    });
    BANDS.filter((b) => b.min > 0).forEach((b) => {
      svg.append(s('line', { class: 'ref', x1: m.left, x2: m.left + w, y1: y(b.min), y2: y(b.min) }));
      svg.append(s('text', { x: m.left + w + 8 * k, y: y(b.min) + 4 * k }, `${b.short} ${b.min}+`));
    });

    const points = reports.map((r, i) => [x(i), y(Number(r.overallSimilarity) || 0)]);
    if (n > 1) {
      const line = points.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
      svg.append(s('path', { class: 'area', d: `${line} L${points[n - 1][0]} ${y(0)} L${points[0][0]} ${y(0)} Z` }));
      svg.append(s('path', { class: 'line', d: line }));
    }
    const dots = points.map((p) => s('circle', { class: 'pt', cx: p[0], cy: p[1], r: (n > 40 ? 3 : 4.5) * k }));
    svg.append(...dots);

    const first = parseServerDate(reports[0].createdAt), last = parseServerDate(reports[n - 1].createdAt);
    svg.append(s('text', { x: m.left, y: height - 8 * k }, first ? first.toLocaleDateString() : ''));
    if (n > 1) svg.append(s('text', { x: m.left + w, y: height - 8 * k, 'text-anchor': 'end' }, last ? last.toLocaleDateString() : ''));

    const cross = s('line', { class: 'cross', x1: 0, x2: 0, y1: m.top, y2: m.top + plotH, visibility: 'hidden' });
    svg.append(cross);
    let hot = -1;
    const hit = s('rect', { class: 'hit', x: m.left - 10 * k, y: 0, width: w + 20 * k, height: m.top + plotH + 6 * k });
    const nearest = (clientX) => {
      const box = svg.getBoundingClientRect();
      const px = clientX - box.left;
      let best = 0;
      points.forEach((p, i) => { if (Math.abs(p[0] - px) < Math.abs(points[best][0] - px)) best = i; });
      return best;
    };
    hit.addEventListener('pointermove', (e) => {
      const i = nearest(e.clientX);
      if (hot >= 0) dots[hot].classList.remove('is-hot');
      hot = i;
      dots[i].classList.add('is-hot');
      cross.setAttribute('x1', points[i][0]); cross.setAttribute('x2', points[i][0]); cross.setAttribute('visibility', 'visible');
      const r = reports[i];
      showTooltip([
        h('b', {}, formatPercent(r.overallSimilarity)),
        h('div', {}, (r.documents || []).map((d) => d.name).join(' and ')),
        h('div', {}, `Report ${r.reportId}, ${formatDateTime(parseServerDate(r.createdAt))}`),
      ], e.clientX, e.clientY);
    });
    hit.addEventListener('pointerleave', () => {
      if (hot >= 0) dots[hot].classList.remove('is-hot');
      hot = -1;
      cross.setAttribute('visibility', 'hidden');
      hideTooltip();
    });
    hit.addEventListener('click', (e) => { hideTooltip(); onSelect(reports[nearest(e.clientX)]); });
    svg.append(hit);
    container.replaceChildren(svg);
  });
}

/* ---------- ROC curve (Evaluate page) ---------- */
/**
 * curves: [{ label, series (1-3), points: [{fpr, tpr, threshold}] }]; marker: { fpr, tpr, series } or null.
 * A square plot, chance diagonal for reference, one line per measure; the legend lives outside the SVG.
 */
export function drawRoc(container, curves, marker) {
  return responsive(container, (width) => {
    const k = textScale();
    const m = { top: 10 * k, right: 12 * k, bottom: 44 * k, left: 52 * k };
    const plot = Math.max(120, Math.min(width - m.left - m.right, 420 * k));
    const height = plot + m.top + m.bottom;
    const x = (v) => m.left + v * plot;
    const y = (v) => m.top + plot - v * plot;
    const svg = s('svg', { class: 'roc-svg', width, height, viewBox: `0 0 ${width} ${height}`, role: 'img',
      'aria-label': `ROC curves. ${curves.map((c) => `${c.label}: area ${c.area === null ? 'not available' : c.area.toFixed(2)}`).join('. ')}.` });
    [0, 0.25, 0.5, 0.75, 1].forEach((v) => {
      svg.append(s('line', { class: 'grid', x1: x(0), x2: x(1), y1: y(v), y2: y(v) }));
      svg.append(s('line', { class: 'grid', x1: x(v), x2: x(v), y1: y(0), y2: y(1) }));
      svg.append(s('text', { x: m.left - 8 * k, y: y(v) + 4 * k, 'text-anchor': 'end' }, `${v * 100}%`));
      svg.append(s('text', { x: x(v), y: y(0) + 18 * k, 'text-anchor': v === 0 ? 'start' : v === 1 ? 'end' : 'middle' }, `${v * 100}%`));
    });
    svg.append(s('line', { class: 'chance', x1: x(0), y1: y(0), x2: x(1), y2: y(1) }));
    svg.append(s('text', { class: 'chance-label', x: x(0.62), y: y(0.55), transform: `rotate(-45 ${x(0.62)} ${y(0.55)})`, 'text-anchor': 'middle' }, 'chance'));
    svg.append(s('text', { x: x(0.5), y: height - 6 * k, 'text-anchor': 'middle', class: 'axis-title' }, 'Independent pairs wrongly flagged'));
    svg.append(s('text', { x: 14 * k, y: y(0.5), 'text-anchor': 'middle', class: 'axis-title', transform: `rotate(-90 ${14 * k} ${y(0.5)})` }, 'Copied pairs caught'));

    const all = [];
    for (const curve of curves) {
      if (!curve.points.length) continue;
      const d = curve.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.fpr).toFixed(1)} ${y(p.tpr).toFixed(1)}`).join(' ');
      svg.append(s('path', { class: `roc-line s${curve.series}`, d }));
      curve.points.forEach((p) => all.push({ ...p, curve }));
    }
    if (marker) svg.append(s('circle', { class: `roc-marker s${marker.series}`, cx: x(marker.fpr), cy: y(marker.tpr), r: 6 * k }));

    const hit = s('rect', { class: 'hit', x: m.left, y: m.top, width: plot, height: plot });
    hit.addEventListener('pointermove', (e) => {
      const box = svg.getBoundingClientRect();
      const px = e.clientX - box.left, py = e.clientY - box.top;
      let best = null, dist = Infinity;
      for (const p of all) {
        if (!Number.isFinite(p.threshold)) continue;
        const dd = (x(p.fpr) - px) ** 2 + (y(p.tpr) - py) ** 2;
        if (dd < dist) { dist = dd; best = p; }
      }
      if (!best || dist > (40 * k) ** 2) { hideTooltip(); return; }
      showTooltip([
        h('b', {}, `${best.curve.label}, threshold ${best.threshold.toFixed(1)}%`),
        h('div', {}, `Catches ${Math.round(best.tpr * 100)}% of copied pairs`),
        h('div', {}, `Wrongly flags ${Math.round(best.fpr * 100)}% of independent pairs`),
      ], e.clientX, e.clientY);
    });
    hit.addEventListener('pointerleave', hideTooltip);
    svg.append(hit);
    container.replaceChildren(svg);
  });
}
