// Learn tab: Focus callout, then per topic TL;DR, explanation, step demos, edge cases, remember, T/F traps.
import { h } from './util.js';
import { stepper } from './steps.js';
import { rich } from './rich.js';
import { studyTopics } from '../mastery.js';
import { skillsFor, coreQuestions, formulasFor } from '../solve/skills.js';
import { toolDemo, textbookNote } from './demo.js';
import { startQuick } from './quizstart.js';

export const id = 'learn';
export const label = 'Learn';
export const icon = '📖';
export const hasContent = (p) => p.topics.some((t) => t.tldr || t.body || t.edgeCases.length || t.remember.length || t.traps.length);

function trap(t) {
  const fb = h('div', { class: 'fb', hidden: '' });
  const btn = h('button', { class: 'btn small', 'aria-expanded': 'false', onclick: () => {
    const show = fb.hasAttribute('hidden');
    fb.toggleAttribute('hidden', !show);
    btn.setAttribute('aria-expanded', String(show));
    btn.textContent = show ? 'Hide answer' : 'Tap to reveal';
  } }, 'Tap to reveal');
  fb.append(h('strong', { class: t.answer ? 'ok' : 'bad' }, t.answer ? 'True. ' : 'False. '), t.why || '');
  return h('li', { class: 'trap' }, h('div', {}, '“' + t.statement + '”'), btn, fb);
}

const formulas = (rows) => h('dl', { class: 'fsheet' }, rows.map((f) => [h('dt', {}, f.name), h('dd', {}, h('b', {}, f.formula), f.note && h('span', { class: 'muted small' }, f.note))]));
const list = (items) => h('ul', {}, items.map((x) => h('li', {}, x)));

export function render(el, pack, ctx, open = '') {
  const canQuiz = new Set((pack.settings?.hiddenTabs || []).includes('practice') ? [] : studyTopics(pack).map((t) => t.id));
  const focus = (pack.settings?.focus?.length ? pack.settings.focus : pack.focus || []).map((i) => pack.topics.find((t) => t.id === i)).filter(Boolean);
  const kids = [];
  if (focus.length && !open) {
    kids.push(h('div', { class: 'card callout' }, h('h2', {}, 'Focus on these first'),
      h('ul', {}, focus.map((t) => h('li', {}, h('a', { href: '#t-' + t.id, onclick: (e) => { e.preventDefault(); const d = document.getElementById('t-' + t.id); if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } } }, t.title), t.tldr ? ': ' + t.tldr : '')))));
  }
  const hidden = new Set(pack.settings?.hidden || []);
  const shown = pack.topics.filter((t) => hasContent({ topics: [t] }));
  const skills = skillsFor(pack.topics);
  const sheet = formulasFor(skills.filter((s) => !hidden.has(s.topic.id)));
  if (sheet.length && !open) kids.push(h('details', { class: 'card topic' }, h('summary', {}, h('span', { class: 'ttl' }, 'Formula sheet'), h('span', { class: 'chip' }, String(sheet.length))), h('p', { class: 'muted small' }, 'Standard textbook versions. If your teacher writes one differently, follow your teacher.'), formulas(sheet)));
  const card = (t) => {
    const d = h('details', { class: 'card topic', id: 't-' + t.id });
    d.append(h('summary', {}, h('span', { class: 'ttl' }, t.title), focus.includes(t) && h('span', { class: 'chip' }, 'Focus')));
    // Filled in when first opened: a book can have hundreds of long topics.
    const fill = () => {
      if (d.childElementCount > 1) return;
      if (t.pages) d.append(h('div', { class: 'muted small' }, 'From ' + t.pages));
      if (t.tldr) d.append(h('div', { class: 'tldr' }, h('strong', {}, 'TL;DR '), t.tldr, t.tldrAuto && h('span', { class: 'muted small' }, ' (auto)')));
      if (t.body) d.append(h('h3', {}, 'The full picture'), rich(t.body));
      if (t.steps.length) d.append(h('h3', {}, 'Step by step'), ...t.steps.map((l) => h('div', {}, l.title && h('h4', {}, l.title), stepper(l))));
      const mine = skills.filter((s) => s.topic === t);
      const watch = mine.filter((s) => s.input).map((s) => toolDemo({ tool: s.skill.tool, input: s.input }, s.skill.name)).filter(Boolean);
      if (watch.length) d.append(h('h3', {}, 'Watch it work'), h('p', { class: 'muted small' }, 'Step through an example, then type your own.'), ...watch);
      if (t.edgeCases.length) d.append(h('h3', {}, 'Every edge case'), list(t.edgeCases));
      if (t.remember.length) d.append(h('h3', {}, 'Remember for the exam'), h('div', { class: 'callout inner' }, list(t.remember)));
      if (t.traps.length) d.append(h('h3', {}, 'True or false traps'), h('ul', { class: 'list' }, t.traps.map(trap)));
      const mySheet = formulasFor(mine);
      if (mySheet.length) d.append(h('h3', {}, 'Formulas'), formulas(mySheet));
      const basics = coreQuestions(mine);
      if (basics.length) {
        d.append(h('details', { class: 'demo' }, h('summary', {}, 'Textbook basics'), textbookNote(basics[0]),
          list(basics.filter((q) => q.type === 'tf' && q.answer).map((q) => q.prompt)),
          h('dl', { class: 'qa' }, basics.filter((q) => q.type === 'mc').map((q) => [h('dt', {}, q.prompt), h('dd', {}, q.right)]))));
      }
      if (canQuiz.has(t.id)) d.append(h('button', { class: 'btn primary learn-quiz', type: 'button', onclick: () => startQuick(pack, t.id) }, 'Quiz me on this'));
    };
    d.addEventListener('toggle', () => { if (d.open) fill(); });
    d.querySelector('summary').addEventListener('click', fill);
    if (t.id === open || (!open && (focus.includes(t) || shown.length === 1))) { fill(); d.open = true; }
    return d;
  };
  kids.push(...shown.filter((t) => !hidden.has(t.id)).map(card));
  const out = shown.filter((t) => hidden.has(t.id));
  if (out.length) kids.push(h('details', { class: 'not-covered' }, h('summary', { class: 'muted' }, 'Not covered (' + out.length + ')'), out.map(card)));
  el.replaceChildren(...kids);
  if (open) document.getElementById('t-' + open)?.scrollIntoView({ block: 'start' });
}
