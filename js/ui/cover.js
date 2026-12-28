// "What's covered": paste or screenshot the professor's announcement (for
// example a Google Classroom post) and only those topics are quizzed. What was
// understood is always shown and can be corrected by hand.
import { store } from '../store.js';
import { parseFormat } from '../generator.js';
import { QUESTION_TYPES } from '../schema.js';
import { matchCoverage } from '../coverage.js';
import { h, toast } from './util.js';
import { setTop } from './chrome.js';

const fileOf = (t) => (t.pages || '').replace(/,\s*(?:slides?|pages?)\s[\d–-]+$/, '');
const whereOf = (t) => (t.pages || '').match(/((?:slides?|pages?)\s[\d–-]+)$/)?.[1] || '';

// state: { text, off: Set of topic keys left out }. The panel edits it in place.
// Keys survive a file being added or removed, ids do not.
export const topicKey = (t) => t.title + '|' + (t.pages || '');

export function coverPanel(state, { onChange = () => {} } = {}) {
  let topics = [];
  const box = h('div', { class: 'cover' });
  const said = h('div', { class: 'cover-said', role: 'status' });
  const picks = h('div', {});
  const busy = h('p', { class: 'muted small', role: 'status' });
  const ta = h('textarea', { rows: 3, 'aria-label': 'What your prof said is covered', placeholder: 'Example: Exam covers topics from Stacks to AVL Trees, except heaps.' });
  ta.value = state.text || '';
  let wait = 0;
  ta.addEventListener('input', () => { state.text = ta.value; clearTimeout(wait); wait = setTimeout(apply, 350); });
  const pic = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async (e) => { const files = [...e.target.files]; e.target.value = ''; await addPictures(files); } });

  async function addPictures(files) {
    busy.textContent = 'Reading your screenshot…';
    try {
      const { readImage } = await import('./ocr.js');
      for (const f of files) useText((await readImage(f)).lines.map((l) => l.text).join('\n'));
    } catch (x) { toast(x.message); }
    busy.textContent = '';
  }
  function useText(text) {
    if (!text.trim()) { toast('No words found in that picture. Try a sharper screenshot, or type it.'); return; }
    ta.value = (ta.value.trim() ? ta.value.trim() + '\n' : '') + text.trim();
    ta.rows = Math.min(10, ta.value.split('\n').length + 1);
    state.text = ta.value;
    apply();
  }

  function apply() {
    said.replaceChildren();
    if (ta.value.trim() && topics.length) {
      const r = matchCoverage(ta.value, topics);
      if (r.ids.length) {
        const on = new Set(r.ids);
        state.off = new Set(topics.filter((t) => !on.has(t.id)).map(topicKey));
        said.append(h('p', {}, h('b', {}, 'I read it as: '), r.found.map((f) => (f.kind === 'out' ? 'not ' : '') + (f.kind === 'range' && f.from !== f.to ? 'from ' + f.from + ' to ' + f.to : f.from === f.to ? f.from : f.from + ' … ' + f.to)).filter((x, i, a) => a.indexOf(x) === i).join('; ') + '.'));
      } else {
        state.off = new Set();
        said.append(h('p', {}, 'I could not find a topic in that, so everything is still included. Tick the topics yourself below.'));
      }
      const fmt = parseFormat(ta.value);
      if (fmt.length) said.append(h('p', {}, h('b', {}, 'Your mock exam will have: '), fmt.map((f) => f.count + ' ' + QUESTION_TYPES[f.type].toLowerCase()).join(', ') + '.'));
      if (r.missing.length) said.append(h('p', { class: 'error' }, 'Not in your files: ' + r.missing.join(', ') + '.'));
    } else if (!ta.value.trim()) state.off = new Set();
    drawPicks(!!ta.value.trim());
    onChange();
  }

  function drawPicks(open) {
    if (topics.length < 2) { picks.replaceChildren(); return; }
    const inCount = () => topics.filter((t) => !state.off.has(topicKey(t))).length;
    const sum = h('summary', {});
    const label = () => (sum.textContent = inCount() === topics.length ? 'All ' + topics.length + ' topics included' : inCount() + ' of ' + topics.length + ' topics included');
    label();
    const boxes = [];
    const set = (t, on) => { if (on) state.off.delete(topicKey(t)); else state.off.add(topicKey(t)); };
    const all = (on) => { topics.forEach((t) => set(t, on)); boxes.forEach((b) => (b.checked = on)); label(); onChange(); };
    const list = h('div', { class: 'cover-list' });
    let file = null;
    const many = new Set(topics.map(fileOf)).size > 1;
    for (const t of topics) {
      if (many && fileOf(t) !== file) { file = fileOf(t); if (file) list.append(h('div', { class: 'cover-file' }, file.replace(/\.(pdf|txt|md)$/i, ''))); }
      const cb = h('input', { type: 'checkbox', checked: !state.off.has(topicKey(t)), onchange: () => { set(t, cb.checked); label(); onChange(); } });
      boxes.push(cb);
      list.append(h('label', { class: 'cover-row' }, cb, h('span', {}, t.title, whereOf(t) && h('span', { class: 'muted small' }, ' ' + whereOf(t)))));
    }
    const was = picks.querySelector('details')?.open;
    picks.replaceChildren(h('details', { open: open || was }, sum,
      h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', onclick: () => all(true) }, 'All'), h('button', { class: 'btn small', type: 'button', onclick: () => all(false) }, 'None')),
      list));
    // bring the first ticked topic into view
    const first = boxes.findIndex((b) => b.checked);
    if (open && first > 0) list.scrollTop = boxes[first].parentElement.offsetTop - list.offsetTop - 30;
  }

  box.append(
    h('p', { class: 'muted small' }, 'Add a screenshot of the post (like in Google Classroom) or type it. Topics outside it are left out of quizzes. You can change it anytime.'),
    ta, h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => pic.click() }, 'Add a screenshot')), pic, busy, said, picks);
  return {
    el: box,
    useText,
    // Call when the topics change. Hand-made picks are kept unless there is a post to follow.
    // `keep` shows the saved choice as it is, without reading the post again.
    setTopics(list, keep = false) { topics = list; if (ta.value.trim() && !keep) apply(); else drawPicks(keep); },
  };
}

