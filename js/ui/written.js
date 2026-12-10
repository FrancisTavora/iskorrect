// Written tab: essay and problem prompts, reveal model answer, "what to write for full points" checklist.
import { h } from './util.js';

export const id = 'written';
export const label = 'Written';
export const icon = '✍️';
export const hasContent = (p) => p.essays.length > 0;

export function render(el, pack, ctx) {
  const store = ctx.store;
  const topicName = (i) => pack.topics.find((t) => t.id === i)?.title;
  el.replaceChildren(...pack.essays.map((e, n) => {
    const saved = () => (store.getProgress(pack.id).written || {})[n] || { draft: '', checks: [] };
    const put = (patch) => { const p = store.getProgress(pack.id); p.written = { ...(p.written || {}), [n]: { ...saved(), ...patch } }; store.setProgress(pack.id, p); };
    const ta = h('textarea', { 'aria-label': 'Your answer', placeholder: 'Try writing your answer first…', oninput: (ev) => put({ draft: ev.target.value }) });
    ta.value = saved().draft;
    const ans = h('div', { hidden: '' },
      e.model && h('div', { class: 'callout inner' }, h('strong', {}, 'Model answer'), ...String(e.model).split('\n').filter(Boolean).map((l) => h('p', {}, l))),
      e.checklist?.length && h('div', {}, h('h3', {}, 'What to write for full points'),
        h('ul', { class: 'checks' }, e.checklist.map((c, k) => h('li', {}, h('label', {}, h('input', { type: 'checkbox', checked: saved().checks.includes(k), onchange: (ev) => {
          const cs = new Set(saved().checks); ev.target.checked ? cs.add(k) : cs.delete(k); put({ checks: [...cs] });
        } }), ' ', c))))));
    const btn = h('button', { class: 'btn primary', 'aria-expanded': 'false', onclick: () => {
      const show = ans.hasAttribute('hidden');
      ans.toggleAttribute('hidden', !show); btn.setAttribute('aria-expanded', String(show));
      btn.textContent = show ? 'Hide model answer' : 'Reveal model answer';
    } }, 'Reveal model answer');
    return h('section', { class: 'card' }, topicName(e.topic) && h('div', { class: 'muted small' }, topicName(e.topic)), h('h2', {}, e.prompt), ta, btn, ans);
  }));
}
