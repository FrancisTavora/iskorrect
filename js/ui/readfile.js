// Turns one picked file into entries the Create screen can use:
//   { name, file, kind, read: { pages, pictures, unread } }  PDF, Word, PowerPoint, photo
//   { name, file, kind, text }                               notes
//   { name, kind, code: [{ path, text }] }                   source code
// A ZIP (a downloaded Drive folder, a zipped lab) gives one entry per file in it.
import { openZip, readDocx, readPptx, sortZip, analyzeCode, isCodeFile } from '../docfiles.js';
import { analyzeDoc, analyzeText } from '../docparse.js';

export const ACCEPT = '.pdf,.docx,.pptx,.zip,.txt,.md,.markdown,.c,.h,.cpp,.hpp,.cs,.java,.py,.js,.ts,.kt,.go,.rs,.php,.sql,.asm,.sh,application/pdf,application/zip,text/plain,text/markdown,image/*';

export function analyzeEntry(f) {
  if (f.code) {
    const d = analyzeCode(f.code, { name: f.name });
    d.note = plural(d.code, 'code file') + ' to read in Learn. No questions are made from code.' + (d.codeLeft ? ' ' + plural(d.codeLeft, 'more file') + ' did not fit.' : '');
    return d;
  }
  const o = { name: f.name, kind: f.kind };
  return f.text != null ? analyzeText(f.text, o) : analyzeDoc(f.read.pages, o);
}

const plural = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');
const isImage = (f) => /^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp|heic)$/i.test(f.name);
const check = (signal) => { if (signal?.aborted) throw signal.reason; };
const breathe = () => new Promise((r) => setTimeout(r, 0));

export async function readStudyFile(file, opts = {}) {
  if (/\.zip$/i.test(file.name) || /zip/.test(file.type)) return readZip(file, opts, 1);
  return [await readOne(file, opts)];
}

async function readOne(file, { step = () => {}, stop, cancel }) {
  const name = file.name;
  const entry = { name, file, kind: 'auto' };
  check(cancel);
  if (/\.pdf$/i.test(name) || file.type === 'application/pdf') {
    const { readPdf } = await import('./pdfimport.js');
    entry.read = await readPdf(file, { onStep: step, stop, cancel });
    return entry;
  }
  step({ text: 'Reading ' + name });
  if (/\.docx$/i.test(name)) {
    const { pages, pictures } = await readDocx(file, name);
    const typed = pages.reduce((a, p) => a + p.lines.reduce((b, l) => b + l.text.length, 0), 0);
    // screenshots of notes pasted into a Word file
    const read = typed < 200 ? await readPictures(pictures, pages.length, { step, stop, cancel }) : { pages: [], done: 0, left: 0 };
    entry.read = { pages: [...pages, ...read.pages.map((p) => ({ n: p.n, unpaged: true, lines: p.lines }))], pictures: read.done, unread: read.left };
    if (!entry.read.pages.length) throw new Error(name + ' has no words in it.');
    return entry;
  }
  if (/\.pptx$/i.test(name)) {
    const { pages } = await readPptx(file, name);
    let done = 0, left = 0;
    for (const p of pages) {
      const got = await readPictures(p.pictures.slice(0, 2), 0, { step, stop, cancel });
      delete p.pictures;
      done += got.done ? 1 : 0;
      left += got.left ? 1 : 0;
      for (const g of got.pages) p.lines.push(...g.lines.map((l) => ({ text: l.text, x: 40, x2: 400, size: 18, font: 'body', para: true })));
    }
    if (!pages.some((p) => p.lines.length)) throw new Error('No words found in ' + name + (left ? ' yet. Let it read the pictures next time.' : '.'));
    entry.read = { pages, pictures: done, unread: left };
    return entry;
  }
  if (isImage(file)) {
    const { readImage } = await import('./ocr.js');
    const page = await readImage(file);
    if (!page.lines.length) throw new Error('No words found in ' + name + '.');
    entry.read = { pages: [page], pictures: 1, unread: 0 };
    entry.photo = true;
    return entry;
  }
  if (isCodeFile(name)) return { name, kind: 'auto', code: [{ path: name, text: await file.text() }] };
  if (/\.(txt|md|markdown)$/i.test(name) || /^text\/(?:plain|markdown)/.test(file.type)) {
    entry.text = await file.text();
    return entry;
  }
  if (/\.(docm?|pptm?|ppsx?|odt|odp|rtf|pages|key)$/i.test(name)) throw new Error(name + ' is an older kind of file. Save it as PDF, .docx or .pptx first.');
  if (/\.xopp$/i.test(name)) throw new Error(name + ' is a Xournal++ file. In Xournal++, use File then Export as PDF, and add that.');
  if (/^video\/|^audio\/|\.(mp4|mov|mkv|webm|avi|mp3|m4a)$/i.test(name + ' ' + file.type)) throw new Error('I can’t listen to ' + name + '. Add the slides or notes for that lecture instead.');
  throw new Error(name + ' is not a file I can read. Save it as a PDF first.');
}

