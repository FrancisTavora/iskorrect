// Subjects the app can solve by itself. When a reviewer's lessons teach one of
// these methods, it gets fresh problems with computed answers, the textbook
// basics of the method, and the tool that shows every step.
//
//   skillsFor(topics)               -> [{ skill, topic, input }]  what the lessons teach
//   solveQuestions(found, rngFor)   -> problems with computed answers
//   coreQuestions(found)            -> textbook true/false and multiple choice
//
// Nothing here comes from one teacher's slides: numbers are random, and every
// question spells out its rules (pivot, ties, where a chain grows).
import * as M from './methods.js';
import * as J from './java.js';
import { convertBase, kmapSolve, parseBool, truthTable } from '../tools/logic.js';
import { CORE, FORMULAS } from './core.js';

const R = M.round;
const show = (a) => a.join(' ');

// ------------------------------------------------------------ random inputs

const int = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
const pick = (rng, a) => a[Math.floor(rng() * a.length)];
function distinct(rng, n, lo, hi) {
  const out = new Set();
  while (out.size < n) out.add(int(rng, lo, hi));
  return [...out];
}
const sorted = (a) => a.every((v, i) => !i || a[i - 1] <= v);
function messy(rng, n, lo = 1, hi = 60) {
  for (;;) { const a = distinct(rng, n, lo, hi); if (!sorted(a) && !sorted([...a].reverse())) return a; }
}
// A small connected graph with different weights, so no answer depends on a tie.
function graph(rng, n = 6, extra = 3) {
  const V = 'ABCDEFGH'.slice(0, n).split('');
  const has = new Set();
  const edges = [];
  const weights = distinct(rng, n - 1 + extra, 1, 14);
  const add = (u, v) => { const k = [u, v].sort().join(''); if (u === v || has.has(k)) return false; has.add(k); const [a, b] = [u, v].sort(); edges.push({ u: a, v: b, w: weights[edges.length] }); return true; };
  for (let i = 1; i < n; i++) add(V[int(rng, Math.max(0, i - 3), i - 1)], V[i]);
  for (let tries = 0; edges.length < n - 1 + extra && tries < 60; tries++) add(pick(rng, V), pick(rng, V));
  return edges.sort((a, b) => (a.u + a.v < b.u + b.v ? -1 : 1));
}
const edgeText = (edges, weights = true) => edges.map((e) => e.u + '–' + e.v + (weights ? ' ' + e.w : '')).join(', ');
const edgeInput = (edges) => edges.map((e) => `${e.u} ${e.v} ${e.w}`).join('\n');

// A Boolean answer as a list of minterms, to spot two ways to write one function.
function valueOf(expr, vars) {
  const f = parseBool(expr.replace(/′/g, "'"), vars);
  return Array.from({ length: 1 << vars.length }, (_, m) => f(Object.fromEntries(vars.map((v, k) => [v, (m >> (vars.length - 1 - k)) & 1])))).join('');
}
// Drops wrong choices that are really right.
const strict = (q, vars) => {
  if (!q) return q;
  q.wrong = q.wrong.filter((w) => valueOf(w, vars) !== valueOf(q.right, vars));
  return q.wrong.length < 2 ? null : q;
};

// ------------------------------------------------------------ problems

// Wrong choices are the results of real mistakes. Anything that is right by
// accident, or the same twice, is dropped; `more()` fills up what is missing.
function mc(prompt, right, wrong, why, see, more) {
  const text = String(right);
  const out = [];
  const put = (w) => { const s = String(w); if (s !== text && !out.includes(s) && !/NaN|Infinity|undefined/.test(s)) out.push(s); };
  wrong.forEach(put);
  for (let i = 0; more && out.length < 3 && i < 40; i++) put(more(i));
  return out.length < 2 ? null : { type: 'mc', prompt, right: text, wrong: out.slice(0, 4), why, see };
}
// The right list with two values swapped: a slip of the pen.
const slip = (text) => (i) => { const a = text.split(' '); const k = i % (a.length - 1); [a[k], a[k + 1]] = [a[k + 1], a[k]]; return show(a); };
const typed = (prompt, answer, why, see) => ({ type: 'id', prompt, answer: [answer].flat().map(String), why, see });
const near = (rng, right, d = 4) => (i) => R(right + (Math.abs(right) || 1) * (0.03 + 0.05 * i) * (rng() < 0.5 ? -1 : 1), d);

const sortAsk = (algo) => (rng, hard) => {
  const n = hard ? 8 : 6;
  const out = [];
  if (algo === 'counting') {
    const a = Array.from({ length: n + 1 }, () => int(rng, 0, 5));
    a[0] = 5;
    const s = M.sortSteps(algo, a);
    const see = { tool: 'sort', input: { algo, list: show(a) } };
    out.push(mc(`Counting sort on ${show(a)}. What does the count array C hold for the values 0 to 5, before adding them up?`, show(s.counts), [show(s.sums), show([...s.counts].reverse()), show(s.sorted)], `Count how many times each value from 0 to 5 appears: ${show(s.counts)}.`, see, slip(show(s.counts))));
    out.push(mc(`Counting sort on ${show(a)}. What is C for the values 0 to 5 after each count is added to the one before it?`, show(s.sums), [show(s.counts), show(s.sums.map((v, i) => v - s.counts[i])), show(s.sorted)], `The counts are ${show(s.counts)}. Adding from left to right gives ${show(s.sums)}, so C[v] is how many values are at most v.`, see));
    return out;
  }
  if (algo === 'radix') {
    const a = messy(rng, n, 2, 899);
    const s = M.sortSteps(algo, a);
    const see = { tool: 'sort', input: { algo, list: show(a) } };
    const one = s.frames[1].arr;
    const byFirst = [...a].map((v, i) => [String(v)[0], i, v]).sort((x, y) => x[0].localeCompare(y[0]) || x[1] - y[1]).map((x) => x[2]);
    out.push(mc(`LSD radix sort on ${show(a)}. What is the list after the first pass?`, show(one), [show(byFirst), show(s.sorted), show([...a].reverse().sort((x, y) => (x % 10) - (y % 10)))], `The first pass sorts by the ones digit only, and values with the same ones digit keep their order: ${show(one)}.`, see, (i) => show([...one.slice(i + 1), ...one.slice(0, i + 1)])));
    out.push(typed(`How many passes does LSD radix sort make on ${show(a)}?`, String(Math.max(...a)).length, `One pass per digit of the largest value, ${Math.max(...a)}.`, see));
    return out;
  }
  const a = messy(rng, n);
  const s = M.sortSteps(algo, a);
  const see = { tool: 'sort', input: { algo, list: show(a) } };
  const states = s.frames.slice(1).map((f) => show(f.arr));
  const others = Object.keys(M.SORTS).filter((k) => !['counting', 'radix', algo].includes(k)).map((k) => M.sortSteps(k, a).frames);
  const name = M.SORTS[algo];
  if (algo === 'insertion' || algo === 'selection' || algo === 'bubble') {
    const k = int(rng, 2, 3);
    out.push(mc(`${name} (smallest first) on ${show(a)}. What is the list after ${k} passes${algo === 'insertion' ? ' (the first pass places the second value)' : ''}?`, states[k - 1], [states[k], states[k - 2], ...others.map((f) => f[k] && show(f[k].arr))].filter(Boolean), `${s.frames[k].note} That gives ${states[k - 1]}.`, see, slip(states[k - 1])));
    out.push(typed(`How many swaps does ${name.toLowerCase()} make on ${show(a)}${algo === 'selection' ? ', if it only swaps when the smallest is not already in place' : ', swapping neighbours only'}?`, s.swaps, algo === 'selection' ? `It makes at most one swap per pass. Here: ${s.swaps}.` : `Every swap of neighbours fixes exactly one pair that is out of order, and there are ${s.swaps} such pairs.`, see));
  } else if (algo === 'quick') {
    const f = s.frames[1];
    const flip = [...a.slice(0, -1).filter((v) => v <= a[n - 1]), a[n - 1], ...a.slice(0, -1).filter((v) => v > a[n - 1])];
    out.push(mc(`Quicksort on ${show(a)}, with the last element as the pivot (Lomuto partition). What is the list after the first partition?`, show(f.arr), [show(flip), show(s.sorted), show(M.sortSteps('insertion', a).frames[2].arr), show(M.sortSteps('bubble', a).frames[1].arr)], `The pivot is ${a[n - 1]}. Smaller values are swapped to the front, then the pivot swaps into place: ${show(f.arr)}.`, see, slip(show(f.arr))));
    out.push(typed(`Quicksort on ${show(a)}, last element as the pivot. After the first partition, at which position is the pivot, counting from 1?`, a.filter((v) => v < a[n - 1]).length + 1, `Values smaller than the pivot ${a[n - 1]}: ${a.filter((v) => v < a[n - 1]).join(', ') || 'none'}. The pivot lands right after them.`, see));
  } else if (algo === 'merge') {
    const last = s.frames[s.frames.length - 1].note.match(/\[(.*?)\] and \[(.*?)\]/);
    const mid = Math.ceil(n / 2);
    const [L, Rr] = [a.slice(0, mid), a.slice(mid)];
    const say = (x, y) => `[${show(x)}] and [${show(y)}]`;
    const asc = (x) => [...x].sort((p, q) => p - q);
    out.push(mc(`Merge sort on ${show(a)}. Which two lists does the last merge combine?`, `[${last[1]}] and [${last[2]}]`, [say(L, Rr), say(asc(a).slice(0, mid), asc(a).slice(mid)), say(asc(Rr), asc(L)), say(asc(L), Rr)], 'Each half is already sorted by itself when the last merge starts.', see));
    const [x, y] = [asc(L), asc(Rr)];
    let c = 0;
    for (let i = 0, j = 0; i < x.length && j < y.length; c++) if (x[i] <= y[j]) i++; else j++;
    out.push(typed(`How many comparisons does it take to merge ${say(x, y)}?`, c, `Compare the two front values and take the smaller, until one list is empty. That takes ${c} comparisons. The rest is copied without comparing.`, see));
  } else if (algo === 'heap') {
    const f = s.frames;
    out.push(mc(`Heapsort on ${show(a)}, smallest first. What does the array look like right after the max-heap is built (bottom-up)?`, show(f[1].arr), [show(M.heapSteps('max', 'insert each', a).heap), show(M.heapSteps('min', 'build', a).heap), show([...s.sorted].reverse())], `Percolate down from the last parent to the root: ${show(f[1].arr)}.`, see, slip(show(f[1].arr))));
    out.push(mc(`Heapsort. The max-heap is ${show(f[1].arr)}. What is the whole array after the first delete-max step?`, show(f[2].arr), [show(M.heapSteps('max', 'delete', f[1].arr).heap), show(f[3].arr), show([...f[1].arr.slice(1), f[1].arr[0]])], f[2].note + ` The largest value is now last, in its final place.`, see, slip(show(f[2].arr))));
  }
  return out;
};

