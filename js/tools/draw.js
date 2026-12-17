// SVG and table builders for the tools (ported from the CS 20 reviewer).
// They return HTML strings. Every value that came from the user goes through esc().
import { bin } from './logic.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let mk = 0;
export function SV(w, h, body) {
  const id = 'ah' + (mk++);
  const defs = `<defs><marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="11" markerHeight="11" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="currentColor"/></marker></defs>`;
  return `<div class="svgw"><svg class="tfig" viewBox="0 0 ${w} ${h}" width="${w}" style="max-width:100%;height:auto" role="img">${defs}${body.replace(/url\(#ah\)/g, `url(#${id})`)}</svg></div>`;
}
const ln = (x1, y1, x2, y2, c = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${c}"/>`;
const pl = (pts, c = '') => `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" class="${c}" fill="none"/>`;
const dot = (x, y, c = '') => `<circle cx="${x}" cy="${y}" r="3.5" class="dot ${c}"/>`;
const tx = (x, y, s, a = 'middle', c = '') => `<text x="${x}" y="${y}" text-anchor="${a}" class="${c}">${s}</text>`;
const arr = (x1, y1, x2, y2, c = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${c}" marker-end="url(#ah)"/>`;
const resH = (cx, cy, label, c = '', w = 46) => `<rect x="${cx - w / 2}" y="${cy - 8}" width="${w}" height="16" class="res ${c}"/>${tx(cx, cy - 13, esc(label), 'middle', 'rl ' + c)}`;

// ---- series / parallel network ----
function spSize(n) {
  if (n.r !== undefined) { n.w = 64; n.h = 40; return n; }
  if (n.s) { n.s.forEach(spSize); n.w = n.s.reduce((a, c) => a + c.w, 0) + (n.s.length - 1) * 10; n.h = Math.max(...n.s.map((c) => c.h)); return n; }
  n.p.forEach(spSize); n.w = Math.max(...n.p.map((c) => c.w)) + 28; n.h = n.p.reduce((a, c) => a + c.h, 0) + (n.p.length - 1) * 6; return n;
}
function spDraw(n, x, y) {
  if (n.r !== undefined) return ln(x, y, x + 9, y) + resH(x + 32, y, n.r, n.c || '') + ln(x + 55, y, x + 64, y);
  if (n.s) { let o = '', cx = x; n.s.forEach((c, i) => { o += spDraw(c, cx, y); cx += c.w; if (i < n.s.length - 1) { o += ln(cx, y, cx + 10, y); cx += 10; } }); return o; }
  let o = '', top = y - n.h / 2;
  const ys = [];
  n.p.forEach((c) => { const cy = top + c.h / 2; ys.push(cy); const inner = n.w - 28, lx = x + 14 + (inner - c.w) / 2; o += ln(x + 14, cy, lx, cy) + spDraw(c, lx, cy) + ln(lx + c.w, cy, x + n.w - 14, cy); top += c.h + 6; });
  o += ln(x, y, x + 14, y) + ln(x + n.w - 14, y, x + n.w, y) + ln(x + 14, ys[0], x + 14, ys[ys.length - 1]) + ln(x + n.w - 14, ys[0], x + n.w - 14, ys[ys.length - 1]) + dot(x + 14, y) + dot(x + n.w - 14, y);
  return o;
}
export function networkFig(node) {
  const n = JSON.parse(JSON.stringify(node));
  spSize(n);
  const W = n.w + 60, H = n.h + 30, y = n.h / 2 + 20;
  const o = spDraw(n, 30, y) + ln(14, y, 30, y) + ln(30 + n.w, y, W - 14, y) + dot(14, y) + dot(W - 14, y) + tx(14, y - 9, 'A') + tx(W - 14, y - 9, 'B');
  return SV(W, H, o);
}

// ---- state machine drawing ----
export function fsmFig({ w, h, states, edges, r = 24 }) {
  const S = {};
  states.forEach((s) => (S[s.id] = s));
  let o = '';
  const has = (f, t) => edges.some((e) => e.f === f && e.t === t);
  edges.forEach((e) => {
    const A = S[e.f], B = S[e.t], cls = 'ed ' + (e.c || '');
    if (e.f === e.t) {
      const ang = { top: -Math.PI / 2, bottom: Math.PI / 2, left: Math.PI, right: 0 }[e.loop || 'top'];
      const p = (a, d) => [A.x + Math.cos(a) * d, A.y + Math.sin(a) * d];
      const s = p(ang - 0.45, r), t = p(ang + 0.45, r), c1 = p(ang - 0.75, r + 44), c2 = p(ang + 0.75, r + 44), L = p(ang, Math.abs(Math.sin(ang)) > 0.5 ? r + 28 : r + 48);
      o += `<path d="M${s}C${c1} ${c2} ${t}" class="${cls}" fill="none" marker-end="url(#ah)"/>` + tx(L[0], L[1] + (Math.sin(ang) > 0.5 ? 12 : Math.sin(ang) < -0.5 ? -2 : 5), esc(e.l), 'middle', 'el ' + (e.c || ''));
      return;
    }
    const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy), nx = -dy / d, ny = dx / d;
    const bend = e.bend !== undefined ? e.bend : has(e.t, e.f) ? 0.22 : 0;
    const cx = (A.x + B.x) / 2 + nx * bend * d, cy = (A.y + B.y) / 2 + ny * bend * d;
    const u = (px, py, qx, qy) => { const l = Math.hypot(qx - px, qy - py); return [(qx - px) / l, (qy - py) / l]; };
    const [ux, uy] = u(A.x, A.y, cx, cy), [vx, vy] = u(B.x, B.y, cx, cy);
    const sx = A.x + ux * r, sy = A.y + uy * r, ex = B.x + vx * (r + 2), ey = B.y + vy * (r + 2);
    o += `<path d="M${sx},${sy}Q${cx},${cy} ${ex},${ey}" class="${cls}" fill="none" marker-end="url(#ah)"/>`;
    const lx = 0.25 * sx + 0.5 * cx + 0.25 * ex, ly = 0.25 * sy + 0.5 * cy + 0.25 * ey, off = bend ? 8 : 10;
    o += tx(lx + nx * off * (bend < 0 ? -1 : 1), ly + ny * off * (bend < 0 ? -1 : 1) + 4, esc(e.l), 'middle', 'el ' + (e.c || ''));
  });
  states.forEach((s) => {
    if (s.start) o += arr(s.x - r - 30, s.y, s.x - r - 2, s.y);
    o += `<circle cx="${s.x}" cy="${s.y}" r="${r}" class="st ${s.hl ? 'sthl' : ''}"/>` + (s.acc ? `<circle cx="${s.x}" cy="${s.y}" r="${r - 4}" class="st" fill="none"/>` : '') + tx(s.x, s.y + (s.sub ? -1 : 5), esc(s.label ?? s.id), 'middle', 'sl') + (s.sub ? tx(s.x, s.y + 13, esc(s.sub), 'middle', 'ss') : '');
  });
  return SV(w, h, o);
}

export function detectorFig(d, mealy, cur) {
  const n = mealy ? d.k : d.k + 1, gap = Math.min(120, Math.max(70, 600 / n)), W = gap * (n - 1) + 100;
  const st = [...Array(n).keys()].map((i) => ({ id: 'S' + i, x: 50 + i * gap, y: 150, sub: mealy ? '' : i === d.k ? 'Z=1' : 'Z=0', start: i === 0, acc: !mealy && i === d.k, hl: i === cur }));
  const ed = [];
  for (let i = 0; i < n; i++) ['0', '1'].forEach((c, ci) => {
    let to, lab;
    if (mealy) { to = d.M[i][ci].to; lab = c + '/' + d.M[i][ci].out; } else { to = d.T[i][ci]; lab = c; }
    const dist = Math.abs(to - i);
    ed.push({ f: 'S' + i, t: 'S' + to, l: lab, loop: 'top', bend: to < i ? -(0.35 + 0.05 * dist) : to > i + 1 ? 0.4 : 0, c: mealy && d.M[i][ci].out ? 'hot' : '' });
  });
  const mg = {};
  ed.forEach((e) => { const key = e.f + '>' + e.t; if (mg[key]) mg[key].l += ', ' + e.l; else mg[key] = e; });
  return fsmFig({ w: W, h: 330, r: 22, states: st, edges: Object.values(mg) });
}

// ---- tables and K-maps ----
export function table(head, rows, { hl = [], hcol = [] } = {}) {
  return `<div class="scroll"><table class="tt"><thead><tr>${head.map((x, i) => `<th class="${hcol.includes(i) ? 'hc' : ''}">${x}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr class="${hl.includes(i) ? 'hl' : ''}">${r.map((x, j) => `<td class="${hcol.includes(j) ? 'hc' : ''}">${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

const GC = ['g1', 'g2', 'g3', 'g4', 'g5', 'g6'];
export function kmapFig({ vars, ones = [], dcs = [], groups = [], title = '' }) {
  const n = vars.length, rb = n >> 1, cb = n - rb, gray = (b) => (b === 1 ? [0, 1] : b === 2 ? [0, 1, 3, 2] : [0, 1, 3, 2, 6, 7, 5, 4]);
  const R = gray(rb), C = gray(cb);
  let o = `<div class="kmw">${title ? `<div class="kt">${title}</div>` : ''}<div class="scroll"><table class="km"><tr><th class="kc">${vars.slice(0, rb).join('')}\\${vars.slice(rb).join('')}</th>${C.map((c) => `<th>${bin(c, cb)}</th>`).join('')}</tr>`;
  R.forEach((r) => {
    o += `<tr><th>${bin(r, rb)}</th>`;
    C.forEach((c) => {
      const m = (r << cb) | c, v = ones.includes(m) ? '1' : dcs.includes(m) ? 'X' : '0';
      const gs = groups.map((g, i) => (g.cells.includes(m) ? GC[i % 6] : null)).filter(Boolean);
      o += `<td class="${v === '1' ? 'k1' : v === 'X' ? 'kx' : 'k0'}"><span class="kv">${v}</span><span class="kn">m${m}</span><span class="kg">${gs.map((g) => `<i class="${g}"></i>`).join('')}</span></td>`;
    });
    o += '</tr>';
  });
  o += `</table></div>${groups.length ? `<div class="kl">${groups.map((g, i) => `<span><i class="${GC[i % 6]}"></i>${g.t} <small>(${g.cells.map((c) => 'm' + c).join(', ')})</small></span>`).join('')}</div>` : ''}</div>`;
  return o;
}
