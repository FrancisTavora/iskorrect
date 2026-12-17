// Pure logic behind the step-by-step tools (ported from the CS 20 reviewer).
// No DOM: tests run it in Node.

export const fmt = (x, d = 4) => String(Math.round(x * 10 ** d) / 10 ** d);
export const bin = (n, b) => n.toString(2).padStart(b, '0');
export const toB = (n, b) => n.toString(b).toUpperCase();
export function popcount(x) { let c = 0; while (x) { c += x & 1; x >>= 1; } return c; }

// ---- resistor networks: "100 | (100 + 100|100)" ----
// node: { r: label, v: value } | { s: [...] } (series) | { p: [...] } (parallel)
export function parseR(src) {
  let i = 0;
  const s = String(src).replace(/\|\|/g, '|').replace(/∥/g, '|').replace(/[Ωohm\s]/gi, '');
  const peek = () => s[i];
  function atom() {
    if (peek() === '(') { i++; const e = expr(); if (s[i] !== ')') throw Error('missing )'); i++; return e; }
    const m = /^\d+(\.\d+)?(k)?/i.exec(s.slice(i));
    if (!m) throw Error('expected a number at position ' + (i + 1));
    i += m[0].length;
    const v = parseFloat(m[0]) * (m[2] ? 1000 : 1);
    return { r: fmt(v, 3) + ' Ω', v };
  }
  function par() { const a = [atom()]; while (peek() === '|') { i++; a.push(atom()); } return a.length > 1 ? { p: a } : a[0]; }
  function expr() { const a = [par()]; while (peek() === '+') { i++; a.push(par()); } return a.length > 1 ? { s: a } : a[0]; }
  if (!s) throw Error('type a network, like 100 | (100 + 100)');
  const e = expr();
  if (i < s.length) throw Error('unexpected "' + s[i] + '"');
  return e;
}

// Returns the value and every combining step, innermost first.
export function resistance(n, steps = []) {
  if (n.r !== undefined) return n.v;
  const vs = (n.s || n.p).map((c) => resistance(c, steps));
  const v = n.s ? vs.reduce((a, b) => a + b, 0) : 1 / vs.reduce((a, b) => a + 1 / b, 0);
  steps.push({ kind: n.s ? 'series' : 'parallel', values: vs, result: v });
  return v;
}

// ---- base conversion with every division / multiplication ----
export function convertBase(str, b1, b2) {
  str = String(str).trim().toUpperCase();
  if (!(b1 >= 2 && b1 <= 36 && b2 >= 2 && b2 <= 36)) throw Error('bases go from 2 to 36');
  if (!/^[0-9A-Z]+(\.[0-9A-Z]+)?$/.test(str)) throw Error('digits 0-9, A-Z and one point only');
  const [ip, fp = ''] = str.split('.');
  const dig = (c) => parseInt(c, 36);
  for (const c of ip + fp) if (dig(c) >= b1) throw Error(`digit ${c} is not valid in base ${b1}`);
  let val = 0;
  const terms = [];
  ip.split('').forEach((c, k) => { const p = ip.length - 1 - k; val += dig(c) * b1 ** p; terms.push({ d: dig(c), b: b1, p }); });
  let fv = 0;
  fp.split('').forEach((c, k) => { fv += dig(c) * b1 ** -(k + 1); terms.push({ d: dig(c), b: b1, p: -(k + 1) }); });
  const divisions = [];
  for (let x = val; x; x = Math.floor(x / b2)) divisions.push({ x, q: Math.floor(x / b2), r: x % b2 });
  let out = val ? divisions.map((d) => toB(d.r, b2)).reverse().join('') : '0';
  const mults = [];
  let more = false;
  if (fp) {
    let x = fv, fd = '';
    for (let k = 0; k < 12 && x > 1e-12; k++) { const y = x * b2, d = Math.floor(y + 1e-12); mults.push({ x, y, d }); fd += toB(d, b2); x = y - d; }
    more = x > 1e-12;
    out += '.' + fd;
  }
  return { input: str, b1, b2, terms, decimal: val + fv, intPart: val, divisions, mults, more, out };
}

