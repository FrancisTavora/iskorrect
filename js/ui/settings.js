// Settings screen: look, on-device AI, opening a reviewer file, how it works.
import { store } from '../store.js';
import { h } from './util.js';
import { icon } from './icons.js';
import { setTop } from './chrome.js';
import { aiReady } from '../ai.js';
import { openFilesButton } from './library.js';

export function applyTheme() {
  const t = store.getTheme();
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', t);
  for (const m of document.querySelectorAll('meta[name=theme-color]')) {
    const dark = t === 'auto' ? /dark/.test(m.media) : t === 'dark';
    m.content = dark ? '#10141d' : '#ffffff';
  }
}

export function render(el) {
  setTop({ title: 'Settings', back: '#/' });
  const theme = store.getTheme();
  el.replaceChildren(h('div', { class: 'screen' },
    h('h1', {}, 'Settings'),
    h('section', { class: 'card' }, h('h2', {}, 'Look'),
      h('div', { class: 'seg', role: 'group', 'aria-label': 'Look' }, [['auto', 'Same as phone'], ['light', 'Light'], ['dark', 'Dark']].map(([v, t]) =>
        h('button', { type: 'button', class: v === theme ? 'on' : '', 'aria-pressed': String(v === theme), onclick: () => { store.setTheme(v); applyTheme(); render(el); } }, t)))),
    h('section', { class: 'card' }, h('h2', {}, 'Open a reviewer file'),
      h('p', { class: 'muted small' }, 'A file a classmate sent you or one you saved before (.json), or an interactive HTML reviewer (.html).'),
      openFilesButton(() => { location.hash = '#/'; })),
    h('a', { class: 'card linkrow', href: '#/ai' }, icon('spark'),
      h('span', {}, h('b', {}, 'On-device AI: ' + (aiReady() ? 'on' : 'off')), h('span', { class: 'muted small' }, 'Optional, free and private. Adds short summaries and traps.')), icon('next', 18)),
    h('section', { class: 'card' }, h('h2', {}, 'Your data'),
      h('p', { class: 'muted small' }, 'Everything stays on this device: files, reviewers and progress. There is no account, so clearing your browser’s data deletes them. To keep a copy, open a reviewer, tap ⋯, then "Save as a file".'))));
}
