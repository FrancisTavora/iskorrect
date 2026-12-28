// The frame around every screen: the top bar and the bottom tab bar.
import { h } from './util.js';
import { icon } from './icons.js';

const top = () => document.getElementById('top');
const tabs = () => document.getElementById('tabs');

// back: a hash to go to, close: true shows ✕ instead of ‹, actions: extra buttons
export function setTop({ title = '', back = '', close = false, actions = [] } = {}) {
  top().replaceChildren(
    back ? h('a', { class: 'iconbtn', href: back, 'aria-label': close ? 'Close' : 'Back' }, icon(close ? 'close' : 'back')) : h('a', { class: 'brand', href: '#/' }, 'iskorrect'),
    h('div', { class: 'top-title' }, title),
    h('div', { class: 'top-actions' }, actions.filter(Boolean)));
  document.title = title ? title + ' · iskorrect' : 'iskorrect';
}

export const iconButton = (name, label, attrs) => h('button', { class: 'iconbtn', type: 'button', 'aria-label': label, ...attrs }, icon(name));
export const settingsLink = () => h('a', { class: 'iconbtn', href: '#/settings', 'aria-label': 'Settings' }, icon('settings'));

// items: [{ icon, label, href, on }] or null to hide the bar
export function setTabs(items) {
  const el = tabs();
  el.hidden = !items || items.length < 2;
  document.body.classList.toggle('has-tabs', !el.hidden);
  el.replaceChildren(...(items || []).map((t) => h('a', { href: t.href, class: t.on ? 'on' : '', 'aria-current': t.on ? 'page' : null }, icon(t.icon), h('span', {}, t.label))));
}