const heapAsk = (rng, hard) => {
  const n = hard ? 9 : 7;
  const kind = pick(rng, ['max', 'min']);
  const other = kind === 'max' ? 'min' : 'max';
  const a = messy(rng, n);
  const b = M.heapSteps(kind, 'build', a);
  const seeB = { tool: 'heap', input: { kind, op: 'build', list: show(a) } };
  const out = [mc(`Build a ${kind}-heap from ${show(a)} (bottom-up). What is the final array?`, show(b.heap), [show(M.heapSteps(kind, 'insert each', a).heap), show(M.heapSteps(other, 'build', a).heap), show([...a].sort((x, y) => (kind === 'max' ? y - x : x - y)))], `Start at the last parent, position ${n >> 1}, and percolate down every node up to the root. The result is ${show(b.heap)}.`, seeB, slip(show(b.heap)))];
  const h = M.heapSteps(kind, 'build', messy(rng, n)).heap;
  let k = int(rng, 1, 70);
  while (h.includes(k)) k++;
  const ins = M.heapSteps(kind, 'insert', h, [k]);
  out.push(mc(`Insert ${k} into the ${kind}-heap ${show(h)}. What is the array now?`, show(ins.heap), [show([...h, k]), show(M.heapSteps(kind, 'build', [k, ...h]).heap), show([...h, k].sort((x, y) => (kind === 'max' ? y - x : x - y)))], `Put ${k} at the end, then swap it with its parent while it is ${kind === 'max' ? 'larger' : 'smaller'}: ${show(ins.heap)}.`, { tool: 'heap', input: { kind, op: 'insert', list: show(h), extra: String(k) } }, slip(show(ins.heap))));
  const del = M.heapSteps(kind, 'delete', h);
  const wrongChild = (() => { const x = [...h]; x[0] = x.pop(); let i = 0; for (;;) { const c = [2 * i + 1, 2 * i + 2].filter((j) => j < x.length && (kind === 'max' ? x[j] > x[i] : x[j] < x[i])); if (!c.length) return x; const j = c.sort((p, q) => (kind === 'max' ? x[p] - x[q] : x[q] - x[p]))[0]; [x[i], x[j]] = [x[j], x[i]]; i = j; } })();
  out.push(mc(`Delete the ${kind} from the ${kind}-heap ${show(h)}. What is the array now?`, show(del.heap), [show(h.slice(1)), show(wrongChild), show([h[h.length - 1], ...h.slice(1, -1)])], `Move the last value to the root, then swap it with its ${kind === 'max' ? 'larger' : 'smaller'} child until it fits: ${show(del.heap)}.`, { tool: 'heap', input: { kind, op: 'delete', list: show(h), extra: '1' } }, slip(show(del.heap))));
  const i = int(rng, 4, 30);
  out.push(typed(`A heap is stored in an array that starts at index 1. What is the index of the parent of the node at index ${i}?`, i >> 1, `The parent of i is ⌊i/2⌋ = ⌊${i}/2⌋ = ${i >> 1}. Its children are at ${2 * i} and ${2 * i + 1}.`));
  const size = int(rng, 9, 60);
  out.push(typed(`What is the height of a heap with ${size} nodes? (A single node has height 0.)`, Math.floor(Math.log2(size)), `The height is ⌊log₂ n⌋ = ⌊log₂ ${size}⌋ = ${Math.floor(Math.log2(size))}.`));
  return out;
};

const hashAsk = (ways) => (rng) => {
  const out = [];
  const m = pick(rng, [7, 11, 13]);
  const words = { chain: 'separate chaining (new keys go to the front of the list)', linear: 'linear probing', quadratic: 'quadratic probing, (h(k) + i²) mod m', double: `double hashing, (h(k) + i·h2(k)) mod m, with h2(k) = 1 + (k mod ${m - 1})` };
  for (const way of ways) {
    // make sure the last key really collides
    let keys, r;
    for (let t = 0; t < 200; t++) {
      keys = distinct(rng, way === 'chain' ? 5 : 4, 10, 99);
      r = M.hashSteps(way, keys, m);
      const last = keys[keys.length - 1];
      if (way === 'chain' ? r.slots[last % m].length > 1 : r.at[last] !== null && r.at[last] !== last % m) break;
    }
    const last = keys[keys.length - 1];
    const see = { tool: 'hash', input: { way, keys: show(keys), m } };
    if (way === 'chain') {
      const list = r.slots[last % m];
      out.push(mc(`Hash table with m = ${m}, h(k) = k mod ${m} and ${words.chain}. Insert ${keys.join(', ')}. What is the list at slot ${last % m}?`, list.join(' → '), [[...list].reverse().join(' → '), String(last), [...list, ...keys.filter((k) => !list.includes(k)).slice(0, 1)].join(' → '), keys.filter((k) => k % m === (last + 1) % m).join(' → ') || 'empty'], `${list.map((k) => `${k} mod ${m} = ${last % m}`).reverse().join(', ')}. The newest key is at the front.`, see));
      continue;
    }
    const spots = Object.keys(words).filter((w) => w !== way && w !== 'chain').map((w) => M.hashSteps(w, keys, m).at[last]).filter((x) => x !== null);
    const f = r.frames[r.frames.length - 1].note;
    out.push(mc(`Hash table with m = ${m}, h(k) = k mod ${m} and ${words[way]}. Insert ${keys.join(', ')} in that order. Which slot does ${last} get?`, r.at[last], [last % m, ...spots, (r.at[last] + 1) % m], f, see, (i) => (r.at[last] + i + 2) % m));
  }
  if (ways.length) return out;
  const k = int(rng, 100, 999);
  out.push(typed(`Division method: h(k) = k mod ${m}. What is h(${k})?`, k % m, `${k} = ${Math.floor(k / m)} × ${m} + ${k % m}.`));
  const n = int(rng, 5, 30);
  const slots = pick(rng, [10, 20, 25, 40]);
  out.push(typed(`A hash table has ${slots} slots and holds ${n} keys. What is its load factor?`, R(n / slots), `α = n / m = ${n} / ${slots} = ${R(n / slots)}.`));
  return out;
};

const graphAsk = (algo) => (rng, hard) => {
  const g = graph(rng, hard ? 7 : 6, hard ? 4 : 3);
  const V = M.verticesOf(g);
  const s = 'A';
  const r = M.graphSteps(algo, g, { source: s });
  const see = { tool: 'graph', input: { algo, edges: edgeInput(g), source: s } };
  const E = edgeText(g);
  const out = [];
  if (algo === 'bfs' || algo === 'dfs') {
    const other = M.graphSteps(algo === 'bfs' ? 'dfs' : 'bfs', g, { source: s });
    const late = M.graphSteps(algo, g.map((e) => ({ ...e, u: e.u, v: e.v })), { source: V[1] });
    out.push(mc(`${algo.toUpperCase()} from A on the undirected graph with edges ${edgeText(g, false)}. Visit neighbours in alphabetical order. What is the order of visits?`, show(r.order), [show(other.order), show(V), show(late.order), show([r.order[0], ...r.order.slice(1).reverse()])], algo === 'bfs' ? `BFS uses a queue, so it finishes one level before the next: ${show(r.order)}.` : `DFS goes as deep as it can, then backtracks: ${show(r.order)}.`, see, slip(show(r.order))));
    if (algo === 'bfs') { const far = V.reduce((a, v) => (r.level[v] > r.level[a] ? v : a), s); out.push(typed(`Undirected graph with edges ${edgeText(g, false)}. What is the fewest number of edges on a path from A to ${far}?`, r.level[far], `BFS from A reaches ${far} at level ${r.level[far]}, and that is the fewest edges.`, see)); }
  } else if (algo === 'kruskal' || algo === 'prim') {
    const k = M.graphSteps('kruskal', g);
    const d = M.graphSteps('dijkstra', g, { source: s });
    const all = g.reduce((a, e) => a + e.w, 0);
    if (algo === 'kruskal') {
      out.push(mc(`Edges and weights: ${E}. What is the total weight of the minimum spanning tree?`, k.weight, [k.weight + k.rejected[0].w, all, d.weight, k.weight - k.taken[0].w], `Take the lightest edges that make no cycle: ${edgeText(k.taken)}. Total ${k.weight}.`, see));
      out.push(mc(`Kruskal's algorithm on ${E}. Which is the first edge it rejects?`, k.rejected[0].u + '–' + k.rejected[0].v, [...k.rejected.slice(1), ...k.taken.slice(-2)].map((e) => e.u + '–' + e.v), `When ${k.rejected[0].u}–${k.rejected[0].v} (${k.rejected[0].w}) comes up, its ends are already connected, so it would make a cycle.`, see));
    } else out.push(mc(`Prim's algorithm from A on ${E}. In what order are the vertices added?`, show(r.order), [show(d.order), show(M.graphSteps('bfs', g, { source: s }).order), show(V), show(M.graphSteps('dfs', g, { source: s }).order)], `Always add the vertex with the lightest edge to the tree so far: ${show(r.order)}.`, see, slip(show(r.order))));
  } else {
    const far = V.filter((v) => v !== s).sort((a, b) => r.pathTo(b).length - r.pathTo(a).length || r.d[b] - r.d[a])[0];
    const path = r.pathTo(far);
    const prim = M.graphSteps('prim', g, { source: s });
    const direct = M.graphSteps('bfs', g, { source: s });
    out.push(mc(`Dijkstra's algorithm from A on the undirected graph ${E}. What is the shortest distance to ${far}?`, r.d[far], [prim.d[far], r.d[far] + Math.min(...g.map((e) => e.w)), Math.max(...Object.values(r.d)) + 2, path.length - 1], `The shortest path is ${path.join(' → ')}, with total weight ${r.d[far]}.`, see, (i) => r.d[far] + i + 2));
    // two vertices at the same distance could go either way
    if (new Set(Object.values(r.d)).size === V.length) out.push(mc(`Dijkstra's algorithm from A on ${E}. In what order are the vertices finalized?`, show(r.order), [show(prim.order), show(direct.order), show(V), show([...V].reverse())], `Always finalize the unvisited vertex with the smallest distance: ${r.order.map((v) => v + ' (' + r.d[v] + ')').join(', ')}.`, see, slip(show(r.order))));
  }
  return out;
};

