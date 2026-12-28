// Methods worked out step by step, for the tools and for computed questions.
// Pure: no DOM, no randomness. Every function returns
//   { frames, ...result }   a frame is one state after one step:
//     { note, arr, hot, done }        an array (hot/done: indexes to mark)
//     { note, head, rows, hl }        a table (hl: rows to mark)
//     { note, edges, seen, head, rows }  a graph with the edges chosen so far
// Conventions are the usual lecture ones and are written in each comment,
// because classes differ (pivot, ties, where a chain grows).

export const round = (x, d = 4) => {
  if (!Number.isFinite(x)) return String(x);
  const v = Number(x.toFixed(d));
  return String(Object.is(v, -0) ? 0 : v);
};
const show = (a) => a.join(' ');

// ------------------------------------------------------------------ sorting

export const SORTS = { insertion: 'Insertion sort', selection: 'Selection sort', bubble: 'Bubble sort', merge: 'Merge sort', quick: 'Quicksort', heap: 'Heapsort', counting: 'Counting sort', radix: 'Radix sort' };

// quick: the last element is the pivot (Lomuto partition). merge: the left half
// gets the extra element. counting and radix: whole numbers from 0 up.
export function sortSteps(algo, input) {
  const a = [...input];
  const n = a.length;
  const frames = [];
  const put = (note, extra = {}) => frames.push({ note, arr: [...a], ...extra });
  const swap = (i, j) => { [a[i], a[j]] = [a[j], a[i]]; };
  const range = (i, j) => Array.from({ length: Math.max(0, j - i) }, (_, k) => i + k);
  let swaps = 0;
  put('Start');
  if (algo === 'insertion') {
    for (let i = 1; i < n; i++) {
      const v = a[i];
      let j = i;
      while (j > 0 && a[j - 1] > v) { swap(j, j - 1); j--; swaps++; }
      put(j === i ? `Take ${v}. It is not smaller than ${a[i - 1]}, so it stays.` : `Take ${v} and move it left past everything bigger. It lands at position ${j + 1}.`, { hot: [j], done: range(0, i + 1) });
    }
  } else if (algo === 'selection') {
    for (let i = 0; i < n - 1; i++) {
      let m = i;
      for (let j = i + 1; j < n; j++) if (a[j] < a[m]) m = j;
      const v = a[m];
      const was = a[i];
      if (m !== i) { swap(i, m); swaps++; }
      put(m === i ? `${v} is already the smallest of what is left, so nothing moves.` : `The smallest of what is left is ${v}. Swap it with ${was}.`, { hot: [i, m], done: range(0, i + 1) });
    }
  } else if (algo === 'bubble') {
    for (let i = 0; i < n - 1; i++) {
      const before = swaps;
      for (let j = 0; j < n - 1 - i; j++) if (a[j] > a[j + 1]) { swap(j, j + 1); swaps++; }
      put(`Pass ${i + 1}: compare neighbours left to right and swap when out of order (${swaps - before} swap${swaps - before === 1 ? '' : 's'}). ${a[n - 1 - i]} is now in place.`, { hot: [n - 1 - i], done: range(n - 1 - i, n) });
    }
  } else if (algo === 'merge') {
    const go = (lo, hi) => { // [lo, hi)
      if (hi - lo < 2) return;
      const mid = Math.ceil((lo + hi) / 2);
      go(lo, mid);
      go(mid, hi);
      const L = a.slice(lo, mid);
      const R = a.slice(mid, hi);
      const out = [];
      let i = 0;
      let j = 0;
      while (i < L.length || j < R.length) out.push(j >= R.length || i < L.length && L[i] <= R[j] ? L[i++] : R[j++]);
      out.forEach((v, k) => { a[lo + k] = v; });
      put(`Merge [${show(L)}] and [${show(R)}] into [${show(out)}].`, { hot: range(lo, hi) });
    };
    go(0, n);
  } else if (algo === 'quick') {
    const done = new Set();
    const go = (lo, hi) => {
      if (lo === hi) done.add(lo);
      if (lo >= hi) return;
      const p = a[hi];
      const from = show(a.slice(lo, hi + 1));
      let i = lo - 1;
      for (let j = lo; j < hi; j++) if (a[j] <= p) { i++; if (i !== j) swaps++; swap(i, j); }
      if (i + 1 !== hi) swaps++;
      swap(i + 1, hi);
      done.add(i + 1);
      put(`Partition [${from}] with pivot ${p} (the last one). Everything up to ${p} goes left of it, so ${p} is in its final place.`, { hot: [i + 1], done: [...done] });
      go(lo, i);
      go(i + 2, hi);
    };
    go(0, n - 1);
  } else if (algo === 'heap') {
    const down = (i, size) => { for (;;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < size && a[c] > a[m]) m = c; if (m === i) return; swap(i, m); i = m; } };
    for (let i = (n >> 1) - 1; i >= 0; i--) down(i, n);
    put('Build a max-heap: the largest value is now at the front.', { hot: [0] });
    for (let e = n - 1; e > 0; e--) {
      const v = a[0];
      swap(0, e);
      down(0, e);
      put(`Swap ${v} with the last value of the heap, then percolate the new root down.`, { hot: [0], done: range(e, n) });
    }
  } else if (algo === 'counting') {
    const k = Math.max(0, ...a);
    const c = Array(k + 1).fill(0);
    for (const v of a) c[v]++;
    const head = c.map((_, v) => v);
    frames.push({ note: `Count how many times each value 0 to ${k} appears.`, head, rows: [[...c]] });
    const counts = [...c];
    for (let v = 1; v <= k; v++) c[v] += c[v - 1];
    frames.push({ note: 'Add each count to the one before it. C[v] now says how many values are at most v.', head, rows: [[...c]] });
    const sums = [...c];
    const out = Array(n).fill('');
    for (let i = n - 1; i >= 0; i--) { const v = a[i]; out[--c[v]] = v; frames.push({ note: `Read the input from the right: ${v} goes to position ${c[v] + 1}.`, arr: [...out], hot: [c[v]] }); }
    out.forEach((v, i) => { a[i] = v; });
    return { frames, sorted: a, swaps: 0, counts, sums };
  } else if (algo === 'radix') {
    const digits = String(Math.max(0, ...a)).length;
    const names = ['ones', 'tens', 'hundreds', 'thousands'];
    for (let d = 0; d < digits; d++) {
      const key = (v) => Math.floor(v / 10 ** d) % 10;
      const next = a.map((v, i) => [v, i]).sort((x, y) => key(x[0]) - key(y[0]) || x[1] - y[1]).map((x) => x[0]);
      next.forEach((v, i) => { a[i] = v; });
      put(`Sort by the ${names[d] || '10^' + d} digit. Values with the same digit keep their order.`);
    }
  } else throw new Error('Pick a sorting method.');
  return { frames, sorted: a, swaps };
}

