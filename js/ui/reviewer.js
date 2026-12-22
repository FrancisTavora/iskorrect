// Reviewer screen: header + tab bar showing only modules the pack has content for.
import { store } from '../store.js';
import * as learn from './learn.js';
import * as practice from './practice.js';
import * as flashcards from './flashcards.js';
import * as steps from './steps.js';
import * as written from './written.js';
import * as classmates from './classmates.js';
import * as exams from './exams.js';
import * as tools from './tools.js';
import { h } from './util.js';
import { shareOne } from './library.js';
import * as tweakbox from './tweakbox.js'; // Phase 5
import { renderReviewerTools } from './ai-settings.js'; // Phase 7

// Phases 3 to 5 replace the placeholder files; this list stays the same.
export const MODULES = [exams, learn, practice, flashcards, steps, tools, written, classmates];

const coverText = (p) => '🎯 ' + (p.settings.hidden.length ? 'Covers ' + (p.topics.length - p.settings.hidden.length) + ' of ' + p.topics.length + ' topics' : 'Covers all ' + p.topics.length + ' topics') + ' · Change';

export function render(el, id, tab) {
  const pack = store.get(id);
  if (!pack) {
    el.replaceChildren(h('div', { class: 'screen' }, h('div', { class: 'card empty' }, h('h2', {}, 'Reviewer not found'), h('p', { class: 'muted' }, 'It may have been deleted from this device.'), h('a', { class: 'btn primary', href: '#/' }, 'Back to library'))));
    return;
  }
  const hidden = pack.settings?.hiddenTabs || [];
  const mods = MODULES.filter((m) => m.hasContent(pack) && !hidden.includes(m.id));
  const active = mods.find((m) => m.id === tab) || mods[0];
  const body = h('div', { class: 'module', id: 'module' });
  const tweak = h('div', { class: 'tweak-slot' }); // Phase 5: tweak box
  const ai = h('div', { class: 'ai-slot' }); // Phase 7: shows only when on-device AI is on
  const nav = h('nav', { class: 'tabs', 'aria-label': 'Sections' }, mods.map((m) =>
    h('a', { href: '#/r/' + id + '/' + m.id, class: m === active ? 'on' : '', 'aria-current': m === active ? 'page' : null }, h('span', { 'aria-hidden': 'true' }, m.icon), m.label)));
  el.replaceChildren(h('div', { class: 'screen' },
    h('div', { class: 'head' }, h('div', {}, h('h1', {}, pack.title), pack.subject && h('div', { class: 'muted small' }, pack.subject),
      h('div', { class: 'row small' }, pack.topics.length > 1 && h('a', { class: 'cover-link', href: '#/cover/' + id }, coverText(pack)), h('a', { class: 'cover-link', href: '#/add/' + id }, '+ Add files'))),
      h('button', { class: 'btn small', onclick: () => shareOne(pack) }, 'Share')),
    tweak, ai, nav, body));
  tweakbox.render(tweak, pack, { store, reload: () => render(el, id, tab) }); // Phase 5
  renderReviewerTools(ai, pack, { store, reload: () => render(el, id, tab) }); // Phase 7
  if (!active) { body.append(h('div', { class: 'card empty' }, h('p', { class: 'muted' }, 'This reviewer has nothing to show yet.'))); return; }
  active.render(body, pack, { store, reload: () => render(el, id, tab) });
}
