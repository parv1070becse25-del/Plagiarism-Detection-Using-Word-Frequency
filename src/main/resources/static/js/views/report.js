/**
 * Report view: summary, insights, pair matrix, overlap viewer, word-frequency explorer,
 * per-document statistics, export and delete.
 */
import { $, $$, h, icon, debounce, plural, formatPercent, formatDateTime, parseServerDate, timeAgo, downloadFile, copyText, prefersReducedMotion } from '../lib/dom.js';
import { normalizeReport, bandFor, docLetter, closestPair, pairRows, sortRows, filterRows, topWords, buildInsights, termMatrixCsv, summaryText } from '../lib/analysis.js';
import { findSharedPassages, segment } from '../lib/text.js';
import { deleteReport } from '../lib/api.js';
import { getSources, forgetSources, forgetRecent } from '../lib/store.js';
import { state, on, removeReport } from '../state.js';
import { toast, confirmDialog } from '../ui/feedback.js';
import { setupTabs, setupSegmented, setupMenu } from '../ui/controls.js';
import { drawScoreScale, similarityMatrix, barList } from '../ui/charts.js';

const PAGE = 50;
let raw = null;          // report exactly as the API returned it (for JSON export)
let report = null;       // normalized report
let sources = null;      // original texts, if this browser still has them
let tabs, matrixMode, freqScope;
let scale = null;
let overlapDirty = true;
let scoreAnimation = 0;

const freq = { left: 0, right: 1, sort: 'difference', dir: 'desc', limit: PAGE, query: '' };
const overlap = { left: 0, right: 1, minWords: 4 };

/* ---------- States ---------- */
function show(part) {
  $('#reportLoading').hidden = part !== 'loading';
  $('#reportError').hidden = part !== 'error';
  $('#reportBody').hidden = part !== 'body';
  $('#reportActions').hidden = part !== 'body';
}

export function showReportLoading(id) {
  $('#reportTitle').textContent = `Report ${id}`;
  $('#reportMeta').textContent = 'Loading…';
  show('loading');
}

export function showReportError(id, error) {
  const notFound = error && error.status === 404;
  $('#reportTitle').textContent = `Report ${id}`;
  $('#reportMeta').textContent = '';
  $('#reportErrorTitle').textContent = notFound ? 'This report doesn’t exist' : 'The report didn’t load';
  $('#reportErrorText').textContent = notFound
    ? `No saved report has the ID ${id}. It may have been deleted.`
    : `${error ? error.message : 'Something went wrong.'}`;
  show('error');
}

/* ---------- Render ---------- */
export function renderReport(apiReport) {
  raw = apiReport;
  report = normalizeReport(apiReport, state.stopWords);
  state.current = report;
  const stored = getSources(report.reportId);
  sources = stored && stored.length === report.documents.length ? stored : null;

  const n = report.documents.length;
  const best = closestPair(report);
  overlap.left = best ? best.firstIndex : 0;
  overlap.right = best ? best.secondIndex : 1;
  Object.assign(freq, { left: 0, right: 1, limit: PAGE, query: '', sort: 'difference', dir: 'desc' });
  $('#freqSearch').value = '';
  freqScope.set('all', false);
  overlapDirty = true;

  const created = parseServerDate(report.createdAt);
  $('#reportTitle').textContent = `Report ${report.reportId}`;
  $('#reportMeta').textContent = `${created ? `Created ${formatDateTime(created)} (${timeAgo(created)})` : report.createdAt}. ${plural(n, 'document')} compared.`;
  document.title = `Report ${report.reportId} — TextLens`;

  renderSummary();
  renderStats();
  renderInsights();
  const has = (key) => report.pairwiseSimilarities.some((p) => p[key] !== null && p[key] !== undefined);
  $('#matrixMode').hidden = n < 3;
  $('#matrixMode [data-mode="content"]').disabled = !has('contentSimilarity');
  $('#matrixMode [data-mode="phrase"]').disabled = !has('phraseSimilarity');
  if ($('#matrixMode [aria-checked="true"]').disabled) matrixMode.set('raw', false);
  renderPairs();
  renderCommon();
  renderPhrases();
  fillPairSelects();
  renderFrequency();
  renderDocStats();
  show('body');
  tabs.select('overview');
}