// -------------------------------------------------------------------- heaps

// kind: 'max' | 'min'. Positions are said from 1, the way heaps are taught.
export function heapSteps(kind, op, input, extra = []) {
  const up = kind === 'max' ? (x, y) => x > y : (x, y) => x < y;
  const word = kind === 'max' ? 'larger' : 'smaller';
  const a = [...input];
  const frames = [];
  const put = (note, hot = []) => frames.push({ note, arr: [...a], hot, tree: true });
  const swap = (i, j) => { [a[i], a[j]] = [a[j], a[i]]; };
  const down = (i) => {
    for (;;) {
      let m = i;
      for (const c of [2 * i + 1, 2 * i + 2]) if (c < a.length && up(a[c], a[m])) m = c;
      if (m === i) return;
      const [x, y] = [a[i], a[m]];
      swap(i, m);
      put(`${y} is the ${word} child of ${x}, so they swap.`, [i, m]);
      i = m;
    }
  };
  const climb = (i) => {
    while (i > 0 && up(a[i], a[(i - 1) >> 1])) {
      const p = (i - 1) >> 1;
      const [x, y] = [a[i], a[p]];
      swap(i, p);
      put(`${x} is ${word} than its parent ${y}, so they swap.`, [i, p]);
      i = p;
    }
  };
  const removed = [];
  if (op === 'insert each') {
    for (const k of a.splice(0)) { a.push(k); put(`Put ${k} in the next free spot.`, [a.length - 1]); climb(a.length - 1); }
    return { frames, heap: a, removed };
  }
  put('Start');
  if (op === 'build') {
    for (let i = (a.length >> 1) - 1; i >= 0; i--) { put(`Check position ${i + 1} (${a[i]}) against its children.`, [i]); down(i); }
  } else if (op === 'insert') {
    for (const k of extra) { a.push(k); put(`Put ${k} in the next free spot.`, [a.length - 1]); climb(a.length - 1); }
  } else if (op === 'delete') {
    for (let t = 0; t < (extra[0] || 1) && a.length; t++) {
      const top = a[0];
      const last = a.pop();
      removed.push(top);
      if (a.length) { a[0] = last; put(`Take out ${top}. The last value, ${last}, moves to the root.`, [0]); down(0); } else put(`Take out ${top}. The heap is empty.`);
    }
  } else throw new Error('Pick what to do with the heap.');
  return { frames, heap: a, removed };
}
export const isHeap = (kind, a) => a.every((v, i) => i === 0 || (kind === 'max' ? a[(i - 1) >> 1] >= v : a[(i - 1) >> 1] <= v));

// ------------------------------------------------------------------ hashing

// h(k) = k mod m. way: chain (new keys go to the front), linear, quadratic
// (h + c1·i + c2·i²), double (h + i·h2, h2(k) = 1 + (k mod r)).
export function hashSteps(way, keys, m, { c1 = 0, c2 = 1, r = m - 1 } = {}) {
  if (!(m >= 1 && m <= 50)) throw new Error('The table size goes from 1 to 50.');
  const mod = (x, y) => ((x % y) + y) % y;
  const slots = Array.from({ length: m }, () => (way === 'chain' ? [] : null));
  const frames = [];
  const at = {};
  const probes = {};
  const put = (note, hl) => frames.push({ note, head: ['Slot', 'Keys'], rows: slots.map((s, i) => [i, way === 'chain' ? s.join(' → ') : s ?? '']), hl });
  put('The table starts empty.', []);
  for (const k of keys) {
    const h = mod(k, m);
    if (way === 'chain') {
      slots[h].unshift(k);
      at[k] = h;
      put(`${k} mod ${m} = ${h}. Put ${k} at the front of list ${h}.`, [h]);
      continue;
    }
    const h2 = 1 + mod(k, r);
    const step = (i) => mod(way === 'linear' ? h + i : way === 'quadratic' ? h + c1 * i + c2 * i * i : h + i * h2, m);
    const tried = [];
    let s = -1;
    for (let i = 0; i < m; i++) { const x = step(i); tried.push(x); if (slots[x] === null) { s = x; break; } }
    probes[k] = tried;
    const lead = `${k} mod ${m} = ${h}${way === 'double' ? `, step = 1 + (${k} mod ${r}) = ${h2}` : ''}.`;
    if (s < 0) { put(`${lead} Every slot it tries (${[...new Set(tried)].join(', ')}) is taken, so ${k} does not fit.`, []); at[k] = null; continue; }
    slots[s] = k;
    at[k] = s;
    put(tried.length === 1 ? `${lead} Slot ${h} is free.` : `${lead} Taken: ${tried.slice(0, -1).join(', ')}. ${k} goes to slot ${s}.`, [s]);
  }
  return { frames, slots, at, probes };
}