// Pictures inside Word and PowerPoint files, read one at a time.
async function readPictures(pictures, after, { step, stop, cancel }) {
  const out = { pages: [], done: 0, left: 0 };
  if (!pictures.length) return out;
  const { readImage } = await import('./ocr.js');
  for (const [i, pic] of pictures.slice(0, 60).entries()) {
    check(cancel);
    if (stop?.aborted) { out.left = pictures.length - i; break; }
    step({ text: 'Reading words inside pictures: ' + pic.name, done: i, total: pictures.length, canStop: true });
    try {
      const page = await readImage(new File([await pic.read()], pic.name));
      out.done++;
      if (page.lines.length) out.pages.push({ ...page, n: after + out.pages.length + 1 });
    } catch (e) {
      if (/picture reader/.test(e.message)) { out.left = pictures.length - i; step({ text: e.message }); break; }
    }
  }
  return out;
}

async function readZip(file, opts, depth) {
  const { step = () => {}, cancel } = opts;
  step({ text: 'Opening ' + file.name });
  const { files, code, skipped } = sortZip(await openZip(file, file.name));
  const out = [];
  const failed = [];
  const notes = [];
  for (const [i, e] of files.entries()) {
    check(cancel);
    const short = e.path.split('/').pop();
    step({ text: 'Opening ' + short + ' (' + (i + 1) + ' of ' + files.length + ')', done: i, total: files.length });
    await breathe();
    try {
      const type = /\.pdf$/i.test(short) ? 'application/pdf' : '';
      const inner = new File([await e.read(type)], short, { type });
      if (/\.zip$/i.test(short)) {
        if (depth >= 3) continue;
        const got = await readZip(inner, opts, depth + 1);
        out.push(...got);
        if (got.note) notes.push(got.note);
      } else out.push(await readOne(inner, opts));
    } catch (x) {
      if (x?.name === 'AbortError') throw x;
      failed.push(short);
    }
  }
  const sources = [];
  for (const e of code) {
    check(cancel);
    if (e.size > 2e6) continue;
    try { sources.push({ path: e.path, text: await (await e.read()).text() }); } catch { failed.push(e.path.split('/').pop()); }
  }
  if (sources.length) out.push({ name: file.name, kind: 'auto', code: sources });
  if (skipped.video) notes.push(plural(skipped.video, 'video') + ' in ' + file.name + ' skipped.');
  if (skipped.office) notes.push(plural(skipped.office, 'file') + ' in ' + file.name + ' skipped: save as PDF, .docx or .pptx first.');
  if (failed.length) notes.push('Could not read ' + failed.slice(0, 4).join(', ') + (failed.length > 4 ? ' and ' + (failed.length - 4) + ' more' : '') + ' in ' + file.name + '.');
  if (!out.length) throw new Error(notes.join(' ') || 'Nothing in ' + file.name + ' is a file I can read.');
  out.note = notes.join(' ');
  return out;
}
