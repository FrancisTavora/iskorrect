// Reads the text of a PDF (opened with pdf.js) as lines with positions.
// Works in the browser and in Node (tests), so it touches no DOM.
// A page: { n, width, height, lines: [{ text, x, x2, top, bottom, size }] }
// Coordinates are PDF points with the origin at the top-left of the page.

export async function pdfToPages(doc) {
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    pages.push({ n, width: vp.width, height: vp.height, lines: itemsToLines(tc.items, vp.height) });
  }
  return pages;
}

// Groups pdf.js text items into lines. Big horizontal gaps (two columns of
// options, table cells) become three spaces so the parser can split on them.
export function itemsToLines(items, pageHeight) {
  const parts = [];
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    const size = Math.hypot(it.transform[2], it.transform[3]) || it.height || 10;
    const x = it.transform[4];
    const base = pageHeight - it.transform[5];
    parts.push({ str: it.str, x, x2: x + (it.width || size * it.str.length * 0.5), base, size });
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
    return { text: text.replace(/[ \t]+$/, '').replace(/^\s+/, ''), x, x2, top: l.base - l.size * 0.8, bottom: l.base + l.size * 0.25, size: Math.round(l.size * 10) / 10 };
  }).filter((l) => l.text);
}

// Plain text from pages, one line per line (what the exam parser reads).
export function pagesToText(pages) {
  return pages.map((p) => p.lines.map((l) => l.text).join('\n')).join('\n\f\n');
}
