// Create screen: paste notes (tier 1, no AI) or use a free chatbot (tier 2).
import { notesToPack } from '../generator.js'; // Phase 1 may add options; keep this the only call site
import { normalizePack, extractJson, uid } from '../schema.js';
import { buildPrompt } from '../prompt.js';
import { store } from '../store.js';
import { h, toast, copyText } from './util.js';
import { parseExam } from '../examparse.js';
import { examFromParsed, packFromExams, addExams } from '../exampack.js';

// Thin integration point with the engine (Phase 1).
export function makePackFromNotes(text, title) {
  const pack = normalizePack(notesToPack(text, { id: uid() }));
  if (title) pack.title = title;
  pack.id = uid(); // always new: pasting the same notes twice must not overwrite a saved reviewer
  return pack;
}

export function render(el, opts = {}) {
  const addTo = opts.addTo ? store.get(opts.addTo) : null;
  let tab = addTo ? 'exam' : 'paste';
  const root = h('div', { class: 'screen' });
  el.replaceChildren(root);

  const draw = () => {
    root.replaceChildren(
      h('h1', {}, addTo ? 'Add an exam to "' + addTo.title + '"' : 'New reviewer'),
      !addTo && h('div', { class: 'seg', role: 'tablist' },
        segBtn('paste', 'Paste notes'),
        segBtn('exam', 'Import an exam'),
        segBtn('bot', 'Use a free chatbot')),
      tab === 'paste' ? pasteView() : tab === 'exam' ? examView() : botView(),
    );
  };
  const segBtn = (id, text) =>
    h('button', { role: 'tab', 'aria-selected': String(tab === id), class: tab === id ? 'on' : '', onclick: () => { tab = id; draw(); } }, text);

  let notes = '', title = '', pasted = '';
  const save = (pack) => {
    try {
      store.save(pack);
    } catch {
      toast('Could not save: device storage is full.');
      return;
    }
    toast('Saved to your library');
    location.hash = '#/r/' + pack.id;
  };

  function pasteView() {
    const err = h('p', { class: 'error', role: 'alert' });
    const ta = h('textarea', { rows: 12, placeholder: 'Paste your notes here.\n\n# Topic\nTerm: meaning\n1. Step one\n2. Step two', 'aria-label': 'Notes', oninput: (e) => (notes = e.target.value) });
    ta.value = notes;
    const t = h('input', { type: 'text', placeholder: 'Name (optional)', 'aria-label': 'Reviewer name', oninput: (e) => (title = e.target.value) });
    t.value = title;
    return h('div', { class: 'card' },
      h('p', { class: 'muted' }, 'Works offline, no AI. Headings become topics, "Term: meaning" lines become key terms.'),
      t, ta, err,
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', onclick: () => {
          err.textContent = '';
          if (notes.trim().length < 20) { err.textContent = 'Paste a bit more notes first.'; return; }
          try { save(makePackFromNotes(notes, title.trim())); }
          catch (e) { err.textContent = e.message || 'Could not read those notes.'; }
        } }, 'Make reviewer')));
  }

  // Exams: PDFs (read with pdf.js, figures cropped) or pasted exam text.
  const found = []; // [{ exam, warnings, from }]
  function examView() {
    const err = h('p', { class: 'error', role: 'alert' });
    const status = h('p', { class: 'muted small', role: 'status' });
    const list = h('ul', { class: 'list ex-found' });
    const drawList = () => list.replaceChildren(...found.map((f, k) => h('li', { class: 'card item' },
      h('div', { class: 'title' }, f.exam.name),
      h('div', { class: 'muted small' }, [f.exam.items.length + ' problems', f.exam.points ? f.exam.points + ' points' : '', countFigs(f.exam) ? countFigs(f.exam) + ' figures' : '', countAns(f.exam) ? countAns(f.exam) + ' answers found' : 'no answers yet', f.from].filter(Boolean).join(' · ')),
      ...f.warnings.map((w) => h('p', { class: 'error' }, w)),
      h('button', { class: 'btn small danger', type: 'button', onclick: () => { found.splice(k, 1); drawList(); } }, 'Remove'))));
    const file = h('input', { type: 'file', accept: '.pdf,application/pdf,.txt,text/plain', multiple: true, hidden: true, onchange: async (e) => {
      err.textContent = '';
      for (const f of [...e.target.files]) {
        try {
          if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
            const { readExamPdf } = await import('./pdfimport.js');
            const r = await readExamPdf(f, (msg) => (status.textContent = msg + '…'));
            found.push({ exam: r.exam, warnings: r.warnings, from: f.name });
          } else {
            const ex = examFromParsed(parseExam(await f.text(), {}));
            found.push({ exam: ex, warnings: ex.items.length ? [] : ['No numbered problems found.'], from: f.name });
          }
        } catch (x) { err.textContent = x.message || 'Could not read ' + f.name; }
      }
      status.textContent = '';
      e.target.value = '';
      drawList();
    } });
    const ta = h('textarea', { rows: 8, 'aria-label': 'Exam text', placeholder: 'Or paste the exam text here.\n\nPart 1 : Topic\n1. [ 5 pts ] Question…\nA. …   B. …\n(a) [ 3 pts ] Sub-question…\n\nAnswer key: 1. B 2. True' });
    const t = h('input', { type: 'text', placeholder: 'Name (optional)', 'aria-label': 'Reviewer name', oninput: (e) => (title = e.target.value) });
    t.value = title;
    return h('div', { class: 'card' },
      h('p', { class: 'muted' }, 'Works offline, no AI. Reads numbered problems, points, parts, choices, figures and answer keys from PDF exams (with real text, not scans) or pasted text.'),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: () => file.click() }, 'Choose exam PDFs'), h('span', { class: 'muted small' }, 'You can pick several (e.g. Exam 1, 2 and 3).')),
      file, status, list,
      h('hr'),
      ta,
      h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => {
        err.textContent = '';
        if (ta.value.trim().length < 20) { err.textContent = 'Paste the exam text first.'; return; }
        const ex = examFromParsed(parseExam(ta.value));
        if (!ex.items.length) { err.textContent = 'No numbered problems found. Number them like "1." or "1)".'; return; }
        found.push({ exam: ex, warnings: [], from: 'pasted' });
        ta.value = '';
        drawList();
      } }, 'Read pasted exam')),
      h('hr'),
      !addTo && t, err,
      h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: () => {
        err.textContent = '';
        const exams = found.map((f) => f.exam).filter((e) => e.items.length);
        if (!exams.length) { err.textContent = 'Add an exam PDF or paste an exam first.'; return; }
        try {
          if (addTo) { const next = addExams(addTo, exams); store.save(next); toast('Exam added'); location.hash = '#/r/' + next.id + '/exams'; return; }
          const pack = packFromExams(exams, { title: title.trim() });
          store.save(pack);
          toast('Saved to your library');
          location.hash = '#/r/' + pack.id + '/exams';
        } catch (x) { err.textContent = /quota|storage/i.test(x.name + x.message) ? 'Could not save: device storage is full. Delete an old reviewer and try again.' : x.message; }
      } }, addTo ? 'Add to reviewer' : 'Make reviewer')));
  }
  const countFigs = (e) => e.items.reduce((a, it) => a + it.figures.filter((f) => f.src).length, 0);
  const countAns = (e) => e.items.filter((it) => it.answer).length;

  function botView() {
    const err = h('p', { class: 'error', role: 'alert' });
    const nta = h('textarea', { rows: 6, placeholder: 'Paste your notes (they go into the prompt)', 'aria-label': 'Notes for the prompt', oninput: (e) => (notes = e.target.value) });
    nta.value = notes;
    const pta = h('textarea', { rows: 6, placeholder: 'Paste the chatbot reply here', 'aria-label': 'Chatbot reply', oninput: (e) => (pasted = e.target.value) });
    pasted && (pta.value = pasted);
    return h('div', { class: 'card' },
      h('p', { class: 'muted' }, 'Step 1: copy the prompt. Step 2: paste it into any free AI chat. Step 3: paste its reply below.'),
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