// ------------------------------------------------------------------- graphs

export function parseEdges(text) {
  const edges = String(text).split(/[\n;,]+/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = l.match(/^([A-Za-z0-9]+)\s*(?:->|→|-|\s)\s*([A-Za-z0-9]+)(?:\s*(?::|=|\s)\s*(-?\d+(?:\.\d+)?))?$/);
    if (!m) throw new Error(`I can't read "${l}". Write one edge per line, like A B 4.`);
    return { u: m[1], v: m[2], w: m[3] === undefined ? 1 : +m[3] };
  });
  if (!edges.length) throw new Error('Write one edge per line, like A B 4.');
  return edges;
}
const byName = (a, b) => a.localeCompare(b, 'en', { numeric: true });
export const verticesOf = (edges) => [...new Set(edges.flatMap((e) => [e.u, e.v]))].sort(byName);

// Ties and neighbours go in alphabetical order.
export function graphSteps(algo, edges, { source, directed = false } = {}) {
  const V = verticesOf(edges);
  const s = source && V.includes(source) ? source : V[0];
  const next = new Map(V.map((v) => [v, []]));
  for (const e of edges) { next.get(e.u).push({ to: e.v, w: e.w, e }); if (!directed && e.u !== e.v) next.get(e.v).push({ to: e.u, w: e.w, e }); }
  for (const l of next.values()) l.sort((a, b) => byName(a.to, b.to) || a.w - b.w);
  const frames = [];
  const base = { edges: [], seen: [] };
  if (algo === 'bfs') {
    const seen = new Set([s]);
    const queue = [s];
    const order = [];
    const used = [];
    const level = { [s]: 0 };
    frames.push({ ...base, note: `Start at ${s}. Put it in the queue.`, seen: [], head: ['Visited', 'Queue'], rows: [['', s]] });
    while (queue.length) {
      const u = queue.shift();
      order.push(u);
      const add = [];
      for (const n of next.get(u)) if (!seen.has(n.to)) { seen.add(n.to); queue.push(n.to); used.push(n.e); add.push(n.to); level[n.to] = level[u] + 1; }
      frames.push({ note: `Take ${u} from the front. ${add.length ? 'Add its new neighbours: ' + add.join(', ') + '.' : 'It has no new neighbours.'}`, seen: [...order], cur: u, edges: [...used], head: ['Visited', 'Queue'], rows: [[order.join(' '), queue.join(' ')]] });
    }
    return { frames, order, level, source: s };
  }
  if (algo === 'dfs') {
    const order = [];
    const used = [];
    const path = [];
    const go = (u, via) => {
      order.push(u);
      path.push(u);
      if (via) used.push(via);
      frames.push({ note: `Visit ${u}.`, seen: [...order], cur: u, edges: [...used], head: ['Visited', 'Path now'], rows: [[order.join(' '), path.join(' → ')]] });
      for (const n of next.get(u)) if (!order.includes(n.to)) go(n.to, n.e);
      path.pop();
      if (path.length) frames.push({ note: `${u} has no unvisited neighbour left. Go back to ${path[path.length - 1]}.`, seen: [...order], cur: path[path.length - 1], edges: [...used], head: ['Visited', 'Path now'], rows: [[order.join(' '), path.join(' → ')]] });
    };
    go(s);
    return { frames, order, source: s };
  }
  if (algo === 'kruskal') {
    const root = new Map(V.map((v) => [v, v]));
    const find = (v) => { while (root.get(v) !== v) v = root.get(v); return v; };
    const name = (e) => e.u + '–' + e.v;
    const sorted = edges.map((e, i) => ({ ...e, i })).sort((a, b) => a.w - b.w || byName(a.u + a.v, b.u + b.v));
    const rows = sorted.map((e) => [name(e), e.w, '']);
    const taken = [];
    const rejected = [];
    const snap = (note, hl) => frames.push({ note, edges: taken.map((e) => edges[e.i]), seen: [], head: ['Edge', 'Weight', 'Taken?'], rows: rows.map((r) => [...r]), hl });
    snap('Sort the edges from lightest to heaviest.', []);
    sorted.forEach((e, k) => {
      const [a, b] = [find(e.u), find(e.v)];
      if (a === b) { rejected.push(e); rows[k][2] = 'No, cycle'; snap(`${name(e)} (${e.w}): ${e.u} and ${e.v} are already connected, so it would make a cycle. Skip it.`, [k]); } else { root.set(a, b); taken.push(e); rows[k][2] = 'Yes'; snap(`${name(e)} (${e.w}) joins two separate parts. Take it.`, [k]); }
    });
    return { frames, taken, rejected, weight: taken.reduce((a, e) => a + e.w, 0), connected: taken.length === V.length - 1 };
  }
  if (algo === 'prim' || algo === 'dijkstra') {
    if (algo === 'dijkstra' && edges.some((e) => e.w < 0)) throw new Error("Dijkstra's algorithm does not work with negative weights.");
    const d = Object.fromEntries(V.map((v) => [v, Infinity]));
    const p = Object.fromEntries(V.map((v) => [v, null]));
    const via = {};
    d[s] = 0;
    const order = [];
    const snap = (note, cur) => frames.push({ note, cur, seen: [...order], edges: order.map((v) => via[v]).filter(Boolean), head: ['Vertex', ...V], rows: [['visited', ...V.map((v) => (order.includes(v) ? '✓' : ''))], ['d', ...V.map((v) => (d[v] === Infinity ? '∞' : d[v]))], ['p', ...V.map((v) => p[v] ?? '–')]] });
    snap(`Set d[${s}] = 0 and everything else to ∞.`);
    for (;;) {
      const u = V.filter((v) => !order.includes(v) && d[v] < Infinity).sort((a, b) => d[a] - d[b] || byName(a, b))[0];
      if (u === undefined) break;
      order.push(u);
      const said = [];
      for (const n of next.get(u)) {
        if (order.includes(n.to)) continue;
        const c = algo === 'prim' ? n.w : d[u] + n.w;
        if (c < d[n.to]) { d[n.to] = c; p[n.to] = u; via[n.to] = n.e; said.push(`d[${n.to}] = ${algo === 'prim' ? c : `${d[u]} + ${n.w} = ${c}`}`); }
      }
      snap(`Visit ${u}, the unvisited vertex with the smallest d (${d[u]}). ${said.length ? 'Update ' + said.join(', ') + '.' : 'Nothing gets smaller.'}`, u);
    }
    const pathTo = (v) => { if (d[v] === Infinity) return []; const out = []; for (let x = v; x; x = p[x]) out.unshift(x); return out; };
    return { frames, d, p, order, pathTo, source: s, weight: V.reduce((a, v) => a + (d[v] < Infinity ? d[v] : 0), 0) };
  }
  throw new Error('Pick a graph method.');
}

