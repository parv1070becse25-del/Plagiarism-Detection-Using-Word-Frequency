/**
 * Compare view: the document cards, live word counts, validation, file import,
 * draft autosave, sample documents and the Analyze action.
 */
import { $, $$, debounce, plural, timeAgo } from '../lib/dom.js';
import { tokenize, readingMinutes, htmlToText } from '../lib/text.js';
import { docLetter } from '../lib/analysis.js';
import { compareDocuments, extractFile } from '../lib/api.js';
import { getDraft, saveDraft, clearDraft, saveSources } from '../lib/store.js';
import { toast, confirmDialog } from '../ui/feedback.js';
import { SAMPLE_DOCUMENTS } from '../samples.js';

const MIN_DOCS = 2;
const MAX_DOCS = 10;
const MAX_FILE_BYTES = 2 * 1024 * 1024;      // plain text, read in the browser
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;   // PDF and Word, read on the server
const TEXT_EXTENSIONS = ['txt', 'md', 'markdown', 'csv', 'html', 'htm'];
const SERVER_EXTENSIONS = ['pdf', 'docx'];
const UNSUPPORTED_EXTENSIONS = ['doc', 'odt', 'rtf', 'pages'];
const DEFAULT_NAME = /^Document [A-J]$/;

let grid, template, fileInput, analyzeButton, formError;
let onReport = () => {};
let busy = false;
let pendingFileTarget = null;

const cards = () => $$('.doc-card', grid);
const persist = debounce(() => saveDraft(collect()), 500);

/* ---------- Cards ---------- */
function readCard(card) {
  return { name: card.querySelector('.doc-name').value, content: card.querySelector('.doc-content').value };
}

function createCard({ name = '', content = '' } = {}) {
  const card = template.content.firstElementChild.cloneNode(true);
  card.querySelector('.doc-name').value = name;
  card.querySelector('.doc-content').value = content;
  return card;
}

/** Re-letters the cards, keeps default names in step, and updates counts and button states. */
function refresh() {
  const list = cards();
  list.forEach((card, i) => {
    const letter = docLetter(i);
    const badge = card.querySelector('.badge');
    badge.textContent = letter;
    badge.dataset.doc = i;
    const name = card.querySelector('.doc-name');
    if (!name.value.trim() || DEFAULT_NAME.test(name.value.trim())) name.value = `Document ${letter}`;
    name.setAttribute('aria-label', `Document ${letter} name`);
    card.querySelector('.doc-content').setAttribute('aria-label', `Document ${letter} text`);
    const remove = card.querySelector('.doc-remove');
    remove.disabled = list.length <= MIN_DOCS;
    remove.setAttribute('aria-label', `Remove document ${letter}`);
    remove.title = list.length <= MIN_DOCS ? 'At least two documents are needed' : `Remove document ${letter}`;
    card.querySelector('.doc-open').setAttribute('aria-label', `Open a text file into document ${letter}`);
  });
  grid.dataset.count = list.length;
  grid.classList.toggle('is-compact', list.length >= 5);
  $('#docCountNote').textContent = list.length >= MAX_DOCS
    ? `${MAX_DOCS} of ${MAX_DOCS} documents, the maximum.`
    : `${list.length} of ${MAX_DOCS} documents. Every document needs some text.`;
  $('#addDocBtn').disabled = list.length >= MAX_DOCS;
  const empty = list.length === MIN_DOCS && list.every((c) => !readCard(c).content.trim());
  $('#clearBtn').disabled = empty;
}

function updateStats(card) {
  const text = card.querySelector('.doc-content').value;
  const words = tokenize(text).length;
  const minutes = readingMinutes(words);
  card.querySelector('.doc-words').textContent = plural(words, 'word');
  card.querySelector('.doc-chars').textContent = plural(text.length, 'character');
  card.querySelector('.doc-read').textContent = minutes ? `About ${minutes} min to read` : '';
  // Explain early when text is present but nothing countable (e.g. non-Latin scripts).
  if (text.trim() && words === 0) setCardError(card, 'No countable words yet. Only English letters a–z and digits are counted.');
  else if (card.dataset.error === 'empty-words' || (card.dataset.error === 'empty' && text.trim())) setCardError(card, null);
}

