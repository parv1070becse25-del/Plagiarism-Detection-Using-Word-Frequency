/**
 * Evaluate view: scores labelled pairs on the server with all three measures, then computes
 * accuracy, precision, recall, F1, the confusion matrix and ROC curves in the browser so the
 * threshold can be moved live.
 */
import { $, h, debounce, plural, formatPercent, downloadFile } from '../lib/dom.js';
import { MEASURES, confusion, metricsFrom, rocCurve, auc, bestThreshold, pairsFromCsv, CSV_TEMPLATE } from '../lib/analysis.js';
import { evaluatePairs } from '../lib/api.js';
import { toast } from '../ui/feedback.js';
import { setupSegmented } from '../ui/controls.js';
import { drawRoc } from '../ui/charts.js';
import { SAMPLE_PAIRS } from '../evaluation-samples.js';

let pairs = null;      // [{ first, second, label, kind? }]
let source = '';       // what was loaded, for the status line
let rows = null;       // pairs merged with their scores
let measure = 'similarity';
let threshold = 50;
let roc = null;
let summaries = [];
let measureControl;

const pct = (value) => (value === null || value === undefined ? '—' : `${(value * 100).toFixed(1)}%`);
const measureLabel = (key) => MEASURES.find((m) => m.key === key).label;
/** Thresholds keep their exact value (e.g. 40.57) so "best" flags exactly the pairs it was computed on. */
const formatThreshold = (t) => `${Number.isInteger(t) ? t : t.toFixed(2)}%`;

function showError(message) {
  $('#evalError').textContent = message;
  $('#evalError').hidden = !message;
}

function setPairs(list, description) {
  pairs = list;
  source = description;
  rows = null;
  $('#evalResults').hidden = true;
  const copied = list.filter((p) => p.label === 1).length;
  $('#evalStatus').replaceChildren(
    h('strong', {}, `${plural(list.length, 'pair')} loaded`),
    `: ${copied} copied, ${list.length - copied} not copied. ${description}`);
  $('#evalRun').disabled = false;
  showError('');
  if (!copied || copied === list.length) showError('Accuracy needs both kinds of pair: some labelled 1 (copied) and some labelled 0 (not copied).');
}

async function run() {
  if (!pairs) return;
  const button = $('#evalRun');
  button.disabled = true;
  button.classList.add('is-loading');
  button.querySelector('.btn-label').textContent = 'Scoring pairs…';
  showError('');
  try {
    const scores = await evaluatePairs(pairs.map(({ first, second, label }) => ({ first, second, label })));
    rows = scores.map((score) => ({ ...score, ...pairs[score.index], label: score.label }));
    summaries = MEASURES.map((m) => ({ ...m, area: auc(rocCurve(rows, m.key)), best: bestThreshold(rows, m.key) }));
    const leader = summaries.reduce((a, b) => ((b.area || 0) > (a.area || 0) ? b : a));
    measure = leader.key;
    measureControl.set(measure, false);
    threshold = leader.best ? leader.best.threshold : 50;
    $('#evalThreshold').value = threshold;
    renderAll();
    $('#evalResults').hidden = false;
    $('#evalResults').scrollIntoView({ behavior: 'smooth', block: 'start' });
    toast(`Scored ${plural(rows.length, 'pair')}`);
  } catch (error) {
    showError(error.message);
  } finally {
    button.disabled = false;
    button.classList.remove('is-loading');
    button.querySelector('.btn-label').textContent = 'Run evaluation';
  }
}

function renderComparison() {
  $('#evalCompareRows').replaceChildren(...summaries.map((m) => h('tr', { class: m.key === measure ? 'is-selected' : '' },
    h('th', { scope: 'row' }, h('span', { class: `swatch s${MEASURES.indexOf(MEASURES.find((x) => x.key === m.key)) + 1}` }), m.label),
    h('td', { class: 'num' }, m.area === null ? '—' : m.area.toFixed(3)),
    h('td', { class: 'num' }, m.best ? `${m.best.threshold.toFixed(1)}%` : '—'),
    h('td', { class: 'num' }, m.best ? pct(m.best.f1) : '—'),
    h('td', { class: 'num' }, m.best ? pct(m.best.accuracy) : '—'))));
  const ranked = summaries.filter((m) => m.area !== null).sort((a, b) => b.area - a.area);
  $('#evalBestNote').textContent = ranked.length
    ? `${ranked[0].label} separates these pairs best (area ${ranked[0].area.toFixed(3)}; 1.000 is perfect, 0.500 is chance). ${source.includes('sample') ? 'With only 20 sample pairs, small differences between measures are not meaningful.' : `Based on ${plural(rows.length, 'pair')}.`}`
    : '';
}

