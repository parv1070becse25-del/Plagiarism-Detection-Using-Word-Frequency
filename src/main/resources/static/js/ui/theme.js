/** Light / dark theme. The inline script in index.html applies the saved choice before first paint. */
import { $ } from '../lib/dom.js';
import { getTheme, setTheme } from '../lib/store.js';
import { emit } from '../state.js';

const root = document.documentElement;
export const currentTheme = () => (root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');

function apply(theme) {
  root.setAttribute('data-theme', theme);
  const button = $('#themeToggle');
  const next = theme === 'dark' ? 'light' : 'dark';
  button.setAttribute('aria-label', `Switch to ${next} theme`);
  button.querySelector('use').setAttribute('href', theme === 'dark' ? '#i-sun' : '#i-moon');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0d1321' : '#f4f6f9');
  emit('theme', theme);
}

export function toggleTheme() {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  setTheme(next);
  apply(next);
}

export function initTheme() {
  apply(currentTheme());
  $('#themeToggle').addEventListener('click', toggleTheme);
  // Follow the operating system until the person picks a theme themselves.
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const follow = (event) => { if (!getTheme()) apply(event.matches ? 'dark' : 'light'); };
  if (media.addEventListener) media.addEventListener('change', follow);
}
