// Reads any PDF in the browser with pdf.js (bundled in vendor/, works offline),
// however big: pages are read one at a time, and pages that are pictures go
// through the on-device picture reader (js/ui/ocr.js).
import { pdfToPages } from '../pdflines.js';
import { ocrLines } from './ocr.js';

let lib = null;
async function pdfjs() {
  if (lib) return lib;
  lib = await import('../../vendor/pdfjs/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc = new URL('../../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  return lib;
}

// Opens a PDF without loading all of it: pdf.js asks for the pieces it needs
// and they are read from the file on disk. A 170 MB file costs a few MB.
async function openPdf(file) {
  const { getDocument, PDFDataRangeTransport } = await pdfjs();
  const CHUNK = 1 << 18;
  const range = new PDFDataRangeTransport(file.size, new Uint8Array(await file.slice(0, CHUNK).arrayBuffer()));
  let task = null;
  const failed = new Promise((_, reject) => {
    range.requestDataRange = (from, to) => {
      file.slice(from, to).arrayBuffer().then((buf) => range.onDataRange(from, new Uint8Array(buf)), () => { task?.destroy(); reject(new Error('Could not read ' + file.name + '. If it is in the cloud, download it to your device first.')); });
    };
  });
  failed.catch(() => {}); // only matters while opening
  task = getDocument({ range, rangeChunkSize: CHUNK, disableAutoFetch: true, disableStream: true, isEvalSupported: false, verbosity: 0 });
  try {
    return await Promise.race([task.promise, failed]);
  } catch (e) {
    if (e?.name === 'PasswordException') throw new Error(file.name + ' is locked with a password. Save an unlocked copy first.');
    if (e?.name === 'InvalidPDFException') throw new Error(file.name + ' is not a working PDF.');
    throw e;
  }
}

const letters = (p) => p.lines.reduce((a, l) => a + (l.text.match(/\p{L}/gu) || []).length, 0);
const LONE_BULLET = /^[-*•▪◦●○■➢➤✓+]+$/;

// Pages whose words are (at least partly) a picture: no text, a few letters
// only, or bullets with nothing after them.
export function needsOcr(p) {
  if (p.lines.some((l) => LONE_BULLET.test(l.text.trim()))) return true;
  const n = letters(p);
  if (n >= 40) return false;
  // numbers in boxes (array drawings) were read fine and hold no more words
  const digits = p.lines.reduce((a, l) => a + (l.text.match(/\d/g) || []).length, 0);
  return n < 12 ? digits < 8 : p.lines.length <= 2;
}

// Reads every page. Returns { name, pages, pictures, unread, stopped }.
//   onStep({ text, done, total, canStop })  progress
//   stop: an AbortSignal; once aborted, picture reading ends and what was read
//         so far is kept. cancel: an AbortSignal that gives up on the file.
export async function readPdf(file, { onStep = () => {}, stop, cancel } = {}) {
  onStep({ text: 'Opening ' + file.name });
  const doc = await openPdf(file);
  try {
    let shown = 0;
    const pages = await pdfToPages(doc, { signal: cancel, onPage: async (n, total) => {
      const now = performance.now();
      if (now - shown < 60 && n < total) return;
      shown = now;
      onStep({ text: 'Reading page ' + n + ' of ' + total, done: n, total });
      await breathe();
    } });
    const todo = pages.filter(needsOcr);
    let unread = 0;
    for (let k = 0; k < todo.length; k++) {
      if (cancel?.aborted) throw cancel.reason;
      if (stop?.aborted) { unread = todo.length - k; break; }
      onStep({ text: (k ? 'Reading words inside pictures: ' : 'Getting the picture reader ready: ') + (k + 1) + ' of ' + todo.length + ' pages', done: k, total: todo.length, canStop: true });
      const p = todo[k];
      let lines;
      try {
        const scale = Math.min(4, (p.width > p.height ? 1400 : 1900) / Math.max(p.width, p.height));
        const sheet = await renderPage(doc, p.n, scale);
        lines = await ocrLines(p.box ? cutOut(sheet, p.box, scale) : sheet, scale);
      } catch (e) {
        if (/picture reader/.test(e.message)) { if (pages.length === todo.length) throw e; unread = todo.length - k; onStep({ text: e.message }); break; }
        continue; // one broken page must not lose the rest
      }
      if (letters({ lines }) > letters(p)) { p.lines = lines; p.ocr = true; }
    }
    if (!pages.some((p) => letters(p) >= 3)) throw new Error('No words found in ' + file.name + (unread ? ' yet. Let it read the pictures next time.' : '. The pictures may be too blurry to read.'));
    return { name: file.name, pages, pictures: todo.length - unread, unread, stopped: unread > 0 };
  } finally {
    lastPage = null;
    doc.destroy();
  }
}

const MAX_FIGURES = 120; // pictures are the heavy part of a pack

// Cuts the figures of an exam out of its PDF. Returns { [figureId]: dataUrl }.
export async function cropFigures(file, figures, onStep = () => {}) {
  const srcs = {};
  const list = [...figures].sort((a, b) => a.page - b.page).slice(0, MAX_FIGURES);
  if (!list.length) return srcs;
  const doc = await openPdf(file);
  try {
    for (let k = 0; k < list.length; k++) {
      onStep({ text: 'Cutting out figure ' + (k + 1) + ' of ' + list.length, done: k, total: list.length });
      try { srcs[list[k].id] = await cropFigure(doc, list[k]); } catch { /* keep the caption only */ }
    }
  } finally {
    lastPage = null;
    doc.destroy();
  }
  return srcs;
}

const breathe = () => new Promise((r) => setTimeout(r, 0)); // lets the screen update

// Only the last page drawn is kept: a phone cannot hold hundreds of canvases.
let lastPage = null;
async function renderPage(doc, n, scale) {
  if (lastPage && lastPage.doc === doc && lastPage.n === n && lastPage.scale === scale) return lastPage.canvas;
  const page = await doc.getPage(n);
  const vp = page.getViewport({ scale });
  const canvas = lastPage?.canvas || document.createElement('canvas');
  lastPage = null;
  canvas.width = Math.ceil(vp.width);
  canvas.height = Math.ceil(vp.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  page.cleanup();
  lastPage = { doc, n, scale, canvas };
  return canvas;
}

// One slide of a sheet that holds several.
function cutOut(sheet, box, scale) {
  const c = document.createElement('canvas');
  c.width = Math.round(box.w * scale);
  c.height = Math.round(box.h * scale);
  c.getContext('2d').drawImage(sheet, box.x * scale, box.y * scale, c.width, c.height, 0, 0, c.width, c.height);
  return c;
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
