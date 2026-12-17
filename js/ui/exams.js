// Exams tab: real exam papers as an answer key. Quiz mode, answers and
// step-by-step solutions, "See it", your own answer with points, and a timed sitting.
import { h, toast, copyText } from './util.js';
import { rich } from './rich.js';
import { renderTool, TOOLS } from '../tools/index.js';
import { examScore, needsAnswers, mergeReply } from '../exampack.js';
import { buildExamPrompt } from '../prompt.js';

export const id = 'exams';
export const label = 'Exams';
export const icon = '🧾';
export const hasContent = (p) => (p.exams || []).length > 0;

const LETTERS = 'ABCDEFGH';

export function render(el, pack, ctx) {
  const store = ctx.store;
  const prog = () => store.getProgress(pack.id);
  const put = (patch) => store.setProgress(pack.id, { ...prog(), ...patch });
  const exam = pack.exams.find((e) => e.id === prog().examTab) || pack.exams[0];
  const marksAll = () => prog().examMarks || {};
  const marks = () => marksAll()[exam.id] || {};
  const setMark = (n, patch) => {
    const all = marksAll();
    const cur = all[exam.id] || {};
    put({ examMarks: { ...all, [exam.id]: { ...cur, [n]: { ...(cur[n] || {}), ...patch } } } });
    drawScore();
  };
  const sitting = prog().examSitting && prog().examSitting.exam === exam.id ? prog().examSitting : null;
  const quiz = sitting ? true : prog().examQuiz !== false;
  const revealed = new Set();

  const scoreBox = h('div', {});
  const drawScore = () => {
    const s = examScore(exam, marks());
    if (!s.graded && !sitting) { scoreBox.replaceChildren(); return; }
    scoreBox.replaceChildren(h('div', { class: 'card ex-score' },
      h('div', { class: 'ex-score-n' }, fmt(s.earned) + ' / ' + fmt(s.total) + ' points'),
      h('div', { class: 'muted small' }, (exam.gradedOver ? 'Graded over ' + fmt(exam.gradedOver) + ': ' + s.percent + '%' + (s.percent > 100 ? ' (capped at 100%)' : '') : s.percent + '%') + (s.ungraded ? ' · ' + s.ungraded + ' not graded yet' : '')),
      !sitting && h('button', { class: 'btn small', type: 'button', onclick: () => { if (confirm('Clear your answers and points for ' + exam.name + '?')) { const all = marksAll(); delete all[exam.id]; put({ examMarks: all }); render(el, pack, ctx); } } }, 'Clear my answers')));
  };

  const kids = [];
  if (pack.exams.length > 1 && !sitting) {
    kids.push(h('nav', { class: 'row ex-pills', 'aria-label': 'Exams' }, pack.exams.map((e) =>
      h('button', { type: 'button', class: 'pq-chip' + (e === exam ? ' on' : ''), 'aria-pressed': e === exam ? 'true' : 'false', onclick: () => { put({ examTab: e.id }); render(el, pack, ctx); } }, e.name))));
  }

  // header
  const head = h('div', { class: 'card' },
    h('h2', {}, exam.name),
    exam.meta && h('p', { class: 'muted small' }, exam.meta),
    exam.instructions.length > 0 && h('details', {}, h('summary', {}, 'Instructions'), h('ul', {}, exam.instructions.map((x) => h('li', {}, x)))),
    h('nav', { class: 'ex-nav', 'aria-label': 'Jump to problem' }, exam.items.map((it) => h('a', { href: '#', class: 'ex-chip', onclick: (e) => { e.preventDefault(); document.getElementById(cardId(it))?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, '#' + it.n))));
  kids.push(head);

  if (sitting) kids.push(sittingBar(exam, sitting, () => finish()));
  else {
    const missing = needsAnswers(exam);
    const quizBox = h('input', { type: 'checkbox', checked: quiz ? '' : null, onchange: (e) => { put({ examQuiz: e.target.checked }); render(el, pack, ctx); } });
    kids.push(h('div', { class: 'row ex-actions' },
      h('label', { class: 'tool-check' }, quizBox, ' Quiz mode: hide answers until I tap'),
      h('button', { class: 'btn small', type: 'button', onclick: () => startDialog() }, '⏱ Take it as a timed exam'),
      h('a', { class: 'btn small', href: '#/add/' + encodeURIComponent(pack.id) }, '+ Add another exam')));
    const solve = h('div', {});
    if (missing) {
      kids.push(h('div', { class: 'card callout' },
        h('p', {}, h('strong', {}, missing + ' of ' + exam.items.length + ' problems have no answer yet. '), 'iskorrect reads exams without AI, but it can\'t solve problems by itself. Get answers and step-by-step solutions free from any AI chat, or type them in under each problem.'),
        h('button', { class: 'btn primary', type: 'button', onclick: () => { solve.replaceChildren(solvePanel(pack, exam, ctx)); solve.scrollIntoView({ behavior: 'smooth' }); } }, 'Get answers with a free chatbot')));
    } else {
      kids.push(h('p', { class: 'muted small' }, h('button', { class: 'linkish', type: 'button', onclick: () => solve.replaceChildren(solvePanel(pack, exam, ctx)) }, 'Improve with a chatbot: lessons, flashcards and practice')));
    }
    kids.push(solve);
  }
  kids.push(scoreBox);

  let section = null;
  for (const it of exam.items) {
    if (it.section && it.section !== section) {
      section = it.section;
      const sec = exam.sections.find((s) => s.title === section);
      kids.push(h('h3', { class: 'ex-sec' }, section), sec && sec.instructions && h('p', { class: 'muted small' }, sec.instructions));
    }
    kids.push(itemCard(it));
  }
  el.replaceChildren(...kids.filter(Boolean));
  drawScore();

  function cardId(it) { return 'ex-' + exam.id + '-' + it.n; }

  function itemCard(it) {
    const card = h('article', { class: 'card ex-item', id: cardId(it) });
    const draw = () => {
      const m = marks()[it.n] || {};
      const hasAns = !!(it.answer || it.solution);
      const known = it.answerIndex >= 0;
      const showAns = !sitting && hasAns && (!quiz || revealed.has(it.n));
      const optionFeedback = !sitting && known && Number.isInteger(m.choice);
      const kidsC = [
        h('header', { class: 'ex-head' }, h('span', { class: 'ex-n' }, String(it.n)),
          h('div', {}, h('div', { class: 'ex-title' }, 'Problem ' + it.n), h('div', { class: 'muted small' }, [it.points ? fmt(it.points) + ' pts' : '', it.section].filter(Boolean).join(' · ')))),
        rich(it.prompt),
        ...it.figures.map((f) => f.src
          ? h('figure', { class: 'ex-fig' }, h('img', { src: f.src, alt: f.caption || 'Figure from the exam', loading: 'lazy' }), f.caption && h('figcaption', {}, f.caption))
          : h('p', { class: 'muted small' }, '🖼 ' + (f.caption || 'Figure') + ' (see your exam paper)')),
        it.parts.length > 0 && h('ol', { class: 'ex-parts' }, it.parts.map((p) => h('li', {}, h('b', {}, '(' + p.label + ') '), p.points ? h('span', { class: 'muted small' }, '[' + fmt(p.points) + ' pts] ') : '', rich(p.prompt, { inline: true })))),
      ];
      if (it.options.length) {
        kidsC.push(h('div', { class: 'pq-opts' }, it.options.map((o, k) => {
          const cls = ['pq-opt'];
          if (m.choice === k) cls.push('picked');
          if (optionFeedback && k === it.answerIndex) cls.push('right');
          else if (optionFeedback && m.choice === k) cls.push('wrong');
          return h('button', { type: 'button', class: cls.join(' '), 'aria-pressed': m.choice === k ? 'true' : 'false', onclick: () => { setMark(it.n, { choice: k }); draw(); } },
            h('span', { class: 'pq-letter' }, LETTERS[k]), rich(o, { inline: true }));
        })));
        if (optionFeedback) kidsC.push(h('p', { class: m.choice === it.answerIndex ? 'ok' : 'bad' }, m.choice === it.answerIndex ? 'Correct! +' + fmt(it.points) + ' pts' : 'Not quite. The answer is ' + LETTERS[it.answerIndex] + '.'));
      }
      if (!it.options.length || it.parts.length || sitting) {
        const ta = h('textarea', { rows: 3, 'aria-label': 'Your answer for problem ' + it.n, placeholder: 'Your answer (or work it out on paper)', oninput: (e) => setMark(it.n, { text: e.target.value }) });
        ta.value = m.text || '';
        kidsC.push(it.options.length && !sitting ? h('details', {}, h('summary', {}, '✍️ Write your answer'), ta) : ta);
      }
      if (!sitting) {
        if (!hasAns) {
          kidsC.push(h('div', { class: 'ex-none' }, h('span', { class: 'muted small' }, 'No answer yet. '), h('button', { class: 'btn small', type: 'button', onclick: () => editor() }, 'Add answer')));
        } else if (!showAns) {
          kidsC.push(h('button', { class: 'btn primary', type: 'button', onclick: () => { revealed.add(it.n); draw(); } }, 'Show answer and solution'));
        } else {
          const ans = h('div', { class: 'ex-ans' }, h('div', { class: 'ex-lab' }, 'Answer'),
            known ? h('p', {}, h('b', {}, LETTERS[it.answerIndex] + '. '), rich(it.options[it.answerIndex], { inline: true }), answerExtra(it.answer)) : rich(it.answer || '(see the solution)'),
            it.answeredBy === 'ai' && h('p', { class: 'muted small' }, '🤖 From a chatbot. Check it against your notes.'));
          kidsC.push(ans);
          if (it.solution) kidsC.push(h('details', { open: '' }, h('summary', {}, 'Step-by-step solution'), h('div', { class: 'ex-sol' }, rich(it.solution))));
          if (it.see) {
            const see = h('div', { class: 'ex-see' }, h('div', { class: 'ex-lab' }, 'See it' + (it.see.tool && TOOLS[it.see.tool] ? ': ' + TOOLS[it.see.tool].title : '')));
            if (it.see.text) see.append(rich(it.see.text));
            if (it.see.tool) { const body = h('div', { class: 'tool' }); renderTool(body, it.see.tool, it.see.input, { compact: true }); see.append(body); }
            kidsC.push(see);
          }
          if (!(known && !it.parts.length)) kidsC.push(selfScore(it, m));
          kidsC.push(h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', onclick: () => editor() }, 'Edit answer'), quiz && h('button', { class: 'btn small', type: 'button', onclick: () => { revealed.delete(it.n); draw(); } }, 'Hide')));
        }
      }
      card.replaceChildren(...kidsC.filter(Boolean));
    };
    const editor = () => {
      const a = h('textarea', { rows: 2, 'aria-label': 'Answer', placeholder: it.options.length ? 'The letter, e.g. B' : 'The final answer' });
      a.value = it.answer || '';
      const s = h('textarea', { rows: 6, 'aria-label': 'Solution', placeholder: 'Step-by-step solution (optional). One step per line: 1. … 2. …' });
      s.value = it.solution || '';
      card.append(h('div', { class: 'card inner ex-edit' }, h('h3', {}, 'Your answer key for #' + it.n), a, s,
        h('div', { class: 'row' },
          h('button', { class: 'btn primary', type: 'button', onclick: () => {
            it.answer = a.value.trim();
            it.solution = s.value.trim();
            it.answeredBy = 'author';
            const L = it.answer.match(/^\(?([A-Ha-h])\)?(?:[.)\s]|$)/);
            it.answerIndex = it.options.length && L ? L[1].toUpperCase().charCodeAt(0) - 65 : -1;
            if (it.answerIndex >= it.options.length) it.answerIndex = -1;
            try { store.save(pack); toast('Saved'); } catch { toast('Could not save: device storage is full.'); }
            revealed.add(it.n);
            draw();
          } }, 'Save'),
          h('button', { class: 'btn', type: 'button', onclick: () => draw() }, 'Cancel'))));
      a.focus();
    };
    draw();
    return card;
  }

  function selfScore(it, m) {
    const max = it.points || 1;
    const set = (v) => { setMark(it.n, { pts: v }); render(el, pack, ctx); document.getElementById(cardId(it))?.scrollIntoView({ block: 'nearest' }); };
    const inp = h('input', { type: 'number', class: 'pq-num', min: 0, max, step: 0.5, value: typeof m.pts === 'number' ? m.pts : '', 'aria-label': 'Your points for problem ' + it.n, onchange: (e) => set(Math.max(0, Math.min(max, parseFloat(e.target.value) || 0))) });
    return h('div', { class: 'ex-self' }, h('span', { class: 'small' }, 'Your points: '),
      [0, max / 2, max].map((v) => h('button', { type: 'button', class: 'pq-chip' + (m.pts === v ? ' on' : ''), onclick: () => set(v) }, v === 0 ? '0' : v === max ? 'Full ' + fmt(max) : 'Half ' + fmt(v))),
      inp, h('span', { class: 'muted small' }, ' / ' + fmt(max)));
  }

  function startDialog() {
    const mins = h('input', { type: 'number', class: 'pq-num', min: 0, max: 600, value: exam.minutes || 120, 'aria-label': 'Minutes' });
    const box = h('div', { class: 'card callout' },
      h('h3', {}, 'Timed exam'),
      h('p', { class: 'small' }, 'Answers stay hidden until you finish. Choices are checked for you; for written problems you give yourself points after, using the solutions. This clears your current answers for ' + exam.name + '.'),
      h('div', { class: 'row' }, h('label', {}, 'Minutes ', mins), h('span', { class: 'muted small' }, '(0 = no limit)')),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: () => {
        const all = marksAll(); delete all[exam.id];
        put({ examMarks: all, examSitting: { exam: exam.id, started: Date.now(), minutes: Math.max(0, parseInt(mins.value, 10) || 0) } });
        render(el, pack, ctx);
        window.scrollTo(0, 0);
      } }, 'Start'), h('button', { class: 'btn', type: 'button', onclick: () => box.remove() }, 'Cancel')));
    head.after(box);
    box.scrollIntoView({ behavior: 'smooth' });
  }

  function finish() {
    const s = examScore(exam, marks());
    const att = (prog().examAttempts || []).slice(0, 29);
    att.unshift({ exam: exam.id, name: exam.name, date: new Date().toISOString(), minutes: Math.round((Date.now() - sitting.started) / 60000), auto: s.earned, total: s.total });
    put({ examSitting: null, examAttempts: att, examQuiz: false });
    toast('Finished. Choices are checked; now give yourself points on the written problems.');
    render(el, pack, ctx);
    window.scrollTo(0, 0);
  }
}