const graphBasics = (rng) => {
  const g = graph(rng, 5, 3);
  const V = M.verticesOf(g);
  const deg = Object.fromEntries(V.map((v) => [v, g.filter((e) => e.u === v || e.v === v).length]));
  const v = V.reduce((a, b) => (deg[b] > deg[a] ? b : a));
  const n = int(rng, 5, 12);
  return [
    typed(`Undirected graph with edges ${edgeText(g, false)}. What is the degree of ${v}?`, deg[v], `Count the edges that touch ${v}: ${edgeText(g.filter((e) => e.u === v || e.v === v), false)}.`),
    typed(`An undirected graph has ${n + 3} edges. What do the degrees of all its vertices add up to?`, 2 * (n + 3), 'Every edge adds 1 to the degree of both its ends, so the total is 2 × the number of edges.'),
    mc(`At most how many edges can a simple undirected graph with ${n} vertices have?`, (n * (n - 1)) / 2, [n * (n - 1), n * n, n - 1], `Each of the ${n} vertices can meet ${n - 1} others, and that counts every edge twice: ${n}·${n - 1}/2.`),
    typed(`How many edges does a tree with ${n} vertices have?`, n - 1, 'A tree always has one edge fewer than it has vertices.'),
  ];
};

// Functions with a root that every method can reach from friendly values.
const CURVES = [
  { f: (k) => `x^2 - ${k}`, ks: [3, 5, 6, 7, 10, 11], root: (k) => Math.sqrt(k) },
  { f: (k) => `x^3 - ${k}`, ks: [4, 10, 15, 20, 30], root: (k) => Math.cbrt(k) },
  { f: (k) => `x^3 - x - ${k}`, ks: [2, 4, 7, 12], root: null },
  { f: (k) => `x^3 + x - ${k}`, ks: [3, 5, 14, 20], root: null },
];
const curve = (rng) => {
  const c = pick(rng, CURVES);
  const f = c.f(pick(rng, c.ks));
  const fn = M.parseFn(f);
  let lo = 1;
  while (fn(lo + 1) < 0) lo++;
  return { f, fn, lo, hi: lo + 1, text: f.replace(/\^2/g, '²').replace(/\^3/g, '³').replace(/-/g, '−') };
};
const rootAsk = (method) => (rng) => {
  const out = [];
  const D = 4;
  if (method === 'fixed') {
    const [p, q] = pick(rng, [[2, 3], [3, 4], [4, 5], [2, 8], [5, 6]]);
    const g = `sqrt(${p}x + ${q})`;
    const x0 = int(rng, 1, 6);
    const r = M.rootSteps('fixed', { f: g, a: x0, n: 3 });
    const see = { tool: 'roots', input: { method, f: g, a: String(x0), n: '5' } };
    const G = `√(${p}x + ${q})`;
    out.push(mc(`Fixed-point iteration with g(x) = ${G} and x₀ = ${x0}. What is x₂?`, R(r.rows[1].x), [R(r.rows[0].x), R(r.rows[2].x), R(p * x0 + q)], `x₁ = g(${x0}) = ${R(r.rows[0].x)}, then x₂ = g(x₁) = ${R(r.rows[1].x)}.`, see, near(rng, r.rows[1].x)));
    const at = int(rng, 1, 5);
    const c = int(rng, 1, 9);
    const curved = rng() < 0.5 && at > 1; // this one diverges
    const slope = curved ? at : M.parseFn(g).slope(at);
    out.push({ type: 'tf', prompt: `For g(x) = ${curved ? `(x² + ${c})/2` : G}, |g′(${at})| = ${R(Math.abs(slope))}. If the root is near x = ${at}, fixed-point iteration with this g converges to it.`, answer: Math.abs(slope) < 1, why: `It converges when |g′(x)| is less than 1 near the root. Here it is ${R(Math.abs(slope))}.` });
    return out;
  }
  const { f, fn, lo, hi, text } = curve(rng);
  if (method === 'muller') {
    const [a, b, c] = [lo, hi + 1, hi];
    const r = M.rootSteps('muller', { f, a, b, c, n: 1 }).rows[0];
    const see = { tool: 'roots', input: { method, f, a: String(a), b: String(b), c: String(c), n: '3' } };
    const at = `f(x) = ${text} with x₀ = ${a}, x₁ = ${b}, x₂ = ${c}`;
    const why = `h₀ = ${R(r.h0)}, h₁ = ${R(r.h1)}, d₀ = ${R(r.d0)}, d₁ = ${R(r.d1)}. a = (d₁ − d₀)/(h₁ + h₀) = ${R(r.a)}, b = a·h₁ + d₁ = ${R(r.b)}, c = f(x₂) = ${R(r.c)}.`;
    const abc = (x, y, z) => `a = ${R(x)}, b = ${R(y)}, c = ${R(z)}`;
    out.push(mc(`Müller's method on ${at}. What are a, b and c in the first iteration?`, abc(r.a, r.b, r.c), [abc(r.a, r.d1, r.c), abc(r.d1 - r.d0, r.b, r.c), abc(r.a, r.b, fn(a)), abc(-r.a, r.b, r.c)], why, see));
    const bad = r.x2 - (2 * r.c) / (r.den === r.b + r.rad ? r.b - r.rad : r.b + r.rad);
    out.push(mc(`Müller's method on ${at}. What is x₃, to 4 decimals?`, R(r.x), [R(bad), R(r.x2 + (2 * r.c) / r.den), R(c)], `${why} The bigger denominator is ${R(r.den)}, so x₃ = ${c} − 2(${R(r.c)})/(${R(r.den)}) = ${R(r.x)}.`, see, near(rng, r.x)));
    return out;
  }
  const bracket = method === 'bisection' || method === 'falsepos';
  const start = method === 'newton' ? { a: hi } : { a: lo, b: hi };
  const r = M.rootSteps(method, { f, ...start, n: 3 });
  const [one, two] = r.rows;
  const see = { tool: 'roots', input: { method, f, a: String(start.a), b: String(start.b ?? ''), n: '5' } };
  const mid = (lo + hi) / 2;
  if (bracket) {
    const name = M.ROOTS[method].toLowerCase();
    const at = `f(x) = ${text} with XL = ${lo} and XU = ${hi}`;
    const fp = M.rootSteps('falsepos', { f, a: lo, b: hi, n: 1 }).root;
    out.push(mc(`Use ${name} on ${at}. What is XR in the first iteration?`, R(one.x), [R(mid), R(fp), R(lo + hi), R(M.rootSteps('newton', { f, a: hi, n: 1 }).root)], method === 'bisection' ? `XR = (XL + XU)/2 = (${lo} + ${hi})/2 = ${R(one.x)}.` : `f(${lo}) = ${R(one.fl)}, f(${hi}) = ${R(one.fu)}. XR = (XU·f(XL) − XL·f(XU)) / (f(XL) − f(XU)) = ${R(one.x)}.`, see, near(rng, one.x)));
    const box = (x, y) => `[${R(x)}, ${R(y)}]`;
    out.push(mc(`${M.ROOTS[method]} on ${at}. The first XR is ${R(one.x)} and f(XR) = ${R(one.fr)}. What is the next interval?`, box(one.nextLo, one.nextHi), [one.nextLo === lo ? box(one.x, hi) : box(lo, one.x), box(lo, hi), box(one.x, one.x + 1)], `f(XL)·f(XR) is ${one.fl * one.fr < 0 ? 'negative, so the root is between XL and XR. XU moves to XR' : 'positive, so the root is between XR and XU. XL moves to XR'}.`, see));
  } else {
    const at = method === 'newton' ? `x₀ = ${start.a}` : `x₋₁ = ${lo} and x₀ = ${hi}`;
    const w = method === 'newton' ? [start.a + one.fx / one.slope, start.a - one.slope / one.fx, mid, two.x] : [mid, M.rootSteps('newton', { f, a: hi, n: 1 }).root, hi + (one.from - one.x), two.x];
    out.push(mc(`${M.ROOTS[method]} on f(x) = ${text} with ${at}. What is x₁?`, R(one.x), w.map((v) => R(v)), method === 'newton' ? `f(${hi}) = ${R(one.fx)} and f′(${hi}) = ${R(one.slope)}. x₁ = ${hi} − ${R(one.fx)}/${R(one.slope)} = ${R(one.x)}.` : `f(${lo}) = ${R(one.fp)}, f(${hi}) = ${R(one.fx)}. x₁ = ${hi} − ${R(one.fx)}(${lo} − ${hi})/(${R(one.fp)} − ${R(one.fx)}) = ${R(one.x)}.`, see, near(rng, one.x, D)));
  }
  if (two && two.ea !== null) out.push(mc(`${M.ROOTS[method]} on f(x) = ${text}: the estimate goes from ${R(one.x)} to ${R(two.x)}. What is the approximate relative error?`, R(two.ea, 2) + '%', [R(Math.abs((two.x - one.x) / one.x) * 100, 2) + '%', R(Math.abs(two.x - one.x), 4) + '%', R(two.ea / 100, 4) + '%', R(two.ea * 2, 2) + '%'], `|(new − old)/new| × 100% = |(${R(two.x)} − ${R(one.x)})/${R(two.x)}| × 100% = ${R(two.ea, 2)}%. Divide by the new value, not the old one.`, see));
  return out;
};

const diffAsk = (rng) => {
  const { f, lo, text } = curve(rng);
  const h = pick(rng, [0.1, 0.2, 0.5]);
  const a = lo + 1;
  const r = M.numericSteps('diff', { f, a, h });
  const see = { tool: 'numeric', input: { method: 'diff', f, a: String(a), h: String(h) } };
  const all = { forward: r.forward, backward: r.backward, central: r.central };
  const say = { forward: `(f(${R(a + h)}) − f(${a}))/${h}`, backward: `(f(${a}) − f(${R(a - h)}))/${h}`, central: `(f(${R(a + h)}) − f(${R(a - h)}))/(2·${h})` };
  return Object.keys(all).map((k) => mc(`Estimate f′(${a}) for f(x) = ${text} with the ${k} difference and h = ${h}.`, R(all[k]), [...Object.keys(all).filter((x) => x !== k).map((x) => R(all[x])), R(r.exact), R(k === 'central' ? all[k] * 2 : all[k] * h)], `${say[k]} = ${R(all[k])}. The exact slope is ${R(r.exact)}.`, see, near(rng, all[k])));
};

