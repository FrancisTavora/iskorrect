// Step tracers: sorting, heaps, hashing, graphs, root finding, numerical
// methods, state reduction and flip-flop design. Each one only draws the frames
// that js/solve/methods.js computes, so a tool and a quiz answer always agree.
import { h } from '../ui/util.js';
import * as M from '../solve/methods.js';
import { esc, SV, table } from './draw.js';
import { kmapSolve } from './logic.js';
import { field, text, out, stepperBox, predictToggle, guessBox } from './parts.js';

const nums = (s, least = 1) => {
  const parts = String(s).split(/[\s,]+/).filter(Boolean);
  const bad = parts.find((p) => !/^-?\d+(?:\.\d+)?$/.test(p));
  if (bad) throw new Error(`"${bad}" is not a number.`);
  if (parts.length < least) throw new Error(least === 1 ? 'Type at least one number.' : `Type at least ${least} numbers.`);
  if (parts.length > 20) throw new Error('Up to 20 numbers fit here.');
  return parts.map(Number);
};
const whole = (a, what) => { if (a.some((v) => v < 0 || !Number.isInteger(v))) throw new Error(`${what} needs whole numbers from 0 up.`); return a; };
const num = (s, name) => { const v = Number(String(s).replace('−', '-')); if (String(s).trim() === '' || !Number.isFinite(v)) throw new Error(`${name} needs a number.`); return v; };

// ------------------------------------------------------------------ drawing

const boxes = (arr, { hot = [], done = [] } = {}) => `<div class="cells">${arr.map((v, i) => `<span class="cell${hot.includes(i) ? ' hot' : done.includes(i) ? ' done' : ''}"><b>${v === '' ? '&nbsp;' : esc(v)}</b><small>${i + 1}</small></span>`).join('')}</div>`;

function treeFig(arr, hot = []) {
  if (!arr.length) return '';
  const depth = Math.floor(Math.log2(arr.length)) + 1;
  const w = Math.max(220, 2 ** (depth - 1) * 42);
  const at = (i) => { const d = Math.floor(Math.log2(i + 1)); const k = i + 1 - 2 ** d; return [((k + 0.5) * w) / 2 ** d, 24 + d * 54]; };
  let o = '';
  arr.forEach((_, i) => { if (i) { const [x, y] = at(i); const [p, q] = at((i - 1) >> 1); o += `<line x1="${p}" y1="${q}" x2="${x}" y2="${y}"/>`; } });
  arr.forEach((v, i) => { const [x, y] = at(i); o += `<circle cx="${x}" cy="${y}" r="17" class="nd${hot.includes(i) ? ' hot' : ''}"/><text x="${x}" y="${y + 5}" text-anchor="middle" class="nt">${esc(v)}</text>`; });
  return SV(w, depth * 54 - 6, o);
}

function graphFig(edges, frame, directed, weights) {
  const V = M.verticesOf(edges);
  const r = Math.max(90, V.length * 15);
  const c = r + 28;
  const pos = Object.fromEntries(V.map((v, i) => { const a = -Math.PI / 2 + (2 * Math.PI * i) / V.length; return [v, [c + r * Math.cos(a), c + r * Math.sin(a)]]; }));
  let lines = '';
  let labels = '';
  edges.forEach((e, k) => {
    if (e.u === e.v) return;
    const [x1, y1] = pos[e.u];
    const [x2, y2] = pos[e.v];
    const d = Math.hypot(x2 - x1, y2 - y1);
    const [ux, uy] = [(x2 - x1) / d, (y2 - y1) / d];
    const on = frame.edges.includes(e);
    lines += `<line x1="${x1}" y1="${y1}" x2="${x2 - ux * (directed ? 18 : 0)}" y2="${y2 - uy * (directed ? 18 : 0)}" class="${on ? 'on' : 'off'}"${directed ? ' marker-end="url(#ah)"' : ''}/>`;
    const t = k % 2 ? 0.38 : 0.5; // not all in the middle, where lines cross
    if (weights) labels += `<text x="${x1 + (x2 - x1) * t - uy * 9}" y="${y1 + (y2 - y1) * t + ux * 9 + 4}" text-anchor="middle">${esc(e.w)}</text>`;
  });
  const dots = V.map((v) => `<circle cx="${pos[v][0]}" cy="${pos[v][1]}" r="17" class="nd${frame.cur === v ? ' hot' : frame.seen.includes(v) ? ' done' : ''}"/><text x="${pos[v][0]}" y="${pos[v][1] + 5}" text-anchor="middle" class="nt">${esc(v)}</text>`).join('');
  return SV(2 * c, 2 * c, lines + labels + dots);
}

const grid = (f) => (f.head ? `<div class="scroll">${table(f.head.map(esc), f.rows.map((r) => r.map((x) => esc(x))), { hl: f.hl || [] })}</div>` : '');

