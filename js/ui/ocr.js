// Reads text out of pictures (scanned pages, slides whose titles are drawings,
// screenshots) on this device with Tesseract, bundled in vendor/tesseract/.
// Nothing is sent anywhere. The reader is about 7 MB, so it is only fetched the
// first time a picture has to be read; sw.js then keeps it for offline use.
import { plainChars } from '../pdflines.js';

const V = new URL('../../vendor/tesseract/', import.meta.url).href;
let starting = null;

function worker() {
  if (!starting) {
    starting = import(V + 'tesseract.esm.min.js')
      .then((m) => (m.default || m).createWorker('eng', 1, {
        workerPath: V + 'worker.min.js',
        corePath: V + 'tesseract-core-simd-lstm.wasm.js',
        langPath: V.replace(/\/$/, ''),
        workerBlobURL: false,
        cacheMethod: 'none', // our service worker does the caching
        gzip: true,
      }))
      .catch(() => { starting = null; throw new Error('Could not load the picture reader. Go online once so it can download (about 7 MB), then it works offline.'); });
  }
  return starting;
}

// Frees the memory the reader uses (about 100 MB while it runs).
export async function closeOcr() {
  const w = starting;
  starting = null;
  try { (await w)?.terminate(); } catch { /* it never started */ }
}

// Reads a canvas. `scale` is canvas pixels per page point, so the lines come
// back in the same units as text read straight from a PDF.
export async function ocrLines(canvas, scale = 1) {
  const w = await worker();
  const { data } = await w.recognize(canvas, {}, { text: false, blocks: true });
  const out = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) {
    const line = cleanLine(l);
    if (!line) continue;
    const size = (l.rowAttributes?.rowHeight || l.rowAttributes?.row_height || l.bbox.y1 - l.bbox.y0) * 0.8 / scale;
    out.push({ text: line, x: l.bbox.x0 / scale, x2: l.bbox.x1 / scale, top: l.bbox.y0 / scale, bottom: l.bbox.y1 / scale, size: Math.round(size), font: '' });
  }
  return evenSizes(out);
}

// Photos and drawings come back as noise with a low confidence. Drop it, and
// drop stray marks at either end of a good line.
function cleanLine(l) {
  let ws = l.words.filter((w) => w.text.trim());
  const weak = (w) => w.confidence < 45 || (w.confidence < 75 && !/[\p{L}\p{N}]/u.test(w.text));
  while (ws.length && weak(ws[ws.length - 1])) ws.pop();
  let bullet = '';
  if (ws.length > 1 && /^[+*¢°»«©®e■□•\-–~]$/.test(ws[0].text)) { bullet = '• '; ws.shift(); }
  while (ws.length && weak(ws[0])) ws.shift();
  if (!ws.length) return '';
  const chars = ws.reduce((a, w) => a + w.text.length, 0);
  const conf = ws.reduce((a, w) => a + w.confidence * w.text.length, 0) / chars;
  if (conf < 72 || (chars < 3 && conf < 90)) return '';
  return bullet + plainChars(ws.map((w) => w.text).join(' '));
}

// Measured line heights wobble by a pixel or two; group them so headings and
// body text can be told apart.
function evenSizes(lines) {
  const sizes = [...new Set(lines.map((l) => l.size))].sort((a, b) => a - b);
  const to = {};
  let base = 0;
  for (const s of sizes) { if (!base || s > base * 1.25) base = s; to[s] = base; }
  return lines.map((l) => ({ ...l, size: to[l.size] }));
}

// A picture file (photo or screenshot) as a canvas of a readable size.
export async function imageCanvas(file) {
  let img;
  try { img = await createImageBitmap(file); } catch { throw new Error('Could not open ' + (file.name || 'that picture') + '. Use a PNG, JPG or WebP picture.'); }
  const long = Math.max(img.width, img.height);
  // small screenshots read better enlarged; huge photos only waste memory
  const k = long > 2600 ? 2600 / long : img.width < 1000 ? Math.min(2, 1400 / img.width) : 1;
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const cx = c.getContext('2d');
  cx.fillStyle = '#fff';
  cx.fillRect(0, 0, c.width, c.height);
  cx.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return c;
}

export const isImage = (f) => /^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name);

export async function readImage(file) {
  const c = await imageCanvas(file);
  const lines = await ocrLines(c, 1);
  const page = { n: 1, width: c.width, height: c.height, lines, ocr: true };
  c.width = c.height = 0;
  return page;
}