const eulerAsk = (rng) => {
  const [f, text] = pick(rng, [['x + y', 'x + y'], ['x - y', 'x − y'], ['2x + y', '2x + y'], ['x*y', 'xy'], ['y - 2x', 'y − 2x']]);
  const h = pick(rng, [0.1, 0.2, 0.5]);
  const y0 = int(rng, 1, 3);
  const n = 2;
  const r = M.numericSteps('euler', { f, a: 0, b: y0, h, n });
  const F = M.parseFn(f);
  const late = y0 + h * F(h, y0); // slope taken at the new x
  const see = { tool: 'numeric', input: { method: 'euler', f, a: '0', b: String(y0), h: String(h), n: '4' } };
  return [
    mc(`Euler's method: dy/dx = ${text}, y(0) = ${y0}, h = ${h}. Estimate y(${R(2 * h)}).`, R(r.y), [R(r.pts[1][1]), R(M.numericSteps('euler', { f, a: 0, b: y0, h, n: 3 }).y), R(M.numericSteps('euler', { f, a: 0, b: y0, h: 2 * h, n: 1 }).y), R(late)], `y₁ = ${y0} + ${h}·(${R(F(0, y0))}) = ${R(r.pts[1][1])}. y₂ = ${R(r.pts[1][1])} + ${h}·(${R(F(h, r.pts[1][1]))}) = ${R(r.y)}.`, see, near(rng, r.y)),
    typed(`Euler's method from x = 0 to x = ${R(h * 4)} with h = ${h}. How many steps does it take?`, 4, `(${R(h * 4)} − 0)/${h} = 4.`, see),
  ];
};

const integralAsk = (methods) => (rng) => {
  const [f, text] = pick(rng, [['x^2 + 1', 'x² + 1'], ['x^3', 'x³'], ['1/(1 + x)', '1/(1 + x)'], ['e^x', 'eˣ'], ['x^3 + x', 'x³ + x'], ['sqrt(x + 1)', '√(x + 1)']]);
  const a = 0;
  const b = pick(rng, [1, 2, 3]);
  const val = Object.fromEntries(['trapezoid', 'simpson13', 'simpson38'].map((m) => [m, M.numericSteps(m, { f, a, b }).I]));
  return methods.map((m) => {
    const r = M.numericSteps(m, { f, a, b });
    const rule = { trapezoid: `(b − a)·(f(a) + f(b))/2`, simpson13: '(b − a)·(f(x₀) + 4f(x₁) + f(x₂))/6', simpson38: '(b − a)·(f(x₀) + 3f(x₁) + 3f(x₂) + f(x₃))/8' }[m];
    const flat = ((b - a) * r.ys.reduce((p, q) => p + q, 0)) / r.ys.length; // weights forgotten
    return mc(`Use ${M.NUMERIC[m].replace('Trapezoidal', 'the trapezoidal')} once (no smaller pieces) to estimate the integral of ${text} from ${a} to ${b}.`, R(r.I), [...Object.keys(val).filter((x) => x !== m).map((x) => R(val[x])), R(r.I * 2), R(flat)], `x: ${r.xs.map((x) => R(x)).join(', ')}. f(x): ${r.ys.map((y) => R(y)).join(', ')}. ${rule} = ${R(r.I)}.`, { tool: 'numeric', input: { method: m, f, a: String(a), b: String(b), n: '1' } }, near(rng, r.I));
  });
};

const ffAsk = (rng) => {
  const out = [];
  const type = pick(rng, ['SR', 'JK', 'D', 'T']);
  const ff = M.FF[type];
  const q = int(rng, 0, 1);
  const v = ff.ins.map(() => int(rng, 0, 1));
  const n = ff.next(q, v);
  const ins = ff.ins.map((x, i) => `${x} = ${v[i]}`).join(', ');
  out.push(mc(`${/^SR/.test(type) ? 'An' : 'A'} ${type} flip-flop has Q = ${q}. At the clock edge, ${ins}. What is the next state?`, n === null ? 'Not allowed (indeterminate)' : String(n), ['0', '1', 'Not allowed (indeterminate)', 'It depends on the last input'], n === null ? 'S = R = 1 asks to set and reset at the same time.' : `From Q = ${q}, ${ins} gives ${n}.`));
  const t2 = pick(rng, ['JK', 'SR']);
  const [p, w] = [int(rng, 0, 1), int(rng, 0, 1)];
  const need = M.FF[t2].need(p, w).join(' ');
  const fits = (s) => { const c = s.split(' ').map((x) => (x === 'X' ? [0, 1] : [+x])); return c[0].every((x) => c[1].every((y) => M.FF[t2].next(p, [x, y]) === w)); };
  out.push(mc(`Excitation table: what must ${M.FF[t2].ins.join(' and ')} be so that ${t2 === 'SR' ? 'an SR' : 'a JK'} flip-flop goes from Q = ${p} to Q = ${w}? (X = don't care)`, need, ['0 X', '1 X', 'X 1', 'X 0', '1 0', '0 1'].filter((x) => x !== need && !fits(x)), `From ${p} to ${w}, ${M.FF[t2].ins.map((x, i) => `${x} = ${need.split(' ')[i]}`).join(' and ')}. X means both values work.`));
  const states = int(rng, 3, 14);
  out.push(typed(`How many flip-flops does a circuit with ${states} states need?`, M.bitsFor(states), `n flip-flops give 2ⁿ codes. 2${{ 1: '¹', 2: '²', 3: '³', 4: '⁴' }[M.bitsFor(states)]} = ${2 ** M.bitsFor(states)} is the first that covers ${states}.`));
  const [k, x] = [int(rng, 2, 4), int(rng, 1, 2)];
  out.push(typed(`A sequential circuit has ${k} flip-flops and ${x} input${x > 1 ? 's' : ''}. How many rows does its full state table have?`, 2 ** (k + x), `Every flip-flop and every input doubles the rows: 2^(${k} + ${x}) = ${2 ** (k + x)}.`));
  return out;
};

const reduceAsk = (rng) => {
  // start from a small machine, then split states so some are equal on purpose
  const S = ['a', 'b', 'c', 'd', 'e', 'f'];
  for (let t = 0; t < 300; t++) {
    const rows = S.map((s) => [s, pick(rng, S), pick(rng, S), String(int(rng, 0, 1)), String(int(rng, 0, 1))]);
    const j = int(rng, 2, 5);
    const i = int(rng, 0, j - 1);
    rows[j] = [S[j], ...rows[i].slice(1)];
    const r = M.reduceStates(rows);
    if (r.rows.length < 3 || r.rows.length > 5 || M.equivalentCount(rows) !== r.rows.length) continue;
    const text = rows.map((x) => `${x[0]}: ${x[1]}/${x[3]}, ${x[2]}/${x[4]}`).join('; ');
    const see = { tool: 'states', input: { rows: rows.map(show).join('\n') } };
    const pairs = r.same.map((p) => p.join(' and '));
    const wrong = [];
    for (const x of S) for (const y of S) if (x < y && !M.equivalent(rows, x, y)) wrong.push(x + ' and ' + y);
    return [
      typed(`State table, written as next state/output for x = 0, then for x = 1: ${text}. How many states are left after state reduction?`, r.rows.length, `${r.same.map(([x, y]) => `${x} and ${y} are equivalent, so remove ${y}`).join('. ')}. ${r.rows.length} states are left.`, see),
      mc(`State table, written as next state/output for x = 0, then for x = 1: ${text}. Which two states are equivalent?`, pairs[0], [pick(rng, wrong), pick(rng, wrong), pick(rng, wrong), pick(rng, wrong)], `Both rows have the same next states and the same outputs, so ${pairs[0]} can become one state.`, see),
    ];
  }
  return [];
};

const designAsk = (rng) => {
  const type = pick(rng, ['JK', 'D', 'T']);
  const next = Array.from({ length: 8 }, () => pick(rng, ['00', '01', '10', '11']));
  const see = { tool: 'design', input: { type, next: show(next) } };
  const r = M.designSteps(type, next, kmapSolve);
  const table = [0, 1, 2, 3].map((s) => `${s >> 1}${s & 1}: ${next[s * 2]}, ${next[s * 2 + 1]}`).join('; ');
  const m = int(rng, 0, 7);
  const row = r.rows[m];
  const vals = row.slice(5).join(' ');
  const cols = r.cols.join(' ');
  const flipX = (s) => s.split(' ').map((x) => (x === 'X' ? '0' : x === '1' ? '0' : '1')).join(' ');
  const swap = vals.split(' ').reverse().join(' ');
  const forNext = [...next[m]].join(type === 'JK' ? ' X ' : ' ') + (type === 'JK' ? ' X' : '');
  return [
    mc(`Design with ${type} flip-flops A and B. Present state AB = ${row[0]}${row[1]}, x = ${row[2]}, next state ${row[3]}${row[4]}. What are ${cols}?`, vals, [flipX(vals), swap, forNext], `A goes ${row[0]} to ${row[3]} and B goes ${row[1]} to ${row[4]}. The ${type} excitation table gives ${r.cols.map((c, i) => c + ' = ' + row[5 + i]).join(', ')}.`, see, (i) => vals.split(' ').map((x, k) => (((i + 1) >> k) & 1 ? (x === '1' ? '0' : '1') : x)).join(' ')),
    strict(mc(`Design with D flip-flops. Next states for x = 0 and x = 1 are ${table}. What is the simplest D for flip-flop A? (Minterms are read as A, B, x.)`, ...(() => {
      const ones = next.flatMap((s, k) => (s[0] === '1' ? [k] : []));
      const eq = (o) => (!o.length ? '0' : o.length === 8 ? '1' : kmapSolve(3, o).sop.replace(/C/g, 'x'));
      const B = next.flatMap((s, k) => (s[1] === '1' ? [k] : []));
      return [eq(ones), [eq([0, 1, 2, 3, 4, 5, 6, 7].filter((k) => !ones.includes(k))), eq(B), 'A', "Bx"].map((s) => String(s)), `D is simply the next state of A. It is 1 in minterms ${ones.join(', ') || 'none'}, which simplifies to ${eq(ones)}.`];
    })(), { tool: 'design', input: { type: 'D', next: show(next) } }, () => pick(rng, ['A + x', 'Ax', 'B + x', 'x', 'B', 'AB'])), ['A', 'B', 'x']),
  ];
};

const baseAsk = (rng) => {
  const n = int(rng, 20, 250);
  const b = pick(rng, [2, 8, 16]);
  const name = { 2: 'binary', 8: 'octal', 16: 'hexadecimal' };
  const to = convertBase(String(n), 10, b).out;
  const see = { tool: 'base', input: { num: String(n), from: 10, to: b } };
  const other = pick(rng, [2, 8, 16].filter((x) => x !== b));
  const m = int(rng, 20, 250);
  const back = convertBase(String(m), 10, other).out;
  return [
    typed(`Convert ${n} from decimal to ${name[b]}.`, to, `Divide by ${b} again and again and read the remainders from the bottom up: ${to}.`, see),
    typed(`Convert ${back} from ${name[other]} to decimal.`, m, `Multiply each digit by its power of ${other} and add: ${m}.`, { tool: 'base', input: { num: back, from: other, to: 10 } }),
  ];
};