function setCardError(card, message, code = 'empty-words') {
  const el = card.querySelector('.doc-error');
  card.classList.toggle('is-invalid', Boolean(message));
  el.hidden = !message;
  el.textContent = message || '';
  if (message) card.dataset.error = code; else delete card.dataset.error;
}

/** Marks invalid cards and returns them. */
function validate() {
  const invalid = [];
  for (const card of cards()) {
    const { content } = readCard(card);
    if (!content.trim()) { setCardError(card, 'Add some text to this document.', 'empty'); invalid.push(card); }
    else if (tokenize(content).length === 0) { setCardError(card, 'No countable words. Only English letters a–z and digits are counted.'); invalid.push(card); }
    else setCardError(card, null);
  }
  return invalid;
}

function collect() {
  return cards().map((card, i) => {
    const { name, content } = readCard(card);
    return { name: name.trim() || `Document ${docLetter(i)}`, content };
  });
}

export function addDocument(doc = {}, { focus = true, index = null } = {}) {
  if (cards().length >= MAX_DOCS) {
    toast(`You can compare up to ${MAX_DOCS} documents at once.`, { type: 'info' });
    return null;
  }
  const card = createCard(doc);
  card.classList.add('is-new');
  card.addEventListener('animationend', () => card.classList.remove('is-new'), { once: true });
  const list = cards();
  if (index !== null && index < list.length) grid.insertBefore(card, list[index]); else grid.append(card);
  refresh();
  updateStats(card);
  if (focus) card.querySelector('.doc-content').focus();
  persist();
  return card;
}

function removeDocument(card) {
  const list = cards();
  if (list.length <= MIN_DOCS) return;
  const index = list.indexOf(card);
  const doc = readCard(card);
  card.classList.add('is-leaving');
  setTimeout(() => {
    card.remove();
    refresh();
    persist();
    const next = cards()[Math.min(index, cards().length - 1)];
    if (next) next.querySelector('.doc-content').focus();
  }, 180);
  if (doc.content.trim()) {
    toast(`Removed ${doc.name || 'document'}`, { type: 'info', action: { label: 'Undo', onClick: () => addDocument(doc, { index }) } });
  }
}

/** Replaces all cards (used by samples, undo and draft restore). */
function setDocuments(docs) {
  grid.replaceChildren();
  const list = docs.slice(0, MAX_DOCS);
  while (list.length < MIN_DOCS) list.push({});
  list.forEach((doc) => grid.append(createCard(doc)));
  refresh();
  cards().forEach(updateStats);
  persist();
}

function fillCard(card, doc) {
  const name = card.querySelector('.doc-name');
  if (!name.value.trim() || DEFAULT_NAME.test(name.value.trim())) name.value = doc.name;
  card.querySelector('.doc-content').value = doc.content;
  updateStats(card);
  setCardError(card, null);
  card.classList.remove('is-new');
  void card.offsetWidth; // restart the entry animation as confirmation
  card.classList.add('is-new');
  persist();
}

/* ---------- Samples, clearing, drafts ---------- */
export async function loadSamples() {
  const hasText = cards().some((c) => readCard(c).content.trim());
  if (hasText) {
    const ok = await confirmDialog({
      title: 'Replace your documents?',
      text: 'The three sample documents will replace the text in the workspace. You can undo this straight afterwards.',
      confirmLabel: 'Replace with samples',
    });
    if (!ok) return;
  }
  const previous = collect();
  setDocuments(SAMPLE_DOCUMENTS);
  if (location.hash !== '#/compare' && location.hash !== '' && location.hash !== '#/') location.hash = '#/compare';
  $('#docGrid').scrollIntoView({ behavior: 'smooth', block: 'start' });
  toast('Loaded three sample documents. Press Analyze to compare them.', hasText
    ? { type: 'info', action: { label: 'Undo', onClick: () => setDocuments(previous) } }
    : { type: 'info' });
}

