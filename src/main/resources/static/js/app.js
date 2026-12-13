/**
 * TextLens entry point: hash router, keyboard shortcuts and view wiring.
 *
 * Routes
 *   #/compare        documents workspace (default)
 *   #/report/<id>    one report
 *   #/reports        saved reports
 *   #/evaluate       accuracy on labelled pairs
 *   #/method         how the scores work
 */
import { $, $$, h, isTyping } from './lib/dom.js';
import { getReport, getStopWords } from './lib/api.js';
import { tokenize } from './lib/text.js';
import { BANDS } from './lib/analysis.js';
import { markViewed } from './lib/store.js';
import { state, on, addReport } from './state.js';
import { initTheme, toggleTheme } from './ui/theme.js';
import { initDisplay, stepTextSize, setTextSize } from './ui/display.js';
import { setupDialogs, openDialog, hideTooltip } from './ui/feedback.js';
import { initWorkspace, analyze, addDocument, loadSamples } from './views/workspace.js';
import { initReportView, renderReport, showReportLoading, showReportError, selectTab } from './views/report.js';
import { initHistory, loadReports, renderRecent, focusHistorySearch, clearStoredTexts } from './views/history.js';
import { initEvaluate } from './views/evaluate.js';

const TITLES = {
  compare: 'TextLens — compare documents by word frequency',
  reports: 'Saved reports — TextLens',
  method: 'How it works — TextLens',
  evaluate: 'Measure accuracy — TextLens',
};

const stopWordsReady = getStopWords().then((set) => { state.stopWords = set; });
let currentView = null;
let routeToken = 0;
const justCreated = new Map();

function parseHash() {
  const [view, id] = location.hash.replace(/^#\/?/, '').split('/');
  if (view === 'report' && id) return { view: 'report', id: decodeURIComponent(id).toUpperCase() };
  if (view === 'reports' || view === 'method' || view === 'evaluate') return { view };
  return { view: 'compare' };
}

function showView(view) {
  $$('.view').forEach((section) => { section.hidden = section.dataset.view !== view; });
  const navKey = view === 'report' ? 'reports' : view;
  $$('.nav a').forEach((link) => {
    if (link.dataset.nav === navKey) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  if (TITLES[view]) document.title = TITLES[view];
}

async function openReport(id, token) {
  if (state.current && state.current.reportId === id && !$('#reportBody').hidden) return;
  await stopWordsReady;
  const known = justCreated.get(id) || (state.reports || []).find((r) => r.reportId === id);
  if (known) {
    renderReport(known);
  } else {
    showReportLoading(id);
    try {
      const report = await getReport(id);
      if (token !== routeToken) return; // the person navigated away meanwhile
      renderReport(report);
    } catch (error) {
      if (token === routeToken) showReportError(id, error);
      return;
    }
  }
  markViewed(id);
  renderRecent();
}

async function route() {
  const token = ++routeToken;
  const { view, id } = parseHash();
  const changed = view !== currentView || view === 'report';
  hideTooltip();
  showView(view);
  if (changed) {
    window.scrollTo({ top: 0 });
    // Move focus to the new heading for screen-reader and keyboard users (not on first load).
    if (currentView !== null) {
      const heading = $(`#view-${view} h1`);
      if (heading) heading.focus({ preventScroll: true });
    }
  }
  currentView = view;
  if (view === 'reports') loadReports().catch(() => {});
  if (view === 'report') await openReport(id, token);
}

function onReportReady(report) {
  justCreated.set(report.reportId, report);
  addReport(report);
  location.hash = `#/report/${report.reportId}`;
}

/* ---------- Keyboard shortcuts ---------- */
function onKeydown(event) {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    if (currentView === 'compare') { event.preventDefault(); analyze(); }
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target) || document.querySelector('dialog[open]')) return;
  const key = event.key;
  if (key === '?') { event.preventDefault(); openDialog('shortcutsDialog'); }
  else if (key === 'n' || key === 'N') {
    event.preventDefault();
    if (currentView !== 'compare') location.hash = '#/compare';
    addDocument();
  }
  else if (key === 'c' || key === 'C') location.hash = '#/compare';
  else if (key === 'r' || key === 'R') location.hash = '#/reports';
  else if (key === 'e' || key === 'E') location.hash = '#/evaluate';
  else if (key === 'd' || key === 'D') toggleTheme();
  else if (key === '+' || key === '=') stepTextSize(1);
  else if (key === '-' || key === '_') stepTextSize(-1);
  else if (key === '0') { setTextSize(1); }
  else if (key === '/') {
    event.preventDefault();
    if (currentView !== 'reports') location.hash = '#/reports';
    loadReports().then(() => setTimeout(focusHistorySearch, 50)).catch(() => {});
  }
  else if (/^[1-4]$/.test(key) && currentView === 'report') selectTab(Number(key) - 1);
}

/* ---------- Method view ---------- */
function initMethod() {
  $('#bandList').replaceChildren(...BANDS.map((band, i) => h('li', {},
    h('span', { class: `band-dot ${band.id}` }, band.label),
    h('span', {}, i === 0 ? `${band.min}% and above` : `${band.min}% to below ${BANDS[i - 1].min}%`))));
  const input = $('#tokenizerInput');
  const render = () => {
    const tokens = tokenize(input.value);
    $('#tokenizerOut').replaceChildren(...(tokens.length
      ? tokens.map((t) => h('span', { class: `chip${state.stopWords.has(t) ? ' is-stop' : ''}`, title: state.stopWords.has(t) ? 'Stop word' : '' }, t))
      : [h('span', { class: 'chips-empty' }, 'No countable words.')]));
  };
  input.addEventListener('input', render);
  stopWordsReady.then(render);
  render();
}

/* ---------- Start ---------- */
function init() {
  initTheme();
  initDisplay();
  setupDialogs();
  initWorkspace({ onReportReady });
  initReportView();
  initHistory();
  initEvaluate();
  initMethod();

  $('#shortcutsBtn').addEventListener('click', () => openDialog('shortcutsDialog'));
  document.addEventListener('click', (event) => {
    const action = event.target.closest('[data-action]');
    if (!action) return;
    if (action.dataset.action === 'load-samples') loadSamples();
    if (action.dataset.action === 'clear-local') clearStoredTexts();
  });
  document.addEventListener('keydown', onKeydown);
  window.addEventListener('hashchange', route);
  on('deleted', (id) => justCreated.delete(id));

  route();
  // Fill the nav badge and the "Recently viewed" strip; errors surface on the Reports view.
  loadReports().catch(() => {});
}

init();