function animateScore(value) {
  const el = $('#scoreValue');
  cancelAnimationFrame(scoreAnimation);
  if (prefersReducedMotion()) { el.textContent = value.toFixed(2); return; }
  const start = performance.now(), duration = 700;
  const step = (now) => {
    const t = Math.min(1, (now - start) / duration);
    el.textContent = (value * (1 - Math.pow(1 - t, 3))).toFixed(2);
    if (t < 1) scoreAnimation = requestAnimationFrame(step);
  };
  scoreAnimation = requestAnimationFrame(step);
}

function renderSummary() {
  const band = bandFor(report.overallSimilarity);
  animateScore(report.overallSimilarity);
  const pill = $('#bandPill');
  pill.className = `band-pill ${band.id}`;
  pill.replaceChildren(icon(band.icon, 'icon-sm'), band.label);
  if (scale) scale.disconnect();
  scale = drawScoreScale($('#scoreScale'), report.overallSimilarity, report.contentSimilarity);
}

function renderStats() {
  const docs = report.documents;
  const totalWords = docs.reduce((sum, d) => sum + (d.totalWords || 0), 0);
  const tile = (value, label, sub) => h('div', { class: 'stat' },
    h('span', { class: 'stat-value' }, value), h('span', { class: 'stat-label' }, label), sub ? h('span', { class: 'stat-sub' }, sub) : null);
  const best = closestPair(report);
  $('#statRow').replaceChildren(
    tile(docs.length, docs.length === 1 ? 'Document' : 'Documents', `${totalWords.toLocaleString()} words analyzed`),
    tile(best ? formatPercent(best.similarity) : '—', docs.length > 2 ? 'Closest pair' : 'Pair similarity',
      best ? `${docLetter(best.firstIndex)} and ${docLetter(best.secondIndex)}, ${bandFor(best.similarity).short.toLowerCase()} overlap` : ''),
    tile(report.commonWords.length.toLocaleString(), 'Words in every document'),
    tile(formatPercent(report.contentSimilarity), 'Content-word similarity', report.contentSimilarity === null ? 'Not stored for this older report' : 'Stop words removed'),
  );
}

function renderInsights() {
  const list = buildInsights(report, { hasSources: Boolean(sources), stopWords: state.stopWords });
  if (!list.length) {
    $('#insightList').replaceChildren(h('li', { class: 'insight' }, icon('info'), h('span', { class: 'insight-title' }, 'Nothing unusual stands out'),
      h('span', { class: 'insight-detail' }, 'Scores, lengths and shared phrases all fall in ordinary ranges.')));
    return;
  }
  $('#insightList').replaceChildren(...list.map((item) => h('li', { class: `insight tone-${item.tone}` },
    icon(item.icon),
    h('span', { class: 'insight-title' }, item.title),
    h('span', { class: 'insight-detail' }, item.detail),
    item.action ? h('button', { type: 'button', class: 'btn btn-secondary insight-action',
      onclick: () => openPair(...(item.action.pair || [overlap.left, overlap.right]), item.action.type) }, item.action.label) : null,
  )));
}

function renderPairs() {
  const view = $('#pairsView');
  const n = report.documents.length;
  if (n === 2) {
    const p = report.pairwiseSimilarities[0];
    const meter = (value, cls) => h('span', { class: `meter ${cls}` }, h('span', { style: { width: `${value || 0}%` } }));
    view.replaceChildren(h('div', { class: 'pair-card' },
      h('div', { class: 'pair-names' }, docChip(0), h('span', { class: 'vs' }, 'with'), docChip(1)),
      h('div', { class: 'meter-row' }, h('span', {}, 'All words'), meter(p.similarity, 'raw'), h('b', {}, formatPercent(p.similarity))),
      h('div', { class: 'meter-row' }, h('span', {}, 'Content words'), meter(p.contentSimilarity, 'content'), h('b', {}, formatPercent(p.contentSimilarity))),
      h('div', { class: 'meter-row' }, h('span', {}, 'Word sequences'), meter(p.phraseSimilarity, 'phrase'), h('b', {}, formatPercent(p.phraseSimilarity))),
      h('p', { class: 'muted small' }, 'Word sequences compares runs of three words, so it drops when the same words appear in a different order.'),
      h('p', { class: 'muted small' }, `${plural(p.sharedWordCount, 'distinct word')} appear in both documents.`),
      h('div', {}, h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => openPair(0, 1, 'overlap') }, icon('compare'), 'Open overlap viewer')),
    ));
  } else {
    view.replaceChildren(h('div', { class: 'matrix-wrap' }, similarityMatrix(report, matrixMode.value(), (i, j) => openPair(i, j, 'overlap'))));
    view.append(h('p', { class: 'matrix-note' }, 'Each pair appears once. Select a cell to see its shared passages.'));
  }
  if (report.legacy) view.append(h('p', { class: 'matrix-note' }, 'This report was saved before pair scores were stored, so they were recalculated from its word counts.'));
}

