// Flashcards tab: term cards, topic filter, got it / again, progress saved per pack.
import { h } from './util.js';
import { cardsFor } from '../solve/skills.js';
import { strictTerm, soundTerm } from '../quality.js';
import { shuffle } from '../engine.js';

export const id = 'flashcards';
export const label = 'Flashcards';
export const icon = '🗂';
export const hasContent = (p) => p.topics.some((t) => t.terms.length) || cardsFor(p.topics).length > 0;

export function render(el, pack, ctx) {
  const store = ctx.store;
  const key = (t, c) => t.id + '::' + c.term;
  const skip = new Set(pack.settings?.hidden || []); // topics the exam does not cover
  const extra = cardsFor(pack.topics);
  // text read out of a file is judged harder than notes someone typed
  const ok = (t) => (c) => (t.pages ? strictTerm : soundTerm)(c.term, c.def);
  const all = pack.topics.filter((t) => !skip.has(t.id)).flatMap((t) => [...t.terms.filter(ok(t)), ...extra.filter((c) => c.topic === t.id)].map((c) => ({ ...c, topic: t.id, topicTitle: t.title, k: key(t, c) })));
  const load = () => store.getProgress(pack.id).flashcards || {};
  const save = (k, v) => { const p = store.getProgress(pack.id); p.flashcards = { ...(p.flashcards || {}), [k]: v }; store.setProgress(pack.id, p); };
  let topic = 'all', onlyAgain = all.some((c) => load()[c.k] === 'got') && all.some((c) => load()[c.k] !== 'got'), flipped = false, order = 0, idx = 0;
  const root = h('div', {});
  el.replaceChildren(root);

  const deck = () => {
    const st = load();
    let d = all.filter((c) => topic === 'all' || c.topic === topic);
    if (onlyAgain) d = d.filter((c) => st[c.k] !== 'got');
    return shuffle(d, pack.id + ':fc:' + order);
  };
  const draw = () => {
    const st = load();
    const scope = all.filter((c) => topic === 'all' || c.topic === topic);
    const got = scope.filter((c) => st[c.k] === 'got').length;
    const d = deck();
    if (idx >= d.length) idx = 0;
    const c = d[idx];
    const sel = h('select', { 'aria-label': 'Filter by topic', onchange: (e) => { topic = e.target.value; idx = 0; flipped = false; draw(); } },
      h('option', { value: 'all' }, 'All topics'), pack.topics.filter((t) => all.some((c) => c.topic === t.id)).map((t) => h('option', { value: t.id, selected: t.id === topic }, t.title)));
    const bar = h('div', { class: 'fc-bar' }, sel,
      h('label', { class: 'tool-check small' }, h('input', { type: 'checkbox', checked: onlyAgain, onchange: (e) => { onlyAgain = e.target.checked; idx = 0; flipped = false; draw(); } }), 'Skip cards I know'));
    const foot = h('div', { class: 'row fc-foot' },
      h('button', { class: 'btn small', type: 'button', onclick: () => { order++; idx = 0; flipped = false; draw(); } }, 'Shuffle'),
      got > 0 && h('button', { class: 'btn small', type: 'button', onclick: () => { if (!confirm('Mark every card as not known yet?')) return; const p = store.getProgress(pack.id); delete p.flashcards; store.setProgress(pack.id, p); idx = 0; draw(); } }, 'Start over'));
    const prog = h('div', {}, h('div', { class: 'muted small' }, 'You know ' + got + ' of ' + scope.length),
      h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': scope.length, 'aria-valuenow': got }, h('span', { style: 'width:' + (scope.length ? Math.round(100 * got / scope.length) : 0) + '%' })));
    if (!c) { root.replaceChildren(bar, prog, h('div', { class: 'card empty' }, h('h2', {}, 'You know them all'), h('p', { class: 'muted' }, 'Nothing left in this set.')), foot); return; }
    const mark = (v) => { save(c.k, v); flipped = false; if (v === 'got' && onlyAgain) draw(); else { idx = (idx + 1) % Math.max(deck().length, 1); draw(); } };
    const flip = () => { flipped = !flipped; draw(); };
    const card = h('button', { class: 'fcard' + (flipped ? ' back' : ''), onclick: flip, 'aria-label': flipped ? 'Answer: ' + c.def + '. Tap to flip back' : 'Question: ' + c.term + '. Tap to flip' },
      h('span', { class: 'muted small' }, c.topicTitle + (st[c.k] === 'got' ? ' ✓' : '')),
      h('span', { class: 'big' + ((flipped ? c.def : c.term).length > 60 ? ' long' : '') }, flipped ? c.def : c.term),
      h('span', { class: 'muted small' }, flipped ? 'Tap to flip back' : 'Tap to flip'));
    root.replaceChildren(bar, prog, h('div', { class: 'muted small ctr' }, (idx + 1) + ' / ' + d.length), card,
      h('div', { class: 'row two' },
        h('button', { class: 'btn', disabled: !flipped ? '' : null, onclick: () => mark('again') }, 'Not yet'),
        h('button', { class: 'btn primary', disabled: !flipped ? '' : null, onclick: () => mark('got') }, 'I know it')),
      h('p', { class: 'muted small ctr' }, flipped ? '' : 'Say the answer first, then flip.'), foot);
  };
  draw();
}