// Puts the choice into a pack: topics left out are hidden from quizzes, not deleted.
export function applyCover(pack, state) {
  const hidden = pack.topics.filter((t) => state.off.has(topicKey(t))).map((t) => t.id);
  const every = hidden.length >= pack.topics.length; // nothing ticked: same as no choice
  const format = parseFormat(state.text || '');
  const exam = format.length ? { ...pack.exam, format } : pack.exam;
  return { ...pack, exam, coverage: (state.text || '').trim(), settings: { ...pack.settings, hidden: every ? [] : hidden } };
}

// Screen for a saved reviewer: #/cover/<id>
export function render(el, id) {
  const pack = store.get(id);
  if (!pack) { location.replace('#/'); return; }
  const hidden = new Set(pack.settings.hidden);
  const state = { text: pack.coverage || '', off: new Set(pack.topics.filter((t) => hidden.has(t.id)).map(topicKey)) };
  const panel = coverPanel(state);
  panel.setTopics(pack.topics, true);
  setTop({ title: pack.title, back: '#/r/' + encodeURIComponent(id) });
  el.replaceChildren(h('div', { class: 'screen' },
    h('h1', {}, 'What does the exam cover?'),
    h('div', { class: 'card' }, panel.el,
      h('div', { class: 'row', style: 'margin-top:14px' },
        h('button', { class: 'btn primary', type: 'button', onclick: async () => {
          if (pack.topics.every((t) => state.off.has(topicKey(t)))) { toast('Tick at least one topic.'); return; }
          store.save(applyCover(pack, state));
          try { await store.flush(); } catch { return; }
          toast('Saved');
          location.hash = '#/r/' + id;
        } }, 'Save'),
        h('a', { class: 'btn', href: '#/r/' + id }, 'Cancel')))));
}