const boolAsk = (rng) => {
  const ones = distinct(rng, int(rng, 3, 5), 0, 7).sort((a, b) => a - b);
  const r = kmapSolve(3, ones);
  const bad = (o) => kmapSolve(3, o.sort((a, b) => a - b)).sop;
  const zeros = r.zeros;
  const out = [strict(mc(`Simplify F(A, B, C) = Σm(${ones.join(', ')}) to the shortest sum of products.`, r.sop, [bad([...zeros]), bad([...ones.slice(1)]), bad([...ones, zeros[0]])], `The K-map groups are ${r.sopGroups.map((g) => `${g.t} (cells ${g.cells.join(', ')})`).join(' and ')}.`, { tool: 'kmap', input: { vars: 3, ones: show(ones), dcs: '' } }), ['A', 'B', 'C'])];
  const e = pick(rng, ["AB' + C", "A'B + BC", "AB + A'C", "A^B", "AC' + B"]);
  const t = truthTable(e);
  out.push(mc(`Which minterms make F(${t.vars.join(', ')}) = ${e} equal to 1? (^ is XOR)`, t.ones.join(', '), [t.rows.filter((x) => !x.out).map((x) => x.m).join(', '), t.ones.slice(1).join(', '), [...t.ones, t.rows.find((x) => !x.out).m].sort((a, b) => a - b).join(', ')], `Try every row of the truth table. F is 1 in rows ${t.ones.join(', ')}.`, { tool: 'truthtable', input: e }));
  return out;
};

// ---- combinational circuits

const V4 = ['A', 'B', 'C', 'D'];
const onesOf = (vars, f) => Array.from({ length: 1 << vars.length }, (_, m) => m).filter((m) => f(...vars.map((_, k) => (m >> (vars.length - 1 - k)) & 1)));
const blocks = (vars, ones, via = vars[0]) => ({ tool: 'blocks', input: { vars: show(vars), ones: show(ones), via } });
const bits = (n, w = 4) => n.toString(2).padStart(w, '0');

const MACHINES = ['An alarm rings', 'A warning light turns on', 'A pump starts', 'A machine stops'];
// A design problem in words. Each has the function and the usual misreadings.
const STORIES = [
  (p, q, r, s) => ({ say: `at least one of these is true: ${p} and ${q} are both on, or ${q}, ${r} and ${s} are all on`, eq: `${p}${q} + ${q}${r}${s}`, no: [`${p}${q}${r}${s}`, `(${p} + ${q})(${q} + ${r} + ${s})`, `${p}${q}`] }),
  (p, q, r, s) => ({ say: `${p} or ${q} is on and, at the same time, ${r} or ${s} is on`, eq: `(${p} + ${q})(${r} + ${s})`, no: [`${p}${q} + ${r}${s}`, `${p} + ${q} + ${r} + ${s}`, `${p}${q}${r}${s}`] }),
  (p, q, r, s) => ({ say: `${p} is on while ${q} is off, or ${r} and ${s} are both on`, eq: `${p}${q}′ + ${r}${s}`, no: [`${p}${q} + ${r}${s}`, `${p}′${q} + ${r}${s}`, `${p}${q}′${r}${s}`] }),
  (p, q, r) => ({ say: `${p} is on and exactly one of ${q} and ${r} is on`, eq: `${p}(${q}′${r} + ${q}${r}′)`, no: [`${p}(${q} + ${r})`, `${p} + ${q}${r}′`, `${p}${q}${r}`] }),
];
const combAsk = (rng) => {
  const vars = distinct(rng, 4, 0, 3).map((i) => V4[i]);
  const st = pick(rng, STORIES)(...vars);
  const who = pick(rng, MACHINES);
  const list = (eq) => { const f = parseBool(eq.replace(/′/g, "'"), V4); return onesOf(V4, (A, B, C, D) => f({ A, B, C, D })); };
  const right = list(st.eq);
  const k = pick(rng, [2, 3]);
  const count = (lo, hi = 4) => onesOf(V4, (...v) => { const c = v.reduce((x, y) => x + y, 0); return c >= lo && c <= hi; }).join(', ');
  const row = int(rng, 0, 15);
  const term = (r, flip = '') => V4.map((v, i) => v + ((bits(r)[i] === '0') !== (flip === 'all' || flip === v) ? '′' : '')).join('');
  return [
    mc(`${who} (F = 1) when ${st.say}. The inputs are switches A, B, C, D (1 = on, A is the highest bit). Which minterms belong to F?`, right.join(', '), st.no.map((e) => list(e).join(', ')), `Put into symbols: F = ${st.eq}. It is 1 in rows ${right.join(', ')} of the truth table.`, blocks(V4, right)),
    mc(`${who} (F = 1) when ${k} or more of the switches A, B, C, D are on. Which minterms belong to F?`, count(k), [count(k, k), count(k + 1), count(k - 1)], `Count the 1s in each row number written in binary, and keep the rows with ${k} or more.`, blocks(V4, count(k).split(', ').map(Number))),
    mc(`A truth table has inputs A, B, C, D, and the output is 1 in row ${bits(row)}. Which minterm is that?`, term(row), [term(row, 'all'), term(row, 'D'), term(row, 'A')], `A 0 gives the letter with a mark, a 1 gives the plain letter: ${term(row)}, which is m${row}.`, blocks(V4, [row])),
  ];
};

const adderAsk = (rng) => {
  const [a, b, c] = [int(rng, 0, 1), int(rng, 0, 1), int(rng, 0, 1)];
  const t = a + b + c;
  const say = (s, k) => `Sum = ${s}, carry out = ${k}`;
  const x = int(rng, 3, 15);
  const y = int(rng, 3, 15);
  let k = 0;
  const carries = [0, 1, 2, 3].map((i) => (k = +(((x >> i) & 1) + ((y >> i) & 1) + k > 1)));
  const see = { tool: 'truthtable', input: 'A^B^C' };
  return [
    mc(`A full adder gets A = ${a}, B = ${b} and carry in = ${c}. What comes out?`, say(t & 1, t >> 1), [0, 1, 2, 3].filter((z) => z !== t).map((z) => say(z & 1, z >> 1)), `${a} + ${b} + ${c} = ${t}, which is ${bits(t, 2)} in binary: carry ${t >> 1}, sum ${t & 1}.`, see),
    mc(`A 4-bit adder made of four full adders adds ${bits(x)} and ${bits(y)} (first carry in = 0). What are the last carry out and the 4 sum bits?`, `${(x + y) >> 4} and ${bits((x + y) & 15)}`, [`${1 - ((x + y) >> 4)} and ${bits((x + y) & 15)}`, `${(x + y) >> 4} and ${bits(x ^ y)}`, `${(x + y) >> 4} and ${bits((x + y + 1) & 15)}`], `${x} + ${y} = ${x + y}. The carries out of the stages, from the lowest bit up, are ${carries.join(', ')}.`, see, (i) => `${(x + y) >> 4} and ${bits((x + y + 2 + i) & 15)}`),
  ];
};

const subAsk = (rng) => {
  const [x, y, z] = [int(rng, 0, 1), int(rng, 0, 1), int(rng, 0, 1)];
  const v = x - y - z;
  const say = (d, b) => `Difference = ${d}, borrow = ${b}`;
  const right = [Math.abs(v) % 2, +(v < 0)];
  return [mc(`A full subtractor finds x − y − z with x = ${x}, y = ${y} and borrow in z = ${z}. What comes out?`, say(...right), [[0, 0], [0, 1], [1, 0], [1, 1]].filter((p) => p.join() !== right.join()).map((p) => say(...p)), `${x} − ${y} − ${z} = ${String(v).replace('-', '−')}. ${v < 0 ? 'It is below 0, so it borrows 2 from the next column' : 'It is not below 0, so nothing is borrowed'}: difference ${right[0]}, borrow ${right[1]}.`, { tool: 'truthtable', input: "x'y + x'z + yz" })];
};

const someOnes = (rng, n) => distinct(rng, int(rng, n === 3 ? 3 : 5, n === 3 ? 5 : 8), 0, (1 << n) - 1).sort((a, b) => a - b);
const decoderAsk = (rng, hard) => {
  const n = hard ? 4 : 3;
  const vars = V4.slice(0, n);
  const ones = someOnes(rng, n);
  const f = `F(${vars.join(', ')}) = Σm(${ones.join(', ')})`;
  const zeros = onesOf(vars, () => 1).filter((m) => !ones.includes(m));
  const code = int(rng, 0, 7);
  const back = parseInt([...bits(code, 3)].reverse().join(''), 2);
  const outs = pick(rng, [2, 3, 4]);
  return [
    mc(`Which outputs of a ${n}-to-${1 << n} decoder go into the OR gate for ${f}?`, ones.join(', '), [zeros.join(', '), ones.map((m) => m + 1).filter((m) => m < 1 << n).join(', '), ones.slice(1).join(', ')], `Each decoder output is one minterm, so take exactly the outputs in the list: ${ones.join(', ')}.`, blocks(vars, ones)),
    mc(`A 3-to-8 decoder has inputs A, B, C, with A as the highest bit. A B C = ${show([...bits(code, 3)])}. Which output is 1?`, 'D' + code, [back, 7 - code, (code + 1) % 8].map((i) => 'D' + i), `${bits(code, 3)} in binary is ${code}, so only D${code} is 1.`, blocks(['A', 'B', 'C'], [code]), (i) => 'D' + ((code + 2 + i) % 8)),
    mc(`You build a circuit with ${n} inputs and ${outs} outputs from one decoder and OR gates (one per output). What is the smallest set that works?`, `A ${n}-to-${1 << n} decoder and ${outs} OR gates`, [`A ${n}-to-${1 << n} decoder and ${n} OR gates`, `A ${n - 1}-to-${1 << (n - 1)} decoder and ${outs} OR gates`, `A ${n + 1}-to-${2 << n} decoder and ${outs} OR gates`, `A ${n}-to-${1 << n} decoder and ${1 << n} OR gates`], `${n} inputs make ${1 << n} minterms, so ${n}-to-${1 << n}. Each output has its own OR gate.`, blocks(vars, ones)),
  ];
};

