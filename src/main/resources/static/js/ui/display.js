/**
 * Display settings for presenting: text size (scales the whole interface) and in-page text editing.
 *
 * Text size sets the root font size; every size in style.css is in rem, so text, spacing and controls
 * grow together, and charts redraw through the 'textsize' event.
 *
 * Page text: elements marked data-text="key" in index.html can be edited in place. Edits are saved in
 * this browser with the original wording. If the original changes in index.html, the saved edit for that
 * element is dropped, so code edits always show.
 */
import { $, $$, debounce } from '../lib/dom.js';
import { getTextSize, setTextSizePref, getPageText, savePageText, clearPageText } from '../lib/store.js';
import { emit } from '../state.js';
import { toast } from './feedback.js';

export const TEXT_SIZES = [0.875, 1, 1.125, 1.25, 1.5, 1.75, 2];
const PROJECTOR_SIZE = 1.5;
const originals = new Map();
let editing = false;

/* ---------- Text size ---------- */
function nearestSize(value) {
  return TEXT_SIZES.reduce((best, size) => (Math.abs(size - value) < Math.abs(best - value) ? size : best), 1);
}

export function currentTextSize() {
  return nearestSize(parseFloat(document.documentElement.style.fontSize) / 100 || getTextSize());
}

export function setTextSize(size) {
  const value = nearestSize(size);
  document.documentElement.style.fontSize = `${value * 100}%`;
  setTextSizePref(value);
  $('#textSizeValue').textContent = `${Math.round(value * 100)}%`;
  $('#textSmaller').disabled = value === TEXT_SIZES[0];
  $('#textBigger').disabled = value === TEXT_SIZES[TEXT_SIZES.length - 1];
  $$('[data-size-preset]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.sizePreset) === value)));
  emit('textsize', value);
}

export function stepTextSize(direction) {
  const index = TEXT_SIZES.indexOf(currentTextSize());
  const next = TEXT_SIZES[Math.min(TEXT_SIZES.length - 1, Math.max(0, index + direction))];
  setTextSize(next);
  toast(`Text size ${Math.round(next * 100)}%`, { type: 'info', duration: 1500 });
}

/* ---------- Page text ---------- */
function editableElements() {
  return $$('[data-text]');
}

function applySavedText() {
  const edits = getPageText();
  for (const el of editableElements()) {
    const saved = edits[el.dataset.text];
    if (saved && saved.orig === originals.get(el.dataset.text)) el.textContent = saved.text;
  }
  $('#resetText').disabled = !Object.keys(edits).length;
}

const saveText = debounce(() => {
  const edits = {};
  for (const el of editableElements()) {
    const key = el.dataset.text;
    const text = el.textContent.replace(/\s+/g, ' ').trim();
    if (text && text !== originals.get(key)) edits[key] = { orig: originals.get(key), text };
  }
  savePageText(edits);
  $('#resetText').disabled = !Object.keys(edits).length;
}, 300);

export function setEditing(on) {
  editing = on;
  document.body.classList.toggle('is-editing-text', on);
  $('#editTextToggle').checked = on;
  for (const el of editableElements()) {
    if (on) { el.setAttribute('contenteditable', 'true'); el.setAttribute('spellcheck', 'true'); }
    else { el.removeAttribute('contenteditable'); el.removeAttribute('spellcheck'); }
  }
  if (on) toast('Text editing is on. Click any text with a dashed outline to change it.', { type: 'info' });
  else saveText.flush();
}

function resetText() {
  clearPageText();
  for (const el of editableElements()) el.textContent = originals.get(el.dataset.text);
  $('#resetText').disabled = true;
  toast('Page text is back to the original wording.', { type: 'info' });
}

/* ---------- Panel ---------- */
function setupPanel() {
  const button = $('#displayBtn');
  const panel = $('#displayPanel');
  const close = (focusButton = false) => {
    if (panel.hidden) return;
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (focusButton) button.focus();
  };
  button.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    button.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) $('#textBigger').focus();
  });
  // Escape closes the panel wherever focus is (a button that just disabled itself drops focus to the page).
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || panel.hidden) return;
    if (event.target.closest && event.target.closest('[data-text][contenteditable]')) return;
    event.preventDefault();
    close(panel.contains(document.activeElement) || document.activeElement === document.body);
  });
  document.addEventListener('click', (event) => {
    if (!panel.contains(event.target) && !button.contains(event.target)) close();
  });
  $('#textSmaller').addEventListener('click', () => setTextSize(TEXT_SIZES[Math.max(0, TEXT_SIZES.indexOf(currentTextSize()) - 1)]));
  $('#textBigger').addEventListener('click', () => setTextSize(TEXT_SIZES[Math.min(TEXT_SIZES.length - 1, TEXT_SIZES.indexOf(currentTextSize()) + 1)]));
  $$('[data-size-preset]').forEach((b) => b.addEventListener('click', () => setTextSize(Number(b.dataset.sizePreset))));
  $('#editTextToggle').addEventListener('change', (event) => setEditing(event.target.checked));
  $('#resetText').addEventListener('click', resetText);
}

export function initDisplay() {
  for (const el of editableElements()) originals.set(el.dataset.text, el.textContent);
  applySavedText();
  setupPanel();
  setTextSize(currentTextSize());

  document.addEventListener('input', (event) => { if (editing && event.target.closest('[data-text]')) saveText(); });
  document.addEventListener('keydown', (event) => {
    if (!editing || !event.target.closest || !event.target.closest('[data-text]')) return;
    if (event.key === 'Enter' || event.key === 'Escape') { event.preventDefault(); event.target.blur(); }
  });
  // Paste as plain text so formatting from other apps doesn't come along.
  document.addEventListener('paste', (event) => {
    if (!editing || !event.target.closest || !event.target.closest('[data-text]')) return;
    event.preventDefault();
    const text = (event.clipboardData || window.clipboardData).getData('text/plain').replace(/\s+/g, ' ');
    document.execCommand('insertText', false, text);
  });
  // Links and buttons that hold editable text shouldn't navigate while editing.
  document.addEventListener('click', (event) => {
    if (editing && event.target.closest('[data-text]') && event.target.closest('a')) event.preventDefault();
  }, true);
}

export { PROJECTOR_SIZE };
