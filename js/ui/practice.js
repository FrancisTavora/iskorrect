// Practice tab: pick a quiz, run it one question at a time, see the results.
//   render()       the choices: quick quiz, mistakes, mock exam, custom, history
//   renderSetup()  options for a custom quiz or a mock exam
//   renderQuiz()   the saved quiz (progress.session), at #/r/<id>/quiz
import { buildQuestions, buildMock, buildFocusMock, mockFormat, normalizeSettings, checkAnswer, answerText, orderCorrectCount, score, QUESTION_TYPES } from '../engine.js';
import { addAttempt, makeAttempt, fmtTime, MODE_LABEL } from '../attempts.js';
import { missedOf, recordResults, isAnswered, doneCount, QUICK } from '../mastery.js';
import { renderResults } from './results.js';
import { begin, startQuick, startMissed, getSession, putSession } from './quizstart.js';
import { setTop } from './chrome.js';
import { icon as line } from './icons.js';
import { toolDemo, textbookNote } from './demo.js';
import { h, toast } from './util.js';

export const id = 'practice';
export const label = 'Practice';
export const icon = '📝';
export const hasContent = (p) => p.questions.length > 0 || p.topics.some((t) => t.terms.length || t.facts.length);

const TYPE_ORDER = ['tf', 'mc', 'id', 'order'];
const typeLabel = (t) => QUESTION_TYPES[t] || t;

const baseOf = (pack) => '#/r/' + encodeURIComponent(pack.id);

