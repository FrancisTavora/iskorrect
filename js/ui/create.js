// Create screen: paste notes (tier 1, no AI) or use a free chatbot (tier 2).
import { notesToPack } from '../generator.js'; // Phase 1 may add options; keep this the only call site
import { normalizePack, extractJson, uid } from '../schema.js';
import { buildPrompt } from '../prompt.js';
import { store } from '../store.js';
import { h, toast, copyText } from './util.js';

// Thin integration point with the engine (Phase 1).
export function makePackFromNotes(text, title) {
  const pack = normalizePack(notesToPack(text, { id: uid() }));
  if (title) pack.title = title;
  pack.id = uid(); // always new: pasting the same notes twice must not overwrite a saved reviewer
  return pack;
}

export function render(el, ctx) {
  let tab = 'paste';
  const root = h('div', { class: 'screen' });
  el.replaceChildren(root);

  const draw = () => {
    root.replaceChildren(
      h('h1', {}, 'New reviewer'),
      h('div', { class: 'seg', role: 'tablist' },
        segBtn('paste', 'Paste notes'),
        segBtn('bot', 'Use a free chatbot')),
      tab === 'paste' ? pasteView() : botView(),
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
