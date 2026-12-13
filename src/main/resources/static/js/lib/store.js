/**
 * Browser storage for preferences, the current draft and the original texts of recent reports.
 * Every call is wrapped because storage can be full, disabled (private mode) or blocked.
 */

const PREFIX = 'textlens.';
const KEYS = {
  theme: 'theme',
  draft: 'draft',
  sources: 'sources',
  recent: 'recentlyViewed',
  textSize: 'textSize',
  pageText: 'pageText',
};
const MAX_SOURCES = 10;
const MAX_SOURCE_CHARS = 400000;
const MAX_RECENT = 6;

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch (e) {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch (e) {
    return false;
  }
}

function remove(key) {
  try { localStorage.removeItem(PREFIX + key); } catch (e) { /* storage unavailable */ }
}

/* Theme is stored as a plain string so the inline script in <head> can read it before modules load. */
export function getTheme() {
  try { return localStorage.getItem(PREFIX + KEYS.theme); } catch (e) { return null; }
}
export function setTheme(theme) {
  try { localStorage.setItem(PREFIX + KEYS.theme, theme); } catch (e) { /* ignore */ }
}

export const getDraft = () => read(KEYS.draft, null);
export const saveDraft = (docs) => write(KEYS.draft, { savedAt: Date.now(), docs });
export const clearDraft = () => remove(KEYS.draft);

/** Original document texts keyed by report ID, newest first. Powers the overlap viewer. */
export function saveSources(reportId, docs) {
  const size = docs.reduce((sum, d) => sum + d.content.length, 0);
  if (size > MAX_SOURCE_CHARS) return false;
  const all = read(KEYS.sources, []).filter((entry) => entry.id !== reportId);
  all.unshift({ id: reportId, docs });
  // Drop the oldest entries until it fits the cap and the browser quota.
  let list = all.slice(0, MAX_SOURCES);
  while (list.length && !write(KEYS.sources, list)) list = list.slice(0, -1);
  return list.length > 0;
}
export function getSources(reportId) {
  const entry = read(KEYS.sources, []).find((e) => e.id === reportId);
  return entry ? entry.docs : null;
}
export const countSources = () => read(KEYS.sources, []).length;
export function forgetSources(reportId) {
  write(KEYS.sources, read(KEYS.sources, []).filter((e) => e.id !== reportId));
}

export const getRecent = () => read(KEYS.recent, []);
export function markViewed(reportId) {
  const list = [reportId, ...getRecent().filter((id) => id !== reportId)].slice(0, MAX_RECENT);
  write(KEYS.recent, list);
}
export function forgetRecent(reportId) {
  write(KEYS.recent, getRecent().filter((id) => id !== reportId));
}

/** Removes stored texts and the draft (keeps the theme preference). */
export function clearLocalTexts() {
  remove(KEYS.sources);
  remove(KEYS.draft);
  remove(KEYS.recent);
}

/* Display preferences for presenting: text size and edited page text. Kept apart from the texts above. */
export function getTextSize() {
  try { return parseFloat(localStorage.getItem(PREFIX + KEYS.textSize)) || 1; } catch (e) { return 1; }
}
export function setTextSizePref(size) {
  try { localStorage.setItem(PREFIX + KEYS.textSize, String(size)); } catch (e) { /* ignore */ }
}
export const getPageText = () => read(KEYS.pageText, {});
export const savePageText = (edits) => write(KEYS.pageText, edits);
export const clearPageText = () => remove(KEYS.pageText);
