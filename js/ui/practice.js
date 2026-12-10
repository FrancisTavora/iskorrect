// Practice tab: question bank, mock exam and focus-only mock.
// Flow: setup -> quiz (one question at a time) -> results (js/ui/results.js).
import { buildQuestions, buildMock, buildFocusMock, mockFormat, normalizeSettings, checkAnswer, answerText, orderCorrectCount, score, QUESTION_TYPES } from '../engine.js';
import { addAttempt, makeAttempt, fmtTime, MODE_LABEL } from '../attempts.js';
import { renderResults } from './results.js';
import { h } from './util.js';

export const id = 'practice';
export const label = 'Practice';
export const icon = '📝';
export const hasContent = (p) => p.questions.length > 0 || p.topics.some((t) => t.terms.length || t.facts.length);

const TYPE_ORDER = ['tf', 'mc', 'id', 'order'];
const typeLabel = (t) => QUESTION_TYPES[t]?.label || t;

export function render(el, pack, ctx) {
  const s = pack.settings || {};
  const focusIds = (s.focus && s.focus.length ? s.focus : pack.focus) || [];
  const draft = {
    mode: 'practice',
    types: { tf: 1, mc: 1, id: 1, order: 1, ...(s.types || {}) },
    count: s.count || 30,
    difficulty: s.difficulty || 'normal',
    feedback: s.feedback === 'end' ? 'end' : 'instant',
    minutes: 0,
  };
  setup(el, pack, ctx, draft, focusIds);
}

/* ---------- setup ---------- */

function seg(options, value, onPick, label) {
  return h('div', { class: 'seg', role: 'group', 'aria-label': label },
    options.map(([v, text]) => h('button', { type: 'button', class: v === value ? 'on' : '', 'aria-pressed': v === value ? 'true' : 'false', onclick: () => onPick(v) }, text)));
}