// ---------------------------------------------------------------- formulas

// "x^3 - 13x - 12", "e^(-x) - x", "3x + y", "2sin(x)". Angles in radians.
const FN = { sin: Math.sin, cos: Math.cos, tan: Math.tan, exp: Math.exp, ln: Math.log, log: Math.log10, sqrt: Math.sqrt, abs: Math.abs };
export function parseFn(src) {
  const s = String(src).toLowerCase().replace(/−|–/g, '-').replace(/[·×]/g, '*').replace(/√/g, 'sqrt').replace(/π/g, 'pi').replace(/²/g, '^2').replace(/³/g, '^3').replace(/\*\*/g, '^').replace(/\s+/g, '');
  let i = 0;
  const fail = () => { throw new Error(i < s.length ? `I can't read the formula at "${s.slice(i, i + 6)}".` : 'The formula is not finished.'); };
  const eat = (c) => (s[i] === c ? (i++, true) : false);
  function sum() { let a = product(); for (;;) { if (eat('+')) a = ['+', a, product()]; else if (eat('-')) a = ['-', a, product()]; else return a; } }
  function product() { let a = signed(); for (;;) { if (eat('*')) a = ['*', a, signed()]; else if (eat('/')) a = ['/', a, signed()]; else if (i < s.length && /[a-z0-9.(]/.test(s[i])) a = ['*', a, power()]; else return a; } }
  function signed() { if (eat('-')) return ['*', ['n', -1], signed()]; eat('+'); return power(); }
  function power() { const a = atom(); return eat('^') ? ['^', a, signed()] : a; }
  function atom() {
    if (eat('(')) { const a = sum(); if (!eat(')')) fail(); return a; }
    const num = /^(?:\d+\.?\d*|\.\d+)/.exec(s.slice(i));
    if (num) { i += num[0].length; return ['n', +num[0]]; }
    const f = /^(?:sqrt|sin|cos|tan|exp|abs|log|ln)/.exec(s.slice(i));
    if (f) { i += f[0].length; const a = s[i] === '(' ? atom() : power(); return ['f', f[0], a]; }
    if (s.startsWith('pi', i)) { i += 2; return ['n', Math.PI]; }
    if (eat('e')) return ['n', Math.E];
    if (s[i] === 'x' || s[i] === 'y' || s[i] === 't') return ['v', s[i++]];
    return fail();
  }
  if (!s) throw new Error('Type a formula, like x^2 - 5.');
  const tree = sum();
  if (i < s.length) fail();
  const run = (t, v) => { switch (t[0]) { case 'n': return t[1]; case 'v': return v[t[1]] ?? NaN; case 'f': return FN[t[1]](run(t[2], v)); case '+': return run(t[1], v) + run(t[2], v); case '-': return run(t[1], v) - run(t[2], v); case '*': return run(t[1], v) * run(t[2], v); case '/': return run(t[1], v) / run(t[2], v); default: return run(t[1], v) ** run(t[2], v); } };
  const f = (x, y) => run(tree, { x, y, t: x });
  // The slope, from the derivative rules (not an estimate).
  const N = (n) => ['n', n];
  const D = (t) => {
    switch (t[0]) {
      case 'n': return N(0);
      case 'v': return N(t[1] === 'y' ? 0 : 1);
      case '+': case '-': return [t[0], D(t[1]), D(t[2])];
      case '*': return ['+', ['*', D(t[1]), t[2]], ['*', t[1], D(t[2])]];
      case '/': return ['/', ['-', ['*', D(t[1]), t[2]], ['*', t[1], D(t[2])]], ['^', t[2], N(2)]];
      case '^': return t[2][0] === 'n' ? ['*', ['*', t[2], ['^', t[1], N(t[2][1] - 1)]], D(t[1])] : t[1][0] === 'n' ? ['*', ['*', t, N(Math.log(t[1][1]))], D(t[2])] : ['*', t, D(['*', t[2], ['f', 'ln', t[1]]])];
      default: { const u = t[2]; const outer = { sin: ['f', 'cos', u], cos: ['*', N(-1), ['f', 'sin', u]], tan: ['/', N(1), ['^', ['f', 'cos', u], N(2)]], exp: t, ln: ['/', N(1), u], log: ['/', N(1 / Math.LN10), u], sqrt: ['/', N(0.5), t], abs: ['/', u, t] }[t[1]]; return ['*', outer, D(u)]; }
    }
  };
  let slope = null;
  f.slope = (x) => run((slope ||= D(tree)), { x, t: x });
  return f;
}

// ----------------------------------------------------------- roots of equations

export const ROOTS = { bisection: 'Bisection', falsepos: 'False position', fixed: 'Fixed-point iteration', newton: 'Newton-Raphson', secant: 'Secant', muller: "Müller's method" };
const err = (now, old) => Math.abs((now - old) / now) * 100;

// Each row is one iteration. ea is the approximate relative error in percent.
export function rootSteps(method, { f: src, a, b, c, n = 5, es = 0 }) {
  const f = parseFn(src);
  const rows = [];
  const frames = [];
  const R = (x) => round(x, 5);
  const ok = (...v) => { if (v.some((x) => !Number.isFinite(x))) throw new Error('The values blew up or the formula is not defined there. Try other starting values.'); };
  const heads = {
    bisection: ['i', 'XL', 'XU', 'XR', 'f(XL)', 'f(XR)', 'ea %'], falsepos: ['i', 'XL', 'XU', 'XR', 'f(XL)', 'f(XU)', 'f(XR)', 'ea %'],
    fixed: ['i', 'x', 'g(x)', 'ea %'], newton: ['i', 'x', 'f(x)', "f'(x)", 'next x', 'ea %'], secant: ['i', 'x before', 'x', 'f(before)', 'f(x)', 'next x', 'ea %'],
    muller: ['i', 'x0', 'x1', 'x2', 'a', 'b', 'c', 'x3', 'ea %'],
  };
  if (!heads[method]) throw new Error('Pick a method.');
  const list = [];
  const put = (note, row, r) => { rows.push(r); list.push(row.map((x) => (typeof x === 'number' ? R(x) : x))); frames.push({ note, head: heads[method], rows: list.map((x) => [...x]), hl: [list.length - 1] }); };
  let old = null;
  n = Math.min(50, Math.max(1, Math.round(n) || 1));
  if (method === 'bisection' || method === 'falsepos') {
    let [lo, hi] = [a, b];
    ok(lo, hi, f(lo), f(hi));
    if (f(lo) * f(hi) > 0) throw new Error(`f(${R(lo)}) and f(${R(hi)}) have the same sign, so there is no bracket. Try other values.`);
    for (let i = 1; i <= n; i++) {
      const [fl, fu] = [f(lo), f(hi)];
      const xr = method === 'bisection' ? (lo + hi) / 2 : (hi * fl - lo * fu) / (fl - fu);
      const fr = f(xr);
      ok(xr, fr);
      const ea = old === null ? null : err(xr, old);
      const same = fl * fr;
      const r = { i, lo, hi, x: xr, fl, fu, fr, ea };
      const how = method === 'bisection' ? `XR = (${R(lo)} + ${R(hi)}) / 2 = ${R(xr)}.` : `XR = (${R(hi)}·${R(fl)} − ${R(lo)}·${R(fu)}) / (${R(fl)} − ${R(fu)}) = ${R(xr)}.`;
      const end = Math.abs(fr) < 1e-12;
      if (!end) { if (same < 0) hi = xr; else lo = xr; }
      r.nextLo = lo;
      r.nextHi = hi;
      put(`${how} ${end ? 'f(XR) = 0, so XR is the root.' : `f(XL)·f(XR) is ${same < 0 ? 'negative: the root is on the left, so XU = XR' : 'positive: the root is on the right, so XL = XR'}.`}`, method === 'bisection' ? [i, r.lo, r.hi, xr, fl, fr, ea ?? '–'] : [i, r.lo, r.hi, xr, fl, fu, fr, ea ?? '–'], r);
      if (end || (ea !== null && ea < es)) break;
      old = xr;
    }
  } else if (method === 'fixed') {
    let x = a;
    for (let i = 1; i <= n; i++) {
      const y = f(x);
      ok(x, y);
      const ea = err(y, x);
      put(`g(${R(x)}) = ${R(y)}. That is the next x.`, [i, x, y, ea], { i, x: y, from: x, ea });
      x = y;
      if (ea < es) break;
    }
  } else if (method === 'newton') {
    let x = a;
    for (let i = 1; i <= n; i++) {
      const [y, m] = [f(x), f.slope(x)];
      if (m === 0) throw new Error(`f'(${R(x)}) = 0, so the tangent is flat and the method stops.`);
      const z = x - y / m;
      ok(z);
      const ea = err(z, x);
      put(`${R(x)} − (${R(y)}) / (${R(m)}) = ${R(z)}.`, [i, x, y, m, z, ea], { i, x: z, from: x, fx: y, slope: m, ea });
      x = z;
      if (ea < es || y === 0) break;
    }
  } else if (method === 'secant') {
    let [p, x] = [a, b];
    for (let i = 1; i <= n; i++) {
      const [fp, fx] = [f(p), f(x)];
      if (fp === fx) { if (i > 1) break; throw new Error('Both points have the same height, so the line never reaches the x-axis.'); }
      const z = x - (fx * (p - x)) / (fp - fx);
      ok(z);
      const ea = err(z, x);
      put(`${R(x)} − ${R(fx)}·(${R(p)} − ${R(x)}) / (${R(fp)} − ${R(fx)}) = ${R(z)}.`, [i, p, x, fp, fx, z, ea], { i, x: z, p, from: x, fp, fx, ea });
      [p, x] = [x, z];
      if (ea < es || fx === 0) break;
    }
  } else {
    let [x0, x1, x2] = [a, b, c];
    for (let i = 1; i <= n; i++) {
      const [h0, h1] = [x1 - x0, x2 - x1];
      const [d0, d1] = [(f(x1) - f(x0)) / h0, (f(x2) - f(x1)) / h1];
      const A = (d1 - d0) / (h1 + h0);
      const B = A * h1 + d1;
      const C = f(x2);
      const disc = B * B - 4 * A * C;
      if (disc < 0) throw new Error('b² − 4ac is negative, so the next estimate is a complex number.');
      const rad = Math.sqrt(disc);
      const den = Math.abs(B + rad) > Math.abs(B - rad) ? B + rad : B - rad;
      const x3 = x2 - (2 * C) / den;
      ok(x3);
      const ea = err(x3, x2);
      put(`h0 = ${R(h0)}, h1 = ${R(h1)}, d0 = ${R(d0)}, d1 = ${R(d1)}. a = ${R(A)}, b = ${R(B)}, c = ${R(C)}. Use the sign that makes the bottom bigger: x3 = ${R(x2)} − 2·${R(C)} / ${R(den)} = ${R(x3)}.`, [i, x0, x1, x2, A, B, C, x3, ea], { i, x: x3, x0, x1, x2, h0, h1, d0, d1, a: A, b: B, c: C, rad, den, ea });
      [x0, x1, x2] = [x1, x2, x3];
      if (ea < es || C === 0) break;
    }
  }
  return { frames, rows, root: rows[rows.length - 1].x };
}

// ------------------------------------------- derivatives, integrals, Euler

export const NUMERIC = { diff: 'Forward, backward, central difference', euler: "Euler's method", trapezoid: 'Trapezoidal rule', simpson13: "Simpson's 1/3 rule", simpson38: "Simpson's 3/8 rule" };

// n: how many times the rule is applied side by side (1 = the plain rule).
export function numericSteps(method, { f: src, a, b, h, n = 1 }) {
  const f = parseFn(src);
  const R = (x) => round(x, 5);
  const ok = (v) => { if (!Number.isFinite(v)) throw new Error('The formula is not defined at one of those values.'); return v; };
  const frames = [];
  if (method === 'diff') {
    if (!(h > 0)) throw new Error('h must be more than 0.');
    const [l, m, r] = [f(a - h), f(a), f(a + h)].map(ok);
    const out = { forward: (r - m) / h, backward: (m - l) / h, central: (r - l) / (2 * h), exact: f.slope(a), l, m, r };
    const head = ['Point', 'f'];
    const pts = [[`${R(a)} − ${R(h)} = ${R(a - h)}`, R(l)], [R(a), R(m)], [`${R(a)} + ${R(h)} = ${R(a + h)}`, R(r)]];
    frames.push({ note: 'Get the three values first (radians for sin and cos).', head, rows: pts });
    frames.push({ note: `Forward: (${R(r)} − ${R(m)}) / ${R(h)} = ${R(out.forward)}`, head, rows: pts, hl: [1, 2] });
    frames.push({ note: `Backward: (${R(m)} − ${R(l)}) / ${R(h)} = ${R(out.backward)}`, head, rows: pts, hl: [0, 1] });
    frames.push({ note: `Central: (${R(r)} − ${R(l)}) / (2 · ${R(h)}) = ${R(out.central)}. The exact slope is ${R(out.exact)}.`, head, rows: pts, hl: [0, 2] });
    return { frames, ...out };
  }
  if (method === 'euler') { // a: x0, b: y0, h: step, n: steps
    n = Math.min(100, Math.max(1, Math.round(n) || 1));
    const pts = [[a, b]];
    const rows = [[0, R(a), R(b)]];
    const head = ['i', 'x', 'y'];
    frames.push({ note: 'Start at the given point.', head, rows: [...rows], hl: [0] });
    for (let i = 1; i <= n; i++) {
      const [x, y] = pts[i - 1];
      const m = ok(f(x, y));
      pts.push([x + h, y + h * m]);
      rows.push([i, R(x + h), R(y + h * m)]);
      frames.push({ note: `Slope at (${R(x)}, ${R(y)}) is ${R(m)}. New y = ${R(y)} + ${R(h)}·(${R(m)}) = ${R(y + h * m)}.`, head, rows: [...rows], hl: [i] });
    }
    return { frames, pts, y: pts[n][1] };
  }
  const per = { trapezoid: 1, simpson13: 2, simpson38: 3 }[method];
  if (!per) throw new Error('Pick a method.');
  n = Math.min(50, Math.max(1, Math.round(n) || 1));
  const N = per * n;
  const w = (b - a) / N;
  const weight = (i) => (i === 0 || i === N ? 1 : per === 1 ? 2 : per === 2 ? (i % 2 ? 4 : 2) : i % 3 ? 3 : 2);
  const xs = Array.from({ length: N + 1 }, (_, i) => a + i * w);
  const ys = xs.map((x) => ok(f(x)));
  const factor = { 1: w / 2, 2: w / 3, 3: (3 * w) / 8 }[per];
  const sum = ys.reduce((t, y, i) => t + weight(i) * y, 0);
  const I = factor * sum;
  const head = ['x', 'f(x)', 'Weight'];
  const rows = xs.map((x, i) => [R(x), R(ys[i]), weight(i)]);
  frames.push({ note: `h = (${R(b)} − ${R(a)}) / ${N} = ${R(w)}. List every x and f(x).`, head, rows });
  frames.push({ note: `Weighted sum: ${ys.map((y, i) => (weight(i) > 1 ? weight(i) + '·' : '') + (y < 0 ? '(' + R(y) + ')' : R(y))).join(' + ')} = ${R(sum)}`, head, rows });
  frames.push({ note: `I = ${{ 1: 'h/2', 2: 'h/3', 3: '3h/8' }[per]} · ${R(sum)} = ${R(I)}`, head, rows });
  return { frames, I, h: w, xs, ys, sum };
}

// --------------------------------------------------------- state machines

export const FF = {
  SR: { ins: ['S', 'R'], next: (q, [s, r]) => (s && r ? null : s ? 1 : r ? 0 : q), need: (q, n) => [['0', 'X'], ['1', '0'], ['0', '1'], ['X', '0']][q * 2 + n] },
  JK: { ins: ['J', 'K'], next: (q, [j, k]) => (j && k ? 1 - q : j ? 1 : k ? 0 : q), need: (q, n) => [['0', 'X'], ['1', 'X'], ['X', '1'], ['X', '0']][q * 2 + n] },
  D: { ins: ['D'], next: (q, [d]) => d, need: (q, n) => [String(n)] },
  T: { ins: ['T'], next: (q, [t]) => (t ? 1 - q : q), need: (q, n) => [String(q ^ n)] },
};

// One line per state: "a  a b  0 0" = state, next for x=0, next for x=1, output
// for x=0, output for x=1.
export function parseStates(text) {
  const rows = String(text).split('\n').map((l) => l.trim().split(/[\s,/|]+/).filter(Boolean)).filter((r) => r.length);
  const names = rows.map((r) => r[0]);
  for (const r of rows) if (r.length !== 5 || ![r[1], r[2]].every((s) => names.includes(s))) throw new Error(`Check the line for "${r[0]}". Write: state, next for 0, next for 1, output for 0, output for 1.`);
  if (new Set(names).size !== names.length) throw new Error('Two lines start with the same state.');
  if (!rows.length) throw new Error('Write one state per line.');
  return rows;
}

// Remove states with the same next states and outputs, again and again.
export function reduceStates(rowsIn) {
  let rows = rowsIn.map((r) => [...r]);
  const head = ['State', 'Next, x=0', 'Next, x=1', 'Out, x=0', 'Out, x=1'];
  const frames = [{ note: 'Look for two states with the same next states and the same outputs.', head, rows: rows.map((r) => [...r]) }];
  const same = [];
  for (;;) {
    let hit = null;
    // equal rows, also when each only points to itself or to the other one
    for (let i = 0; i < rows.length && !hit; i++) for (let j = i + 1; j < rows.length && !hit; j++) {
      const as = (s) => (s === rows[j][0] ? rows[i][0] : s);
      if (rows[i][3] === rows[j][3] && rows[i][4] === rows[j][4] && as(rows[i][1]) === as(rows[j][1]) && as(rows[i][2]) === as(rows[j][2])) hit = [i, j];
    }
    if (!hit) break;
    const [keep, gone] = [rows[hit[0]][0], rows[hit[1]][0]];
    same.push([keep, gone]);
    rows = rows.filter((r) => r[0] !== gone).map((r) => r.map((x, k) => (k === 1 || k === 2) && x === gone ? keep : x));
    frames.push({ note: `${keep} and ${gone} are equivalent. Remove ${gone} and write ${keep} wherever ${gone} was.`, head, rows: rows.map((r) => [...r]), hl: [rows.findIndex((r) => r[0] === keep)] });
  }
  frames.push({ note: `No more equal rows. ${rowsIn.length} states became ${rows.length}.`, head, rows: rows.map((r) => [...r]) });
  return { frames, rows, same };
}
export const bitsFor = (states) => Math.max(1, Math.ceil(Math.log2(states)));

// Two flip-flops A B and one input x. next: 8 entries like "01" (rows ABx =
// 000 to 111), or "XX" for a state that is never used.
export function designSteps(type, next, solve) {
  const ff = FF[type];
  if (!ff) throw new Error('Pick a flip-flop.');
  if (next.length !== 8 || next.some((s) => !/^(?:[01]{2}|xx)$/i.test(s))) throw new Error('Write 8 next states, like 00 01 01 10 10 11 11 00. Use XX for unused ones.');
  const cols = ['A', 'B'].flatMap((q) => ff.ins.map((i) => i + q));
  const head = ['A', 'B', 'x', 'A+', 'B+', ...cols];
  const all = next.map((s, m) => {
    const now = [m >> 2, (m >> 1) & 1];
    const need = [0, 1].flatMap((k) => (/x/i.test(s) ? ff.ins.map(() => 'X') : ff.need(now[k], +s[k])));
    return { row: [now[0], now[1], m & 1, s[0].toUpperCase(), s[1].toUpperCase(), ...need], need };
  });
  const frames = [{ note: 'Write the state table: present state, input, next state.', head, rows: all.map((r) => [...r.row.slice(0, 5), ...cols.map(() => '')]) }];
  all.forEach((r, m) => frames.push({ note: `Row ${m}: A goes ${r.row[0]} to ${r.row[3]}, B goes ${r.row[1]} to ${r.row[4]}. Ask the ${type} excitation table what each input must be.`, head, rows: all.map((x, k) => (k <= m ? x.row : [...x.row.slice(0, 5), ...cols.map(() => '')])), hl: [m] }));
  const eqs = cols.map((name, k) => {
    const pick = (v) => all.flatMap((r, m) => (r.need[k] === v ? [m] : []));
    const ones = pick('1');
    const dcs = pick('X');
    const eq = !ones.length ? '0' : ones.length + dcs.length === 8 ? '1' : solve(3, ones, dcs).sop.replace(/C/g, 'x');
    return { name, ones, dcs, eq };
  });
  frames.push({ note: 'Simplify each column with a K-map: ' + eqs.map((e) => `${e.name} = ${e.eq}`).join(', ') + '.', head, rows: all.map((r) => r.row) });
  return { frames, rows: all.map((r) => r.row), eqs, cols };
}

// Which states behave the same for every input, by splitting groups until
// nothing changes. Row matching (above) can miss some pairs; this cannot.
function groupsOf(rows) {
  let g = new Map(rows.map((r) => [r[0], r[3] + r[4]]));
  for (;;) {
    const next = new Map(rows.map((r) => [r[0], [g.get(r[0]), g.get(r[1]), g.get(r[2])].join('|')]));
    const ids = [...new Set(next.values())];
    const done = ids.length === new Set(g.values()).size;
    g = new Map([...next].map(([k, v]) => [k, String(ids.indexOf(v))]));
    if (done) return g;
  }
}
export const equivalentCount = (rows) => new Set(groupsOf(rows).values()).size;
export const equivalent = (rows, a, b) => { const g = groupsOf(rows); return g.get(a) === g.get(b); };

// ---------------------------------------------------------------- blocks

// One output built from a decoder and from a multiplexer with one variable
// (via) on the data inputs. ones: minterms, first variable is the highest bit.
export function blockSteps(vars, ones, via) {
  const n = vars.length;
  if (n < 2 || n > 4 || new Set(vars).size !== n) throw new Error('Use 2 to 4 different variable names, like A B C.');
  const size = 1 << n;
  if (ones.some((m) => !Number.isInteger(m) || m < 0 || m >= size)) throw new Error(`Minterms go from 0 to ${size - 1} here.`);
  const at = vars.indexOf(via);
  if (at < 0) throw new Error(`Pick one of ${vars.join(', ')} for the data inputs.`);
  const F = new Set(ones);
  const list = [...F].sort((a, b) => a - b);
  const bit = (m, k) => (m >> (n - 1 - k)) & 1;
  const sel = vars.filter((v) => v !== via);
  const low = (k) => { // number of the row where the selects read k and via is 0
    const b = [...k.toString(2).padStart(n - 1, '0')];
    b.splice(at, 0, '0');
    return parseInt(b.join(''), 2);
  };
  const data = Array.from({ length: size / 2 }, (_, k) => {
    const zero = low(k);
    const one = zero + (1 << (n - 1 - at));
    const [a, b] = [F.has(zero), F.has(one)];
    return { k, zero, one, feed: a && b ? '1' : a ? via + '′' : b ? via : '0' };
  });
  const table = { head: ['m', ...vars, 'F'], rows: Array.from({ length: size }, (_, m) => [m, ...vars.map((_, k) => bit(m, k)), F.has(m) ? 1 : 0]) };
  const head = [sel.join(' '), via + ' = 0', via + ' = 1', 'data input'];
  const row = (d, done) => [d.k.toString(2).padStart(n - 1, '0').split('').join(' '), `m${d.zero}${F.has(d.zero) ? ' ✓' : ''}`, `m${d.one}${F.has(d.one) ? ' ✓' : ''}`, done ? `I${d.k} = ${d.feed}` : ''];
  const frames = [
    { note: 'Truth table: F is 1 in the rows named by the minterms.', ...table, hl: list },
    { note: list.length ? `Decoder: use a ${n}-to-${size} decoder. Output m is 1 only in row m, so join outputs ${list.join(', ')} with one OR gate.` : 'F is always 0, so no decoder output is needed.', ...table, hl: list },
    { note: `Multiplexer: use a ${size / 2}-to-1 MUX. Selects: ${sel.join(', ')}. ${via} goes to the data inputs. Pair up the two rows that differ only in ${via}. ✓ means F is 1 there.`, head, rows: data.map((d) => row(d, false)) },
    ...data.map((d, i) => ({ note: `I${d.k}: ${d.feed === '1' ? 'both rows are 1, so feed 1' : d.feed === '0' ? 'neither row is 1, so feed 0' : `only the ${via} = ${d.feed === via ? 1 : 0} row is 1, so feed ${d.feed}`}.`, head, rows: data.map((x, k) => row(x, k <= i)), hl: [i] })),
  ];
  return { frames, data: data.map((d) => d.feed), sel, ones: list };
}
