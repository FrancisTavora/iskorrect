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
  for (let n = 1; n <= doc.numPages; n++) {
    if (signal?.aborted) throw signal.reason;
    const page = await doc.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    pages.push({ n, width: vp.width, height: vp.height, lines: pageLines(tc.items, vp.width, vp.height) });
    page.cleanup(); // a 1,000-page file must not pile up in memory
    if (onPage) await onPage(n, doc.numPages);
  }
  return pages;
}

// Lines of one page in reading order, two-column pages included.
export function pageLines(items, width, height) {
  const cols = height > width ? findColumns(items, width, height) : null;
  if (!cols) return itemsToLines(items, height);
  const right = itemsToLines(cols.right, height);
  const left = itemsToLines(cols.left, height);
  const minX = (ls) => Math.min(...ls.map((l) => l.x));
  const colX = minX(right) - minX(left);
  return [...itemsToLines(cols.above, height), ...left, ...right.map((l) => ({ ...l, colX })), ...itemsToLines(cols.below, height)];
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
export function plainChars(s) {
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
