// Interactive step-by-step tools. A pack turns them on in `pack.tools`, and a
// problem's "See it" can open one with its own input: { tool, input }.
// render(el, input, opts) builds the tool inside el. opts.compact hides help text.
import { h } from '../ui/util.js';
import * as L from './logic.js';
import { esc, networkFig, table, kmapFig, detectorFig } from './draw.js';

const out = () => h('div', { class: 'tool-out', 'aria-live': 'polite' });
const err = (e) => `<p class="error">${esc(e.message || e)}</p>`;
const field = (label, input) => h('label', { class: 'tool-field' }, h('span', {}, label), input);
const text = (value, attrs = {}) => { const i = h('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', ...attrs }); i.value = value ?? ''; return i; };
const parseList = (s) => String(s || '').split(/[\s,]+/).filter(Boolean).map(Number);

// Back / Next / Jump to end over a list of frames; draw(i) returns HTML.
function stepperBox(count, draw, { predict } = {}) {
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

function predictToggle(onChange) {
  const cb = h('input', { type: 'checkbox', onchange: onChange });
  return { el: h('label', { class: 'tool-check' }, cb, ' Predict mode: guess each next state first'), on: () => cb.checked };
}

function guessBox(label, right, next) {
  const inp = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', class: 'tool-guess', 'aria-label': label });
  const fb = h('span', { role: 'status' });
  const check = () => {
    const ok = inp.value.trim() === right;
    fb.className = ok ? 'ok' : 'bad';
    fb.textContent = ok ? ' Right!' : ` Not quite: it's ${right}.`;
    if (ok) setTimeout(next, 700);
  };
  return h('div', { class: 'pred' }, h('span', {}, label + ' '), inp, h('button', { class: 'btn small', type: 'button', onclick: check }, 'Check'), fb);
}

export const TOOLS = {
  resistor: {
    title: 'Resistor network calculator',
    subject: 'Circuits',
    blurb: 'Use + for series and | for parallel, with brackets. Example: 100 | (100 + 100|100)',
    example: '100 | (100 + 100|100)',
    render(el, input, opts) {
      const inp = text(typeof input === 'string' ? input : this.example, { 'aria-label': 'Network' });
      const o = out();
      const run = () => {
        try {
          const n = L.parseR(inp.value);
          const steps = [];
          const v = L.resistance(n, steps);
          o.innerHTML = networkFig(n) + `<ol class="tool-list">${steps.map((s) => `<li>${s.values.map((x) => L.fmt(x, 3)).join(s.kind === 'series' ? ' + ' : ' ∥ ')} = <b>${L.fmt(s.result, 3)} Ω</b> <span class="muted small">(${s.kind})</span></li>`).join('')}</ol><p class="tool-big">R<sub>AB</sub> = ${L.fmt(v, 4)} Ω</p>`;
        } catch (e) { o.innerHTML = err(e); }
      };
      inp.addEventListener('input', run);
      el.append(field('Network', inp), o);
      run();
    },
  },

  base: {
    title: 'Base converter',
    subject: 'Number systems',
    blurb: 'Converts any number between bases 2 to 36, showing every division and multiplication.',
    example: { num: '15203', from: 6, to: 5 },
    render(el, input) {
      const v = typeof input === 'object' && input ? input : parseBaseString(input) || this.example;
      const num = text(v.num, { 'aria-label': 'Number' });
      const opts = (sel) => { const s = h('select', {}); for (let b = 2; b <= 36; b++) s.append(h('option', { value: b, selected: b === +sel ? '' : null }, String(b))); return s; };
      const from = opts(v.from), to = opts(v.to);
      const o = out();
      const run = () => {
        try {
          const r = L.convertBase(num.value, +from.value, +to.value);
          let s = `<p><b>1. To decimal:</b> ${r.terms.map((t) => `${t.d}·${t.b}<sup>${t.p}</sup>`).join(' + ')} = <b>${L.fmt(r.decimal, 8)}</b></p>`;
          s += `<p><b>2. Whole part → base ${r.b2}</b> (read the remainders bottom-up)</p>` + (r.intPart ? table(['Divide', 'Quotient', 'Remainder'], r.divisions.map((d) => [`${d.x} ÷ ${r.b2}`, d.q, L.toB(d.r, r.b2)])) : '<p>0</p>');
          if (r.mults.length) s += `<p><b>3. Fraction → base ${r.b2}</b> (read the whole parts top-down${r.more ? '; stopped at 12 digits, it keeps going' : ''})</p>` + table(['Multiply', 'Result', 'Digit'], r.mults.map((m) => [`${L.fmt(m.x, 8)} × ${r.b2}`, L.fmt(m.y, 8), L.toB(m.d, r.b2)]));
          o.innerHTML = s + `<p class="tool-big">${esc(r.input)}<sub>${r.b1}</sub> = ${r.out}<sub>${r.b2}</sub></p>`;
        } catch (e) { o.innerHTML = err(e); }
      };
      [num, from, to].forEach((x) => x.addEventListener('input', run));
      el.append(h('div', { class: 'tool-row' }, field('Number', num), field('From base', from), field('To base', to)), o);
      run();
    },
  },

  kmap: {
    title: 'K-map minimizer',
    subject: 'Boolean algebra',
    blurb: 'Type the minterms that are 1 (and the don\'t-cares). Shows the groups and the minimal SOP and POS.',
    example: { vars: 4, ones: '2 3 5 7', dcs: '10 11 12 13 14 15' },
    render(el, input) {
      const v = typeof input === 'object' && input ? input : this.example;
      const n = h('select', { 'aria-label': 'Variables' }, [2, 3, 4, 5].map((k) => h('option', { value: k, selected: k === +(v.vars || 4) ? '' : null }, String(k))));
      const ones = text(Array.isArray(v.ones) ? v.ones.join(' ') : v.ones, { 'aria-label': 'Minterms that are 1' });
      const dcs = text(Array.isArray(v.dcs) ? v.dcs.join(' ') : v.dcs, { 'aria-label': "Don't-care minterms" });
      const o = out();
      const run = () => {
        try {
          const r = L.kmapSolve(+n.value, parseList(ones.value), parseList(dcs.value));
          o.innerHTML = `<div class="two">${kmapFig({ vars: r.vars, ones: r.ones, dcs: r.dcs, groups: r.sopGroups, title: 'SOP: groups of 1s' })}${kmapFig({ vars: r.vars, ones: r.ones, dcs: r.dcs, groups: r.posGroups, title: 'POS: groups of 0s' })}</div><p class="tool-big">SOP: F = ${r.sop}</p><p class="tool-big">POS: F = ${r.pos}</p><p class="small">F = Σm(${r.ones.join(', ') || '–'})${r.dcs.length ? ' + d(' + r.dcs.join(', ') + ')' : ''} = ΠM(${r.zeros.join(', ') || '–'})</p>`;
        } catch (e) { o.innerHTML = err(e); }
      };
      [n, ones, dcs].forEach((x) => x.addEventListener('input', run));
      el.append(h('div', { class: 'tool-row' }, field('Variables', n), field('1s (minterms)', ones), field("Don't cares", dcs)), o);
      run();
    },
  },

  truthtable: {
    title: 'Truth table maker',
    subject: 'Boolean algebra',
    blurb: "Type a Boolean expression: ' is NOT, + is OR, ^ is XOR, letters side by side are AND.",
    example: "AB' + A'C",
    render(el, input) {
      const inp = text(typeof input === 'string' ? input : this.example, { 'aria-label': 'Expression' });
      const o = out();
      const run = () => {
        try {
          const r = L.truthTable(inp.value);
          o.innerHTML = table([...r.vars.map(esc), 'F'], r.rows.map((row) => [...row.bits, `<b>${row.out}</b>`]), { hl: r.rows.filter((x) => x.out).map((x) => x.m), hcol: [r.vars.length] }) + `<p class="small">F = Σm(${r.ones.join(', ') || '–'})</p>`;
        } catch (e) { o.innerHTML = err(e); }
      };
      inp.addEventListener('input', run);
      el.append(field('F =', inp), o);
      run();
    },
  },

  flipflop: {
    title: 'Flip-flop circuit simulator',
    subject: 'Sequential circuits',
    blurb: "Three flip-flops Q2 Q1 Q0 on one clock. Inputs use Q2, Q1, Q0, 0, 1; ' = NOT, + = OR, ^ = XOR, side by side = AND.",
    example: { cfg: [{ t: 'JK', a: '1', b: '1' }, { t: 'D', a: "Q2'" }, { t: 'JK', a: 'Q2', b: 'Q1' }], start: '111', n: 3 },
    render(el, input) {
      const v = typeof input === 'object' && input && Array.isArray(input.cfg) ? input : this.example;
      const rows = [0, 1, 2].map((k) => {
        const c = v.cfg[k] || { t: 'D', a: '0' };
        const t = h('select', { 'aria-label': `Q${2 - k} type` }, ['D', 'JK', 'T'].map((x) => h('option', { selected: x === c.t ? '' : null }, x)));
        const a = text(c.a, { 'aria-label': `Q${2 - k} input` });
        const b = text(c.b || '0', { 'aria-label': `Q${2 - k} K input` });
        const la = h('span', {}), bw = h('span', { class: 'tool-k' }, h('span', {}, 'K ='), b);
        return { t, a, b, la, bw, el: h('div', { class: 'ffrow' }, h('b', {}, 'Q' + (2 - k)), t, la, a, bw) };
      });
      const start = text(v.start, { 'aria-label': 'Start state Q2Q1Q0', inputmode: 'numeric' });
      const edges = text(String(v.n || 6), { 'aria-label': 'Clock edges', inputmode: 'numeric' });
      const o = out();
      const pred = predictToggle(() => run());
      const run = () => {
        rows.forEach((r) => { r.bw.style.display = r.t.value === 'JK' ? '' : 'none'; r.la.textContent = r.t.value === 'JK' ? 'J =' : r.t.value === 'T' ? 'T =' : 'D ='; });
        o.replaceChildren();
        try {
          const res = L.runFlipFlops(rows.map((r) => ({ t: r.t.value, a: r.a.value, b: r.b.value })), start.value, edges.value);
          o.append(stepperBox(res.length, (i) => {
            const sh = res.slice(0, i);
            return table(['Edge', 'Before', 'FF Q2', 'FF Q1', 'FF Q0', 'After'], sh.map((r) => [r.e, r.before, ...r.ins.map(esc), `<b>${r.after}</b>`]), { hl: [sh.length - 1], hcol: [5] }) + `<p class="small">States: ${esc(start.value)} → ${sh.map((r) => r.after).join(' → ') || '…'}</p>`;
          }, { predict: { on: pred.on, ask: (i, next) => guessBox(`State after edge ${i + 1} (from ${res[i].before}):`, res[i].after, next) } }));
        } catch (e) { o.innerHTML = err(e); }
      };
      [...rows.flatMap((r) => [r.t, r.a, r.b]), start, edges].forEach((x) => x.addEventListener('input', run));
      el.append(...rows.map((r) => r.el), h('div', { class: 'tool-row' }, field('Start Q2Q1Q0', start), field('Edges', edges)), pred.el, o);
      run();
    },
  },

  detector: {
    title: 'Pattern detector builder',
    subject: 'State machines',
    blurb: 'Builds the Moore or Mealy state machine that detects a bit pattern, then runs it on your input bit by bit.',
    example: { pattern: '10011', overlap: true, mealy: false, input: '100110011' },
    render(el, input) {
      const v = typeof input === 'object' && input ? input : this.example;
      const pat = text(v.pattern, { 'aria-label': 'Pattern', inputmode: 'numeric' });
      const ov = h('input', { type: 'checkbox', checked: v.overlap !== false ? '' : null });
      const me = h('input', { type: 'checkbox', checked: v.mealy ? '' : null });
      const inp = text(v.input, { 'aria-label': 'Input bits', inputmode: 'numeric' });
      const o = out();
      const run = () => {
        o.replaceChildren();
        try {
          const d = L.buildDetector(pat.value.trim(), ov.checked);
          const mealy = me.checked;
          const bits = inp.value.trim();
          const res = L.runDetector(d, bits, mealy);
          const tab = mealy
            ? table(['State', 'on 0', 'on 1'], d.M.map((r, i) => ['S' + i + (i === 0 ? ' (start)' : ''), `S${r[0].to} / ${r[0].out}`, `S${r[1].to} / ${r[1].out}`]))
            : table(['State', 'Means', 'Z', 'on 0', 'on 1'], d.T.map((r, i) => ['S' + i, i ? `read "${esc(d.pat.slice(0, i))}"` : 'nothing yet', i === d.k ? 1 : 0, 'S' + r[0], 'S' + r[1]]));
          o.append(stepperBox(res.rows.length, (i) => {
            const sh = res.rows.slice(0, i);
            const cur = sh.length ? sh[sh.length - 1].to : 0;
            return detectorFig(d, mealy, cur) + tab + `<p class="small"><b>Run on "${esc(bits)}"</b></p>` + table(['Bit #', 'Input', 'Move', 'Z'], sh.map((r) => [r.i, r.bit, `S${r.from} → S${r.to}`, r.z]), { hl: [sh.length - 1] }) + `<p class="small">Output so far: ${sh.map((r) => r.z).join('') || '—'}</p>`;
          }));
        } catch (e) { o.innerHTML = err(e); }
      };
      [pat, ov, me, inp].forEach((x) => x.addEventListener('input', run));
      el.append(h('div', { class: 'tool-row' }, field('Pattern', pat), field('Input', inp)), h('label', { class: 'tool-check' }, ov, ' Overlap allowed'), h('label', { class: 'tool-check' }, me, ' Mealy (else Moore)'), o);
      run();
    },
  },
};

function parseBaseString(s) {
  const m = String(s || '').match(/^\s*([0-9A-Za-z.]+)\s*(?:_\{?(\d+)\}?)?\s*(?:base\s*)?(\d+)?\s*(?:to|->|→)?\s*(?:base\s*)?(\d+)?\s*$/i);
  if (!m) return null;
  return { num: m[1], from: +(m[2] || m[3] || 10), to: +(m[4] || (m[2] ? m[3] : 0) || 2) };
}

// Renders one tool into a fresh card body. Unknown tools render a note.
export function renderTool(el, id, input, opts = {}) {
  const t = TOOLS[id];
  if (!t) { el.append(h('p', { class: 'muted' }, 'Unknown tool: ' + id)); return; }
  if (!opts.compact) el.append(h('p', { class: 'muted small' }, t.blurb));
  t.render(el, input ?? null, opts);
}