// ------------------------------------------------------- one shell for all

// fields: { key: label | [label, options] }. read(values) returns
// { frames, draw?, end?, ask? }; ask(i) says what to guess before step i + 1.
function tracer(el, start, defs, read, { predict = false } = {}) {
  const inputs = {};
  const wraps = {};
  for (const [key, d] of Object.entries(defs)) {
    const v = start[key] ?? '';
    if (Array.isArray(d)) {
      inputs[key] = h('select', { 'aria-label': d[0] }, d[1].map(([id, name]) => h('option', { value: id, selected: String(id) === String(v) }, name)));
    } else if (d.startsWith('¶')) {
      inputs[key] = h('textarea', { 'aria-label': d.slice(1), rows: '5', spellcheck: 'false' });
      inputs[key].value = v;
    } else inputs[key] = text(v, { 'aria-label': d });
    wraps[key] = field(Array.isArray(d) ? d[0] : d.replace(/^¶/, ''), inputs[key]);
  }
  const o = out();
  const pred = predict && predictToggle(() => run());
  const run = () => {
    o.replaceChildren();
    const v = Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value]));
    try {
      const r = read(v, (key, on, label) => { wraps[key].style.display = on ? '' : 'none'; if (label) wraps[key].firstChild.textContent = label; });
      const last = r.frames.length - 1;
      const draw = (i) => `<p class="tool-note">${esc(r.frames[i].note)}</p>` + (r.draw || grid)(r.frames[i]) + (i === last && r.end ? `<p class="tool-big">${esc(r.end)}</p>` : '');
      o.append(stepperBox(last, draw, pred && r.ask ? { predict: { on: pred.on, ask: (i, next) => { const g = r.ask(i); return g ? guessBox(g[0], String(g[1]), next, { any: true }) : h('span', {}); } } } : {}));
    } catch (e) { o.append(h('p', { class: 'error' }, e.message)); }
  };
  Object.values(inputs).forEach((x) => x.addEventListener('input', run));
  el.append(h('div', { class: 'tool-row' }, Object.values(wraps)));
  if (pred) el.append(pred.el);
  el.append(o);
  run();
}
const names = (obj) => Object.entries(obj);
const like = (input, example) => (input && typeof input === 'object' ? { ...example, ...input } : example);