function clearAll() {
  const previous = collect();
  setDocuments([]);
  clearDraft();
  hideFormError();
  toast('Cleared all documents', { type: 'info', action: { label: 'Undo', onClick: () => setDocuments(previous) } });
}

function restoreDraft() {
  const draft = getDraft();
  const docs = draft && Array.isArray(draft.docs) ? draft.docs.filter((d) => d && typeof d.content === 'string') : [];
  if (!docs.some((d) => d.content.trim())) { setDocuments([]); return; }
  setDocuments(docs);
  const onCompare = !location.hash || location.hash === '#/' || location.hash.startsWith('#/compare');
  if (!onCompare) return;
  const when = draft.savedAt ? timeAgo(new Date(draft.savedAt)) : '';
  toast(`Restored the documents you were working on${when ? ` ${when}` : ''}.`, {
    type: 'info', duration: 6000, action: { label: 'Start fresh', onClick: clearAll },
  });
}

/* ---------- File import ---------- */
async function readFile(file) {
  const ext = (file.name.includes('.') ? file.name.split('.').pop() : '').toLowerCase();
  const name = file.name.replace(/\.[^.]+$/, '').slice(0, 80);
  if (ext === 'doc') throw new Error(`${file.name}: old Word files (.doc) can't be read. Save it as .docx or PDF and try again.`);
  if (UNSUPPORTED_EXTENSIONS.includes(ext)) throw new Error(`${file.name}: ${ext.toUpperCase()} files can't be read. Save it as .docx, PDF or .txt.`);
  if (SERVER_EXTENSIONS.includes(ext)) {
    if (file.size > MAX_UPLOAD_BYTES) throw new Error(`${file.name} is larger than 10 MB.`);
    const result = await extractFile(file);
    return { name, content: result.content };
  }
  if (!TEXT_EXTENSIONS.includes(ext) && !(file.type || '').startsWith('text/')) throw new Error(`${file.name}: only .txt, .md, .csv, .html, .pdf and .docx files can be imported.`);
  if (file.size > MAX_FILE_BYTES) throw new Error(`${file.name} is larger than 2 MB. Split it or paste the part you need.`);
  let text = await file.text();
  if (ext === 'html' || ext === 'htm' || file.type === 'text/html') text = htmlToText(text);
  return { name, content: text.replace(/\r\n?/g, '\n') };
}

async function importFiles(fileList, target = null) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  const slow = files.some((f) => SERVER_EXTENSIONS.includes((f.name.split('.').pop() || '').toLowerCase()));
  const closeReading = slow ? toast(`Reading ${plural(files.length, 'file')}…`, { type: 'info', duration: 0 }) : null;
  const results = await Promise.allSettled(files.map(readFile));
  if (closeReading) closeReading();
  const queue = [];
  results.forEach((r) => (r.status === 'fulfilled' ? queue.push(r.value) : toast(r.reason.message, { type: 'error' })));
  if (!queue.length) return;

  let placed = 0;
  if (target && target.isConnected) {
    const before = readCard(target);
    fillCard(target, queue.shift());
    placed++;
    if (files.length === 1 && before.content.trim()) {
      toast(`Replaced the text in ${readCard(target).name}`, { type: 'info', action: { label: 'Undo', onClick: () => { target.querySelector('.doc-name').value = before.name; target.querySelector('.doc-content').value = before.content; updateStats(target); persist(); } } });
      return;
    }
  }
  for (const card of cards()) {
    if (!queue.length) break;
    if (!readCard(card).content.trim()) { fillCard(card, queue.shift()); placed++; }
  }
  while (queue.length && cards().length < MAX_DOCS) { addDocument(queue.shift(), { focus: false }); placed++; }
  if (placed) toast(`Imported ${plural(placed, 'file')}`);
  if (queue.length) toast(`${plural(queue.length, 'file')} not imported. You can compare up to ${MAX_DOCS} documents.`, { type: 'error' });
}

const hasFiles = (event) => Array.from((event.dataTransfer && event.dataTransfer.types) || []).includes('Files');

