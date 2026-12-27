// One reviewer: overview, study tabs (only those it has content for), quiz.
import { store } from '../store.js';
import * as overview from './overview.js';
import * as learn from './learn.js';
import * as practice from './practice.js';
import * as flashcards from './flashcards.js';
import * as steps from './steps.js';
import * as written from './written.js';
import * as classmates from './classmates.js';
import * as exams from './exams.js';
import * as tools from './tools.js';
import { h } from './util.js';
import { setTop, setTabs, iconButton } from './chrome.js';
import { optionsPanel } from './options.js';
import { normalizeSettings } from '../schema.js';
import { packMenu } from './manage.js';
import * as tweakbox from './tweakbox.js'; // Phase 5
import { renderReviewerTools } from './ai-settings.js'; // Phase 7

export const MODULES = [exams, learn, practice, flashcards, tools, steps, written, classmates];
const IN_BAR = 4; // tabs next to Overview; the rest are on the overview
const SHORT = { flashcards: 'Cards', classmates: 'Classmates' };
const QUIZ = { custom: 'Custom quiz', mock: 'Mock exam', quiz: 'Quiz' }; // screens under Practice

export function render(el, id, tab, arg) {
  const pack = store.get(id);
  if (!pack) {
    el.replaceChildren(h('div', { class: 'card empty' }, h('h2', {}, 'Reviewer not found'), h('p', { class: 'muted' }, 'It may have been deleted from this device.'), h('a', { class: 'btn primary', href: '#/' }, 'Go home')));
    return;
  }
  const base = '#/r/' + encodeURIComponent(id);
  const reload = () => render(el, id, tab, arg);
  const ctx = { store, reload };
  const hidden = pack.settings?.hiddenTabs || [];
  let mods = MODULES.filter((m) => m.hasContent(pack) && !hidden.includes(m.id));
  // Tools also holds the step lists, so there is one place to walk through things.
  if (mods.includes(tools)) { mods = mods.filter((m) => m !== steps); if (tab === 'steps') tab = 'tools'; }
  const seen = store.getProgress(id);
  try { store.setProgress(id, { ...seen, seen: new Date().toISOString() }); } catch { /* full: only the order on Home suffers */ }

  if (tab === 'quiz') { setTabs(null); practice.renderQuiz(el, pack, ctx); return; }

  const active = mods.find((m) => m.id === tab);
  const title = tab === 'customize' ? 'Customize' : QUIZ[tab] || (active ? active.label : '');
  const menu = iconButton('more', 'Options', { onclick: () => packMenu(store.get(id), { onChange: reload, onDelete: () => { location.hash = '#/'; } }) });
  setTop({ title, back: QUIZ[tab] ? base + '/practice' : title ? base : '#/', actions: tab === 'customize' ? [] : [menu] });

  const bar = mods.slice(0, IN_BAR);
  const on = QUIZ[tab] ? 'practice' : active?.id;
  setTabs([{ icon: 'home', label: 'Overview', href: base, on: !on || !bar.some((m) => m.id === on) },
    ...bar.map((m) => ({ icon: m.id, label: SHORT[m.id] || m.label, href: base + '/' + m.id, on: m.id === on }))]);

  const body = h('div', { class: 'screen', id: 'module' });
  el.replaceChildren(body);
  if (tab === 'customize') customize(body, pack, ctx, base);
  else if (tab === 'custom' || tab === 'mock') practice.renderSetup(body, pack, ctx, tab);
  else if (active) active.render(body, pack, ctx, arg);
  else overview.render(body, pack, ctx, mods);
}

function customize(el, pack, ctx, base) {
  const tweak = h('div', {});
  const opts = h('div', { class: 'card' });
  const ai = h('div', {}); // shows only when on-device AI is on
  el.replaceChildren(
    h('p', { class: 'muted' }, 'Changes apply to every quiz in this reviewer.'),
    tweak, opts, ai,
    h('div', { class: 'row' }, h('a', { class: 'btn', href: base }, 'Done')));
  tweakbox.render(tweak, pack, ctx);
  const state = normalizeSettings(pack.settings, new Set(pack.topics.map((t) => t.id)));
  opts.append(h('h2', {}, 'Or choose'), optionsPanel(state, { pack, onChange: () => {
    pack = tweakbox.saveSettings(ctx, pack, structuredClone(state)) || { ...pack, settings: structuredClone(state) };
    tweakbox.render(tweak, pack, ctx);
  } }).el);
  renderReviewerTools(ai, pack, ctx);
}