const muxAsk = (rng, hard) => {
  const n = hard ? 4 : 3;
  const vars = V4.slice(0, n);
  const ones = someOnes(rng, n);
  const via = pick(rng, [vars[0], vars[0], vars[n - 1]]);
  const r = M.blockSteps(vars, ones, via);
  const swap = (d) => (d === via ? via + '′' : d === via + '′' ? via : d);
  const f = `F(${vars.join(', ')}) = Σm(${ones.join(', ')})`;
  const see = blocks(vars, ones, via);
  const rest = 'selects ' + r.sel.join(', ');
  const other = M.blockSteps(vars, ones, via === vars[0] ? vars[n - 1] : vars[0]).data.map((d) => d.replace(/[A-Z]/, via));
  const k = int(rng, 0, r.data.length - 1);
  const pair = r.frames[3 + k].rows[k];
  return [
    mc(`${f} is built with a ${1 << (n - 1)}-to-1 MUX: ${rest}, and ${via} on the data inputs. What are I0 to I${r.data.length - 1}?`, show(r.data), [show(r.data.map(swap)), show(other), show([...r.data].reverse()), show(r.data.map((d) => (d === '1' ? '0' : d === '0' ? '1' : d)))], `Pair the rows that differ only in ${via}. Both 1 gives 1, none gives 0, only ${via} = 1 gives ${via}, only ${via} = 0 gives ${via}′. Result: ${show(r.data)}.`, see, slip(show(r.data))),
    mc(`${f} is built with a ${1 << (n - 1)}-to-1 MUX: ${rest}, and ${via} on the data inputs. What goes into I${k}?`, r.data[k], ['0', '1', via, via + '′'], `I${k} looks at rows ${pair[1].replace(/\D/g, '')} (${via} = 0) and ${pair[2].replace(/\D/g, '')} (${via} = 1). ${r.frames[3 + k].note.replace(/^I\d+: (.)/, (_, c) => c.toUpperCase())}`, see),
    mc(`A MUX has select lines S1 = ${k >> 1 & 1}, S0 = ${k & 1} and data inputs I0 to I3 = 0 1 1 0. What is the output?`, [0, 1, 1, 0][k & 3], [1 - [0, 1, 1, 0][k & 3], 'It depends on the clock', 'All four inputs at once'], `The selects ${k >> 1 & 1}${k & 1} pick I${k & 3}, which is ${[0, 1, 1, 0][k & 3]}.`, blocks(['A', 'B', 'C'], [2, 3, 4, 5], 'C')),
  ];
};

const compareAsk = (rng) => {
  const a = int(rng, 1, 14);
  const b = pick(rng, [a, a ^ 1, a ^ 2, a ^ 4, int(rng, 0, 15)]);
  const at = [3, 2, 1, 0].find((i) => ((a ^ b) >> i) & 1);
  const right = a > b ? 'A > B' : a < b ? 'A < B' : 'A = B';
  return [mc(`A 4-bit comparator gets A = ${bits(a)} and B = ${bits(b)}. Starting from the highest bit, what decides the result?`, a === b ? 'No bit differs, so A = B' : `Bit ${at}, so ${right}`, [`Bit ${at ?? 3}, so ${a > b ? 'A < B' : 'A > B'}`, a === b ? 'Bit 0, so A < B' : 'No bit differs, so A = B', `Bit ${at === 0 ? 3 : 0}, so ${right === 'A = B' ? 'A > B' : right}`], a === b ? 'All four pairs are equal.' : `The first pair that differs, from the left, is bit ${at}. The number with the 1 there is larger.`, { tool: 'truthtable', input: "AB + A'B'" })];
};
const encoderAsk = (rng) => { const d = int(rng, 1, 7); return [mc(`An octal-to-binary encoder has only input D${d} on. What are its three outputs, highest bit first?`, bits(d, 3), [bits(7 - d, 3), bits((d + 1) % 8, 3), bits((d + 6) % 8, 3)], `The outputs are the number of the input in binary: ${d} = ${bits(d, 3)}.`, { tool: 'base', input: { num: String(d), from: 10, to: 2 } }, (i) => bits((d + 2 + i) % 8, 3))]; };
const demuxAsk = (rng) => { const n = pick(rng, [2, 3, 4]); return [mc(`How many select lines does a 1-to-${1 << n} demultiplexer need?`, n, [n + 1, n - 1, 1 << n], `${n} select lines make 2^${n} = ${1 << n} different codes, one per output.`, blocks(['A', 'B', 'C'], [1, 2]))]; };
const parityAsk = (rng) => { const v = int(rng, 1, 30); const s = bits(v, 5); const c = [...s].filter((x) => x === '1').length; return [mc(`All five bits ${s} go into one big XOR. What is the output, and what does it say?`, c % 2 ? '1: an odd number of 1s' : '0: an even number of 1s', [c % 2 ? '0: an even number of 1s' : '1: an odd number of 1s', c % 2 ? '1: an even number of 1s' : '0: an odd number of 1s', `${c % 2 ? 0 : 1}: ${c % 2 ? 'an odd' : 'an even'} number of 1s`], `There are ${c} ones. XOR of many bits is 1 exactly when the count of 1s is odd.`, { tool: 'truthtable', input: 'A^B^C^D' })]; };

// ------------------------------------------------------------ circuits, detectors

// Loads chosen so every answer is a whole number or a short decimal.
const PAR = [[3, 6, 2], [6, 12, 4], [4, 12, 3], [10, 15, 6], [20, 30, 12], [5, 20, 4], [12, 24, 8], [8, 24, 6], [10, 10, 5], [30, 60, 20]];
const ohmAsk = (rng) => {
  const [a, b, p] = pick(rng, PAR);
  const s = int(rng, 1, 9);
  const total = s + p;
  const amps = int(rng, 1, 4);
  const volts = total * amps;
  const net = `R1 = ${s} Ω is in series with R2 = ${a} Ω and R3 = ${b} Ω, which are in parallel with each other.`;
  const i2 = R(amps * p / a, 3);
  return [
    typed(`${net} What is the total resistance in Ω?`, total, `R2 and R3 together: (${a} × ${b}) / (${a} + ${b}) = ${p} Ω. Add R1: ${s} + ${p} = ${total} Ω.`),
    typed(`${net} The source is ${volts} V. How much current leaves the source, in A?`, amps, `The total resistance is ${total} Ω, so I = V / R = ${volts} / ${total} = ${amps} A.`),
    mc(`${net} The source is ${volts} V. What is the voltage over R2?`, amps * p + ' V', [volts + ' V', amps * s + ' V', amps * a + ' V', R(volts / 2, 2) + ' V'], `All ${amps} A go through R1, which takes ${amps} × ${s} = ${amps * s} V. What is left, ${volts} − ${amps * s} = ${amps * p} V, is over R2 and R3 alike.`),
    mc(`${net} ${amps} A flows through R1. How much flows through R2?`, i2 + ' A', [amps + ' A', R(amps - i2, 3) + ' A', R(amps / 2, 3) + ' A', R(amps * p / s, 3) + ' A'], `The parallel part has ${amps} × ${p} = ${amps * p} V, so R2 gets ${amps * p} / ${a} = ${i2} A.`),
  ];
};

// Where a pattern ends in a stream of bits; without overlap the search starts over.
export function detect(stream, pattern, overlap) {
  const ends = [];
  for (let i = 0, from = 0; i + 1 <= stream.length; i++) {
    const at = i - pattern.length + 1;
    if (at >= from && stream.slice(at, i + 1) === pattern) { ends.push(i); if (!overlap) from = i + 1; }
  }
  return ends;
}
const detectAsk = (rng) => {
  const pattern = pick(rng, ['101', '1011', '1001', '010', '110', '0110', '111', '1010']);
  const tail = [...pattern].map((_, k) => k).slice(1).reverse().find((k) => pattern.startsWith(pattern.slice(-k))) || 0;
  let stream;
  do {
    const bit = () => pick(rng, ['0', '1']);
    stream = bit() + pattern + pattern.slice(tail) + bit() + bit() + bit() + bit();
  } while (tail && detect(stream, pattern, true).length === detect(stream, pattern, false).length);
  const overlap = rng() < 0.5;
  const out = (ends) => [...stream].map((_, i) => +ends.includes(i)).join('');
  const right = out(detect(stream, pattern, overlap));
  const n = pattern.length;
  const moore = rng() < 0.5;
  const states = moore ? n + 1 : n;
  return [
    mc(`A Mealy detector for ${pattern} ${overlap ? 'allows' : 'does not allow'} overlapping. The input is ${stream}. What is the output?`, right, [out(detect(stream, pattern, !overlap)), '0' + right.slice(0, -1), right.slice(1) + '0', out(detect(stream, pattern, true).slice(0, 1))], `The output is 1 on the last bit of every match. ${overlap ? 'The end of one match may start the next one.' : 'After a match, it starts over with fresh bits.'}`, undefined, (i) => right.slice(i + 2) + right.slice(0, i + 2)),
    typed(`What is the smallest number of states for a ${moore ? 'Moore' : 'Mealy'} machine that detects ${pattern}, with overlapping?`, states, moore ? `One state for each length matched so far (0 to ${n}): ${n + 1}. The last one gives the output 1.` : `One state for each part matched so far (0 to ${n - 1} bits): ${n}. The last bit gives the output on an arrow, so it needs no state of its own.`),
    typed(`A ${moore ? 'Moore' : 'Mealy'} detector has ${states} states. How many flip-flops does it need at least?`, Math.ceil(Math.log2(states)), `k flip-flops can hold 2^k states, and 2^${Math.ceil(Math.log2(states))} = ${2 ** Math.ceil(Math.log2(states))} is the first power of 2 that is at least ${states}.`),
  ];
};