// ---- boolean expressions: ' NOT, + OR, ^ XOR, side by side or * AND ----
export function parseBool(src, vars) {
  let i = 0;
  const s = String(src).replace(/\s+/g, '').replace(/·/g, '*').replace(/′/g, "'");
  const sorted = [...vars].sort((a, b) => b.length - a.length);
  function prim() {
    let e;
    const c = s[i];
    if (c === '(') { i++; e = or(); if (s[i] !== ')') throw Error('missing )'); i++; }
    else if (c === '0' || c === '1') { i++; const k = +c; e = () => k; }
    else {
      const v = sorted.find((v) => s.startsWith(v, i));
      if (!v) throw Error('unknown symbol at ' + (i + 1) + ': use ' + vars.join(', ') + ', 0, 1');
      i += v.length;
      e = (env) => env[v];
    }
    while (s[i] === "'") { i++; const f = e; e = (env) => 1 - f(env); }
    return e;
  }
  function and() { let e = prim(); while (i < s.length && !['+', ')', '^'].includes(s[i])) { if (s[i] === '*') i++; const a = e, b = prim(); e = (env) => a(env) & b(env); } return e; }
  function xor() { let e = and(); while (s[i] === '^') { i++; const a = e, b = and(); e = (env) => a(env) ^ b(env); } return e; }
  function or() { let e = xor(); while (s[i] === '+') { i++; const a = e, b = xor(); e = (env) => a(env) | b(env); } return e; }
  if (!s) throw Error('empty expression');
  const e = or();
  if (i < s.length) throw Error('unexpected "' + s[i] + '"');
  return e;
}

// Variables used in an expression, in order (single capital or small letters, with digits).
export function varsOf(src) {
  const out = [];
  for (const m of String(src).matchAll(/[A-Za-z][0-9]*/g)) if (!out.includes(m[0])) out.push(m[0]);
  return out;
}

export function truthTable(src) {
  const vars = varsOf(src);
  if (vars.length > 6) throw Error('at most 6 variables');
  const f = parseBool(src, vars);
  const rows = [];
  for (let m = 0; m < 1 << vars.length; m++) {
    const env = {};
    vars.forEach((v, k) => (env[v] = (m >> (vars.length - 1 - k)) & 1));
    rows.push({ m, bits: vars.map((v) => env[v]), out: f(env) });
  }
  return { vars, rows, ones: rows.filter((r) => r.out).map((r) => r.m) };
}

// ---- K-map minimization (Quine–McCluskey, smallest cover by brute force; fine for ≤ 4–5 vars) ----
export function minimize(n, ones, dcs = []) {
  if (!ones.length) return { terms: [], expr: '0' };
  if (ones.length + dcs.length === 1 << n) return { terms: [{ m: (1 << n) - 1, v: 0 }], expr: '1' };
  let cur = [...new Set([...ones, ...dcs])].map((m) => ({ v: m, m: 0 }));
  const primes = [];
  while (cur.length) {
    const used = new Set(), next = [], key = new Set();
    for (let i = 0; i < cur.length; i++) for (let j = i + 1; j < cur.length; j++) {
      const a = cur[i], b = cur[j];
      if (a.m !== b.m) continue;
      const d = a.v ^ b.v;
      if (popcount(d) !== 1) continue;
      used.add(i); used.add(j);
      const t = { v: a.v & ~d, m: a.m | d }, k = t.v + '/' + t.m;
      if (!key.has(k)) { key.add(k); next.push(t); }
    }
    cur.forEach((t, i) => { if (!used.has(i)) primes.push(t); });
    cur = next;
  }
  const covers = (t, m) => (m & ~t.m) === t.v;
  const lit = (t) => n - popcount(t.m);
  let best = null;
  const N = primes.length;
  for (let size = 1; size <= N && !best; size++) {
    const comb = (start, ch) => {
      if (ch.length === size) {
        if (ones.every((m) => ch.some((i) => covers(primes[i], m)))) { const L = ch.reduce((a, i) => a + lit(primes[i]), 0); if (!best || L < best.L) best = { ch: [...ch], L }; }
        return;
      }
      for (let i = start; i < N; i++) { ch.push(i); comb(i + 1, ch); ch.pop(); }
    };
    comb(0, []);
  }
  return { terms: best.ch.map((i) => primes[i]), primes };
}

export function termStr(t, vars, pos = false) {
  const n = vars.length, parts = [];
  for (let i = 0; i < n; i++) {
    const bit = 1 << (n - 1 - i);
    if (t.m & bit) continue;
    const one = !!(t.v & bit);
    parts.push(pos ? (one ? vars[i] + '′' : vars[i]) : (one ? vars[i] : vars[i] + '′'));
  }
  if (!parts.length) return pos ? '0' : '1';
  return pos ? '(' + parts.join(' + ') + ')' : parts.join('');
}

export function cellsOf(t, n) { const r = []; for (let m = 0; m < 1 << n; m++) if ((m & ~t.m) === t.v) r.push(m); return r; }