function docChip(index) {
  return h('span', { class: 'pair-names' }, h('span', { class: 'badge', 'data-doc': index }, docLetter(index)), report.documents[index].name);
}

function chipList(container, items, { limit, render }) {
  let expanded = false;
  const draw = () => {
    const shown = expanded ? items : items.slice(0, limit);
    const nodes = shown.map(render);
    if (items.length > limit) {
      nodes.push(h('button', { type: 'button', class: 'chip more', onclick: () => { expanded = !expanded; draw(); } },
        expanded ? 'Show fewer' : `Show all ${items.length.toLocaleString()}`));
    }
    container.replaceChildren(...nodes);
  };
  draw();
}

function renderCommon() {
  const container = $('#commonWords');
  const hide = $('#commonStopToggle').checked;
  const words = hide ? report.commonWords.filter((w) => !state.stopWords.has(w)) : report.commonWords;
  const hidden = report.commonWords.length - words.length;
  $('#commonCount').textContent = words.length.toLocaleString();
  if (!report.commonWords.length) {
    container.replaceChildren(h('p', { class: 'chips-empty' }, 'No word appears in every document.'));
    return;
  }
  if (!words.length) {
    container.replaceChildren(h('p', { class: 'chips-empty' }, `All ${hidden} shared words are stop words. Turn off “Hide stop words” to see them.`));
    return;
  }
  chipList(container, words, {
    limit: 60,
    render: (word) => h('button', { type: 'button', class: `chip${state.stopWords.has(word) ? ' is-stop' : ''}`, title: `Show “${word}” in the word-frequency table`, onclick: () => showWord(word) }, word),
  });
  if (hidden) container.append(h('p', { class: 'chips-empty', style: { width: '100%', marginTop: '6px' } }, `${plural(hidden, 'stop word')} hidden.`));
}

function renderPhrases() {
  const phrases = report.sharedPhrases;
  $('#phraseCount').textContent = phrases.length.toLocaleString();
  if (!phrases.length) {
    $('#sharedPhrases').replaceChildren(h('p', { class: 'chips-empty' }, 'No two-word phrase appears in every document.'));
    return;
  }
  chipList($('#sharedPhrases'), phrases, {
    limit: 40,
    render: (p) => h('span', { class: `chip phrase${p.split(' ').every((w) => state.stopWords.has(w)) ? ' is-stop' : ''}` }, p),
  });
}

/* ---------- Pair selection ---------- */
function fillPairSelects() {
  const options = (selected) => report.documents.map((d, i) => h('option', { value: i, selected: i === selected }, `${docLetter(i)}. ${d.name}`));
  $('#overlapLeft').replaceChildren(...options(overlap.left));
  $('#overlapRight').replaceChildren(...options(overlap.right));
  $('#freqLeft').replaceChildren(...options(freq.left));
  $('#freqRight').replaceChildren(...options(freq.right));
  const many = report.documents.length > 2;
  $('#overlapPairPick').hidden = !many;
  $$('#panel-frequency .pair-pick').forEach((el) => { el.hidden = !many; });
}

function syncSelects() {
  $('#overlapLeft').value = overlap.left; $('#overlapRight').value = overlap.right;
  $('#freqLeft').value = freq.left; $('#freqRight').value = freq.right;
}

/** Keeps the two selected documents different: picking the same one swaps them. */
function pick(target, side, value) {
  const other = side === 'left' ? 'right' : 'left';
  if (value === target[other]) target[other] = target[side];
  target[side] = value;
  syncSelects();
}

