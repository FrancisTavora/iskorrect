// Reads the text of a PDF (opened with pdf.js) as lines with positions.
// Works in the browser and in Node (tests), so it touches no DOM.
// A page: { n, width, height, lines: [{ text, x, x2, top, bottom, size, font }] }
// On a two-column page the left column's lines come first, and lines in the
// right column carry `colX`, how far that column sits from the left one.
// Coordinates are PDF points with the origin at the top-left of the page.

// opts.onPage(n, total) is called after each page; it may return a promise.
// opts.signal stops the reading early (throws an AbortError).
export async function pdfToPages(doc, { onPage, signal } = {}) {
  const pages = [];
  // Several slides printed on one sheet are told apart by comparing a few
  // sheets, so the first ones wait here until that is known.
  let grid;
  let held = [];
  const push = (p) => {
    for (const part of grid ? cutSheet(p, grid) : [p]) pages.push({ ...part, lines: pageLines(part.items, part.width, part.height), items: undefined });
  };
  const settle = () => {
    grid = findSheet(held);
    held.forEach(push);
    held = [];
  };
  for (let n = 1; n <= doc.numPages; n++) {
    if (signal?.aborted) throw signal.reason;
    const page = await doc.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const p = { n, width: vp.width, height: vp.height, items: tc.items };
    if (grid === undefined) { held.push(p); if (held.length === 8) settle(); } else push(p);
    page.cleanup(); // a 1,000-page file must not pile up in memory
    if (onPage) await onPage(n, doc.numPages);
  }
  if (grid === undefined) settle();
  return pages;
}

// ---------------------------------------------------------------- handout prints

// "Handouts, 4 slides per page": every sheet holds a grid of small slides. The
// same words (a running title) or counting slide numbers then sit at one fixed
// distance from each other. Returns { dx, dy, cols, rows } or null.
export function findSheet(sheets) {
  const votes = { x: new Map(), y: new Map() };
  const used = sheets.map((p) => ({ ...p, its: p.items.filter((it) => it.str && it.str.trim()).map((it) => ({ s: it.str.trim(), x: it.transform[4], x2: it.transform[4] + (it.width || 0), y: p.height - it.transform[5], size: Math.hypot(it.transform[2], it.transform[3]) })) })).filter((p) => p.its.length);
  for (const p of used) {
    const seen = { x: new Set(), y: new Set() };
    const by = new Map();
    for (const it of p.its) { const k = it.s + '|' + Math.round(it.size); if (!by.has(k)) by.set(k, []); by.get(k).push(it); }
    const near = (axis, d) => { if (d > p[axis === 'x' ? 'width' : 'height'] * 0.2) seen[axis].add(Math.round(d)); };
    for (const list of by.values()) {
      if (list.length < 2 || list.length > 16 || !/\p{L}{4}/u.test(list[0].s)) continue;
      for (const a of list) for (const b of list) {
        if (Math.abs(a.y - b.y) < 2 && b.x > a.x) near('x', b.x - a.x);
        if (Math.abs(a.x - b.x) < 2 && b.y > a.y) near('y', b.y - a.y);
      }
    }
    // slide numbers: 1 2 across, 3 4 below
    const nums = p.its.filter((it) => /^\d{1,3}$/.test(it.s)).slice(0, 60);
    for (const a of nums) for (const b of nums) {
      const step = +b.s - +a.s;
      if (step === 1 && Math.abs(a.y - b.y) < 2 && b.x2 > a.x2) near('x', b.x2 - a.x2);
      if (step >= 1 && step <= 4 && Math.abs(a.x2 - b.x2) < 2 && b.y > a.y) near('y', b.y - a.y);
    }
    for (const axis of ['x', 'y']) for (const d of seen[axis]) votes[axis].set(d, (votes[axis].get(d) || 0) + 1);
  }
  if (!used.length) return null;
  const pick = (axis) => {
    let best = 0;
    let n = 0;
    // neighbours count together (rounding), and the shortest distance wins a tie
    for (const d of [...votes[axis].keys()].sort((a, b) => a - b)) {
      const v = [-1, 0, 1].reduce((a, k) => a + (votes[axis].get(d + k) || 0), 0);
      if (v > n * 1.2) { best = d; n = v; }
    }
    return n >= Math.max(2, used.length * 0.5) || used.length === 1 && n ? best : 0;
  };
  const { width, height } = used[0];
  const dx = pick('x');
  const dy = pick('y');
  const cols = dx ? Math.max(1, Math.round(width / dx)) : 1;
  const rows = dy ? Math.max(1, Math.round(height / dy)) : 1;
  if (cols * rows < 2 || cols > 4 || rows > 5) return null;
  const grid = { dx: dx || width, dy: dy || height, cols, rows };
  // a slide never runs over its own edge; a table with repeated words does
  let all = 0;
  let cross = 0;
  for (const p of used) for (const it of p.its) { all++; if (cellOf(it.x + 2, it.y, p, grid).c !== cellOf(it.x2 - 2, it.y, p, grid).c) cross++; }
  if (cross / all >= 0.02) return null;
  // The white space around each small slide is not part of it.
  const X = [], Y = [];
  for (const p of used) for (const it of p.its) {
    const { c, r } = cellOf(it.x + 2, it.y, p, grid);
    const left = (p.width - grid.dx * cols) / 2 + grid.dx * c;
    X.push(it.x - left, it.x2 - left);
    Y.push(it.y - it.size - ((p.height - grid.dy * rows) / 2 + grid.dy * r), it.y - ((p.height - grid.dy * rows) / 2 + grid.dy * r));
  }
  const span = (a, max) => { const lo = Math.max(0, Math.min(...a) - max * 0.03); return [lo, Math.min(max, Math.max(...a) + max * 0.03) - lo]; };
  [grid.x, grid.w] = span(X, grid.dx);
  [grid.y, grid.h] = span(Y, grid.dy);
  return grid;
}

