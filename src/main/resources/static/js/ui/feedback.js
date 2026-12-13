/** Toasts, confirmation dialogs and the pointer tooltip. */
import { $, h, icon } from '../lib/dom.js';

/* ---------- Toasts ---------- */
const ICONS = { success: 'check', error: 'alert', info: 'info' };

/**
 * toast('Report saved', { type: 'success', action: { label: 'Undo', onClick }, duration: 5000 })
 * Errors stay until dismissed; others close themselves.
 */
export function toast(message, { type = 'success', action = null, duration } = {}) {
  const region = $('#toasts');
  const timeout = duration !== undefined ? duration : type === 'error' ? 0 : action ? 7000 : 4000;
  let timer = null;

  const close = () => {
    clearTimeout(timer);
    if (!item.isConnected || item.classList.contains('is-leaving')) return;
    item.classList.add('is-leaving');
    item.addEventListener('animationend', () => item.remove(), { once: true });
    setTimeout(() => item.remove(), 400);
  };

  const item = h('div', { class: `toast ${type}`, role: type === 'error' ? 'alert' : null },
    icon(ICONS[type] || 'info'),
    h('span', {}, message),
    action ? h('button', { type: 'button', class: 'toast-action', onclick: () => { close(); action.onClick(); } }, action.label) : h('span'),
    h('button', { type: 'button', class: 'toast-close', 'aria-label': 'Dismiss', onclick: close }, icon('x', 'icon-sm')),
  );
  region.append(item);
  while (region.children.length > 3) region.firstElementChild.remove();
  if (timeout) {
    timer = setTimeout(close, timeout);
    item.addEventListener('mouseenter', () => clearTimeout(timer));
    item.addEventListener('mouseleave', () => { timer = setTimeout(close, 2500); });
  }
  return close;
}

/* ---------- Dialogs ---------- */
export function setupDialogs() {
  document.querySelectorAll('dialog').forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close('cancel'); // click on the backdrop
      if (event.target.closest('[data-close]')) dialog.close('cancel');
    });
  });
}

export function openDialog(id) {
  const dialog = document.getElementById(id);
  if (dialog && !dialog.open) dialog.showModal();
}

/** Resolves true when the person confirms. */
export function confirmDialog({ title, text, confirmLabel = 'Confirm', danger = false }) {
  const dialog = $('#confirmDialog');
  $('#confirmTitle').textContent = title;
  $('#confirmText').textContent = text;
  const ok = $('#confirmOk');
  ok.textContent = confirmLabel;
  ok.className = `btn ${danger ? 'btn-danger' : 'btn-primary'}`;
  dialog.returnValue = '';
  dialog.showModal();
  ok.focus();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), { once: true });
  });
}

/* ---------- Tooltip ---------- */
export function showTooltip(content, clientX, clientY) {
  const tip = $('#tooltip');
  tip.replaceChildren(...[].concat(content));
  tip.hidden = false;
  const { width, height } = tip.getBoundingClientRect();
  let x = clientX + 14;
  let y = clientY - height - 12;
  if (x + width > window.innerWidth - 8) x = clientX - width - 14;
  if (y < 8) y = clientY + 18;
  tip.style.left = `${Math.max(8, x)}px`;
  tip.style.top = `${y}px`;
}

export function hideTooltip() {
  $('#tooltip').hidden = true;
}
