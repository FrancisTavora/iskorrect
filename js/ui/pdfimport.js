// Reads exam PDFs in the browser with pdf.js (bundled in vendor/, works offline)
// and crops each figure into a picture stored in the pack.
import { pdfToPages } from '../pdflines.js';
import { parseExam } from '../examparse.js';
import { examFromParsed } from '../exampack.js';

let lib = null;
async function pdfjs() {
  if (lib) return lib;
  lib = await import('../../vendor/pdfjs/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc = new URL('../../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  return lib;
}

// file: a File (PDF). Returns { exam, parsed, warnings }.
export async function readExamPdf(file, onStep = () => {}) {
  const { getDocument } = await pdfjs();
  onStep('Opening ' + file.name);
  const doc = await getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  try {
    onStep('Reading the text');
    const pages = await pdfToPages(doc);
    const chars = pages.reduce((a, p) => a + p.lines.reduce((b, l) => b + l.text.length, 0), 0);
    if (chars < 40) throw new Error(file.name + ' has no readable text. It looks like a scan or photo, which iskorrect cannot read yet. Paste it into a chatbot instead, or type the questions.');
    const parsed = parseExam(pages);
    if (!parsed.title || /^\d/.test(parsed.title)) parsed.title = file.name.replace(/\.pdf$/i, '');
    const srcs = {};
    for (let k = 0; k < parsed.figures.length; k++) {
      onStep('Cutting out figure ' + (k + 1) + ' of ' + parsed.figures.length);
      try { srcs[parsed.figures[k].id] = await cropFigure(doc, parsed.figures[k]); } catch { /* keep the caption only */ }
    }
    const warnings = [];
    if (!parsed.items.length) warnings.push('No numbered problems found in ' + file.name + '.');
    return { exam: examFromParsed(parsed, srcs), parsed, warnings };
  } finally {
    doc.destroy();
  }
}

const pageCache = new WeakMap();
async function renderPage(doc, n, scale) {
  let byDoc = pageCache.get(doc);
  if (!byDoc) { byDoc = new Map(); pageCache.set(doc, byDoc); }
  if (byDoc.has(n)) return byDoc.get(n);
  const page = await doc.getPage(n);
  const vp = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(vp.width);
  canvas.height = Math.ceil(vp.height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  byDoc.set(n, canvas);
  return canvas;
}

async function cropFigure(doc, fig) {
  const scale = 2;
  const page = await renderPage(doc, fig.page, scale);
  const b = fig.box;
  let x = Math.max(0, Math.floor(b.x * scale)), y = Math.max(0, Math.floor(b.y * scale));
  let w = Math.min(page.width - x, Math.ceil(b.w * scale)), hgt = Math.min(page.height - y, Math.ceil(b.h * scale));
  // trim the white margins around the drawing
  const data = page.getContext('2d').getImageData(x, y, w, hgt).data;
  const ink = (i) => data[i] < 235 || data[i + 1] < 235 || data[i + 2] < 235;
  let x0 = w, x1 = -1, y0 = hgt, y1 = -1;
  for (let yy = 0; yy < hgt; yy++) for (let xx = 0; xx < w; xx++) if (ink((yy * w + xx) * 4)) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; }
  if (x1 < 0) throw new Error('empty figure');
  const pad = 12;
  x += Math.max(0, x0 - pad); y += Math.max(0, y0 - pad);
  w = Math.min(x1 - x0 + 2 * pad, page.width - x); hgt = Math.min(y1 - y0 + 2 * pad, page.height - y);
  const maxW = 1000;
  const k = Math.min(1, maxW / w);
  const c = document.createElement('canvas');
  c.width = Math.round(w * k);
  c.height = Math.round(hgt * k);
  const cx = c.getContext('2d');
  cx.fillStyle = '#fff';
  cx.fillRect(0, 0, c.width, c.height);
  cx.drawImage(page, x, y, w, hgt, 0, 0, c.width, c.height);
  const png = c.toDataURL('image/png');
  const jpg = c.toDataURL('image/jpeg', 0.82);
  return png.length <= jpg.length * 1.3 ? png : jpg;
}