// The grid sits in the middle of the sheet.
function cellOf(x, y, p, g) {
  const at = (v, size, d, n) => Math.min(n - 1, Math.max(0, Math.floor((v - (size - d * n) / 2) / d)));
  return { c: at(x, p.width, g.dx, g.cols), r: at(y, p.height, g.dy, g.rows) };
}

// One sheet as separate slides, left to right and down. `box` is where each one
// sits on the sheet, for the picture reader.
export function cutSheet(p, g) {
  const cells = Array.from({ length: g.cols * g.rows }, (_, k) => {
    return { n: p.n, width: g.w, height: g.h, box: { x: (p.width - g.dx * g.cols) / 2 + g.dx * (k % g.cols) + g.x, y: (p.height - g.dy * g.rows) / 2 + g.dy * Math.floor(k / g.cols) + g.y, w: g.w, h: g.h }, items: [] };
  });
  for (const it of p.items) {
    if (!it.str || !it.str.trim()) continue;
    const y = p.height - it.transform[5];
    const { c, r } = cellOf(it.transform[4] + 2, y, p, g);
    const cell = cells[r * g.cols + c];
    const t = [...it.transform];
    t[4] -= cell.box.x;
    t[5] = cell.height - (y - cell.box.y);
    cell.items.push({ ...it, transform: t });
  }
  while (cells.length > 1 && !cells[cells.length - 1].items.length) cells.pop(); // the last sheet is not full
  return cells;
}

// Lines of one page in reading order, two-column pages included.
export function pageLines(items, width, height) {
  const cols = height > width ? findColumns(items, width, height) : slideColumns(items, width, height);
  if (!cols) return itemsToLines(items, height);
  const right = itemsToLines(cols.right, height);
  const left = itemsToLines(cols.left, height);
  const minX = (ls) => Math.min(...ls.map((l) => l.x));
  const colX = minX(right) - minX(left);
  const below = itemsToLines(cols.below, height);
  // Text never runs on from the foot of one column of a slide into the next.
  if (width >= height) for (const part of [left, right, below]) if (part[0]) part[0].para = true;
  return [...itemsToLines(cols.above, height), ...left, ...right.map((l) => ({ ...l, colX })), ...below];
}