export function kmapSolve(n, ones, dcs = []) {
  const max = (1 << n) - 1;
  for (const m of [...ones, ...dcs]) if (!(Number.isInteger(m) && m >= 0 && m <= max)) throw Error(`minterm ${m} is out of range 0–${max}`);
  if (ones.some((m) => dcs.includes(m))) throw Error('a minterm cannot be both 1 and X');
  const V = ['A', 'B', 'C', 'D', 'E'].slice(0, n);
  const zeros = [...Array(1 << n).keys()].filter((m) => !ones.includes(m) && !dcs.includes(m));
  const S = minimize(n, ones, dcs), P = minimize(n, zeros, dcs);
  const sop = S.expr || S.terms.map((t) => termStr(t, V)).join(' + ');
  const pos = P.expr ? (P.expr === '0' ? '1' : '0') : P.terms.map((t) => termStr(t, V, true)).join('');
  return {
    vars: V, ones, dcs, zeros, sop, pos,
    sopGroups: S.expr ? [] : S.terms.map((t) => ({ t: termStr(t, V), cells: cellsOf(t, n) })),
    posGroups: P.expr ? [] : P.terms.map((t) => ({ t: termStr(t, V, true), cells: cellsOf(t, n) })),
  };
}

// ---- flip-flops: three flip-flops Q2 Q1 Q0 on one clock ----
export const jkNext = (q, j, k) => (!j && !k ? q : !j && k ? 0 : j && !k ? 1 : 1 - q);
export const jkName = (j, k) => (!j && !k ? 'hold' : !j && k ? 'reset' : j && !k ? 'set' : 'toggle');
const FFV = ['Q2', 'Q1', 'Q0'];

// cfg: [{ t: 'D'|'JK'|'T', a: expr, b: expr (K for JK) }] for Q2, Q1, Q0
export function runFlipFlops(cfg, start, edges) {
  const fs = cfg.map((c) => ({ t: c.t, a: parseBool(c.a, FFV), b: c.t === 'JK' ? parseBool(c.b || '0', FFV) : null }));
  if (!/^[01]{3}$/.test(String(start).trim())) throw Error('start state must be 3 bits, like 111');
  const n = Math.min(30, Math.max(1, parseInt(edges, 10) || 6));
  const rows = [];
  let q = String(start).trim().split('').map(Number);
  for (let e = 1; e <= n; e++) {
    const env = { Q2: q[0], Q1: q[1], Q0: q[2] };
    const ins = fs.map((f) => [f.a(env), f.b ? f.b(env) : null]);
    const nq = fs.map((f, i) => (f.t === 'D' ? ins[i][0] : f.t === 'T' ? ins[i][0] ^ q[i] : jkNext(q[i], ins[i][0], ins[i][1])));
    rows.push({ e, before: q.join(''), ins: ins.map((x, i) => (fs[i].t === 'JK' ? `J=${x[0]} K=${x[1]} (${jkName(x[0], x[1])})` : fs[i].t === 'T' ? `T=${x[0]}` : `D=${x[0]}`)), after: nq.join('') });
    q = nq;
  }
  return rows;
}

// ---- pattern detector FSM (Moore or Mealy, with or without overlap) ----
export function buildDetector(pat, overlap) {
  if (!/^[01]{1,6}$/.test(pat)) throw Error('pattern: 1 to 6 bits of 0/1');
  const k = pat.length;
  const lp = (x) => { for (let L = Math.min(k, x.length); L > 0; L--) if (x.endsWith(pat.slice(0, L))) return L; return 0; };
  const next = (i, c) => lp((i === k && !overlap ? '' : pat.slice(0, i)) + c);
  const T = [...Array(k + 1).keys()].map((i) => [next(i, '0'), next(i, '1')]);
  const border = overlap ? lp(pat.slice(1)) : 0;
  const M = [...Array(k).keys()].map((i) => [0, 1].map((ci) => (T[i][ci] === k ? { to: border, out: 1 } : { to: T[i][ci], out: 0 })));
  return { pat, k, T, M, border };
}

export function runDetector(d, input, mealy) {
  if (!/^[01]*$/.test(input)) throw Error('input: 0s and 1s only');
  let s = 0, out = '';
  const rows = [];
  for (let k = 0; k < input.length; k++) {
    const c = +input[k];
    if (mealy) { const t = d.M[s][c]; out += t.out; rows.push({ i: k + 1, bit: input[k], from: s, to: t.to, z: t.out }); s = t.to; }
    else { const n = d.T[s][c]; const z = n === d.k ? 1 : 0; out += z; rows.push({ i: k + 1, bit: input[k], from: s, to: n, z }); s = n; }
  }
  return { rows, out, state: s };
}