function renderThreshold() {
  $('#evalThresholdOut').textContent = formatThreshold(threshold);
  const m = metricsFrom(confusion(rows, measure, threshold));
  const tile = (value, label, sub) => h('div', { class: 'stat' }, h('span', { class: 'stat-value' }, value), h('span', { class: 'stat-label' }, label), h('span', { class: 'stat-sub' }, sub));
  $('#evalMetrics').replaceChildren(
    tile(pct(m.accuracy), 'Accuracy', `${m.tp + m.tn} of ${rows.length} right`),
    tile(pct(m.precision), 'Precision', `${m.tp} of ${m.tp + m.fp} flagged were copied`),
    tile(pct(m.recall), 'Recall', `${m.tp} of ${m.tp + m.fn} copied were caught`),
    tile(pct(m.f1), 'F1 score', 'Balance of the two'));
  $('#cmTp').textContent = m.tp; $('#cmFp').textContent = m.fp; $('#cmFn').textContent = m.fn; $('#cmTn').textContent = m.tn;
  return m;
}

function renderRoc(m) {
  const curves = MEASURES.map((x, i) => ({ label: x.label, series: i + 1, points: rocCurve(rows, x.key), area: summaries[i].area }));
  const series = MEASURES.findIndex((x) => x.key === measure) + 1;
  const marker = m.falsePositiveRate === null || m.recall === null ? null : { fpr: m.falsePositiveRate, tpr: m.recall, series };
  if (roc) roc.disconnect();
  roc = drawRoc($('#rocChart'), curves, marker);
  $('#rocLegend').replaceChildren(...curves.map((c) => h('li', { class: c.series === series ? 'is-selected' : '' },
    h('span', { class: `swatch s${c.series}` }), `${c.label}`, h('b', {}, c.area === null ? '—' : `area ${c.area.toFixed(3)}`))),
    h('li', { class: 'marker-note' }, h('span', { class: `dot s${series}` }), `Your threshold (${formatThreshold(threshold)})`));
}

function renderPairs() {
  const onlyMistakes = $('#evalOnlyMistakes').checked;
  const short = (text) => (text.length > 70 ? `${text.slice(0, 68)}…` : text);
  const list = rows.filter((r) => !onlyMistakes || (r[measure] >= threshold) !== (r.label === 1));
  if (!list.length) {
    $('#evalPairRows').replaceChildren(h('tr', {}, h('td', { class: 'empty-cell', colspan: 7 }, 'No mistakes at this threshold.')));
    return;
  }
  $('#evalPairRows').replaceChildren(...list.map((r) => {
    const flagged = r[measure] >= threshold;
    const right = flagged === (r.label === 1);
    const outcome = r.label === 1 ? (flagged ? 'Caught' : 'Missed') : (flagged ? 'False alarm' : 'Correctly clear');
    return h('tr', { class: right ? '' : 'is-wrong' },
      h('td', { class: 'num' }, r.index + 1),
      h('td', { class: 'pair-cell' }, r.kind ? h('strong', {}, r.kind) : null, h('span', { title: r.first }, short(r.first)), h('span', { title: r.second }, short(r.second))),
      h('td', {}, r.label === 1 ? 'Copied' : 'Not copied'),
      ...MEASURES.map((x) => h('td', { class: `num${x.key === measure ? ' is-selected' : ''}` }, formatPercent(r[x.key]))),
      h('td', {}, h('span', { class: `outcome ${right ? 'ok' : 'bad'}` }, outcome)));
  }));
}

function renderAll() {
  renderComparison();
  const m = renderThreshold();
  renderRoc(m);
  renderPairs();
}

export function initEvaluate() {
  measureControl = setupSegmented($('#evalMeasure'), 'measure', (value) => { measure = value; if (rows) renderAll(); });
  $('#evalSample').addEventListener('click', () => setPairs(SAMPLE_PAIRS, 'These sample pairs were written for this demo; use your own labelled pairs for real results.'));
  $('#evalUpload').addEventListener('click', () => $('#evalFile').click());
  $('#evalFile').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
      setPairs(pairsFromCsv(await file.text()), `From ${file.name}.`);
    } catch (error) {
      showError(`${file.name}: ${error.message}`);
    }
  });
  $('#evalTemplate').addEventListener('click', () => {
    downloadFile('textlens-pairs-template.csv', `﻿${CSV_TEMPLATE}`, 'text/csv;charset=utf-8');
    toast('Downloaded the CSV template');
  });
  $('#evalRun').addEventListener('click', run);
  const slide = debounce(() => { const m = renderThreshold(); renderRoc(m); renderPairs(); renderComparison(); }, 40);
  $('#evalThreshold').addEventListener('input', (event) => { threshold = Math.round(Number(event.target.value) * 10) / 10; $('#evalThresholdOut').textContent = formatThreshold(threshold); if (rows) slide(); });
  $('#evalUseBest').addEventListener('click', () => {
    const best = summaries.find((x) => x.key === measure).best;
    if (!best) return;
    threshold = best.threshold;
    $('#evalThreshold').value = threshold;
    renderAll();
    toast(`Threshold set to ${formatThreshold(threshold)}, the best F1 for ${measureLabel(measure).toLowerCase()}`, { type: 'info' });
  });
  $('#evalOnlyMistakes').addEventListener('change', () => rows && renderPairs());
}