// A clocked circuit read from its equations: present state and input -> next state.
const NEXT = { D: (q, [d]) => d, T: (q, [t]) => q ^ t, JK: (q, [j, k]) => (j && !q) || (!k && q) ? 1 : 0 };
const TERMS2 = ["Ax", "Bx", "A'x", "B'x", "Ax'", "Bx'", "AB", "A'B", "AB'", 'x', "x'", 'A', 'B'];
export function nextState(type, eqs, A, B, x) {
  const val = (e) => parseBool(e, ['A', 'B', 'x'])({ A, B, x }) ? 1 : 0;
  const k = eqs.length / 2;
  return [NEXT[type](A, eqs.slice(0, k).map(val)), NEXT[type](B, eqs.slice(k).map(val))];
}
const analyzeAsk = (rng) => {
  for (;;) { const q = analyzeOnce(rng); if (q) return q; }
};
function analyzeOnce(rng) {
  const type = pick(rng, ['D', 'D', 'JK', 'T']);
  const eq = () => { const [a, b] = [pick(rng, TERMS2.slice(0, 9)), pick(rng, TERMS2)]; return a === b || rng() < 0.4 ? a : `${a} + ${b}`; };
  const names = type === 'JK' ? ['JA', 'KA', 'JB', 'KB'] : [type + 'A', type + 'B'];
  const eqs = names.map(eq);
  const nice = (e) => e.replace(/'/g, '′');
  const given = names.map((n, i) => `${n} = ${nice(eqs[i])}`).join(', ');
  const [A, B, x] = [int(rng, 0, 1), int(rng, 0, 1), int(rng, 0, 1)];
  const val = (e) => (parseBool(e, ['A', 'B', 'x'])({ A, B, x }) ? 1 : 0);
  const to = nextState(type, eqs, A, B, x).join('');
  const rule = { D: 'A D flip-flop simply takes D as its next state.', T: 'A T flip-flop flips when T = 1 and stays when T = 0.', JK: 'JK: 00 stays, 01 resets, 10 sets, 11 flips.' }[type];
  const stream = Array.from({ length: 3 }, () => int(rng, 0, 1));
  const path = [[0, 0]];
  for (const b of stream) path.push(nextState(type, eqs, ...path[path.length - 1], b));
  if (new Set(path.map(String)).size < 3) return null; // a circuit that hardly moves asks nothing
  const all4 = ['00', '01', '10', '11'];
  const ff = pick(rng, [2, 3]);
  const inp = pick(rng, [1, 2]);
  return [
    mc(`A circuit with two ${type} flip-flops has ${given}. The present state AB is ${A}${B} and x = ${x}. What is the next state AB?`, to, all4.filter((s) => s !== to), `${names.map((n, i) => `${n} = ${val(eqs[i])}`).join(', ')}. ${rule} Next state: ${to}.`),
    mc(`A circuit with two ${type} flip-flops has ${given}. It starts in AB = 00 and gets x = ${stream.join(', ')}. In which state does it end?`, path[3].join(''), all4.filter((s) => s !== path[3].join('')), `Step by step: ${path.map((p) => p.join('')).join(' → ')}. ${rule}`),
    typed(`A sequential circuit has ${ff} flip-flops and ${inp} input${inp > 1 ? 's' : ''}. How many rows does its full state table have, one per present state and input combination?`, 2 ** (ff + inp), `2^(${ff} + ${inp}) = ${2 ** (ff + inp)}: every present state together with every input.`),
    typed(`How many circles does the state diagram of a circuit with ${ff} flip-flops have at most?`, 2 ** ff, `One circle per state, and ${ff} flip-flops have 2^${ff} = ${2 ** ff} states.`),
  ];
};

// Bairstow: divide by x² − rx − s twice, then correct r and s.
export function bairstow(a, r, s) { // a from the highest power down
  const run = (v) => { const o = []; v.forEach((q, i) => o.push(q + (i > 0 ? r * o[i - 1] : 0) + (i > 1 ? s * o[i - 2] : 0))); return o; };
  const b = run(a);
  const c = run(b.slice(0, -1));
  const n = b.length;
  const [b0, b1, c1, c2, c3] = [b[n - 1], b[n - 2], c[n - 2], c[n - 3], c[n - 4] ?? 0];
  const det = c2 * c2 - c1 * c3;
  return { b, c, dr: (-b1 * c2 + b0 * c3) / det, ds: (-b0 * c2 + b1 * c1) / det, det };
}
const bairstowAsk = (rng) => {
  let a; let r; let s; let k;
  do {
    a = [1, ...Array.from({ length: 3 }, () => int(rng, -6, 6))];
    [r, s] = [pick(rng, [-2, -1, 1, 2]), pick(rng, [-2, -1, 1, 2])];
    k = bairstow(a, r, s);
  } while (!a[3] || Math.abs(k.det) < 1 || Math.abs(k.dr) > 5 || Math.abs(k.ds) > 5 || new Set(k.b).size < 4);
  const m = (v) => String(v).replace('-', '−');
  const poly = 'x³' + a.slice(1).map((v, i) => (v ? ` ${v < 0 ? '−' : '+'} ${Math.abs(v) === 1 && i < 2 ? '' : Math.abs(v)}${['x²', 'x', ''][i]}` : '')).join('');
  const row = (v) => v.map(m).join(', ');
  const wrongS = a.map((_, i) => i).reduce((o, i) => [...o, a[i] + (i ? r * o[i - 1] : 0) - (i > 1 ? s * o[i - 2] : 0)], []);
  const wrongR = a.map((_, i) => i).reduce((o, i) => [...o, a[i] + (i ? r * o[i - 1] : 0)], []);
  const start = `Bairstow's method on ${poly} with r = ${m(r)} and s = ${m(s)}.`;
  const [p, q] = distinct(rng, 2, -5, 6).sort((x, y) => x - y);
  const [R1, S1] = [p + q, -p * q];
  return [
    mc(`${start} What are b₃, b₂, b₁, b₀?`, row(k.b), [row(wrongS), row(wrongR), row(a), row(k.b.map((v, i) => (i === 3 ? v + r : v)))], `Start with b₃ = a₃, then b₂ = a₂ + r·b₃, and after that bᵢ = aᵢ + r·bᵢ₊₁ + s·bᵢ₊₂.`),
    mc(`${start} The b values are ${row(k.b)}. What are c₃, c₂, c₁?`, row(k.c), [row(k.b.slice(0, 3)), row([k.c[0], k.c[1], k.b[2] + r * k.c[1]]), row([k.c[0], k.c[1], k.c[2] + 1]), row(k.c.map((v) => -v))], 'The same recurrence once more, on the b values: c₃ = b₃, c₂ = b₂ + r·c₃, c₁ = b₁ + r·c₂ + s·c₃.'),
    mc(`Bairstow's method ends with r = ${m(R1)} and s = ${m(S1)}. Which two roots does that give?`, `${m(p)} and ${m(q)}`, [`${m(-q)} and ${m(-p)}`, `${m(R1)} and ${m(S1)}`, `${m(p + 1)} and ${m(q - 1)}`, `${m(p)} and ${m(-q)}`], `The roots of x² − rx − s are x = (r ± √(r² + 4s)) / 2. Here √(${R1 * R1} + ${m(4 * S1)}) = ${q - p}.`),
  ];
};

// ------------------------------------------------------------ the registry

// title: a lesson whose title says this teaches it. body: said this often in
// the lessons, it is taught too. also: must appear somewhere, for words that
// mean other things elsewhere ("heap" memory, "secant" in trigonometry).
// tool: null when no tool shows the steps.
const S = (id, name, title, ask, tool, input, more = {}) => ({ id, name, title, ask, tool, input, ...more });
const ROOTISH = /\broots?\b|iterat|bracket/i;
const JAVA = { also: /\bjava\b|\bpublic (?:static void|class)\b|System\.out/i };
const SKILLS = [
  S('heap', 'Heaps', /\b(?:binary heaps?|heaps?|max-?heaps?|min-?heaps?|heapify)\b/i, heapAsk, 'heap', { kind: 'max', op: 'build', list: '4 10 3 5 1 8 7' }, { also: /max-?heap|min-?heap|percolate|heapify|sift/i }),
  S('hash-chain', 'Chaining', /\bchaining\b/i, hashAsk(['chain']), 'hash', { way: 'chain', keys: '15 22 8 29 36', m: 7 }, { also: /\bhash/i }),
  S('hash-open', 'Open addressing', /\bopen addressing|(?:linear|quadratic) probing|double hashing\b/i, hashAsk(['linear', 'quadratic', 'double']), 'hash', { way: 'linear', keys: '15 22 8 29 36', m: 7 }, { also: /\bhash|prob/i }),
  S('hash', 'Hash functions', /\bhash(?:ing| tables?| functions?)\b/i, hashAsk([]), 'hash', { way: 'chain', keys: '15 22 8 29 36', m: 7 }),
  S('graph', 'Graphs', /\b(?:what is a graph|graph terminolog\w+|graphs?|adjacency (?:matrix|list))\b/i, graphBasics, 'graph', { algo: 'bfs', edges: 'A B 4\nA C 1\nB D 2\nC D 5\nD E 3', source: 'A' }, { also: /\bvertex|vertices\b/i }),
  S('bfs', 'Breadth-first search', /\bbreadth-?\s?first|\bBFS\b/i, graphAsk('bfs'), 'graph', { algo: 'bfs', edges: 'A B\nA C\nB D\nC D\nD E', source: 'A' }),
  S('dfs', 'Depth-first search', /\bdepth-?\s?first|\bDFS\b/i, graphAsk('dfs'), 'graph', { algo: 'dfs', edges: 'A B\nA C\nB D\nC D\nD E', source: 'A' }),
  S('kruskal', "Kruskal's algorithm", /\bkruskal|minimum[- ]spanning|\bMST\b/i, graphAsk('kruskal'), 'graph', { algo: 'kruskal', edges: 'A B 4\nA C 1\nB C 2\nB D 5\nC D 8\nD E 3', source: 'A' }),
  S('prim', "Prim's algorithm", /\bprim(?:['’]?s)?\b(?: |$)/i, graphAsk('prim'), 'graph', { algo: 'prim', edges: 'A B 4\nA C 1\nB C 2\nB D 5\nC D 8\nD E 3', source: 'A' }, { also: /spanning/i }),
  S('dijkstra', "Dijkstra's algorithm", /\bdijkstra/i, graphAsk('dijkstra'), 'graph', { algo: 'dijkstra', edges: 'A B 4\nA C 1\nB C 2\nB D 5\nC D 8\nD E 3', source: 'A' }),
  ...[['insertion', /\binsertion[- ]?sort/i], ['selection', /\bselection[- ]?sort/i], ['bubble', /\bbubble[- ]?sort/i], ['merge', /\bmerge[- ]?sort/i], ['quick', /\bquick[- ]?sort/i], ['heap', /\bheap[- ]?sort/i], ['counting', /\bcounting[- ]?sort/i], ['radix', /\bradix[- ]?sort/i]]
    .map(([a, re]) => S('sort-' + a, M.SORTS[a], re, sortAsk(a), 'sort', { algo: a, list: a === 'counting' ? '3 1 4 1 5 2 0 3' : a === 'radix' ? '329 457 657 839 436 720 355' : '29 10 14 37 13 5' })),
  ...[['bisection', /\bbisection\b/i, { f: 'x^2 - 3', a: '1', b: '2' }], ['falsepos', /\bfalse[- ]position|regula[- ]falsi\b/i, { f: 'x^2 - 3', a: '1', b: '2' }], ['fixed', /\bfixed[- ]?point\b/i, { f: 'sqrt(2x + 3)', a: '4' }], ['newton', /\bnewton(?:['’]s)?[- –]*raphson|newton['’]s method\b/i, { f: 'x^2 - 3', a: '2' }], ['secant', /\bsecant\b/i, { f: 'x^2 - 3', a: '1', b: '2' }], ['muller', /\bm[uü]ller/i, { f: 'x^3 - x - 4', a: '1', b: '3', c: '2' }]]
    .map(([a, re, v]) => S('root-' + a, M.ROOTS[a], re, rootAsk(a), 'roots', { method: a, n: '5', ...v }, { also: ROOTISH })),
  S('diff', 'Numerical differentiation', /\b(?:numerical (?:differentiation|differenc\w+)|(?:forward|backward|central|finite)[- ](?:divided[- ])?differenc\w+)/i, diffAsk, 'numeric', { method: 'diff', f: 'x^2', a: '3', h: '0.1' }),
  S('euler', "Euler's method", /\beuler['’]?s? method/i, eulerAsk, 'numeric', { method: 'euler', f: 'x + y', a: '0', b: '1', h: '0.1', n: '4' }),
  S('trapezoid', 'Trapezoidal rule', /\btrapezoid(?:al)? rule/i, integralAsk(['trapezoid']), 'numeric', { method: 'trapezoid', f: 'x^2 + 1', a: '0', b: '2', n: '1' }),
  S('simpson', "Simpson's rules", /\bsimpson/i, integralAsk(['simpson13', 'simpson38']), 'numeric', { method: 'simpson13', f: 'x^3 + x', a: '0', b: '2', n: '1' }),
  S('flipflop', 'Flip-flops', /\bflip-?\s?flops?\b/i, ffAsk, 'flipflop', null),
  S('states', 'State reduction', /\bstate[- ](?:reduction|minimi[sz]ation)|reduc\w+ (?:the )?(?:number of )?states?\b/i, reduceAsk, 'states', { rows: 'a b c 0 0\nb d e 0 1\nc b a 0 0\nd d e 0 1\ne a b 1 0' }),
  S('design', 'Sequential circuit design', /\b(?:excitation (?:tables?|equations?)|design (?:procedure|of (?:clocked )?sequential))/i, designAsk, 'design', { type: 'JK', next: '00 01 01 10 10 11 11 00' }, { also: /flip-?\s?flop/i }),
  S('analysis', 'Analysis of sequential circuits', /\b(?:analy(?:sis|zing) (?:procedure|of (?:clocked )?sequential\b.*)|sequential circuit analysis|state tables?|next[- ]state equations?)/i, analyzeAsk, 'design', null, { also: /flip-?\s?flop|\bFF\b/i }),
  S('bairstow', "Bairstow's method", /\bbairstow/i, bairstowAsk, null, null),
  S('comb', 'Combinational circuits', /\bcombinational (?:logic )?(?:circuits?|logic|design)/i, combAsk, 'blocks', { vars: 'A B C D', ones: '7 12 13 14 15', via: 'A' }, { also: /\b(?:adder|decoder|multiplexer|design procedure|truth table)/i }),
  S('adder', 'Adders', /\b(?:(?:half|full|ripple|parallel)[- ]?(?:carry )?adders?|adders?)\b/i, adderAsk, 'truthtable', 'A^B^C'),
  S('subtractor', 'Subtractors', /\bsubtract[eo]rs?\b/i, subAsk, 'truthtable', "x'y + x'z + yz"),
  S('decoder', 'Decoders', /\bdecoders?\b/i, decoderAsk, 'blocks', { vars: 'A B C', ones: '1 2 4 7', via: 'A' }),
  S('mux', 'Multiplexers', /\b(?:multiplexers?|mux(?:es)?)\b/i, muxAsk, 'blocks', { vars: 'A B C', ones: '1 3 5 6', via: 'A' }),
  S('demux', 'Demultiplexers', /\b(?:demultiplexers?|demux(?:es)?)\b/i, demuxAsk, 'blocks', null),
  S('encoder', 'Encoders', /\bencoders?\b/i, encoderAsk, 'base', null, { also: /\b(?:decoder|binary)/i }),
  S('comparator', 'Magnitude comparators', /\bcomparators?\b/i, compareAsk, 'truthtable', null, { also: /\bmagnitude|XNOR|bits?\b/i }),
  S('parity', 'Parity', /\bparity (?:bits?|check\w*|generat\w*)/i, parityAsk, 'truthtable', null),
  S('base', 'Number bases', /\b(?:number systems?|base conversion|conver\w+ (?:to|from) (?:binary|decimal|octal|hexadecimal))/i, baseAsk, 'base', null, { also: /\bbinary\b/i }),
  S('bool', 'Boolean algebra', /\b(?:k(?:arnaugh)?[- ]maps?|karnaugh|minterms?|boolean (?:algebra|functions?))/i, boolAsk, 'kmap', null),
  S('java-cast', 'Typecasting and instanceof', /\b(?:type-?\s?cast\w*|instanceof|(?:up|down)-?casting|narrowing conversions?)\b/i, J.castAsk, null, null, JAVA),
  S('java-interface', 'Interfaces', /\b(?:interfaces?|implements)\b/i, J.interfaceAsk, null, null, JAVA),
  S('java-override', 'Overriding and polymorphism', /\b(?:method (?:overriding|overloading)|overrid\w+|overload\w+|polymorphism|dynamic (?:binding|dispatch))\b/i, J.overrideAsk, null, null, JAVA),
  S('java-super', 'Constructors and super', /\bsuper\b(?!\s?class)|constructor chaining/i, J.superAsk, null, null, JAVA),
  S('java-abstract', 'Abstract and final', /\b(?:abstract (?:class(?:es)?|methods?)|final (?:class(?:es)?|methods?))\b/i, J.abstractAsk, null, null, JAVA),
  S('java-access', 'Access modifiers', /\b(?:access (?:modifiers?|specifiers?)|protected)\b/i, J.accessAsk, null, null, JAVA),
  S('java-lists', 'ArrayList and HashMap', /\b(?:array ?lists?|hash ?maps?|java generics)\b/i, J.listAsk, null, null, JAVA),
  S('java-threads', 'Threads', /\b(?:threads?|multi-?threading|synchronized|runnable)\b/i, J.threadAsk, null, null, JAVA),
  S('javafx', 'JavaFX', /\bjavafx\b/i, () => [], null, null),
  S('ohm', 'Resistors and Ohm\'s law', /\b(?:ohm['’]?s law|(?:equivalent|total) resistance|resistors? in (?:series|parallel))\b/i, ohmAsk, null, null, { also: /\bparallel\b/i }),
  S('detector', 'Pattern detectors', /\b(?:sequence|pattern|string) (?:detectors?|recogni[sz]ers?)\b/i, detectAsk, null, null, { also: /\bstates?\b/i }),
];
export const SKILL_IDS = SKILLS.map((s) => s.id);

const TIMES = 4;
const all = (re) => new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');

// Which skills these lessons teach, each under the lesson that teaches it best.
export function skillsFor(topics) {
  const texts = topics.map((t) => ({ t, title: t.title, body: [t.tldr, t.body, ...t.terms.map((x) => x.term + ' ' + x.def), ...t.facts, ...t.steps.flatMap((l) => [l.title, ...l.items])].join('\n') }));
  const whole = texts.map((x) => x.title + '\n' + x.body).join('\n');
  const out = [];
  for (const s of SKILLS) {
    if (!whole.trim()) break;
    if (!s.title.test(whole) || s.also && !s.also.test(whole)) continue;
    let best = null;
    let score = 0;
    for (const x of texts) {
      const v = (s.title.test(x.title) ? 10 : 0) + (x.body.split('\n').some((l) => l.startsWith('### ') && l.length < 70 && s.title.test(l)) ? 5 : 0) + Math.min(9, (x.body.match(all(s.title)) || []).length);
      if (v > score) { score = v; best = x; }
    }
    if (score >= TIMES) out.push({ skill: s, topic: best.t, input: ownInput(s, best.body) || s.input });
  }
  return out;
}

// Start the tool on an example out of the lesson itself: a run of numbers.
function ownInput(s, body) {
  if (!/^(?:sort|heap)$/.test(s.tool)) return null;
  for (const m of body.matchAll(/(?<![\d.,|=/^-])\b\d{1,3}(?:(?:, | | \| )\d{1,3}){4,11}\b(?!\s*[.=/^]\d)/g)) {
    const a = m[0].split(/[^\d]+/).filter(Boolean).map(Number);
    if (sorted(a) || a.every((v, i) => !i || v === a[i - 1] + 1) || new Set(a).size < 4 || s.input.algo === 'counting' && Math.max(...a) > 15) continue;
    return { ...s.input, list: show(a) };
  }
  return null;
}

// The tools for those skills, one entry per tool, with a starting example for
// each method (shape of pack.tools).
export function toolsFor(topics) {
  const out = [];
  for (const { skill, input } of skillsFor(topics)) {
    if (!skill.tool) continue;
    let t = out.find((x) => x.tool === skill.tool);
    if (!t) out.push((t = { tool: skill.tool, title: '', presets: [], auto: true }));
    if (input) t.presets.push({ label: skill.name, input });
  }
  return out;
}

const ROUNDS = 2; // different numbers for the same kind of problem

export function solveQuestions(found, rngFor, { hard = false } = {}) {
  const out = [];
  for (const { skill, topic } of found) for (let k = 0; k < ROUNDS; k++) {
    skill.ask(rngFor('solve', skill.id, k), hard).forEach((q, i) => { if (q) out.push({ ...q, topic: topic.id, kind: 'solve', skill: skill.id, src: `solve:${skill.id}:${i}:${k}` }); });
  }
  return out;
}

// [{ name, formula, note, topic }] for the methods these lessons teach.
export const formulasFor = (found) => found.flatMap(({ skill, topic }) => (FORMULAS[skill.id] || []).map(([name, formula, note = '']) => ({ name, formula, note, topic: topic.id })));

// Flashcards on top of the key terms in the notes: formulas and textbook basics.
export function cardsFor(topics) {
  const found = skillsFor(topics);
  return [...formulasFor(found).map((f) => ({ topic: f.topic, term: f.name, def: f.formula + (f.note ? ' (' + f.note + ')' : '') })),
    ...coreQuestions(found).filter((q) => q.type === 'mc').map((q) => ({ topic: q.topic, term: q.prompt, def: q.right }))];
}

export function coreQuestions(found) {
  return found.flatMap(({ skill, topic }) => (CORE[skill.id] || []).flatMap((c, i) => {
    const base = { topic: topic.id, kind: 'core', skill: skill.id, src: `core:${skill.id}:${i}` };
    if (c.q) return [{ ...base, type: 'mc', prompt: c.q, right: c.a, wrong: c.no, why: c.why }];
    return [{ ...base, type: 'tf', prompt: c.t, answer: true, why: c.why }, { ...base, type: 'tf', prompt: c.f, answer: false, why: c.why }];
  }));
}
