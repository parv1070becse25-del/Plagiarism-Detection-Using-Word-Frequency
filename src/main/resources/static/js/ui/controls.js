/** Accessible tabs, segmented radio groups and the menu button. */

/**
 * Tabs with arrow-key navigation (WAI-ARIA tabs pattern, automatic activation).
 * Returns { select(id), selected() }.
 */
export function setupTabs(tablist, onChange = () => {}) {
  const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
  const select = (tab, focus = false) => {
    if (typeof tab === 'string') tab = tabs.find((t) => t.id === `tab-${tab}`) || tabs[0];
    tabs.forEach((t) => {
      const active = t === tab;
      t.setAttribute('aria-selected', String(active));
      t.tabIndex = active ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !active;
    });
    if (focus) tab.focus();
    onChange(tab.id.replace('tab-', ''));
  };
  tablist.addEventListener('click', (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (tab) select(tab);
  });
  tablist.addEventListener('keydown', (event) => {
    const index = tabs.indexOf(document.activeElement);
    if (index < 0) return;
    const moves = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 };
    if (!(event.key in moves)) return;
    event.preventDefault();
    select(tabs[(moves[event.key] + tabs.length) % tabs.length], true);
  });
  return {
    select,
    selected: () => (tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0]).id.replace('tab-', ''),
  };
}

/**
 * A row of role="radio" buttons. `attr` is the data attribute holding each value.
 * Returns { value(), set(value) }.
 */
export function setupSegmented(group, attr, onChange = () => {}) {
  const buttons = Array.from(group.querySelectorAll('[role="radio"]'));
  const set = (value, notify = true) => {
    buttons.forEach((b) => {
      const on = b.dataset[attr] === value;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    if (notify) onChange(value);
  };
  group.addEventListener('click', (event) => {
    const button = event.target.closest('[role="radio"]');
    if (button) set(button.dataset[attr]);
  });
  group.addEventListener('keydown', (event) => {
    const index = buttons.indexOf(document.activeElement);
    if (index < 0 || !['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
    const next = buttons[(index + step + buttons.length) % buttons.length];
    set(next.dataset[attr]);
    next.focus();
  });
  const initial = buttons.find((b) => b.getAttribute('aria-checked') === 'true') || buttons[0];
  set(initial.dataset[attr], false);
  return {
    value: () => (buttons.find((b) => b.getAttribute('aria-checked') === 'true') || buttons[0]).dataset[attr],
    set,
  };
}

/** Menu button: toggles a menu, closes on outside click or Escape, arrow keys move between items. */
export function setupMenu(button, menu) {
  const items = () => Array.from(menu.querySelectorAll('[role="menuitem"]'));
  const close = (focusButton = false) => {
    if (menu.hidden) return;
    menu.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (focusButton) button.focus();
  };
  const open = () => {
    menu.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    items()[0].focus();
  };
  button.addEventListener('click', () => (menu.hidden ? open() : close()));
  menu.addEventListener('click', (event) => { if (event.target.closest('[role="menuitem"]')) close(); });
  menu.addEventListener('keydown', (event) => {
    const list = items();
    const index = list.indexOf(document.activeElement);
    if (event.key === 'Escape') { event.preventDefault(); close(true); }
    if (event.key === 'ArrowDown') { event.preventDefault(); list[(index + 1) % list.length].focus(); }
    if (event.key === 'ArrowUp') { event.preventDefault(); list[(index - 1 + list.length) % list.length].focus(); }
    if (event.key === 'Tab') close();
  });
  document.addEventListener('click', (event) => {
    if (!menu.hidden && !menu.contains(event.target) && !button.contains(event.target)) close();
  });
  return { close };
}