export function openPair(i, j, tab) {
  overlap.left = i; overlap.right = j;
  freq.left = i; freq.right = j; freq.limit = PAGE;
  overlapDirty = true;
  syncSelects();
  renderFrequency();
  tabs.select(tab);
  $('#reportTabs').scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
}

function showWord(word) {
  freq.query = word;
  $('#freqSearch').value = word;
  freq.limit = PAGE;
  freqScope.set('all', false);
  renderFrequency();
  tabs.select('frequency');
}

/* ---------- Overlap viewer ---------- */
function renderOverlap(sweep = false) {
  overlapDirty = false;
  const viewer = $('#overlapViewer');
  const controls = $('#panel-overlap .viewer-controls');
  if (!sources) {
    controls.hidden = true;
    $('#overlapStats').hidden = true;
    $('#passageListWrap').hidden = true;
    viewer.replaceChildren(h('div', { class: 'empty-inline', style: { gridColumn: '1 / -1' } },
      h('p', {}, h('strong', {}, 'The original text of this report isn’t stored in this browser.')),
      h('p', {}, 'Reports save word counts, not text. This browser keeps the text of your 10 most recent comparisons. Paste the documents again and analyze them to see shared passages.'),
      h('a', { class: 'btn btn-secondary', href: '#/compare' }, 'Go to documents')));
    return;
  }
  controls.hidden = false;
  $('#overlapStats').hidden = false;
  const left = sources[overlap.left], right = sources[overlap.right];
  const result = findSharedPassages(left.content, right.content, overlap.minWords);
  const stat = (value, label) => h('div', { class: 'viewer-stat' }, h('b', {}, value), h('span', {}, label));
  $('#overlapStats').replaceChildren(
    stat(result.left.runs.length.toLocaleString(), `Shared passages in ${docLetter(overlap.left)}`),
    stat(formatPercent(result.left.coverage), `of ${docLetter(overlap.left)} is shared`),
    stat(formatPercent(result.right.coverage), `of ${docLetter(overlap.right)} is shared`),
    stat(plural(result.longest, 'word'), 'Longest word-for-word match'),
  );
  viewer.replaceChildren(pane(left, overlap.left, result.left, sweep), pane(right, overlap.right, result.right, sweep));

  const longest = result.matches.slice(0, 8);
  $('#passageListWrap').hidden = !longest.length;
  $('#passageList').replaceChildren(...longest.map((match) => h('li', {},
    h('button', { type: 'button', onclick: () => focusRun(match.leftRun, match.rightRun, true) },
      h('span', { class: 'passage-text' }, match.text), h('span', { class: 'passage-len' }, plural(match.words, 'word'))))));
  if (!result.left.runs.length) {
    viewer.append(h('p', { class: 'empty-inline', style: { gridColumn: '1 / -1' } },
      `No run of ${overlap.minWords} or more words appears in both texts. Lower the shortest match to look for shorter phrases.`));
  }
}

function pane(doc, index, side, sweep) {
  const text = h('div', { class: `pane-text${sweep ? ' is-sweeping' : ''}`, tabindex: '0', 'aria-label': `${doc.name} with shared passages highlighted` },
    segment(doc.content, side.runs).map((part) => (part.run
      ? h('mark', { class: 'hl', dataset: { id: part.run.id, link: part.run.link || '' }, title: `${part.run.words} shared words. Click to find in the other text.` }, part.text)
      : part.text)));
  if (sweep) setTimeout(() => text.classList.remove('is-sweeping'), 900);
  return h('section', { class: 'pane', 'aria-label': `${docLetter(index)}. ${doc.name}` },
    h('header', { class: 'pane-head' }, h('span', { class: 'badge', 'data-doc': index }, docLetter(index)), h('strong', {}, doc.name),
      h('span', {}, `${formatPercent(side.coverage)} shared`)),
    text);
}

