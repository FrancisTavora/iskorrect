// Steps tab: walkthroughs with Back/Next and a "predict the next step" mode.
import { h } from './util.js';
import { shuffle } from '../engine.js';

export const id = 'steps';
export const label = 'Steps';
export const icon = '🪜';
export const hasContent = (p) => p.topics.some((t) => t.steps.length);

// Reusable Back/Next stepper (also used by Learn for step demos).
export function stepper(list) {
  const items = list.items;
  let i = 0;
  const out = h('div', { class: 'stepper' });
  const draw = () => {
    out.replaceChildren(
      h('ol', { class: 'steplist' }, items.map((s, k) => h('li', { class: k === i ? 'cur' : k < i ? 'done' : 'todo', 'aria-current': k === i ? 'step' : null }, s))),
      h('div', { class: 'row' },
        h('button', { class: 'btn small', disabled: i === 0 ? '' : null, onclick: () => { i--; draw(); } }, '← Back'),
        h('span', { class: 'muted small' }, 'Step ' + (i + 1) + ' of ' + items.length),
        h('button', { class: 'btn small primary', disabled: i === items.length - 1 ? '' : null, onclick: () => { i++; draw(); } }, 'Next →')));
  };
  draw();
  return out;
}

function predict(list, seedBase) {
  const items = list.items;
  let i = 1, score = 0, round = 0, answered = false;
  const out = h('div', { class: 'predict' });
  const draw = () => {
    if (i >= items.length) {
      out.replaceChildren(h('p', {}, h('strong', {}, 'Done! '), score + ' of ' + (items.length - 1) + ' predicted right.'),
        h('button', { class: 'btn small', onclick: () => { i = 1; score = 0; round++; draw(); } }, 'Try again'));
      return;
    }
    answered = false;
    const right = items[i];
    const pool = items.filter((_, k) => k !== i);
    const opts = shuffle([right, ...shuffle(pool, seedBase + ':' + i + ':' + round).slice(0, 2)], seedBase + ':o' + i + ':' + round);
    const fb = h('div', { class: 'fb', role: 'status' });
    out.replaceChildren(
      h('p', { class: 'muted small' }, 'Done so far'),
      h('ol', { class: 'steplist' }, items.slice(0, i).map((s) => h('li', { class: 'done' }, s))),
      h('p', {}, h('strong', {}, 'What comes next?')),
      h('div', { class: 'opts' }, opts.map((o) => h('button', { class: 'btn opt', onclick: (e) => {
        if (answered) return;
        answered = true;
        const ok = o === right;
        if (ok) score++;
        e.currentTarget.classList.add(ok ? 'right' : 'wrong');
        [...out.querySelectorAll('.opt')].forEach((b) => { if (b.textContent === right) b.classList.add('right'); b.disabled = true; });
        fb.textContent = ok ? 'Yes!' : 'Not quite. The next step is shown in green.';
        fb.append(' ', h('button', { class: 'btn small primary', onclick: () => { i++; draw(); } }, i === items.length - 1 ? 'Finish' : 'Next'));
      } }, o))),
      fb);
  };
  draw();
  return out;
}

export function render(el, pack) {
  const lists = [];
  const skip = new Set(pack.settings?.hidden || []);
  pack.topics.filter((t) => !skip.has(t.id)).forEach((t) => t.steps.forEach((l, k) => lists.push({ t, l, key: t.id + ':' + k })));
  el.replaceChildren(...lists.map(({ t, l, key }) => {
    let mode = 'walk';
    const body = h('div', {});
    const seg = h('div', { class: 'seg' });
    const draw = () => {
      seg.replaceChildren(...[['walk', 'Walk through'], ['predict', 'Predict next']].map(([m, txt]) =>
        h('button', { class: m === mode ? 'on' : '', 'aria-pressed': m === mode ? 'true' : 'false', onclick: () => { mode = m; draw(); } }, txt)));
      body.replaceChildren(mode === 'walk' ? stepper(l) : predict(l, pack.id + key));
    };
    draw();
    return h('section', { class: 'card' }, h('div', { class: 'muted small' }, t.title), h('h2', {}, l.title || 'Steps'), seg, body);
  }));
}