export const TRACERS = {
  sort: {
    title: 'Sorting, step by step',
    subject: 'Algorithms',
    blurb: 'Type your own list. Quicksort uses the last value as the pivot. Yellow = just moved, green = in its final place or already sorted part.',
    example: { algo: 'insertion', list: '29 10 14 37 13 5' },
    render(el, input) {
      tracer(el, like(input, this.example), { algo: ['Method', names(M.SORTS)], list: 'List' }, (v) => {
        const a = nums(v.list, 2);
        if (/counting|radix/.test(v.algo)) whole(a, M.SORTS[v.algo]);
        if (v.algo === 'counting' && Math.max(...a) > 30) throw new Error('Counting sort here takes values from 0 to 30.');
        const r = M.sortSteps(v.algo, a);
        return { frames: r.frames, draw: (f) => (f.head ? grid(f) : boxes(f.arr, f)), end: 'Sorted: ' + r.sorted.join(' '), ask: v.algo === 'counting' ? null : (i) => ['The list after the next step:', r.frames[i + 1].arr.join(' ')] };
      }, { predict: true });
    },
  },

  heap: {
    title: 'Heap builder',
    subject: 'Data structures',
    blurb: 'Build a heap, insert, or take out the root, and see every swap. Positions count from 1.',
    example: { kind: 'max', op: 'build', list: '4 10 3 5 1 8 7', extra: '' },
    render(el, input) {
      tracer(el, like(input, this.example), { kind: ['Heap', [['max', 'Max-heap'], ['min', 'Min-heap']]], op: ['Do', [['build', 'Build it bottom-up'], ['insert each', 'Insert one at a time'], ['insert', 'Insert into this heap'], ['delete', 'Take out the root']]], list: 'Values', extra: 'Insert' }, (v, show) => {
        show('extra', v.op === 'insert' || v.op === 'delete', v.op === 'delete' ? 'How many times' : 'Insert');
        const a = nums(v.list);
        const more = v.op === 'insert' || v.op === 'delete' ? nums(v.extra || (v.op === 'delete' ? '1' : '')) : [];
        if (/^(?:insert|delete)$/.test(v.op) && !M.isHeap(v.kind, a)) throw new Error(`That list is not a ${v.kind}-heap yet. Build it first.`);
        const r = M.heapSteps(v.kind, v.op, a, more);
        return { frames: r.frames, draw: (f) => treeFig(f.arr, f.hot) + boxes(f.arr, f), end: (r.removed.length ? 'Taken out: ' + r.removed.join(' ') + '. ' : '') + 'Heap: ' + (r.heap.join(' ') || 'empty'), ask: (i) => ['The array after the next step:', r.frames[i + 1].arr.join(' ')] };
      }, { predict: true });
    },
  },

  hash: {
    title: 'Hash table',
    subject: 'Data structures',
    blurb: 'h(k) = k mod m. Chaining puts new keys at the front of the list. Quadratic probing tries h + i². Double hashing steps by 1 + (k mod (m − 1)).',
    example: { way: 'chain', keys: '15 22 8 29 36', m: 7 },
    render(el, input) {
      tracer(el, like(input, this.example), { way: ['Collisions', [['chain', 'Chaining'], ['linear', 'Linear probing'], ['quadratic', 'Quadratic probing'], ['double', 'Double hashing']]], keys: 'Keys', m: 'Table size m' }, (v) => {
        const keys = whole(nums(v.keys), 'This');
        const r = M.hashSteps(v.way, keys, num(v.m, 'm'));
        return { frames: r.frames, ask: (i) => (r.at[keys[i]] == null || keys.indexOf(keys[i]) !== i ? null : [`Slot for ${keys[i]}:`, r.at[keys[i]]]) };
      }, { predict: true });
    },
  },

  graph: {
    title: 'Graph algorithms',
    subject: 'Algorithms',
    blurb: 'One edge per line: A B 4 (the weight can be left out). Ties go in alphabetical order.',
    example: { algo: 'dijkstra', edges: 'A B 4\nA C 1\nB C 2\nB D 5\nC D 8\nD E 3', source: 'A' },
    render(el, input) {
      tracer(el, { directed: 'no', ...like(input, this.example) }, { algo: ['Method', [['bfs', 'Breadth-first search'], ['dfs', 'Depth-first search'], ['kruskal', "Kruskal's MST"], ['prim', "Prim's MST"], ['dijkstra', "Dijkstra's shortest paths"]]], source: 'Start at', directed: ['Direction', [['no', 'Two-way'], ['yes', 'One-way (arrows)']]], edges: '¶Edges' }, (v, show) => {
        const mst = v.algo === 'kruskal' || v.algo === 'prim';
        show('source', v.algo !== 'kruskal');
        show('directed', !mst);
        const edges = M.parseEdges(v.edges);
        const V = M.verticesOf(edges);
        if (V.length > 12) throw new Error('Up to 12 vertices fit here.');
        const source = v.source.trim() || V[0];
        if (v.algo !== 'kruskal' && !V.includes(source)) throw new Error(`There is no vertex "${source}". Pick one of ${V.join(', ')}.`);
        const directed = !mst && v.directed === 'yes';
        const r = M.graphSteps(v.algo, edges, { source, directed });
        const end = r.order && r.d ? (v.algo === 'dijkstra' ? 'Shortest from ' + source + ': ' + V.map((x) => `${x} = ${r.d[x] === Infinity ? '∞' : r.d[x]}`).join(', ') : `Order: ${r.order.join(' ')}. Total weight: ${r.weight}`) : r.order ? 'Order: ' + r.order.join(' ') : `Total weight: ${r.weight}${r.connected ? '' : ' (the graph is not connected)'}`;
        const weights = v.algo !== 'bfs' && v.algo !== 'dfs';
        const ask = r.order && v.algo !== 'dfs' ? (i) => ['Next vertex to visit:', r.order[i]] : null;
        return { frames: r.frames, draw: (f) => graphFig(edges, f, directed, weights) + grid(f), end, ask };
      }, { predict: true });
    },
  },

  roots: {
    title: 'Roots of equations',
    subject: 'Numerical methods',
    blurb: 'Write f(x) like x^3 - 13x - 12 or e^(-x) - x. Angles are in radians. For fixed-point iteration, type g(x) instead.',
    example: { method: 'newton', f: 'x^2 - 3', a: '2', b: '', c: '', n: '5' },
    render(el, input) {
      tracer(el, { b: '', c: '', n: '5', ...like(input, this.example) }, { method: ['Method', names(M.ROOTS)], f: 'f(x) =', a: 'Start', b: 'Second start', c: 'Third start', n: 'Iterations' }, (v, show) => {
        const two = /bisection|falsepos/.test(v.method);
        const need = v.method === 'muller' ? 3 : two || v.method === 'secant' ? 2 : 1;
        show('f', true, v.method === 'fixed' ? 'g(x) =' : 'f(x) =');
        show('a', true, two ? 'Lower (XL)' : need > 1 ? 'x0' : 'Starting x');
        show('b', need > 1, two ? 'Upper (XU)' : 'x1');
        show('c', need > 2, 'x2');
        const r = M.rootSteps(v.method, { f: v.f, a: num(v.a, 'The start'), b: need > 1 ? num(v.b, two ? 'XU' : 'x1') : 0, c: need > 2 ? num(v.c, 'x2') : 0, n: num(v.n, 'Iterations') });
        const frames = [{ note: 'Ready. Press Next for the first iteration.', head: r.frames[0].head, rows: [] }, ...r.frames];
        return { frames, end: `Estimate after ${r.rows.length} iteration${r.rows.length === 1 ? '' : 's'}: ${M.round(r.root, 6)}`, ask: (i) => ['The next estimate:', M.round(r.rows[i].x, 5)] };
      }, { predict: true });
    },
  },

  numeric: {
    title: 'Derivatives, integrals and Euler',
    subject: 'Numerical methods',
    blurb: "Shows every value that goes into the formula. For Euler's method, type y' using x and y, like 3x + y.",
    example: { method: 'trapezoid', f: 'x^2 + 1', a: '0', b: '2', h: '0.1', n: '1' },
    render(el, input) {
      tracer(el, { h: '0.1', b: '', n: '1', ...like(input, this.example) }, { method: ['Method', names(M.NUMERIC)], f: 'f(x) =', a: 'a', b: 'b', h: 'h', n: 'n' }, (v, show) => {
        const d = v.method === 'diff';
        const e = v.method === 'euler';
        show('f', true, e ? "y' =" : 'f(x) =');
        show('a', true, d ? 'At x =' : e ? 'Starting x' : 'From a');
        show('b', !d, e ? 'Starting y' : 'To b');
        show('h', d || e, e ? 'Step h' : 'h');
        show('n', !d, e ? 'Steps' : 'Times applied');
        const r = M.numericSteps(v.method, { f: v.f, a: num(v.a, 'The start'), b: d ? 0 : num(v.b, e ? 'Starting y' : 'b'), h: d || e ? num(v.h, 'h') : 0, n: d ? 1 : num(v.n, 'This') });
        return { frames: r.frames, end: d ? '' : e ? `y = ${M.round(r.y, 6)}` : `I ≈ ${M.round(r.I, 6)}` };
      });
    },
  },

  states: {
    title: 'State reduction',
    subject: 'Sequential circuits',
    blurb: 'One state per line: state, next for x=0, next for x=1, output for x=0, output for x=1. Example: a b c 0 0',
    example: { rows: 'a b c 0 0\nb d e 0 1\nc b a 0 0\nd d e 0 1\ne a b 1 0' },
    render(el, input) {
      tracer(el, like(input, this.example), { rows: '¶State table' }, (v) => {
        const rows = M.parseStates(v.rows);
        const r = M.reduceStates(rows);
        const bits = (n) => { const b = M.bitsFor(n); return `${b} flip-flop${b === 1 ? '' : 's'}`; };
        const least = M.equivalentCount(rows);
        return { frames: r.frames, end: `${rows.length} states (${bits(rows.length)}) → ${r.rows.length} states (${bits(r.rows.length)})` + (least < r.rows.length ? `. An implication table finds even more equal states: ${least} are enough.` : '') };
      });
    },
  },

  design: {
    title: 'Sequential circuit designer',
    subject: 'Sequential circuits',
    blurb: 'Two flip-flops A and B, one input x. Type the 8 next states for ABx = 000 to 111. Use XX for unused states.',
    example: { type: 'JK', next: '00 01 01 10 10 11 11 00' },
    render(el, input) {
      tracer(el, like(input, this.example), { type: ['Flip-flop', Object.keys(M.FF).map((k) => [k, k])], next: 'Next states AB' }, (v) => {
        const r = M.designSteps(v.type, v.next.trim().split(/[\s,]+/), kmapSolve);
        return { frames: r.frames, end: r.eqs.map((e) => `${e.name} = ${e.eq}`).join('   ') };
      });
    },
  },

  blocks: {
    title: 'Decoder and multiplexer builder',
    subject: 'Combinational circuits',
    blurb: 'Type the variables and the minterms where F is 1. Shows the truth table, the decoder version and the multiplexer version. For two outputs, do it once for each.',
    example: { vars: 'A B C', ones: '1 3 5 6', via: 'A' },
    render(el, input) {
      tracer(el, like(input, this.example), { vars: 'Variables', ones: 'Minterms', via: 'On the data inputs' }, (v) => {
        const r = M.blockSteps(v.vars.split(/[\s,]+/).filter(Boolean), v.ones.trim() ? nums(v.ones) : [], v.via.trim());
        return { frames: r.frames, end: r.data.map((d, k) => `I${k} = ${d}`).join(', '), ask: (i) => (i >= 2 ? [`What goes into I${i - 2}?`, r.data[i - 2]] : null) };
      }, { predict: true });
    },
  },
};
