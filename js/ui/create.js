// Create screen: any study file or notes (the normal way), or a chatbot's reply (optional).
import { notesToPack } from '../generator.js';
import { normalizePack, extractJson, uid } from '../schema.js';
import { buildPrompt } from '../prompt.js';
import { store } from '../store.js';
import { h, toast, copyText } from './util.js';
import { icon } from './icons.js';
import { setTop, iconButton } from './chrome.js';
import { isReviewerFile, importReviewerFile, isFull } from './library.js';
import { analyzeText, packFromDocs, addDocs } from '../docparse.js';
import { ACCEPT, readStudyFile, analyzeEntry } from './readfile.js';
import { coverPanel, applyCover } from './cover.js';
import { optionsPanel, applyOptions, newOptions } from './options.js';

// Thin integration point with the engine (Phase 1).
export function makePackFromNotes(text, title) {
  const pack = normalizePack(notesToPack(text, { id: uid() }));
  if (title) pack.title = title;
  pack.id = uid(); // always new: pasting the same notes twice must not overwrite a saved reviewer
  return pack;
}

const plural = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);

// Files picked but not saved yet stay here, so leaving the screen by accident
// (or to check something) does not throw away a long read.
let kept = null;

export function render(el, opts = {}) {
  const addTo = opts.addTo ? store.get(opts.addTo) : null;
  if (opts.addTo && !addTo) { location.replace('#/'); return; }
  setTop({ title: addTo ? 'Add files' : opts.bot ? 'Use a free chatbot' : 'New reviewer', back: addTo ? '#/r/' + encodeURIComponent(addTo.id) : opts.bot ? '#/new' : '#/' });
  if (!addTo && !opts.bot && kept?.dirty()) { el.replaceChildren(kept.root); return; }
  const root = h('div', { class: 'screen' });
  el.replaceChildren(root);

  const save = async (pack) => {
    try {
      store.save(pack);
      await store.flush();
    } catch {
      toast('Could not save: this device is out of space. Delete an old reviewer and try again.');
      return false;
    }
    store.keep();
    kept = null;
    if (addTo) toast('Added'); // a new one opens on its own page, which says enough
    location.hash = '#/r/' + encodeURIComponent(pack.id);
    return true;
  };

  // ---- one place for everything: PDFs of any size, pictures, text files, pasted notes ----
  if (opts.bot) root.append(botView());
  else {
    const files = filesView();
    root.append(files.view);
    if (!addTo) kept = { root, dirty: files.dirty };
  }
  function filesView() {
    const found = []; // [{ name, file, kind, read: { pages, pictures, unread } | text, doc }]
    const cover = { text: '', off: new Set() };
    const quiz = newOptions();
    let job = null; // the reading in progress: { cancel, stop }
    let typed = null; // what the pasted notes turned into

    const err = h('p', { class: 'error', role: 'alert' });
    const list = h('ul', { class: 'list ex-found' });
    const progress = h('div', { class: 'reading', hidden: true });
    const input = h('input', { type: 'file', accept: ACCEPT + ',.json,.html', multiple: true, hidden: true, onchange: (e) => { const fs = [...e.target.files]; e.target.value = ''; add(fs); } });
    const camera = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, onchange: (e) => { const fs = [...e.target.files]; e.target.value = ''; add(fs); } });
    const dropText = h('span', {}, h('b', {}, 'Choose files'), h('span', { class: 'small' }, 'PDF, Word, PowerPoint, ZIP, code or photos. Add a screenshot of your prof’s post too and I’ll follow what it covers.'));
    const drop = h('button', { class: 'drop', type: 'button', onclick: () => input.click() }, icon('file', 28), dropText);
    const ta = h('textarea', { rows: 7, 'aria-label': 'Notes', placeholder: 'Paste notes or exam questions here.\n\nTip: write key terms like this\nOsmosis: water moving through a membrane' });
    const photoBtn = h('button', { class: 'btn', type: 'button', onclick: () => camera.click() }, icon('camera', 20), 'Take a photo');
    const pasteBtn = h('button', { class: 'btn', type: 'button', onclick: () => { ta.hidden = false; pasteBtn.hidden = true; ta.focus(); } }, icon('paste', 20), 'Paste notes');
    ta.hidden = true;
    const name = h('input', { type: 'text', id: 'new-name', placeholder: 'Leave empty to name it for you' });
    const date = h('input', { type: 'date', class: 'date', id: 'new-date' });
    const make = h('button', { class: 'btn primary', type: 'button', onclick: finish }, addTo ? 'Add to reviewer' : 'Make my reviewer');
    const panel = coverPanel(cover);
    const examCard = h('details', { class: 'card fold' }, h('summary', {}, icon('target'), h('span', {}, h('b', {}, 'What does your exam cover?'), h('span', { class: 'muted small' }, 'Add a screenshot of your prof’s post'))),
      panel.el, h('label', { class: 'pq-label', for: 'new-date' }, 'When is it?'), date);
    const quizCard = h('details', { class: 'card fold' }, h('summary', {}, icon('settings'), h('span', {}, h('b', {}, 'Question options'), h('span', { class: 'muted small' }, 'Optional. Types, amount, difficulty'))),
      optionsPanel(quiz).el);
    const after = h('div', { hidden: true }); // shown once there is something to make a reviewer from
    const start = h('div', { class: 'new-other' },
      h('p', { class: 'muted small' }, 'Got a reviewer from a classmate? Choose that file above and it opens right away.'),
      h('p', { class: 'muted small' }, 'Optional: ', h('a', { href: '#/new/chatbot' }, 'write the lessons with a chatbot'), '.'));
    const reset = h('button', { class: 'linkish small', type: 'button', onclick: () => { if (confirm('Remove these files and notes?')) { kept = null; render(el, opts); } } }, 'Start over');
    // Only what matters now is on screen.
    function sync() {
      const some = found.length > 0 || ta.value.trim().length > 0;
      after.hidden = !some;
      start.hidden = some || !!addTo;
      drop.classList.toggle('slim', found.length > 0);
      dropText.replaceChildren(h('b', {}, found.length ? 'Add more files' : 'Choose files'), ...(found.length ? [] : [h('span', { class: 'small' }, 'PDF, Word, PowerPoint, ZIP, code or photos. Add a screenshot of your prof’s post too and I’ll follow what it covers.')]));
    }

    let wait = 0;
    ta.addEventListener('input', () => { sync(); clearTimeout(wait); wait = setTimeout(readTyped, 400); });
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
      f.doc = analyzeEntry(f);
    };
    const summary = (f) => {
      const d = f.doc;
      const terms = d.topics.reduce((a, t) => a + t.terms.length, 0);
      const answers = d.exam ? d.exam.items.filter((it) => it.answer || it.solution).length : 0;
      return d.note || [
        d.pages ? plural(d.pages, d.slides ? 'slide' : 'page') : '',
        d.topics.length ? plural(d.topics.length, 'topic') : '',
        terms ? plural(terms, 'key term') : '',
        d.exam ? plural(d.exam.items.length, 'problem') + (answers ? ' (' + answers + ' with answers)' : ', no answers yet') : '',
      ].filter(Boolean).join(' · ') || 'Nothing found this way';
    };
    // read as lessons without any doubt: nothing to choose
    const plain = (f) => f.kind === 'auto' && f.auto === 'lessons' && f.doc.topics.length > 0;
    function drawList() {
      sync();
      list.replaceChildren(...found.map((f) => h('li', { class: 'card item' },
        h('div', { class: 'ex-top' }, h('div', { class: 'title' }, f.name), iconButton('close', 'Remove ' + f.name, { onclick: () => { found.splice(found.indexOf(f), 1); drawList(); refresh(); } })),
        h('div', { class: 'muted small' }, summary(f), !f.code && !f.fix && plain(f) && h('button', { class: 'linkish small ex-fix', type: 'button', onclick: () => { f.fix = true; drawList(); } }, 'Is this an exam?')),
        !f.doc.topics.length && !f.doc.exam && h('p', { class: 'error' }, f.kind === 'exam' ? 'No numbered problems found. Try reading it as lessons.' : 'Not enough text to make lessons. Try reading it as an exam.'),
        f.read?.unread > 0 && h('p', { class: 'error' }, plural(f.read.unread, 'page') + ' with words inside pictures not read yet.'),
        (!f.code && (f.fix || !plain(f)) || f.read?.unread > 0) && h('div', { class: 'row' },
          !f.code && (f.fix || !plain(f)) && h('select', { 'aria-label': 'Read ' + f.name + ' as', onchange: (e) => { f.kind = e.target.value; try { understand(f); } catch (x) { err.textContent = x.message; } drawList(); refresh(); } },
            [['auto', 'Detected: ' + ({ lessons: 'lessons', exam: 'exam', mixed: 'lessons + problems' })[f.auto]], ['lessons', 'Read as lessons'], ['exam', 'Read as an exam']].map(([v, t]) => h('option', { value: v, selected: v === f.kind }, t))),
          f.read?.unread > 0 && f.file && h('button', { class: 'btn small', type: 'button', onclick: () => { found.splice(found.indexOf(f), 1); drawList(); add([f.file]); } }, 'Read them')))));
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
    const setBusy = (on) => { make.disabled = drop.disabled = photoBtn.disabled = pasteBtn.disabled = on; if (!on) { progress.hidden = true; progress.replaceChildren(); } };

    async function add(picked) {
      if (job || !picked.length) return;
      err.textContent = '';
      job = { cancel: new AbortController(), stop: new AbortController() };
      setBusy(true);
      let awake = null;
      try { awake = await navigator.wakeLock?.request('screen'); } catch { /* only a nicety */ }
      let usedPictures = false;
      const problems = [];
      let opened = '';
      for (const f of picked) {
        if (job.cancel.signal.aborted) break;
        try {
          if (/\.(json|html?)$/i.test(f.name)) { // a reviewer someone made, not study material
            const text = await f.text();
            if (isReviewerFile(f.name, text)) {
              if (addTo) throw new Error(f.name + ' is a reviewer already. Open it from New instead.');
              let to;
              try { to = await importReviewerFile(f.name, text); } catch (x) { throw new Error(isFull(x) ? 'There is no room on this device for ' + f.name + '.' : f.name + ' is not a reviewer file I can open.'); }
              toast('Added to your reviewers');
              opened = to;
              continue;
            }
          }
          const entries = await readStudyFile(f, { step, stop: job.stop.signal, cancel: job.cancel.signal });
          if (entries.note) problems.push(entries.note);
          for (const entry of entries) {
            usedPictures ||= entry.read?.pictures > 0;
            if (entry.photo && !addTo) {
              const text = entry.read.pages[0].lines.map((l) => l.text).join('\n');
              if (isPost(text)) { panel.useText(text); examCard.open = true; toast(entry.name + ' looks like an announcement, so I used it for "What’s covered".'); continue; }
            }
            step({ text: 'Sorting ' + entry.name + ' into topics' });
            await new Promise((r) => setTimeout(r, 30)); // let that show first
            understand(entry);
            entry.auto = entry.doc.kind;
            found.push(entry);
          }
        } catch (x) { if (x?.name !== 'AbortError') problems.push(x?.message || 'Could not read ' + f.name + '.'); }
      }
      job = null;
      awake?.release?.().catch(() => {});
      if (usedPictures) import('./ocr.js').then((m) => m.closeOcr());
      setBusy(false);
      err.textContent = problems.join(' ');
      drawList();
      refresh();
      if (opened && !found.length && !problems.length && root.isConnected) location.hash = opened;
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
        let pack = addTo ? addDocs(addTo, ds) : applyOptions(applyCover(packFromDocs(ds, { title: name.value.trim() }), cover), quiz);
        if (!addTo && date.value) pack.exam = { ...(pack.exam || { format: [] }), date: date.value };
        await save(pack);
      } catch (x) { err.textContent = x.message || 'Could not make a reviewer from that.'; }
      setBusy(false);
    }

    // Drag and drop on a computer
    after.append(...[
      !addTo && h('div', { class: 'card' }, h('label', { class: 'pq-label first', for: 'new-name' }, 'Name'), name),
      !addTo && examCard,
      !addTo && quizCard,
      h('div', { class: 'sticky-go' }, make),
      !addTo && h('p', { class: 'ctr' }, reset)].filter(Boolean));
    const view = h('div', {},
      h('h1', {}, addTo ? 'Add to ' + addTo.title : 'What are you studying?'),
      drop, input, camera, progress, err, list,
      h('div', { class: 'row two' }, photoBtn, pasteBtn), ta,
      h('p', { class: 'muted small' }, 'Read on this device. Nothing is uploaded.'),
      start, after);
    sync();
    for (const type of ['dragover', 'dragenter']) view.addEventListener(type, (e) => { e.preventDefault(); drop.classList.add('over'); });
    view.addEventListener('dragleave', () => drop.classList.remove('over'));
    view.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); add([...e.dataTransfer.files]); });
    return { view, dirty: () => !!job || found.length > 0 || ta.value.trim().length > 0 };
  }

  function botView() {
    const err = h('p', { class: 'error', role: 'alert' });
    const quiz = newOptions();
    const only = h('input', { type: 'text', id: 'bot-only', placeholder: 'Example: only trees and heaps' });
    const nta = h('textarea', { rows: 5, placeholder: 'Paste your notes. Or leave this empty and attach your file in the chatbot.', 'aria-label': 'Notes for the prompt' });
    const pta = h('textarea', { rows: 5, placeholder: 'Paste the whole reply here', 'aria-label': 'Chatbot reply' });
    return h('div', {},
      h('p', { class: 'muted' }, 'ChatGPT, Gemini, Claude or any other AI chat can write the lessons for you, on its free plan.'),
      h('section', { class: 'card' }, h('h2', {}, '1. Copy the prompt'), nta,
        h('details', { class: 'fold bot-options' }, h('summary', {}, icon('settings'), h('span', {}, h('b', {}, 'Options'), h('span', { class: 'muted small' }, 'Language, topics, question types'))),
          h('label', { class: 'pq-label', for: 'bot-only' }, 'Topics to cover'), only, optionsPanel(quiz, { bot: true }).el),
        h('button', { class: 'btn primary', type: 'button', onclick: async () => toast((await copyText(buildPrompt(nta.value, { settings: quiz, only: only.value, style: quiz.style, lang: quiz.lang }))) ? 'Prompt copied' : 'Could not copy. Select and copy it by hand.') }, 'Copy prompt')),
      h('section', { class: 'card' }, h('h2', {}, '2. Paste it in the chatbot'), h('p', { class: 'muted' }, 'Attach your PDF there too if you have one. Then copy its whole reply.')),
      h('section', { class: 'card' }, h('h2', {}, '3. Paste the reply'), pta, err,
        h('button', { class: 'btn primary', type: 'button', onclick: () => {
          err.textContent = '';
          if (!pta.value.trim()) { err.textContent = 'Paste the chatbot’s reply first.'; return; }
          try { save(applyOptions(normalizePack({ ...JSON.parse(extractJson(pta.value)), id: '' }), quiz)); }
          catch (e) { err.textContent = e instanceof SyntaxError ? 'That reply is cut off or not in the right format. Tell the chatbot "send only the JSON in one code block", then paste again.' : e.message; }
        } }, 'Make my reviewer')));
  }
}

// A picture dropped with the study files that is really the professor's post:
// short, and it says what is covered.
function isPost(text) {
  const words = text.split(/\s+/).length;
  if (words > 160) return false;
  if (/class comment|classwork/i.test(text)) return true;
  return words < 90 && /\b(?:exam|quiz|test|coverage)\b/i.test(text) && /\b(?:cover|coverage|from\b.+\bto\b|hanggang|topics?|chapters?)\b/is.test(text);
}
