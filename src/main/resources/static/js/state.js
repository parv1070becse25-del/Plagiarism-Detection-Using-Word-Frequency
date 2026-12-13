/**
 * Shared application state with a tiny publish/subscribe channel.
 * Events: 'reports' (cache changed), 'deleted' (report id removed), 'theme' (light/dark switched).
 */
export const state = {
  /** Saved reports from GET /api/reports, newest first; null until first load. */
  reports: null,
  /** Server stop-word list. */
  stopWords: new Set(),
  /** The normalized report currently shown in the report view. */
  current: null,
};

const listeners = new Map();

export function on(event, handler) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(handler);
  return () => listeners.get(event).delete(handler);
}

export function emit(event, payload) {
  (listeners.get(event) || []).forEach((handler) => handler(payload));
}

export function setReports(list) {
  state.reports = list;
  emit('reports', list);
}

export function addReport(report) {
  if (!state.reports) return;
  setReports([report, ...state.reports.filter((r) => r.reportId !== report.reportId)]);
}

export function removeReport(reportId) {
  if (state.current && state.current.reportId === reportId) state.current = null;
  emit('deleted', reportId);
  if (!state.reports) return;
  setReports(state.reports.filter((r) => r.reportId !== reportId));
}