function answerExtra(answer) {
  // "E: 010" or "B — because …": show what comes after the letter too
  const rest = String(answer || '').replace(/^\(?[A-Ha-h]\)?[.):\s-]*/, '').trim();
  return rest ? h('span', { class: 'muted' }, ' — ', rich(rest, { inline: true })) : '';
}

function sittingBar(exam, sitting, onFinish) {
  const t = h('span', { class: 'pq-timer' });
  const bar = h('div', { class: 'card ex-timer', role: 'timer' }, h('span', {}, '⏱ ' + exam.name + ' '), t, h('button', { class: 'btn small primary', type: 'button', onclick: () => { if (confirm('Finish the exam now?')) { clearInterval(iv); onFinish(); } } }, 'Finish exam'));
  let shown = false;
  const tick = () => {
    if (!bar.isConnected) { if (shown) clearInterval(iv); return; }
    shown = true;
    const used = (Date.now() - sitting.started) / 1000;
    if (sitting.minutes) {
      const left = Math.max(0, sitting.minutes * 60 - used);
      t.textContent = clock(left) + ' left';
      t.classList.toggle('low', left < 300);
      if (left <= 0) { clearInterval(iv); onFinish(); }
    } else t.textContent = clock(used);
  };
  const iv = setInterval(tick, 1000);
  setTimeout(tick, 0);
  return bar;
}