function setup(el, pack, ctx, draft, focusIds, error = '') {
  const redo = (e = '') => setup(el, pack, ctx, draft, focusIds, e);
  const topicIds = pack.topics.map((t) => t.id);
  const settings = () => normalizeSettings({ ...pack.settings, types: draft.types, count: draft.count, difficulty: draft.difficulty, feedback: draft.feedback }, topicIds);
  const hasFocus = focusIds.some((f) => topicIds.includes(f));
  const hist = ctx.store.getProgress(pack.id).attempts || [];

  const parts = [];
  parts.push(seg([['practice', 'Practice'], ['mock', 'Mock exam'], ['focus', 'Focus mock']], draft.mode, (m) => { draft.mode = m; redo(); }, 'Quiz type'));

  const card = h('div', { class: 'card' });
  if (draft.mode === 'practice') {
    card.append(
      h('h2', {}, 'Question bank'),
      h('p', { class: 'muted small' }, 'Pick what to practice. The questions are the same until you tap "New questions".'),
      h('div', { class: 'pq-label' }, 'Question types'),
      h('div', { class: 'row' }, TYPE_ORDER.map((t) => h('button', { type: 'button', class: 'pq-chip' + (draft.types[t] > 0 ? ' on' : ''), 'aria-pressed': draft.types[t] > 0 ? 'true' : 'false', onclick: () => { draft.types[t] = draft.types[t] > 0 ? 0 : 1; redo(); } }, typeLabel(t)))),
      h('div', { class: 'pq-label' }, 'How many'),
      h('div', { class: 'row' },
        [10, 20, 30, 50].map((n) => h('button', { type: 'button', class: 'pq-chip' + (draft.count === n ? ' on' : ''), 'aria-pressed': draft.count === n ? 'true' : 'false', onclick: () => { draft.count = n; redo(); } }, String(n))),
        h('input', { type: 'number', class: 'pq-num', min: 1, max: 100, value: draft.count, 'aria-label': 'Number of questions', onchange: (e) => { draft.count = Math.min(100, Math.max(1, parseInt(e.target.value, 10) || 10)); redo(); } })),
      h('div', { class: 'pq-label' }, 'Difficulty'),
      seg([['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], draft.difficulty, (d) => { draft.difficulty = d; redo(); }, 'Difficulty'),
      h('div', { class: 'pq-label' }, 'Show answers'),
      seg([['instant', 'Right away'], ['end', 'At the end']], draft.feedback, (f) => { draft.feedback = f; redo(); }, 'When to show answers'));
  } else {
    let fmt = [];
    try { fmt = mockFormat(pack, settings()); } catch {}
    const total = fmt.reduce((a, f) => a + f.count, 0);
    card.append(
      h('h2', {}, draft.mode === 'mock' ? 'Mock exam' : 'Focus mock'),
      h('p', { class: 'muted small' }, draft.mode === 'mock'
        ? 'Follows the real exam format. Answers show at the end, like the real thing.'
        : 'Same format, but only questions from your focus topics: ' + (hasFocus ? pack.topics.filter((t) => focusIds.includes(t.id)).map((t) => t.title).join(', ') : 'none picked yet') + '.'),
      h('ul', { class: 'pq-format' }, fmt.map((f) => h('li', {}, h('b', {}, String(f.count)), ' ' + typeLabel(f.type)))),
      h('p', { class: 'muted small' }, total + ' questions in total.'));
    if (draft.mode === 'focus' && !hasFocus) card.append(h('p', { class: 'error' }, 'Pick focus topics first. Add a "Focus:" line to your notes, then make the reviewer again.'));
  }
  card.append(
    h('div', { class: 'pq-label' }, 'Timer'),
    h('select', { class: 'pq-num wide', 'aria-label': 'Timer', onchange: (e) => { draft.minutes = parseInt(e.target.value, 10) || 0; } },
      [[0, 'No timer'], [10, '10 minutes'], [20, '20 minutes'], [30, '30 minutes'], [45, '45 minutes'], [60, '1 hour'], [90, '1.5 hours'], [120, '2 hours']].map(([v, t]) => h('option', { value: v, selected: v === draft.minutes }, t))));
  parts.push(card);

  parts.push(h('p', { class: 'error', role: 'alert' }, error));
  const noTypes = draft.mode === 'practice' && !TYPE_ORDER.some((t) => draft.types[t] > 0);
  parts.push(h('div', { class: 'row' },
    h('button', { type: 'button', class: 'btn primary', disabled: noTypes || (draft.mode === 'focus' && !hasFocus), onclick: () => start(el, pack, ctx, draft, focusIds, settings, redo) }, draft.mode === 'practice' ? 'Start practice' : 'Start ' + MODE_LABEL[draft.mode].toLowerCase()),
    h('button', { type: 'button', class: 'btn', onclick: () => { const seed = (pack.settings?.seed || 1) + 1; ctx.store.save({ ...pack, settings: { ...pack.settings, seed } }); ctx.reload(); } }, '🔀 New questions')));

  if (hist.length) {
    parts.push(h('h2', { class: 'pq-hist-h' }, 'Your attempts'));
    parts.push(h('ul', { class: 'list pq-hist' }, hist.slice(0, 8).map((a) => h('li', { class: 'card' },
      h('div', { class: 'pq-hist-row' },
        h('div', {}, h('b', {}, MODE_LABEL[a.mode] || 'Practice'), h('div', { class: 'muted small' }, new Date(a.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' · ' + a.correct + '/' + a.total + (a.seconds ? ' · ' + fmtTime(a.seconds) : ''))),
        h('div', { class: 'pq-pct ' + band(a.percent) }, a.percent + '%')),
      bar(a.percent)))));
    parts.push(h('button', { type: 'button', class: 'btn small danger', onclick: () => { const p = ctx.store.getProgress(pack.id); delete p.attempts; ctx.store.setProgress(pack.id, p); redo(); } }, 'Clear history'));
  }
  el.replaceChildren(h('div', { class: 'pq' }, parts));
}

export const band = (p) => (p >= 75 ? 'good' : p >= 50 ? 'mid' : 'low');
export function bar(p) {
  return h('div', { class: 'pq-bar', role: 'img', 'aria-label': p + ' percent' }, h('span', { class: band(p), style: 'width:' + Math.max(2, p) + '%' }));
}

function start(el, pack, ctx, draft, focusIds, settings, redo) {
  let questions, sections = null, short = [];
  try {
    const s = settings();
    if (draft.mode === 'practice') questions = buildQuestions(pack, s);
    else {
      const m = draft.mode === 'focus' ? buildFocusMock(pack, { ...s, focus: s.focus?.length ? s.focus : focusIds }) : buildMock(pack, s);
      questions = m.questions; sections = m.sections; short = m.short || [];
    }
  } catch (e) { return redo(e.message || 'Could not make questions.'); }
  if (!questions.length) return redo('Your notes did not give enough to make questions with these choices. Try other types.');
  runQuiz(el, pack, ctx, {
    questions, sections, short, mode: draft.mode, minutes: draft.minutes,
    feedback: draft.mode === 'practice' ? draft.feedback : 'end',
    back: () => redo(),
  });
}

/* ---------- quiz ---------- */

function secOf(sections, i) {
  if (!sections) return '';
  let n = 0;
  for (const s of sections) { n += s.questions.length; if (i < n) return s.label; }
  return '';
}

export function runQuiz(el, pack, ctx, run) {
  const { questions, mode, feedback } = run;
  const instant = feedback === 'instant';
  const answers = {};
  const locked = new Set();
  let i = 0;
  let finishing = false;
  const t0 = Date.now();
  const deadline = run.minutes ? t0 + run.minutes * 60000 : 0;
  let timerEl = null;
  let tick = null;

  const elapsed = () => Math.round((Date.now() - t0) / 1000);
  const stop = () => { clearInterval(tick); tick = null; };
  const finish = () => {
    if (finishing) return;
    finishing = true; stop();
    const result = score(questions, answers, pack);
    const secs = elapsed();
    const prog = ctx.store.getProgress(pack.id);
    try { ctx.store.setProgress(pack.id, addAttempt(prog, makeAttempt(result, { mode, feedback, seconds: secs }))); } catch { /* storage full: still show results */ }
    renderResults(el, { pack, questions, answers, result, mode, seconds: secs, short: run.short,
      onRetake: () => runQuiz(el, pack, ctx, run),
      onNew: () => { const seed = (pack.settings?.seed || 1) + 1; ctx.store.save({ ...pack, settings: { ...pack.settings, seed } }); ctx.reload(); },
      onBack: run.back });
  };

  if (deadline) {
    tick = setInterval(() => {
      if (!el.isConnected) return stop();
      const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      if (timerEl) { timerEl.textContent = '⏱ ' + fmtTime(left); timerEl.classList.toggle('low', left <= 60); }
      if (left <= 0) finish();
    }, 1000);
  }

  const done = (q) => answers[q.id] !== undefined && String(answers[q.id]).trim() !== '' && !(Array.isArray(answers[q.id]) && answers[q.id].length < q.answer.length);

  function draw(confirmEnd = false) {
    const q = questions[i];
    const isLocked = locked.has(q.id);
    const showFb = instant && isLocked;
    const sec = secOf(run.sections, i);
    timerEl = deadline ? h('span', { class: 'pq-timer', 'aria-label': 'Time left' }) : null;
    if (timerEl) timerEl.textContent = '⏱ ' + fmtTime(Math.max(0, Math.round((deadline - Date.now()) / 1000)));

    const lock = () => { if (instant) { locked.add(q.id); draw(); } else draw(); };
    const body = h('div', { class: 'card pq-q' },
      sec && h('div', { class: 'pq-sec' }, sec),
      h('div', { class: 'pq-prompt', role: 'heading', 'aria-level': '2' }, q.prompt),
      q.source === 'classmate' && h('div', { class: 'muted small' }, 'Recalled by classmates'),
      answerUi(q, answers, isLocked, showFb, lock, draw));

    if (showFb) body.append(feedback_(q, answers[q.id]));

    const last = i === questions.length - 1;
    const nav = h('div', { class: 'row pq-nav' });
    if (!instant && i > 0) nav.append(h('button', { type: 'button', class: 'btn', onclick: () => { i--; draw(); } }, '← Back'));
    const needsCheck = instant && !isLocked && (q.type === 'id' || q.type === 'order');
    if (needsCheck) nav.append(h('button', { type: 'button', class: 'btn primary', disabled: !done(q), onclick: () => { locked.add(q.id); draw(); } }, 'Check'));
    else if (!last) nav.append(h('button', { type: 'button', class: 'btn' + (instant ? ' primary' : ''), disabled: instant && !isLocked, onclick: () => { i++; draw(); } }, 'Next →'));
    if (last && (!instant || isLocked)) nav.append(h('button', { type: 'button', class: 'btn primary', onclick: () => tryFinish() }, 'Finish'));
    if (!instant && !last) nav.append(h('button', { type: 'button', class: 'btn small', onclick: () => tryFinish() }, 'Finish now'));

    const answered = questions.filter(done).length;
    const confirm = confirmEnd && h('div', { class: 'card pq-confirm', role: 'alert' },
      h('p', {}, questions.length - answered + ' question' + (questions.length - answered === 1 ? ' is' : 's are') + ' not answered yet. Finish anyway?'),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn primary', onclick: finish }, 'Yes, finish'), h('button', { type: 'button', class: 'btn', onclick: () => draw() }, 'Keep going')));

    el.replaceChildren(h('div', { class: 'pq' },
      h('div', { class: 'pq-top' },
        h('div', {}, h('b', {}, 'Question ' + (i + 1)), ' of ' + questions.length),
        timerEl,
        h('button', { type: 'button', class: 'btn small danger', onclick: () => { stop(); run.back(); } }, 'Quit')),
      h('div', { class: 'pq-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': questions.length, 'aria-valuenow': i + 1 }, h('span', { class: 'mid', style: 'width:' + ((i + 1) / questions.length * 100) + '%' })),
      run.short?.length > 0 && i === 0 && h('p', { class: 'muted small' }, 'Your notes could not fill every section: ' + run.short.map((s) => s.type + ' ' + s.got + '/' + s.wanted).join(', ') + '.'),
      body, nav, confirm));
    const f = el.querySelector('.pq-q input[type=text]');
    if (f && !isLocked) f.focus({ preventScroll: true });
  }
  function tryFinish() {
    const open = questions.filter((q) => !done(q)).length;
    if (open) draw(true); else finish();
  }
  draw();
}

function feedback_(q, response) {
  const ok = checkAnswer(q, response);
  let extra = '';
  if (!ok && q.type === 'order') extra = ' ' + orderCorrectCount(q, response) + ' of ' + q.answer.length + ' in the right place.';
  return h('div', { class: 'pq-fb ' + (ok ? 'good' : 'low'), role: 'status' },
    h('b', {}, (ok ? '✓ Correct' : '✗ Not quite') + '.' + extra),
    !ok && h('div', {}, 'Answer: ', h('b', {}, answerText(q))),
    q.why && h('div', { class: 'muted' }, q.why));
}

function answerUi(q, answers, isLocked, showFb, lock, redraw) {
  const cur = answers[q.id];
  const mark = (right, picked) => (showFb ? (right ? ' right' : picked ? ' wrong' : '') : picked ? ' picked' : '');
  if (q.type === 'tf') {
    return h('div', { class: 'pq-opts' }, [[true, 'True'], [false, 'False']].map(([v, t]) =>
      h('button', { type: 'button', class: 'pq-opt' + mark(q.answer === v, cur === v), disabled: isLocked, 'aria-pressed': cur === v ? 'true' : 'false', onclick: () => { answers[q.id] = v; lock(); } }, t)));
  }
  if (q.type === 'mc') {
    return h('div', { class: 'pq-opts' }, q.options.map((o, k) =>
      h('button', { type: 'button', class: 'pq-opt' + mark(q.answer === k, cur === k), disabled: isLocked, 'aria-pressed': cur === k ? 'true' : 'false', onclick: () => { answers[q.id] = k; lock(); } },
        h('span', { class: 'pq-letter', 'aria-hidden': 'true' }, 'ABCDEF'[k]), o)));
  }
  if (q.type === 'order') {
    const chosen = Array.isArray(cur) ? cur : [];
    const rest = q.options.map((o, k) => k).filter((k) => !chosen.includes(k));
    const set = (a) => { answers[q.id] = a; redraw(); };
    return h('div', {},
      h('p', { class: 'muted small' }, isLocked ? 'Your order:' : 'Tap the steps in the right order, first to last.'),
      h('ol', { class: 'pq-order' + (showFb ? (checkAnswer(q, chosen) ? ' right' : ' wrong') : '') }, chosen.map((k) => h('li', {}, q.options[k]))),
      !isLocked && h('div', { class: 'pq-opts' }, rest.map((k) => h('button', { type: 'button', class: 'pq-opt', onclick: () => set([...chosen, k]) }, q.options[k]))),
      !isLocked && chosen.length > 0 && h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn small', onclick: () => set(chosen.slice(0, -1)) }, '↩ Undo'),
        h('button', { type: 'button', class: 'btn small', onclick: () => set([]) }, 'Start over')));
  }
  // id: typed answer
  const input = h('input', { type: 'text', value: cur || '', disabled: isLocked, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Your answer', placeholder: 'Type your answer',
    oninput: (e) => { answers[q.id] = e.target.value; const b = document.querySelector('.pq-nav .btn.primary:not(.pq-keep)'); if (b && b.textContent === 'Check') b.disabled = !e.target.value.trim(); },
    onkeydown: (e) => { if (e.key === 'Enter' && answers[q.id]?.trim()) { e.preventDefault(); if (document.querySelector('.pq-nav .btn.primary')?.textContent === 'Check') document.querySelector('.pq-nav .btn.primary').click(); } } });
  return h('div', {}, input, q.hint && h('div', { class: 'muted small' }, 'Hint: ' + q.hint));
}
