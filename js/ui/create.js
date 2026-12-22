// Create screen: any study file or notes (tier 1, no AI) or a free chatbot (tier 2).
import { notesToPack } from '../generator.js';
import { normalizePack, extractJson, uid } from '../schema.js';
import { buildPrompt } from '../prompt.js';
import { store } from '../store.js';
import { h, toast, copyText } from './util.js';
import { analyzeDoc, analyzeText, packFromDocs, addDocs } from '../docparse.js';
import { coverPanel, applyCover } from './cover.js';

// Thin integration point with the engine (Phase 1).
export function makePackFromNotes(text, title) {
  const pack = normalizePack(notesToPack(text, { id: uid() }));
  if (title) pack.title = title;
  pack.id = uid(); // always new: pasting the same notes twice must not overwrite a saved reviewer
  return pack;
}

const plural = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);

export function render(el, opts = {}) {
  const addTo = opts.addTo ? store.get(opts.addTo) : null;
  let tab = 'files';
  const root = h('div', { class: 'screen' });
  el.replaceChildren(root);

  const draw = () => {
    root.replaceChildren(...[
      h('h1', {}, addTo ? 'Add to "' + addTo.title + '"' : 'New reviewer'),
      !addTo && h('div', { class: 'seg', role: 'tablist' },
        segBtn('files', 'My files and notes'),
        segBtn('bot', 'Use a free chatbot')),
      tab === 'files' ? files.view : botView(),
    ].filter(Boolean));
  };
  const segBtn = (id, text) =>
    h('button', { role: 'tab', 'aria-selected': String(tab === id), class: tab === id ? 'on' : '', onclick: () => { tab = id; draw(); } }, text);

  let notes = '', pasted = '';
  const save = async (pack, to = '') => {
    try {
      store.save(pack);
      await store.flush();
    } catch {
      toast('Could not save: this device is out of space. Delete an old reviewer and try again.');
      return false;
    }
    store.keep();
    toast('Saved to your library');
    location.hash = '#/r/' + pack.id + to;
    return true;
  };

  // ---- one place for everything: PDFs of any size, pictures, text files, pasted notes ----
  const files = filesView();
  function filesView() {
    const found = []; // [{ name, file, kind, read: { pages, pictures, unread } | text, doc }]
    const cover = { text: '', off: new Set() };
    let job = null; // the reading in progress: { cancel, stop }
    let typed = null; // what the pasted notes turned into

    const err = h('p', { class: 'error', role: 'alert' });
    const list = h('ul', { class: 'list ex-found' });
    const progress = h('div', { class: 'reading', hidden: true });
    const input = h('input', { type: 'file', accept: '.pdf,application/pdf,.txt,.md,text/plain,text/markdown,image/*', multiple: true, hidden: true, onchange: (e) => { const fs = [...e.target.files]; e.target.value = ''; add(fs); } });
    const drop = h('button', { class: 'drop', type: 'button', onclick: () => input.click() },
      h('b', {}, '📄 Choose files'), h('span', { class: 'muted small' }, 'Slides, handouts, books, reviewers, past exams, photos of notes. Big ones are fine, and you can pick several.'));
    const ta = h('textarea', { rows: 5, 'aria-label': 'Notes', placeholder: 'Or paste notes or exam questions here.\n\n# Topic\nTerm: meaning' });
    const name = h('input', { type: 'text', placeholder: 'Name (optional)', 'aria-label': 'Reviewer name' });
    const make = h('button', { class: 'btn primary', type: 'button', onclick: finish }, addTo ? 'Add to reviewer' : 'Make reviewer');
    const panel = coverPanel(cover);
    const coverCard = h('div', { class: 'card' }, h('h2', {}, '🎯 What’s covered? ', h('span', { class: 'muted small' }, '(optional)')), panel.el);

    let wait = 0;
    ta.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(readTyped, 400); });
    function readTyped() {
      clearTimeout(wait);
      typed = null;
      err.textContent = '';
      if (ta.value.trim().length >= 20) { try { typed = analyzeText(ta.value); } catch { /* finish() explains */ } }
      refresh();
    }

    const docs = () => [...found.map((f) => f.doc), typed].filter((d) => d && (d.topics.length || d.exam));
    function refresh() {
      if (addTo) return;
      const ds = docs();
      let topics = [];
      if (ds.length) { try { topics = packFromDocs(ds).topics; } catch { /* nothing usable yet */ } }
      panel.setTopics(topics);
    }

    const understand = (f) => {
      const o = { name: f.name, kind: f.kind };
      f.doc = f.text != null ? analyzeText(f.text, o) : analyzeDoc(f.read.pages, o);
    };
    const summary = (f) => {
      const d = f.doc;
      const terms = d.topics.reduce((a, t) => a + t.terms.length, 0);
      const answers = d.exam ? d.exam.items.filter((it) => it.answer || it.solution).length : 0;
      return [
        d.pages ? plural(d.pages, d.slides ? 'slide' : 'page') : '',
        d.topics.length ? plural(d.topics.length, 'topic') : '',
        terms ? plural(terms, 'key term') : '',
        d.exam ? plural(d.exam.items.length, 'problem') + (answers ? ' (' + answers + ' with answers)' : ', no answers yet') : '',
      ].filter(Boolean).join(' · ') || 'Nothing found this way';
    };
    function drawList() {
      list.replaceChildren(...found.map((f) => h('li', { class: 'card item' },
        h('div', { class: 'title' }, f.name),
        h('div', { class: 'muted small' }, summary(f)),
        !f.doc.topics.length && !f.doc.exam && h('p', { class: 'error' }, f.kind === 'exam' ? 'No numbered problems found. Try reading it as lessons.' : 'Not enough text to make lessons. Try reading it as an exam.'),
        f.read?.unread > 0 && h('p', { class: 'error' }, plural(f.read.unread, 'page') + ' with words inside pictures not read yet.'),
        h('div', { class: 'row' },
          h('select', { 'aria-label': 'Read ' + f.name + ' as', onchange: (e) => { f.kind = e.target.value; try { understand(f); } catch (x) { err.textContent = x.message; } drawList(); refresh(); } },
            [['auto', 'Detected: ' + ({ lessons: 'lessons', exam: 'exam', mixed: 'lessons + problems' })[f.auto]], ['lessons', 'Read as lessons'], ['exam', 'Read as an exam']].map(([v, t]) => h('option', { value: v, selected: v === f.kind }, t))),
          f.read?.unread > 0 && f.file && h('button', { class: 'btn small', type: 'button', onclick: () => { found.splice(found.indexOf(f), 1); drawList(); add([f.file]); } }, 'Read them'),
          h('button', { class: 'btn small danger', type: 'button', onclick: () => { found.splice(found.indexOf(f), 1); drawList(); refresh(); } }, 'Remove')))));
    }

    function step({ text, done = 0, total = 0, canStop = false }) {
      if (!root.isConnected) { job?.cancel.abort(new DOMException('left', 'AbortError')); return; }
      progress.hidden = false;
      progress.replaceChildren(
        h('p', { class: 'small', role: 'status' }, text),
        h('div', { class: 'bar', role: 'progressbar', 'aria-label': 'Progress', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': total ? Math.round(100 * done / total) : 0 }, h('span', { style: 'width:' + (total ? 100 * done / total : 3) + '%' })),
        job && h('div', { class: 'row' },
          canStop && h('button', { class: 'btn small', type: 'button', onclick: () => job?.stop.abort() }, 'Skip the pictures'),
          h('button', { class: 'btn small danger', type: 'button', onclick: () => job?.cancel.abort(new DOMException('cancelled', 'AbortError')) }, 'Cancel')));
    }
    const setBusy = (on) => { make.disabled = drop.disabled = on; if (!on) { progress.hidden = true; progress.replaceChildren(); } };

    async function add(picked) {
      if (job || !picked.length) return;
      err.textContent = '';
      job = { cancel: new AbortController(), stop: new AbortController() };
      setBusy(true);
      let awake = null;
      try { awake = await navigator.wakeLock?.request('screen'); } catch { /* only a nicety */ }
      let usedPictures = false;
      const problems = [];
      for (const f of picked) {
        if (job.cancel.signal.aborted) break;
        try {
          const entry = { name: f.name, file: f, kind: 'auto' };
          if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
            const { readPdf } = await import('./pdfimport.js');
            entry.read = await readPdf(f, { onStep: step, stop: job.stop.signal, cancel: job.cancel.signal });
            usedPictures ||= entry.read.pictures > 0;
          } else if (/^image\//.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name)) {
            step({ text: 'Reading ' + f.name });
            const { readImage } = await import('./ocr.js');
            usedPictures = true;
            const page = await readImage(f);
            if (!page.lines.length) throw new Error('No words found in ' + f.name + '.');
            const text = page.lines.map((l) => l.text).join('\n');
            if (!addTo && isPost(text)) { panel.useText(text); toast(f.name + ' looks like an announcement, so I used it for "What’s covered".'); continue; }
            entry.read = { pages: [page], pictures: 1, unread: 0 };
          } else if (/\.(txt|md|markdown)$/i.test(f.name) || /^text\//.test(f.type)) entry.text = await f.text();
          else throw new Error(f.name + ' is not a file I can read. Save it as a PDF first' + (/\.(pptx?|docx?|odt|odp)$/i.test(f.name) ? ' (File, then Export or Download as PDF).' : '.'));
          step({ text: 'Sorting ' + f.name + ' into topics' });
          await new Promise((r) => setTimeout(r, 30)); // let that show first
          understand(entry);
          entry.auto = entry.doc.kind;
          found.push(entry);
        } catch (x) { if (x?.name !== 'AbortError') problems.push(x?.message || 'Could not read ' + f.name + '.'); }
      }
      job = null;
      awake?.release?.().catch(() => {});
      if (usedPictures) import('./ocr.js').then((m) => m.closeOcr());
      setBusy(false);
      err.textContent = problems.join(' ');
      drawList();
      refresh();
    }

    async function finish() {
      if (ta.value.trim()) readTyped();
      err.textContent = '';
      const ds = docs();
      if (!ds.length) { err.textContent = found.length ? 'Nothing to make a reviewer from yet. Change how the file is read, or add another.' : 'Choose a file or paste a bit more notes first.'; return; }
      setBusy(true);
      try {
        for (const f of found) {
          if (!f.doc.exam?.figures?.length || !f.file || f.read?.pages.length < 1 || !/\.pdf$/i.test(f.name)) continue;
          const { cropFigures } = await import('./pdfimport.js');
          f.doc.figureSrc = await cropFigures(f.file, f.doc.exam.figures, step);
        }
        let pack = addTo ? addDocs(addTo, ds) : applyCover(packFromDocs(ds, { title: name.value.trim() }), cover);
        const lessons = ds.some((d) => d.topics.length);
        await save(pack, lessons && !addTo ? '/learn' : ds.some((d) => d.exam) ? '/exams' : '');
      } catch (x) { err.textContent = x.message || 'Could not make a reviewer from that.'; }
      setBusy(false);
    }

    // Drag and drop on a computer
    const view = h('div', {},
      h('div', { class: 'card' }, drop, input, progress, list, err, ta, !addTo && name,
        h('p', { class: 'muted small' }, 'Everything is read on your device. Nothing is uploaded, and no AI is used.')),
      !addTo && coverCard,
      h('div', { class: 'row' }, make));
    for (const type of ['dragover', 'dragenter']) view.addEventListener(type, (e) => { e.preventDefault(); drop.classList.add('over'); });
    view.addEventListener('dragleave', () => drop.classList.remove('over'));
    view.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); add([...e.dataTransfer.files]); });
    return { view };
  }

  function botView() {
    const err = h('p', { class: 'error', role: 'alert' });
    const nta = h('textarea', { rows: 6, placeholder: 'Paste your notes, or leave this empty and attach your PDF in the chatbot', 'aria-label': 'Notes for the prompt', oninput: (e) => (notes = e.target.value) });
    nta.value = notes;
    const pta = h('textarea', { rows: 6, placeholder: 'Paste the chatbot reply here', 'aria-label': 'Chatbot reply', oninput: (e) => (pasted = e.target.value) });
    pasted && (pta.value = pasted);
    return h('div', { class: 'card' },
      h('p', { class: 'muted' }, 'Step 1: copy the prompt. Step 2: paste it into any free AI chat, with your PDF attached if you have one. Step 3: paste its reply below.'),
      nta,
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: async () => toast((await copyText(buildPrompt(notes))) ? 'Prompt copied' : 'Could not copy. Select and copy it by hand.') }, 'Copy prompt')),
      h('hr'),
      pta, err,
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => {
        err.textContent = '';
        try { save(normalizePack({ ...JSON.parse(extractJson(pasted)), id: '' })); }
        catch (e) { err.textContent = e instanceof SyntaxError ? 'That reply is not valid JSON. Ask the chatbot to resend only the JSON.' : e.message; }
      } }, 'Make reviewer')));
  }
  draw();
}

// A picture dropped with the study files that is really the professor's post:
// short, and it says what is covered.
function isPost(text) {
  const words = text.split(/\s+/).length;
  if (words > 160) return false;
  if (/class comment|classwork/i.test(text)) return true;
  return words < 90 && /\b(?:exam|quiz|test|coverage)\b/i.test(text) && /\b(?:cover|coverage|from\b.+\bto\b|hanggang|topics?|chapters?)\b/is.test(text);
}
