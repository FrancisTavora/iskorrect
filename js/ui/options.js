// Question options: what to ask, how much, how hard. The defaults are fine
// untouched. Used when making a reviewer, on Customize, and for the chatbot
// prompt. The panel edits `state` (the shape of pack.settings) in place.
//
//   optionsPanel(state, { pack, bot, onChange }) -> { el }
//     pack: shows its topics (skip, normal, more). null while making one.
//     bot:  also shows how the chatbot should explain (state.style, .lang, .only)
//   applyOptions(pack, state) -> a pack with those settings
import { DEFAULT_SETTINGS, QUESTION_TYPES, ASK_ABOUT, normalizeSettings } from '../schema.js';
import { questionPool } from '../questions.js';
import { h } from './util.js';

const COUNTS = [10, 20, 30, 50];
const HELP = {
  term: 'What a word means',
  fact: 'True statements and blanks',
  list: 'Types, parts, comparisons',
  steps: 'What comes next',
  trap: 'Sound right but are not',
  solve: 'New numbers each time, answers computed',
  core: 'Known facts about a method in your notes',
};

export const newOptions = () => normalizeSettings(DEFAULT_SETTINGS);

export function applyOptions(pack, state) {
  const { types, kinds, choices, count, difficulty } = normalizeSettings(state);
  return { ...pack, settings: { ...pack.settings, types, kinds, choices, count, difficulty } };
}

export function optionsPanel(state, { pack = null, bot = false, onChange = () => {} } = {}) {
  for (const [k, v] of Object.entries(newOptions())) state[k] ??= v;
  const note = h('p', { class: 'muted small opt-note', role: 'status' });
  let uid = 0;

  // One row of buttons where exactly one is on.
  function pick(label, options, get, set, { row = false, help = '' } = {}) {
    const id = 'opt-' + (bot ? 'b' : pack ? 'p' : 'n') + ++uid;
    const buttons = options.map(([v, text]) => h('button', { type: 'button', onclick: () => { if (set(v) === false) return; draw(); changed(); } }, text));
    const draw = () => buttons.forEach((b, i) => { const on = options[i][0] === get(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    draw();
    const seg = h('div', { class: 'seg', role: 'group', 'aria-labelledby': id }, buttons);
    return row
      ? h('div', { class: 'opt-row' }, h('div', { class: 'opt-name', id }, label, help && h('span', { class: 'muted small' }, help)), seg)
      : h('div', {}, h('div', { class: 'pq-label', id }, label), seg);
  }

  // Off, normal or more. The last one that is on cannot be turned off.
  const LEVELS = [[0, 'Off'], [1, 'Some'], [3, 'More']];
  const level = (w) => (w > 1 ? 3 : w > 0 ? 1 : 0);
  function weights(map, key, label, help, keys) {
    return pick(label, LEVELS, () => level(map()[key]), (v) => {
      if (v === 0 && !keys.some((k) => k !== key && map()[k] > 0)) { say('Keep at least one on.'); return false; }
      map()[key] = v;
    }, { row: true, help });
  }
  const say = (t) => { note.textContent = t; };

  function changed() {
    if (pack) {
      const n = questionPool(pack, state).length;
      say(n === 0 ? 'No questions fit these options. Turn something back on.' : n < state.count ? 'This reviewer has ' + n + ' question' + (n === 1 ? '' : 's') + ' that fit these options.' : '');
    } else say('');
    onChange(state);
  }

  const types = Object.keys(QUESTION_TYPES).filter((t) => !bot || t !== 'order');
  const kinds = Object.keys(ASK_ABOUT);
  const counts = COUNTS.includes(state.count) ? COUNTS : [...COUNTS, state.count].sort((a, b) => a - b);

  const el = h('div', { class: 'opts-panel' },
    pick('How many questions', counts.map((n) => [n, String(n)]), () => state.count, (v) => { state.count = v; }),
    pick('Difficulty', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], () => state.difficulty, (v) => { state.difficulty = v; }),
    bot && pick('Explain it', [['simple', 'Very simply'], ['normal', 'Normal'], ['full', 'In depth']], () => state.style || 'normal', (v) => { state.style = v; }),
    bot && pick('Language', [['en', 'English'], ['taglish', 'Taglish']], () => state.lang || 'en', (v) => { state.lang = v; }),
    h('div', { class: 'pq-label' }, 'Question types'),
    types.map((t) => weights(() => state.types, t, QUESTION_TYPES[t], '', types)),
    h('details', { class: 'opt-topics', open: kinds.some((k) => state.kinds[k] !== 1) || state.choices > 0 }, h('summary', {}, 'More choices'),
      h('div', { class: 'pq-label' }, 'Ask about'),
      kinds.map((k) => weights(() => state.kinds, k, ASK_ABOUT[k], HELP[k], kinds)),
      pick('Choices in multiple choice', [[0, 'Auto'], [3, '3'], [4, '4'], [5, '5']], () => state.choices, (v) => { state.choices = v; })),
    pack && pack.topics.length > 1 && topics(),
    note);
  return { el };

  function topics() {
    const ids = pack.topics.map((t) => t.id);
    const get = (id) => (state.hidden.includes(id) ? 0 : state.focus.includes(id) ? 3 : 1);
    const label = () => (state.hidden.length ? ids.length - state.hidden.length + ' of ' + ids.length + ' topics' : 'All ' + ids.length + ' topics') + (state.focus.length ? ', more on ' + state.focus.length : '');
    const sum = h('summary', {}, label());
    return h('div', {}, h('div', { class: 'pq-label' }, 'Topics'),
      h('details', { class: 'opt-topics' }, sum, pack.topics.map((t) => pick(t.title, [[0, 'Skip'], [1, 'Some'], [3, 'More']], () => get(t.id), (v) => {
        if (v === 0 && ids.every((x) => x === t.id || state.hidden.includes(x))) { say('Keep at least one topic.'); return false; }
        state.hidden = state.hidden.filter((x) => x !== t.id).concat(v === 0 ? t.id : []);
        state.focus = state.focus.filter((x) => x !== t.id).concat(v === 3 ? t.id : []);
        sum.textContent = label();
      }, { row: true }))));
  }
}