function setupDragAndDrop() {
  let target = null;
  const mark = (card) => {
    if (card === target) return;
    if (target) target.classList.remove('is-dragover');
    target = card;
    if (target) target.classList.add('is-dragover');
  };
  grid.addEventListener('dragover', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    mark(event.target.closest('.doc-card'));
  });
  grid.addEventListener('dragleave', (event) => { if (!grid.contains(event.relatedTarget)) mark(null); });
  grid.addEventListener('drop', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    const card = event.target.closest('.doc-card');
    mark(null);
    importFiles(event.dataTransfer.files, card);
  });
  // Files dropped elsewhere on the Compare view are imported too, instead of the browser opening them.
  window.addEventListener('dragover', (event) => { if (hasFiles(event)) event.preventDefault(); });
  window.addEventListener('drop', (event) => {
    if (!hasFiles(event) || grid.contains(event.target)) return;
    event.preventDefault();
    if (!$('#view-compare').hidden) importFiles(event.dataTransfer.files);
  });
}

/* ---------- Analyze ---------- */
function showFormError(message) {
  formError.replaceChildren(message);
  formError.hidden = false;
}
function hideFormError() { formError.hidden = true; }

function setBusy(on) {
  busy = on;
  analyzeButton.disabled = on;
  analyzeButton.classList.toggle('is-loading', on);
  analyzeButton.querySelector('.btn-label').textContent = on ? 'Analyzing…' : 'Analyze documents';
  $('.workspace').setAttribute('aria-busy', String(on));
}

export async function analyze() {
  if (busy) return;
  const invalid = validate();
  if (invalid.length) {
    showFormError(invalid.length === 1 ? 'One document needs attention before you can analyze.' : `${invalid.length} documents need attention before you can analyze.`);
    invalid[0].querySelector('.doc-content').focus();
    return;
  }
  hideFormError();
  const docs = collect();
  setBusy(true);
  try {
    const report = await compareDocuments(docs);
    saveSources(report.reportId, docs);
    toast(`Report ${report.reportId} saved`);
    onReport(report);
  } catch (error) {
    showFormError(error.message);
    formError.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } finally {
    setBusy(false);
  }
}

export function focusFirstEmpty() {
  const card = cards().find((c) => !readCard(c).content.trim()) || cards()[0];
  card.querySelector('.doc-content').focus();
}

/* ---------- Setup ---------- */
export function initWorkspace({ onReportReady }) {
  grid = $('#docGrid');
  template = $('#docCardTemplate');
  fileInput = $('#fileInput');
  analyzeButton = $('#analyzeBtn');
  formError = $('#formError');
  onReport = onReportReady;

  restoreDraft();
  if (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) {
    $$('kbd').forEach((kbd) => { if (kbd.textContent === 'Ctrl') kbd.textContent = '⌘'; });
  }

  $('#addDocBtn').addEventListener('click', () => addDocument());
  $('#clearBtn').addEventListener('click', clearAll);
  $('#importBtn').addEventListener('click', () => { pendingFileTarget = null; fileInput.click(); });
  analyzeButton.addEventListener('click', analyze);
  fileInput.addEventListener('change', () => {
    importFiles(fileInput.files, pendingFileTarget);
    pendingFileTarget = null;
    fileInput.value = '';
  });

  grid.addEventListener('input', (event) => {
    const card = event.target.closest('.doc-card');
    if (!card) return;
    if (event.target.classList.contains('doc-content')) {
      updateStats(card);
      if (card.dataset.error === 'empty' && event.target.value.trim()) setCardError(card, null);
      if (!formError.hidden && !$$('.doc-card.is-invalid', grid).length) hideFormError();
      $('#clearBtn').disabled = false;
    }
    persist();
  });
  grid.addEventListener('focusout', (event) => {
    if (event.target.classList.contains('doc-name')) refresh();
  });
  grid.addEventListener('click', (event) => {
    const card = event.target.closest('.doc-card');
    if (!card) return;
    if (event.target.closest('.doc-remove')) removeDocument(card);
    if (event.target.closest('.doc-open')) { pendingFileTarget = card; fileInput.click(); }
  });
  setupDragAndDrop();
  window.addEventListener('pagehide', () => persist.flush());
}

