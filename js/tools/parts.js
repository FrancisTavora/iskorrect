// Small pieces every tool is built from: inputs, Back / Next, predict mode.
import { h } from '../ui/util.js';

export const out = () => h('div', { class: 'tool-out', 'aria-live': 'polite' });
export const field = (label, input) => h('label', { class: 'tool-field' }, h('span', {}, label), input);
export const text = (value, attrs = {}) => { const i = h('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', ...attrs }); i.value = value ?? ''; return i; };

// Back / Next / Jump to end over a list of frames; draw(i) returns HTML.
export function stepperBox(count, draw, { predict } = {}) {
  let i = 0;
  const view = h('div', {});
  const box = h('div', { class: 'tool-steps' }, view);
  const paint = () => {
    view.innerHTML = draw(i);
    const nav = h('div', { class: 'row stepnav' },
      h('button', { class: 'btn small', type: 'button', disabled: i === 0 ? '' : null, onclick: () => { i--; paint(); } }, '← Back'),
      h('span', { class: 'muted small' }, i + ' / ' + count),
      h('button', { class: 'btn small primary', type: 'button', disabled: i >= count ? '' : null, onclick: () => { i++; paint(); } }, 'Next →'),
      h('button', { class: 'btn small', type: 'button', disabled: i >= count ? '' : null, onclick: () => { i = count; paint(); } }, 'Jump to end'));
    view.append(nav);
    if (predict && predict.on() && i < count) view.append(predict.ask(i, () => { i++; paint(); }));
  };
  paint();
  return box;
}

export function predictToggle(onChange) {
  const cb = h('input', { type: 'checkbox', onchange: onChange });
  return { el: h('label', { class: 'tool-check' }, cb, ' Predict mode: guess each next state first'), on: () => cb.checked };
}

// any: the answer can hold spaces, letters or a minus sign.
export function guessBox(label, right, next, { any = false } = {}) {
  const same = (s) => s.replace(/[−–]/g, '-').trim().split(/[\s,]+/).join(' ').toLowerCase();
  const close = (a, b) => /^-?\d*\.\d+$/.test(b) && a !== '' && Math.abs(Number(a) - Number(b)) <= 0.0011;
  const inp = h('input', { type: 'text', inputmode: any ? 'text' : 'numeric', autocapitalize: 'off', autocomplete: 'off', class: 'tool-guess' + (any ? ' wide' : ''), 'aria-label': label });
  const fb = h('span', { role: 'status' });
  const check = () => {
    const got = same(inp.value);
    const ok = got === same(right) || close(got, same(right));
    fb.className = ok ? 'ok' : 'bad';
    fb.textContent = ok ? ' Right!' : ` Not quite: it's ${right}.`;
    if (ok) setTimeout(next, 700);
  };
  return h('div', { class: 'pred' }, h('span', {}, label + ' '), inp, h('button', { class: 'btn small', type: 'button', onclick: check }, 'Check'), fb);
}
