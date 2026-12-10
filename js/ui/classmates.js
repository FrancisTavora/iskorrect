// From classmates tab: recalled questions, labeled as reconstructed.
import { h } from './util.js';
import { answerText } from '../engine.js';

export const id = 'classmates';
export const label = 'From classmates';
export const icon = '👥';
export const hasContent = (p) => p.questions.some((q) => q.source === 'classmate');

export function render(el, pack) {
  const qs = pack.questions.filter((q) => q.source === 'classmate');
  el.replaceChildren(
    h('div', { class: 'card callout' }, h('strong', {}, 'Reconstructed from memory. '), 'These were recalled by classmates, so wording and answers may be off. Use them to see the style, and double-check with your notes.'),
    ...qs.map((q, n) => {
      const ans = h('div', { class: 'fb', hidden: '' }, h('strong', {}, 'Answer: '), answerText(q), q.why && h('p', { class: 'muted' }, q.why));
      const btn = h('button', { class: 'btn small', 'aria-expanded': 'false', onclick: () => {
        const show = ans.hasAttribute('hidden'); ans.toggleAttribute('hidden', !show); btn.setAttribute('aria-expanded', String(show)); btn.textContent = show ? 'Hide answer' : 'Show answer';
      } }, 'Show answer');
      return h('section', { class: 'card' }, h('div', { class: 'row' }, h('span', { class: 'chip' }, 'Reconstructed'), h('span', { class: 'muted small' }, 'Q' + (n + 1) + ' · ' + (pack.topics.find((t) => t.id === q.topic)?.title || ''))),
        h('p', {}, q.prompt),
        q.options?.length && h('ul', {}, q.options.map((o) => h('li', {}, o))),
        q.type === 'order' && q.items?.length && h('p', { class: 'muted small' }, 'Put in order.'),
        btn, ans);
    }));
}
