// A reviewer's front page: what to do next, how each topic is going, and
// every other way to study it.
import { topicLevels, countLevels, weakestFirst, countdown } from '../mastery.js';
import { h } from './util.js';
import { icon } from './icons.js';
import { openSheet } from './sheet.js';
import { dateSheet } from './manage.js';
import { nextAction, startQuick } from './quizstart.js';
import { levelBar, levelLegend, levelPill } from './levels.js';
import * as tabLearn from './learn.js';

const NOTE = {
  learn: 'Read each topic, short version first', practice: 'Quizzes and mock exams', flashcards: 'Key terms, front and back', exams: 'Past exams to answer',
  steps: 'Walk through processes in order', tools: 'Type your own problem, see every step', written: 'Essay prompts with model answers', classmates: 'Questions classmates remember',
};
const SHOW = 6;

export function render(el, pack, ctx, mods) {
  const base = '#/r/' + encodeURIComponent(pack.id) + '/';
  const prog = ctx.store.getProgress(pack.id);
  const canQuiz = mods.some((m) => m.id === 'practice');
  const levels = topicLevels(pack, prog);
  const n = countLevels(levels);
  const tried = levels.length > 0 && n.new < levels.length;
  const next = canQuiz || !mods.length || pack.exams?.length ? nextAction(pack, prog) : { title: 'Pick up where you like', text: '', button: 'Open ' + mods[0].label, run: () => { location.hash = base + mods[0].id; } };
  const soon = countdown(pack.exam?.date);

  const kids = [
    h('div', { class: 'ov-head' }, h('h1', {}, pack.title),
      h('div', { class: 'row small' }, pack.subject && h('span', { class: 'muted' }, pack.subject),
        h('button', { class: 'chipbtn' + (soon ? ' on' : ''), type: 'button', onclick: () => dateSheet(pack, ctx.reload) }, icon('calendar', 16), soon || (pack.exam?.date ? 'Exam done. Set a new date' : 'Set exam date')))),
    mods.length > 0 && h('section', { class: 'pad-card' }, h('div', { class: 'pad-from' }, 'Next'), h('h2', {}, next.title), next.text && h('p', {}, next.text),
      h('button', { class: 'btn primary', type: 'button', onclick: next.run }, next.button)),
    !mods.length && h('div', { class: 'card empty' }, h('p', { class: 'muted' }, 'Nothing to study here yet, or every tab is hidden.'), h('a', { class: 'btn', href: base + 'customize' }, 'Customize')),
  ];

  if (levels.length && canQuiz) {
    const list = h('ul', { class: 'card rows' });
    const sorted = tried ? weakestFirst(levels) : levels;
    const row = (t) => h('li', {}, h('button', { class: 'rowbtn', type: 'button', onclick: () => topicSheet(t) }, h('span', { class: 'rowbtn-t' }, t.title), tried && levelPill(t.level), icon('next', 18)));
    const draw = (all) => list.replaceChildren(...sorted.slice(0, all ? undefined : SHOW).map(row),
      ...(!all && sorted.length > SHOW ? [h('li', {}, h('button', { class: 'rowbtn more', type: 'button', onclick: () => draw(true) }, 'Show all ' + sorted.length + ' topics'))] : []));
    draw(sorted.length <= SHOW + 1);
    const out = pack.settings.hidden.length;
    kids.push(h('section', {},
      h('div', { class: 'head' }, h('h2', {}, 'Topics'), pack.topics.length > 1 && h('a', { class: 'small', href: '#/cover/' + encodeURIComponent(pack.id) }, out ? 'Covers ' + (pack.topics.length - out) + ' of ' + pack.topics.length : 'What’s covered?')),
      tried && h('div', { class: 'ov-levels' }, levelBar(n), levelLegend(n)),
      list));
  }

  if (mods.length) {
    kids.push(h('section', {}, h('h2', {}, 'Ways to study'),
      h('div', { class: 'tiles' }, mods.map((m) => h('a', { class: 'tile', href: base + m.id }, icon(m.id), h('b', {}, m.label), h('span', { class: 'muted small' }, NOTE[m.id] || ''))))));
  }
  el.replaceChildren(...kids.filter(Boolean));

  function topicSheet(t) {
    const topic = pack.topics.find((x) => x.id === t.id);
    const canRead = mods.some((m) => m.id === 'learn') && tabLearn.hasContent({ topics: [topic] });
    const s = openSheet(t.title,
      h('div', { class: 'row' }, levelPill(t.level), t.percent != null && h('span', { class: 'muted small' }, t.percent + '% right lately')),
      topic.tldr && h('p', {}, topic.tldr),
      h('div', { class: 'row two' },
        canRead && h('a', { class: 'btn', href: base + 'learn/' + encodeURIComponent(t.id) }, 'Read it'),
        h('button', { class: 'btn primary', type: 'button', onclick: () => { if (startQuick(pack, t.id)) s.close(); } }, 'Quiz me on it')));
  }
}