function scrollWithin(mark) {
  const box = mark.closest('.pane-text');
  const top = mark.offsetTop - box.clientHeight / 2 + mark.offsetHeight / 2;
  box.scrollTo({ top: Math.max(0, top), behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}

/** Highlights a run and its counterpart in the other text (its first match, unless one is given). */
function focusRun(id, partnerId = null, fromList = false) {
  const viewer = $('#overlapViewer');
  $$('.hl.is-active', viewer).forEach((m) => m.classList.remove('is-active'));
  const mark = viewer.querySelector(`mark[data-id="${id}"]`);
  if (!mark) return;
  const linked = partnerId || mark.dataset.link;
  const partner = linked ? viewer.querySelector(`mark[data-id="${linked}"]`) : null;
  [mark, partner].filter(Boolean).forEach((m) => { m.classList.add('is-active'); scrollWithin(m); });
  if (fromList) viewer.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
}

/* ---------- Word frequency ---------- */
function renderFrequency() {
  if (!report) return;
  const left = report.documents[freq.left], right = report.documents[freq.right];
  const short = (name) => (name.length > 18 ? `${name.slice(0, 17)}…` : name);
  $('#freqColLeft').textContent = `${docLetter(freq.left)}. ${short(left.name)}`;
  $('#freqColLeft').title = left.name;
  $('#freqColRight').textContent = `${docLetter(freq.right)}. ${short(right.name)}`;
  $('#freqColRight').title = right.name;

  const hideStop = $('#freqStopToggle').checked;
  const rows = sortRows(filterRows(pairRows(left, right), { query: freq.query, scope: freqScope.value(), stopWords: hideStop ? state.stopWords : null }), freq.sort, freq.dir);
  const max = rows.reduce((m, r) => Math.max(m, r.left, r.right), 0) || 1;
  const shown = rows.slice(0, freq.limit);
  const body = $('#freqRows');
  if (!shown.length) {
    body.replaceChildren(h('tr', {}, h('td', { class: 'empty-cell', colspan: 5 }, freq.query ? `No word contains “${freq.query}”.` : 'No words match these filters.')));
  } else {
    const fragment = document.createDocumentFragment();
    for (const row of shown) {
      fragment.append(h('tr', {},
        h('td', { class: `word${state.stopWords.has(row.word) ? ' is-stop' : ''}` }, row.word),
        h('td', { class: 'num' }, row.left),
        h('td', { class: 'bars', 'aria-hidden': 'true' }, h('div', { class: 'bb' },
          h('span', { class: 'l', 'data-doc': freq.left, style: { width: `${(row.left / max) * 100}%` } }),
          h('span', { class: 'r', 'data-doc': freq.right, style: { width: `${(row.right / max) * 100}%` } }))),
        h('td', { class: 'num' }, row.right),
        h('td', { class: 'num' }, row.difference)));
    }
    body.replaceChildren(fragment);
  }
  $('#freqShowing').textContent = rows.length ? `Showing ${shown.length.toLocaleString()} of ${plural(rows.length, 'word')}` : '';
  const more = $('#freqMore');
  more.hidden = shown.length >= rows.length;
  more.textContent = `Show ${Math.min(PAGE, rows.length - shown.length)} more`;
  $$('#panel-frequency thead th[aria-sort]').forEach((th) => {
    const key = th.querySelector('button').dataset.sort;
    th.setAttribute('aria-sort', key === freq.sort ? (freq.dir === 'asc' ? 'ascending' : 'descending') : 'none');
  });
}

/* ---------- Documents tab ---------- */
function renderDocStats() {
  const hide = $('#docsStopToggle').checked;
  $('#docStats').replaceChildren(...report.documents.map((doc, i) => h('article', { class: 'doc-stat-card' },
    h('header', {}, h('span', { class: 'badge', 'data-doc': i }, docLetter(i)), h('strong', { title: doc.name }, doc.name)),
    h('div', { class: 'doc-numbers' },
      h('div', {}, h('b', {}, (doc.totalWords || 0).toLocaleString()), h('span', {}, 'words')),
      h('div', {}, h('b', {}, (doc.uniqueWords || 0).toLocaleString()), h('span', {}, 'unique')),
      h('div', { title: 'Unique words divided by total words' }, h('b', {}, formatPercent(doc.totalWords ? (doc.uniqueWords / doc.totalWords) * 100 : 0, 0)), h('span', {}, 'variety'))),
    barList(topWords(doc, 10, hide ? state.stopWords : null), i))));
}

/* ---------- Actions ---------- */
async function removeThisReport() {
  const id = report.reportId;
  const ok = await confirmDialog({ title: `Delete report ${id}?`, text: 'The report is removed from data/reports.json on the server. This can’t be undone.', confirmLabel: 'Delete report', danger: true });
  if (!ok) return;
  try {
    await deleteReport(id);
  } catch (error) {
    if (error.status !== 404) { toast(error.message, { type: 'error' }); return; }
  }
  forgetSources(id);
  forgetRecent(id);
  removeReport(id);
  toast(`Deleted report ${id}`);
  location.hash = '#/reports';
}

const actions = {
  'copy-summary': async () => {
    try { await copyText(summaryText(report)); toast('Summary copied to the clipboard'); }
    catch (error) { toast(error.message, { type: 'error' }); }
  },
  'export-json': () => {
    downloadFile(`textlens-report-${report.reportId}.json`, JSON.stringify(raw, null, 2), 'application/json');
    toast('Downloaded the report data');
  },
  'export-csv': () => {
    downloadFile(`textlens-word-counts-${report.reportId}.csv`, `﻿${termMatrixCsv(report)}`, 'text/csv;charset=utf-8');
    toast('Downloaded word counts for every document');
  },
  print: () => {
    if (overlapDirty) renderOverlap();
    window.print();
  },
  'delete-report': removeThisReport,
};

export function selectTab(index) {
  if (!report || $('#reportBody').hidden) return;
  tabs.select(['overview', 'overlap', 'frequency', 'documents'][index]);
}

/* ---------- Setup ---------- */
export function initReportView() {
  tabs = setupTabs($('#reportTabs'), (name) => { if (name === 'overlap' && report && overlapDirty) renderOverlap(true); });
  matrixMode = setupSegmented($('#matrixMode'), 'mode', () => report && renderPairs());
  freqScope = setupSegmented($('#freqScope'), 'scope', () => { freq.limit = PAGE; renderFrequency(); });
  setupMenu($('#exportBtn'), $('#exportMenu'));

  $('#view-report').addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (button && actions[button.dataset.action] && report) actions[button.dataset.action]();
  });

  $('#commonStopToggle').addEventListener('change', renderCommon);
  $('#docsStopToggle').addEventListener('change', renderDocStats);
  $('#freqStopToggle').addEventListener('change', () => { freq.limit = PAGE; renderFrequency(); });
  const search = debounce(() => { freq.query = $('#freqSearch').value; freq.limit = PAGE; renderFrequency(); }, 150);
  $('#freqSearch').addEventListener('input', search);
  $('#freqMore').addEventListener('click', () => { freq.limit += PAGE; renderFrequency(); });
  $('#panel-frequency thead').addEventListener('click', (event) => {
    const button = event.target.closest('[data-sort]');
    if (!button) return;
    const key = button.dataset.sort;
    if (freq.sort === key) freq.dir = freq.dir === 'asc' ? 'desc' : 'asc';
    else { freq.sort = key; freq.dir = key === 'word' ? 'asc' : 'desc'; }
    renderFrequency();
  });
  $('#freqLeft').addEventListener('change', (e) => { pick(freq, 'left', Number(e.target.value)); freq.limit = PAGE; renderFrequency(); });
  $('#freqRight').addEventListener('change', (e) => { pick(freq, 'right', Number(e.target.value)); freq.limit = PAGE; renderFrequency(); });
  $('#overlapLeft').addEventListener('change', (e) => { pick(overlap, 'left', Number(e.target.value)); renderOverlap(true); });
  $('#overlapRight').addEventListener('change', (e) => { pick(overlap, 'right', Number(e.target.value)); renderOverlap(true); });

  const minMatch = $('#minMatch');
  const rerender = debounce(() => renderOverlap(), 120);
  minMatch.addEventListener('input', () => {
    overlap.minWords = Number(minMatch.value);
    $('#minMatchOut').textContent = plural(overlap.minWords, 'word');
    rerender();
  });
  $('#overlapViewer').addEventListener('click', (event) => {
    const mark = event.target.closest('mark.hl');
    if (mark) focusRun(mark.dataset.id);
  });

  on('theme', () => { if (report && !$('#reportBody').hidden) renderPairs(); });
  // Browser print (Ctrl+P) should include the overlap viewer even if its tab was never opened.
  window.addEventListener('beforeprint', () => { if (report && overlapDirty && !$('#reportBody').hidden) renderOverlap(); });
}