// A page has two columns when an empty strip runs down its middle with real
// text on both sides. Full-width lines are allowed only above or below them.
function findColumns(items, width, height) {
  const its = items.filter((it) => it.str && it.str.trim()).map((it) => ({ it, x: it.transform[4], x2: it.transform[4] + (it.width || 0), y: height - it.transform[5] }));
  if (its.length < 30) return null;
  for (let f = 0.5, k = 0; k < 9; k++, f = 0.5 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.02) {
    const g = f * width;
    const cross = its.filter((p) => p.x < g + 3 && p.x2 > g - 3);
    const left = its.filter((p) => p.x2 <= g - 3);
    const right = its.filter((p) => p.x >= g + 3);
    if (!enough(left) || !enough(right)) continue;
    const ys = [...left, ...right].map((p) => p.y);
    const crossYs = cross.map((p) => p.y);
    // the longest run of the page with nothing crossing the strip
    const cuts = [Math.min(...ys) - 3, ...crossYs.sort((a, b) => a - b), Math.max(...ys) + 3];
    let top = 0, bottom = 0;
    for (let i = 1; i < cuts.length; i++) if (cuts[i] - cuts[i - 1] > bottom - top) { top = cuts[i - 1]; bottom = cuts[i]; }
    const inside = (p) => p.y > top + 1 && p.y < bottom - 1;
    const L = left.filter(inside), R = right.filter(inside);
    if (!enough(L) || !enough(R) || bottom - top < 0.4 * height) continue;
    const take = (fn) => its.filter(fn).map((p) => p.it);
    return { above: take((p) => p.y <= top + 1), below: take((p) => p.y >= bottom - 1), left: L.map((p) => p.it), right: R.map((p) => p.it) };
  }
  return null;
}

// Slides hold far less text than a page of a paper, so two columns there are
// told from a table by their rows: the cells of a table share their baselines,
// two lists or a text beside a drawing do not.
function slideColumns(items, width, height) {
  const its = items.filter((it) => it.str && it.str.trim()).map((it) => ({ it, x: it.transform[4], x2: it.transform[4] + (it.width || 0), y: height - it.transform[5], size: Math.hypot(it.transform[2], it.transform[3]) || 10 }));
  if (its.length < 6) return null;
  const chars = its.reduce((a, p) => a + p.it.str.length, 0);
  let best = null;
  for (let f = 0.28; f <= 0.721; f += 0.02) {
    const g = f * width;
    const side = (p) => (p.x2 <= g ? -1 : p.x >= g ? 1 : 0);
    // the longest run of rows, from the bottom up, with nothing across the strip
    const ys = [...new Set(its.map((p) => Math.round(p.y)))].sort((a, b) => a - b);
    const cross = its.filter((p) => !side(p)).map((p) => p.y).sort((a, b) => a - b);
    const cuts = [-1, ...cross, height + 1];
    for (let i = 1; i < cuts.length; i++) {
      const band = its.filter((p) => p.y > cuts[i - 1] + 1 && p.y < cuts[i] - 1);
      const n = band.reduce((a, p) => a + p.it.str.length, 0);
      if (n < chars * 0.35 || best && n < best.n) continue;
      let L = band.filter((p) => side(p) < 0);
      let R = band.filter((p) => side(p) > 0);
      // The title stands above both columns even when it is short.
      const body = [...band].sort((a, b) => a.size - b.size)[Math.floor(band.length / 2)]?.size;
      const top = band.filter((p) => p.size >= body * 1.2 && p.y < Math.min(...band.filter((q) => q.size < body * 1.2).map((q) => q.y)));
      L = L.filter((p) => !top.includes(p));
      R = R.filter((p) => !top.includes(p));
      if (L.length < 2 || R.length < 2) continue;
      const gap = Math.min(...R.map((p) => p.x)) - Math.max(...L.map((p) => p.x2));
      if (gap < Math.max(8, body * 0.8) || best && n === best.n && gap <= best.gap || !apart(rowsOf(L), rowsOf(R), body)) continue;
      best = { n, gap, L, R, top };
    }
    if (ys.length < 3) return null;
  }
  if (!best) return null;
  const inside = [...best.L, ...best.R];
  const lo = Math.min(...inside.map((p) => p.y));
  const rest = its.filter((p) => !inside.includes(p));
  const take = (a) => a.map((p) => p.it);
  return { above: take(rest.filter((p) => p.y < lo || best.top.includes(p))), below: take(rest.filter((p) => p.y >= lo && !best.top.includes(p))), left: take(best.L), right: take(best.R) };
}

