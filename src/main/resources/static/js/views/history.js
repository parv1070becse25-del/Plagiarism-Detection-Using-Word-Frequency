/**
 * Reports view (saved history): summary tiles, trend chart, search / filter / sort, delete.
 * Also renders the "Recently viewed" strip on the Compare view and the nav badge.
 */
import { $, h, icon, debounce, plural, formatPercent, formatDateTime, parseServerDate, timeAgo } from '../lib/dom.js';
import { bandFor, docLetter, historyStats, filterReports, parseCreatedAt } from '../lib/analysis.js';
import { listReports, deleteReport } from '../lib/api.js';
import { getRecent, countSources, forgetSources, forgetRecent, clearLocalTexts } from '../lib/store.js';
import { state, on, setReports, removeReport } from '../state.js';
import { toast, confirmDialog } from '../ui/feedback.js';
import { setupSegmented } from '../ui/controls.js';
import { drawTrend } from '../ui/charts.js';

const PAGE = 20;
const TREND_SIZE = 40;
const filters = { query: '', band: 'all', sort: 'newest', limit: PAGE };
let bandControl;
let trend = null;
let pending = null;

function showPart(part) {
  $('#historyLoading').hidden = part !== 'loading';
  $('#historyError').hidden = part !== 'error';
  $('#historyEmpty').hidden = part !== 'empty';
  $('#historyBody').hidden = part !== 'body';
}

/** Loads saved reports once (or again with force). Rejects on network/server errors. */
export function loadReports({ force = false } = {}) {
  if (state.reports && !force) return Promise.resolve(state.reports);
  if (pending) return pending;
  if (!state.reports) showPart('loading');
  const button = $('#refreshReports');
  button.disabled = true;
  pending = listReports()
    .then((list) => { setReports(list); return list; })
    .catch((error) => {
      if (!state.reports) { $('#historyErrorText').textContent = error.message; showPart('error'); }
      else toast(error.message, { type: 'error' });
      throw error;
    })
    .finally(() => { pending = null; button.disabled = false; });
  return pending;
}

const names = (report) => (report.documents || []).map((d) => d.name || 'Untitled');

/** Document names with their letter badges, so names containing commas stay unambiguous. */
function titleFor(report) {
  const list = names(report);
  const parts = list.slice(0, 3).map((name, i) => h('span', { class: 'name' }, h('span', { class: 'badge sm', 'data-doc': i }, docLetter(i)), name));
  if (list.length > 3) parts.push(h('span', { class: 'vs' }, `and ${list.length - 3} more`));
  return parts;
}
const quoted = (report) => names(report).map((n) => `“${n}”`).join(' and ');

function renderStats(reports) {
  const stats = historyStats(reports);
  const tile = (value, label, sub) => h('div', { class: 'stat' },
    h('span', { class: 'stat-value' }, value), h('span', { class: 'stat-label' }, label), sub ? h('span', { class: 'stat-sub', title: sub }, sub) : null);
  $('#historyStats').replaceChildren(
    tile(stats.count.toLocaleString(), stats.count === 1 ? 'Report saved' : 'Reports saved'),
    tile(formatPercent(stats.average), 'Average similarity'),
    tile(formatPercent(stats.highest.overallSimilarity), 'Highest similarity', quoted(stats.highest)),
    tile(stats.lastWeek.toLocaleString(), 'In the last 7 days'),
  );
}

function renderTrend(reports) {
  const container = $('#trendChart');
  if (trend) { trend.disconnect(); trend = null; }
  const ordered = reports.slice().sort((a, b) => parseCreatedAt(a.createdAt) - parseCreatedAt(b.createdAt)).slice(-TREND_SIZE);
  if (ordered.length < 2) {
    $('#trendNote').textContent = '';
    container.replaceChildren(h('p', { class: 'empty-inline' }, 'The trend appears once you have two or more reports.'));
    return;
  }
  $('#trendNote').textContent = `Last ${ordered.length} reports, oldest to newest. Select a point to open it.`;
  trend = drawTrend(container, ordered, (report) => { location.hash = `#/report/${report.reportId}`; });
}

function renderItem(report) {
  const score = Number(report.overallSimilarity) || 0;
  const band = bandFor(score);
  const created = parseServerDate(report.createdAt);
  return h('li', { class: 'history-item', dataset: { id: report.reportId } },
    h('div', { class: 'history-score' },
      h('b', {}, formatPercent(score)),
      h('span', { class: 'meter' }, h('span', { style: { width: `${score}%` } }))),
    h('a', { class: 'history-main', href: `#/report/${report.reportId}` },
      h('div', { class: 'history-title' }, titleFor(report)),
      h('div', { class: 'history-meta' },
        h('span', {}, `Report ${report.reportId}`),
        h('span', { class: `band-dot ${band.id}` }, band.short),
        h('span', {}, plural((report.documents || []).length, 'document')),
        closestPairLabel(report))),
    h('span', { class: 'history-date', title: formatDateTime(created) }, created ? timeAgo(created) : report.createdAt),
    h('button', { type: 'button', class: 'icon-btn danger', dataset: { delete: report.reportId }, 'aria-label': `Delete report ${report.reportId}`, title: 'Delete report' },
      icon('trash')));
}

/** "Closest pair A–B 90.2%" for reports with three or more documents, where the average can hide one close pair. */
function closestPairLabel(report) {
  const pairs = report.pairwiseSimilarities;
  if (!Array.isArray(pairs) || pairs.length < 2) return null;
  const best = pairs.reduce((a, b) => (b.similarity > a.similarity ? b : a));
  return h('span', { class: `closest ${bandFor(best.similarity).id}` },
    `Closest pair ${docLetter(best.firstIndex)}–${docLetter(best.secondIndex)} ${formatPercent(best.similarity)}`);
}