const clock = (s) => { s = Math.round(s); const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60; return (hh ? hh + ':' + String(mm).padStart(2, '0') : mm) + ':' + String(ss).padStart(2, '0'); };
const fmt = (n) => String(Math.round(n * 100) / 100);

function solvePanel(pack, exam, ctx) {
  const n = exam.items.length;
  const from = h('input', { type: 'number', class: 'pq-num', min: 1, max: n, value: 1, 'aria-label': 'From problem' });
  const to = h('input', { type: 'number', class: 'pq-num', min: 1, max: n, value: n, 'aria-label': 'To problem' });
  const lessons = h('input', { type: 'checkbox', checked: '' });
  const reply = h('textarea', { rows: 6, 'aria-label': 'Chatbot reply', placeholder: 'Paste the chatbot reply here (the whole thing)' });
  const err = h('p', { class: 'error', role: 'alert' });
  return h('div', { class: 'card ex-solve' },
    h('h3', {}, 'Answers from a free chatbot'),
    h('ol', { class: 'small' },
      h('li', {}, 'Copy the prompt and paste it into ChatGPT, Claude, Gemini or any AI chat. Attach the exam PDF too, so it can see the figures.'),
      h('li', {}, 'A chatbot that can run code checks its numbers best. If its reply stops halfway, type "continue" and paste each part below.'),
      h('li', {}, 'Paste the reply below. You can paste several replies, one after another.')),
    h('div', { class: 'row' }, h('span', { class: 'small' }, 'Problems'), from, h('span', { class: 'small' }, 'to'), to),
    h('label', { class: 'tool-check' }, lessons, ' Also make lessons, flashcards and practice questions'),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: async () => {
      const a = Math.max(1, Math.min(n, parseInt(from.value, 10) || 1)), b = Math.max(a, Math.min(n, parseInt(to.value, 10) || n));
      const text = buildExamPrompt(pack, exam, { from: a, to: b, lessons: lessons.checked });
      toast((await copyText(text)) ? 'Prompt copied. Paste it into your AI chat.' : 'Could not copy. Try again.');
    } }, 'Copy prompt')),
    h('hr'), reply, err,
    h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: () => {
      err.textContent = '';
      try {
        const { pack: next, report } = mergeReply(pack, reply.value);
        ctx.store.save(next);
        toast(`Added ${report.answers} answers` + (report.topics ? `, ${report.topics} lessons` : '') + (report.questions ? `, ${report.questions} questions` : '') + (report.unmatched.length ? `. Not matched: ${report.unmatched.join(', ')}` : ''));
        ctx.reload();
      } catch (e) { err.textContent = e instanceof SyntaxError ? 'That reply is not valid JSON. Ask the chatbot to "send only the JSON in one code block", then paste again.' : e.message; }
    } }, 'Add to reviewer')));
}