function rowsOf(parts) {
  const rows = [];
  for (const p of [...parts].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const last = rows[rows.length - 1];
    if (last && p.y - last.y <= p.size * 0.4) { last.gap = Math.max(last.gap, p.x - last.x2); last.x2 = Math.max(last.x2, p.x2); last.text += ' ' + p.it.str.trim(); } else rows.push({ y: p.y, x2: p.x2, gap: 0, text: p.it.str.trim() });
  }
  return rows;
}

const STARTS = /^(?:[-•●○■▪◦➢➤✓✔▸►\uF0A7\uF0B7\uF0D8\uF0FC\uF076\uF0A8]|\d{1,2}[.)]\s)/;
const CODEY = /[;{}]\s*$|^\s*(?:\/\/|public |private |protected |@Override|#include|import )/;
function apart(L, R, size) {
  if (L.length < 2 || R.length < 2) return false;
  const long = (rows) => rows.reduce((a, r) => a + r.text.length, 0) / rows.length;
  // Labels of a drawing or half a formula are no column: a column has words in
  // it, or is a table of its own.
  const wordy = (rows) => rows.reduce((a, r) => a + (r.text.match(/\p{L}{3,}/gu) || []).length, 0) >= 3;
  const grid = (rows) => rows.length >= 4 && rows.filter((r) => /^(?:\S{1,5}\s+){2,}\S{1,5}$/.test(r.text)).length / rows.length > 0.7;
  if (![L, R].every((rows) => long(rows) >= 5 && (wordy(rows) || grid(rows))) || ![L, R].some(wordy)) return false;
  const [few, many] = L.length <= R.length ? [L, R] : [R, L];
  const level = few.filter((a) => many.some((b) => Math.abs(a.y - b.y) < size * 0.25)).length / few.length;
  const share = (rows, re) => rows.filter((r) => re.test(r.text)).length / rows.length;
  if (share(L, STARTS) >= 0.4 && share(R, STARTS) >= 0.4) return true; // two lists
  if (share(L, CODEY) >= 0.3 || share(R, CODEY) >= 0.3) return true; // a program and something beside it
  // cells split again by wide gaps: a table with more columns
  if (Math.max(...[L, R].map((rows) => rows.filter((r) => r.gap > size * 1.5).length / rows.length)) > 0.4) return false;
  return level < 0.6 && Math.max(long(L), long(R)) >= 14;
}

// Real column text: many rows, and rows long enough to be sentences (this is
// what tells a text column from a column of choices or table cells).
function enough(parts) {
  const rows = new Map();
  for (const p of parts) { const k = Math.round(p.y / 3); rows.set(k, (rows.get(k) || 0) + p.it.str.length); }
  const chars = [...rows.values()];
  return chars.length >= 10 && chars.reduce((a, b) => a + b, 0) / chars.length >= 24;
}

// PowerPoint equations use special "math italic" letters, and some fonts join
// "fi" into one character. Plain letters are searchable and quizzable.
// Word's equation font often comes out of a PDF as Oriya and Tamil letters: the
// digits, + − = and a to z sit there one after another.
const EQ = [[0x0b34, '0123456789+−='], [0x0b94, 'abcdefghijklmnopqrstuvwxyz']];
const eqChar = (c) => { const n = c.codePointAt(0); for (const [from, to] of EQ) if (n >= from && n < from + to.length) return to[n - from]; return c; };
// A file really written in Tamil or Odia has whole words of them.
const realWord = /[\u0B00-\u0B7F]{5}|[\u0B80-\u0BFF]{5}/;

export function plainChars(s) {
  if (/[\u0B34-\u0BAD]/.test(s) && !realWord.test(s)) s = s.replace(/[\u0B34-\u0BAD]/g, eqChar);
  return s
    .replace(/[\u{1D400}-\u{1D7FF}\uFB00-\uFB06]/gu, (c) => c.normalize('NFKC'))
    .replace(/[\uF0A7\uF0B7\uF0D8\uF0FC\uF076\uF0A8]/g, '•')
    .replace(/[\uE000-\uF8FF]/g, '');
}

// Groups pdf.js text items into lines. Big horizontal gaps (two columns of
// options, table cells) become three spaces so the parser can split on them.
export function itemsToLines(items, pageHeight) {
  const parts = [];
  for (const it of items) {
    const str = plainChars(it.str || '');
    if (!str.trim()) continue;
    const size = Math.hypot(it.transform[2], it.transform[3]) || it.height || 10;
    const x = it.transform[4];
    const base = pageHeight - it.transform[5];
    parts.push({ str, x, x2: x + (it.width || size * str.length * 0.5), base, size, font: it.fontName || '' });
  }
  parts.sort((a, b) => a.base - b.base || a.x - b.x);
  const lines = [];
  for (const p of parts) {
    // same line if the baselines are close (sub/superscripts sit a bit off the baseline)
    let line = null;
    for (let k = lines.length - 1; k >= 0 && k >= lines.length - 3; k--) {
      const l = lines[k];
      const tol = Math.max(2, 0.45 * Math.max(l.size, p.size));
      if (Math.abs(l.base - p.base) <= tol) { line = l; break; }
    }
    if (!line) { line = { parts: [], base: p.base, size: p.size }; lines.push(line); }
    line.parts.push(p);
    if (p.size > line.size) { line.size = p.size; line.base = p.base; }
  }
  return lines.map((l) => {
    l.parts.sort((a, b) => a.x - b.x);
    // the size most of the text is in, and its baseline: smaller text above or
    // below it is a superscript or subscript (15203₆, 2^(E−7))
    const bySize = {};
    for (const p of l.parts) bySize[p.size] = (bySize[p.size] || 0) + p.str.length;
    const dom = +Object.entries(bySize).sort((a, b) => b[1] - a[1])[0][0];
    const domPart = l.parts.find((p) => p.size === dom);
    const fonts = {};
    for (const p of l.parts) fonts[p.font] = (fonts[p.font] || 0) + p.str.length;
    const font = Object.entries(fonts).sort((a, b) => b[1] - a[1])[0][0];
    let text = '';
    let prev = null;
    for (const p of l.parts) {
      let str = p.str;
      const small = p.size < 0.85 * dom && str.trim().length <= 8;
      const shift = p.base - domPart.base;
      const script = small && Math.abs(shift) > 0.12 * dom ? (shift > 0 ? '_' : '^') : '';
      if (prev) {
        const gap = p.x - prev.x2;
        if (gap > 2.2 * l.size) text += '   ';
        else if (!script && gap > 0.15 * l.size && !text.endsWith(' ') && !str.startsWith(' ')) text += ' ';
      }
      if (script && prev) str = script + '{' + str.trim() + '}';
      text += str;
      prev = p;
    }
    const x = Math.min(...l.parts.map((p) => p.x));
    const x2 = Math.max(...l.parts.map((p) => p.x2));
    return { text: text.replace(/[ \t]+$/, '').replace(/^\s+/, ''), x, x2, top: l.base - l.size * 0.8, bottom: l.base + l.size * 0.25, size: Math.round(l.size * 10) / 10, font };
  }).filter((l) => l.text);
}

// Plain text from pages, one line per line (what the exam parser reads).
export function pagesToText(pages) {
  return pages.map((p) => p.lines.map((l) => l.text).join('\n')).join('\n\f\n');
}