function renderList() {
  const all = state.reports || [];
  const matches = filterReports(all, filters);
  const shown = matches.slice(0, filters.limit);
  const list = $('#historyList');
  list.replaceChildren(...shown.map(renderItem));
  $('#historyNoMatch').hidden = matches.length > 0;
  const filtered = filters.query || filters.band !== 'all';
  $('#historyCount').textContent = filtered
    ? `${plural(matches.length, 'report')} match${matches.length === 1 ? 'es' : ''} out of ${all.length.toLocaleString()}.`
    : `Showing ${shown.length.toLocaleString()} of ${plural(all.length, 'report')}.`;
  const more = $('#historyMore');
  more.hidden = shown.length >= matches.length;
  more.textContent = `Show ${Math.min(PAGE, matches.length - shown.length)} more`;
  renderLocalNote();
}

function renderLocalNote() {
  const count = countSources();
  const note = $('#localNote');
  if (!count) { note.textContent = ''; return; }
  note.replaceChildren(`This browser keeps the original text of ${plural(count, 'recent report')} so the overlap viewer can highlight passages.`,
    h('button', { type: 'button', dataset: { action: 'clear-local' } }, 'Clear stored texts'));
}

function renderAll() {
  const reports = state.reports;
  if (!reports) return;
  if (!reports.length) { showPart('empty'); return; }
  showPart('body');
  renderStats(reports);
  renderTrend(reports);
  renderList();
}

/* ---------- Compare-view strip and nav badge ---------- */
function renderRecent() {
  const section = $('#recentSection');
  const reports = state.reports || [];
  const byId = new Map(reports.map((r) => [r.reportId, r]));
  let items = getRecent().map((id) => byId.get(id)).filter(Boolean).slice(0, 3);
  let title = 'Recently viewed';
  if (!items.length) { items = reports.slice(0, 3); title = 'Latest reports'; }
  section.hidden = !items.length;
  $('#recentTitle').textContent = title;
  $('#recentList').replaceChildren(...items.map((r) => {
    const created = parseServerDate(r.createdAt);
    return h('a', { class: 'recent-card', href: `#/report/${r.reportId}` },
      h('span', { class: 'score-chip' }, formatPercent(r.overallSimilarity)),
      h('strong', {}, names(r).join(' vs ')),
      h('span', {}, `${created ? timeAgo(created) : r.createdAt}, report ${r.reportId}`));
  }));
}

function updateNavCount() {
  const badge = $('#navReportCount');
  const count = (state.reports || []).length;
  badge.hidden = !count;
  badge.textContent = count > 99 ? '99+' : String(count);
}

/* ---------- Actions ---------- */
async function removeOne(id) {
  const ok = await confirmDialog({ title: `Delete report ${id}?`, text: 'The report is removed from data/reports.json on the server. This can’t be undone.', confirmLabel: 'Delete report', danger: true });
  if (!ok) return;
  try {
    await deleteReport(id);
  } catch (error) {
    if (error.status !== 404) { toast(error.message, { type: 'error' }); return; }
  }
  forgetSources(id);
  forgetRecent(id);
  const row = $(`#historyList [data-id="${id}"]`);
  const finish = () => { removeReport(id); toast(`Deleted report ${id}`); };
  if (row) { row.classList.add('is-removing'); setTimeout(finish, 200); } else finish();
}

function resetFilters() {
  filters.query = '';
  filters.band = 'all';
  filters.limit = PAGE;
  $('#historySearch').value = '';
  bandControl.set('all', false);
  renderList();
}

export function focusHistorySearch() {
  const input = $('#historySearch');
  if (!$('#historyBody').hidden) { input.focus(); input.select(); }
}

export async function clearStoredTexts() {
  const ok = await confirmDialog({ title: 'Clear texts stored in this browser?', text: 'Your draft and the original texts of recent reports are removed from this browser. Saved reports on the server are not affected, but the overlap viewer won’t be able to show their passages.', confirmLabel: 'Clear texts' });
  if (!ok) return;
  clearLocalTexts();
  renderLocalNote();
  renderRecent();
  toast('Cleared texts stored in this browser');
}

export function initHistory() {
  bandControl = setupSegmented($('#bandFilter'), 'band', (value) => { filters.band = value; filters.limit = PAGE; renderList(); });
  const search = debounce(() => { filters.query = $('#historySearch').value; filters.limit = PAGE; renderList(); }, 150);
  $('#historySearch').addEventListener('input', search);
  $('#historySort').addEventListener('change', (e) => { filters.sort = e.target.value; renderList(); });
  $('#historyMore').addEventListener('click', () => { filters.limit += PAGE; renderList(); });
  $('#refreshReports').addEventListener('click', () => loadReports({ force: true }).then(() => toast('Reports are up to date', { type: 'info' })).catch(() => {}));

  $('#view-reports').addEventListener('click', (event) => {
    const del = event.target.closest('[data-delete]');
    if (del) { event.preventDefault(); removeOne(del.dataset.delete); return; }
    const action = event.target.closest('[data-action]');
    if (!action) return;
    if (action.dataset.action === 'retry-history') loadReports({ force: true }).catch(() => {});
    if (action.dataset.action === 'clear-history-filters') resetFilters();
  });

  on('reports', () => { renderAll(); renderRecent(); updateNavCount(); });
}

export { renderRecent };
