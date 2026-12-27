// A panel that slides up from the bottom: menus, a topic, small forms.
// Closes with ✕, Esc, a tap outside, or when the screen changes.
import { h } from './util.js';
import { icon } from './icons.js';

export function openSheet(title, ...kids) {
  document.querySelector('dialog.sheet')?.close();
  const d = h('dialog', { class: 'sheet', 'aria-label': title });
  const close = () => d.close();
  d.append(
    h('div', { class: 'sheet-top' }, h('h2', {}, title), h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Close', onclick: close }, icon('close'))),
    ...kids.flat().filter(Boolean));
  d.addEventListener('click', (e) => { if (e.target === d) close(); });
  d.addEventListener('close', () => { removeEventListener('hashchange', close); d.remove(); });
  addEventListener('hashchange', close);
  document.body.append(d);
  d.showModal();
  return { el: d, close };
}

// items: [{ icon, text, note, href | run, danger }]
export function openMenu(title, items) {
  let s = null;
  s = openSheet(title, h('div', { class: 'menu' }, items.filter(Boolean).map((x) => {
    const kids = [icon(x.icon), h('span', {}, x.text, x.note && h('span', { class: 'muted small' }, x.note))];
    const cls = 'menu-item' + (x.danger ? ' danger' : '');
    return x.href
      ? h('a', { class: cls, href: x.href, onclick: () => s.close() }, kids)
      : h('button', { class: cls, type: 'button', onclick: () => { s.close(); x.run(); } }, kids);
  })));
  return s;
}