export function render(el, pack, ctx) {
  const prog = ctx.store.getProgress(pack.id);
  const session = getSession(pack.id);
  const missed = missedOf(pack, prog).length;
  const hist = prog.attempts || [];
  let format = '';
  try { format = mockFormat(pack, pack.settings).map((f) => f.count + ' ' + typeLabel(f.type).toLowerCase()).join(', '); } catch { /* the setup screen explains */ }
  const kids = [];
  const choice = (icn, title, text, act) => h(act.href ? 'a' : 'button', { class: 'card linkrow', type: act.href ? null : 'button', href: act.href, onclick: act.run },
    line(icn), h('span', {}, h('b', {}, title), h('span', { class: 'muted small' }, text)), line('next', 18));
  if (session) kids.push(choice('repeat', 'Continue your quiz', (MODE_LABEL[session.mode] || 'Practice') + ', ' + doneCount(session) + ' of ' + session.questions.length + ' answered', { href: baseOf(pack) + '/quiz' }));
  kids.push(
    choice('spark', 'Quick quiz', 'Up to ' + QUICK + ' questions, mostly on what you’re weak at', { run: () => startQuick(pack) }),
    missed > 0 && choice('check', 'Fix your mistakes', missed === 1 ? '1 question you got wrong before' : missed + ' questions you got wrong before', { run: () => startMissed(pack) }),
    choice('exams', 'Mock exam', format || 'Like the real thing, answers at the end', { href: baseOf(pack) + '/mock' }),
    choice('settings', 'Custom quiz', 'Pick the question types, how many, and how hard', { href: baseOf(pack) + '/custom' }));

  if (hist.length) {
    kids.push(h('h2', { class: 'pq-hist-h' }, 'Your scores'));
    kids.push(h('ul', { class: 'list pq-hist' }, hist.slice(0, 8).map((a) => h('li', { class: 'card' },
      h('div', { class: 'pq-hist-row' },
        h('div', {}, h('b', {}, MODE_LABEL[a.mode] || 'Practice'), h('div', { class: 'muted small' }, new Date(a.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' · ' + a.correct + '/' + a.total + (a.seconds ? ' · ' + fmtTime(a.seconds) : ''))),
        h('div', { class: 'pq-pct ' + band(a.percent) }, a.percent + '%')),
      bar(a.percent)))));
    kids.push(h('button', { type: 'button', class: 'linkish small', onclick: () => {
      if (!confirm('Clear your scores, weak topics and mistakes for this reviewer?')) return;
      const p = ctx.store.getProgress(pack.id);
      for (const k of ['attempts', 'topics', 'missed', 'quizzes']) delete p[k];
      ctx.store.setProgress(pack.id, p); ctx.reload();
    } }, 'Start fresh'));
  }
  el.replaceChildren(h('div', { class: 'pq' }, kids.filter(Boolean)));
}

export function renderSetup(el, pack, ctx, which) {
  const s = pack.settings || {};
  const focusIds = (s.focus && s.focus.length ? s.focus : pack.focus) || [];
  setup(el, pack, ctx, {
    mode: which === 'mock' ? 'mock' : 'practice',
    types: { tf: 1, mc: 1, id: 1, order: 1, ...(s.types || {}) },
    count: s.count || 30,
    difficulty: s.difficulty || 'normal',
    feedback: s.feedback === 'end' ? 'end' : 'instant',
    minutes: 0,
  }, focusIds);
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

  const parts = [];
  if (draft.mode !== 'practice' && hasFocus) parts.push(seg([['mock', 'All topics'], ['focus', 'Focus topics only']], draft.mode, (m) => { draft.mode = m; redo(); }, 'Topics'));

  const card = h('div', { class: 'card' });
  if (draft.mode === 'practice') {
    card.append(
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
  }
  card.append(
    h('div', { class: 'pq-label' }, 'Timer'),
    h('select', { class: 'pq-num wide', 'aria-label': 'Timer', onchange: (e) => { draft.minutes = parseInt(e.target.value, 10) || 0; } },
      [[0, 'No timer'], [10, '10 minutes'], [20, '20 minutes'], [30, '30 minutes'], [45, '45 minutes'], [60, '1 hour'], [90, '1.5 hours'], [120, '2 hours']].map(([v, t]) => h('option', { value: v, selected: v === draft.minutes }, t))));
  parts.push(card);

  parts.push(h('p', { class: 'error', role: 'alert' }, error));
  const noTypes = draft.mode === 'practice' && !TYPE_ORDER.some((t) => draft.types[t] > 0);
  parts.push(h('div', { class: 'row' },
    h('button', { type: 'button', class: 'btn primary', disabled: noTypes || (draft.mode === 'focus' && !hasFocus), onclick: () => start(el, pack, ctx, draft, focusIds, settings, redo) }, draft.mode === 'practice' ? 'Start quiz' : 'Start ' + MODE_LABEL[draft.mode].toLowerCase()),
    h('button', { type: 'button', class: 'btn', onclick: () => { const seed = (pack.settings?.seed || 1) + 1; pack = ctx.store.save({ ...pack, settings: { ...pack.settings, seed } }); toast('Questions changed'); redo(); } }, 'New questions')));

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
  begin(pack, { mode: draft.mode, questions, sections, short, minutes: draft.minutes, feedback: draft.mode === 'practice' ? draft.feedback : 'end' });
}

/* ---------- quiz ---------- */

function secOf(sections, i) {
  if (!sections) return '';
  let n = 0;
  for (const s of sections) { n += s.n; if (i < n) return s.label; }
  return '';
}

export function renderQuiz(el, pack, ctx) {
  const run = getSession(pack.id);
  if (!run) { location.replace(baseOf(pack) + '/practice'); return; } // finished, then reloaded
  const { questions, mode, feedback, answers } = run;
  const instant = feedback === 'instant';
  const locked = new Set(run.locked);
  let i = Math.min(run.i, questions.length - 1);
  let finishing = false;
  let timerEl = null;
  let from = Date.now();

  const mine = () => !finishing && getSession(pack.id)?.at === run.at; // not replaced by another quiz
  const spent = () => run.spent + (Date.now() - from) / 1000;
  const save = () => {
    if (!mine()) return;
    run.spent = spent(); from = Date.now();
    run.i = i; run.far = Math.max(run.far || 0, i); run.locked = [...locked];
    putSession(pack.id, run);
  };
  let later = 0;
  const saveSoon = () => { clearTimeout(later); later = setTimeout(save, 300); };
  // Time counts only while the quiz is on screen.
  const onHide = () => { if (document.hidden) save(); else from = Date.now(); };
  document.addEventListener('visibilitychange', onHide);
  const leave = () => { save(); stop(); };
  addEventListener('hashchange', leave, { once: true });
  const tick = setInterval(() => {
    if (!el.contains(screen)) return stop();
    if (!run.minutes || document.hidden) return;
    const left = Math.max(0, Math.round(run.minutes * 60 - spent()));
    if (timerEl) { timerEl.textContent = fmtTime(left); timerEl.classList.toggle('low', left <= 60); }
    if (left <= 0) { toast('Time is up'); finish(); }
  }, 1000);
  function stop() {
    clearInterval(tick);
    document.removeEventListener('visibilitychange', onHide);
    removeEventListener('hashchange', leave);
  }

  const done = (q) => isAnswered(q, answers[q.id]);
  const screen = h('div', { class: 'pq quiz' });
  el.replaceChildren(screen);

  // Stopping early scores only what was reached, except in a mock.
  function finish(early = false) {
    if (finishing) return;
    const list = early && instant ? questions.filter((q) => done(q) || locked.has(q.id)) : questions;
    const secs = Math.round(spent());
    finishing = true;
    clearTimeout(later);
    stop();
    putSession(pack.id, null);
    if (!list.length) { location.replace(baseOf(pack)); return; }
    const result = score(list, answers, pack);
    const far = Math.max(run.far || 0, i);
    const pos = new Map(questions.map((q, k) => [q.id, k]));
    const prog = ctx.store.getProgress(pack.id);
    const results = result.results.map((r) => ({ ...r, skipped: !r.answered && (locked.has(r.id) || (!instant && pos.get(r.id) <= far)) }));
    const next = addAttempt(recordResults(pack, prog, list, results), makeAttempt(result, { mode, feedback, seconds: secs }));
    next.quizzes = (prog.quizzes ?? (prog.attempts || []).length) + 1;
    try { ctx.store.setProgress(pack.id, next); } catch { toast('This device is out of space, so this score was not saved.'); }
    const title = run.title || MODE_LABEL[mode] || 'Quiz';
    setTop({ title: 'Results', back: baseOf(pack), close: true });
    renderResults(screen, { pack, questions: list, answers, result, mode, title, seconds: secs, short: run.short, home: baseOf(pack), missed: missedOf(pack, next).length,
      onMissed: () => startMissed(pack),
      onQuick: () => startQuick(pack),
      onRetake: () => begin(pack, { ...run, questions: list, sections: null }),
      onNew: mode === 'practice' || mode === 'mock' || mode === 'focus' ? () => {
        ctx.store.save({ ...pack, settings: { ...pack.settings, seed: (pack.settings?.seed || 1) + 1 } });
        location.hash = baseOf(pack) + (mode === 'practice' ? '/custom' : '/mock');
      } : null });
  }

  setTop({ title: run.title || MODE_LABEL[mode] || 'Quiz', back: baseOf(pack), close: true,
    actions: [h('button', { type: 'button', class: 'btn small', onclick: () => tryFinish() }, 'End')] });

  function draw(confirmEnd = false) {
    const q = questions[i];
    const isLocked = locked.has(q.id);
    const showFb = instant && isLocked;
    const last = i === questions.length - 1;
    timerEl = run.minutes ? h('span', { class: 'pq-timer', 'aria-label': 'Time left' }, fmtTime(Math.max(0, run.minutes * 60 - spent()))) : null;
    save();

    const lock = () => { if (instant) locked.add(q.id); draw(); };
    const sec = secOf(run.sections, i);
    const body = h('div', { class: 'card pq-q' },
      sec && h('div', { class: 'pq-sec' }, sec),
      h('h2', { class: 'pq-prompt' }, q.prompt),
      q.code && h('div', { class: 'rich pq-code' }, h('pre', {}, h('code', {}, q.code))),
      q.source === 'classmate' && h('div', { class: 'muted small' }, 'Recalled by classmates'),
      answerUi(q, answers, isLocked, showFb, lock, draw, saveSoon));
    if (showFb) {
      body.append(feedback_(q, answers[q.id], q.type === 'id' && done(q) ? () => { answers[q.id] = q.answer[0]; draw(); } : null));
    }

    const nav = h('div', { class: 'pq-nav' });
    const next = (cls) => h('button', { type: 'button', class: 'btn ' + cls, onclick: () => { if (last) tryFinish(); else { i++; draw(); window.scrollTo(0, 0); } } }, last ? 'See my score' : 'Next');
    if (instant && !isLocked) {
      nav.append(h('button', { type: 'button', class: 'btn', onclick: () => { delete answers[q.id]; lock(); } }, 'I don’t know'));
      if (q.type === 'id' || q.type === 'order') nav.append(h('button', { type: 'button', class: 'btn primary pq-check', disabled: !done(q), onclick: lock }, 'Check'));
    } else if (instant) nav.append(next('primary'));
    else nav.append(h('button', { type: 'button', class: 'btn', disabled: i === 0, onclick: () => { i--; draw(); } }, 'Back'), next('primary'));

    const left = questions.filter((x) => !done(x) && !locked.has(x.id)).length;
    const confirm = confirmEnd && h('div', { class: 'card pq-confirm', role: 'alert' },
      h('p', {}, left === 1 ? '1 question is not answered yet.' : left + ' questions are not answered yet.', instant ? ' You’ll be scored on the ones you did.' : ' They will count as wrong.'),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn primary', onclick: () => finish(true) }, 'End and see score'), h('button', { type: 'button', class: 'btn', onclick: () => draw() }, 'Keep going')),
      h('p', { class: 'muted small' }, 'Need a break? Tap ✕ instead. Your answers are saved and you can continue later.'));

    screen.replaceChildren(...[
      h('div', { class: 'pq-top' }, h('span', { class: 'small' }, h('b', {}, String(i + 1)), ' of ' + questions.length), timerEl),
      h('div', { class: 'pq-bar', role: 'progressbar', 'aria-label': 'Question', 'aria-valuemin': 0, 'aria-valuemax': questions.length, 'aria-valuenow': i + 1 }, h('span', { class: 'mid', style: 'width:' + ((i + 1) / questions.length * 100) + '%' })),
      run.short?.length > 0 && i === 0 && h('p', { class: 'muted small' }, shortText(run.short)),
      confirm, body, nav].filter(Boolean));
    if (confirm) { window.scrollTo(0, 0); return; }
    const f = screen.querySelector('.pq-q input[type=text]');
    if (f && !isLocked) f.focus({ preventScroll: true });
    if (showFb) { screen.querySelector('.pq-nav .btn').focus({ preventScroll: true }); screen.querySelector('.pq-fb').scrollIntoView({ block: 'nearest' }); }
  }
  function tryFinish() {
    if (questions.some((q) => !done(q) && !locked.has(q.id))) draw(true); else finish();
  }
  draw();
}

export const shortText = (short) => 'Your notes didn’t have enough for every section: ' + short.map((s) => typeLabel(s.type).toLowerCase() + ' ' + s.got + ' of ' + s.wanted).join(', ') + '.';

function feedback_(q, response, onRight) {
  const ok = checkAnswer(q, response);
  let extra = '';
  if (!ok && q.type === 'order' && response) extra = ' ' + orderCorrectCount(q, response) + ' of ' + q.answer.length + ' in the right place.';
  return h('div', { class: 'pq-fb ' + (ok ? 'good' : 'low'), role: 'status' },
    h('b', {}, (ok ? '✓ Correct' : response === undefined ? 'Now you know' : '✗ Not quite') + '.' + extra),
    !ok && h('div', {}, 'Answer: ', h('b', {}, answerText(q))),
    q.why && h('div', { class: 'muted' }, q.why),
    toolDemo(q.see), textbookNote(q),
    !ok && onRight && q.kind !== 'solve' && h('button', { type: 'button', class: 'linkish small', onclick: onRight }, 'My answer means the same. Count it right'));
}

function answerUi(q, answers, isLocked, showFb, lock, redraw, changed) {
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
        h('button', { type: 'button', class: 'btn small', onclick: () => set(chosen.slice(0, -1)) }, 'Undo'),
        h('button', { type: 'button', class: 'btn small', onclick: () => set([]) }, 'Start over')));
  }
  // id: typed answer
  const input = h('input', { type: 'text', value: cur || '', disabled: isLocked, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Your answer', placeholder: 'Type your answer',
    oninput: (e) => { answers[q.id] = e.target.value; changed(); const b = document.querySelector('.pq-check'); if (b) b.disabled = !e.target.value.trim(); },
    onkeydown: (e) => { if (e.key === 'Enter' && answers[q.id]?.trim()) { e.preventDefault(); const b = document.querySelector('.pq-check') || document.querySelector('.pq-nav .btn.primary'); b?.click(); } } });
  return h('div', {}, input, q.hint && h('div', { class: 'muted small' }, 'Hint: ' + q.hint));
}
