// Exams inside a pack: build a pack from parsed exam papers, add answers and
// solutions from a chatbot reply, and score a sitting. Pure, no DOM.
import { normalizePack, extractJson, slug, uid } from './schema.js';

// parsed: output of parseExam(); figureSrc: { [figureId]: dataUrl }
export function examFromParsed(parsed, figureSrc = {}) {
  const figs = Object.fromEntries((parsed.figures || []).map((f) => [f.id, f]));
  const meta = [
    parsed.items.length + ' problems',
    parsed.points ? fmtNum(parsed.points) + ' points' : '',
    parsed.gradedOver ? 'graded over ' + fmtNum(parsed.gradedOver) : '',
  ].filter(Boolean).join(' · ');
  return {
    id: slug(parsed.title || 'exam'),
    name: parsed.title || 'Exam',
    meta,
    points: parsed.points,
    gradedOver: parsed.gradedOver,
    instructions: parsed.instructions || [],
    sections: (parsed.sections || []).map((s) => ({ title: s.title, instructions: s.instructions || '' })),
    items: parsed.items.map((it) => ({
      n: it.n,
      points: it.points || (parsed.items.some((x) => x.points) ? 0 : 1),
      section: it.section,
      topic: it.section || parsed.title,
      prompt: it.prompt,
      parts: it.parts,
      options: it.options,
      answer: it.answer,
      answerIndex: it.answerIndex,
      solution: it.solution || '',
      answeredBy: it.answer || it.solution ? 'key' : '',
      figures: (it.figures || []).map((id) => figs[id] && { src: figureSrc[id] || '', caption: figs[id].caption }).filter(Boolean),
    })),
  };
}

// Several exams (e.g. Long Exam 1, Exam 2, Exam 3) become one reviewer.
export function packFromExams(exams, { title = '', id } = {}) {
  if (!exams.length || !exams.some((e) => e.items.length)) throw new Error('No problems found. If the PDF is a scan (a photo of paper), iskorrect cannot read its text yet.');
  const names = exams.map((e) => e.name);
  const raw = {
    id: id || uid(),
    title: title || commonTitle(names),
    subject: commonPrefix(names),
    exams,
    topics: [],
    questions: [],
  };
  return syncExamQuestions(normalizePack(raw));
}

export function addExams(pack, exams) {
  const next = normalizePack({ ...pack, exams: [...pack.exams, ...exams], topics: mergeTopicLists(pack.topics, topicsFor(exams)) });
  return syncExamQuestions(next);
}

function topicsFor(exams) {
  const out = [];
  for (const e of exams) for (const it of e.items) {
    const t = it.topic || it.section || e.name;
    if (t && !out.some((x) => slug(x.title) === slug(t))) out.push({ id: slug(t), title: t });
  }
  return out;
}

// Multiple-choice problems with a known answer and no figure also go into
// the Practice question bank, marked source "exam".
export function syncExamQuestions(pack) {
  const keep = pack.questions.filter((q) => q.source !== 'exam');
  const extra = [];
  for (const e of pack.exams) {
    for (const it of e.items) {
      if (it.options.length < 2 || it.answerIndex < 0 || it.figures.length || it.parts.length) continue;
      extra.push({ id: 'exam-' + e.id + '-' + it.n, topic: it.topic, type: 'mc', source: 'exam', prompt: it.prompt, options: it.options, answer: it.answerIndex, why: firstLine(it.solution) });
    }
  }
  return { ...pack, questions: [...keep, ...extra] };
}

const firstLine = (s) => String(s || '').split('\n').map((x) => x.trim()).find((x) => x && !x.startsWith('|')) || '';

// Merges a chatbot reply: { answers: [{ exam, n, answer, solution, see, topic }],
// topics, questions, tools }. Several replies can be pasted one after another.
export function mergeReply(pack, replyText) {
  const reply = typeof replyText === 'string' ? JSON.parse(extractJson(replyText)) : replyText;
  if (!reply || typeof reply !== 'object') throw new Error('That reply has no answers.');
  const answers = Array.isArray(reply.answers) ? reply.answers : Array.isArray(reply.items) ? reply.items : [];
  const exams = pack.exams.map((e) => ({ ...e, items: e.items.map((it) => ({ ...it })) }));
  const report = { answers: 0, topics: 0, questions: 0, tools: 0, unmatched: [] };

  const findExam = (ref) => {
    if (exams.length === 1 || ref == null || ref === '') return exams[0];
    const r = String(ref).toLowerCase().trim();
    return exams.find((e) => e.id === r || e.name.toLowerCase() === r || slug(e.name) === slug(r))
      || exams.find((e) => e.name.toLowerCase().includes(r) || r.includes(e.name.toLowerCase()))
      || (Number.isInteger(+ref) && exams[+ref - 1]) || null;
  };
  for (const a of answers) {
    if (!a || typeof a !== 'object') continue;
    const e = findExam(a.exam);
    const it = e && e.items.find((x) => x.n === parseInt(a.n ?? a.number ?? a.item, 10));
    if (!it) { report.unmatched.push((a.exam ? a.exam + ' ' : '') + '#' + (a.n ?? '?')); continue; }
    if (a.answer != null && String(a.answer).trim()) {
      it.answer = String(a.answer).trim();
      it.answerIndex = -1; // recomputed by normalizePack from the letter
    }
    if (a.solution) it.solution = String(a.solution).trim();
    if (a.see) it.see = a.see;
    if (a.topic) it.topic = a.topic;
    it.answeredBy = 'ai';
    report.answers++;
  }

  const topics = mergeTopicLists(pack.topics, Array.isArray(reply.topics) ? reply.topics : [], report);
  for (const e of exams) for (const it of e.items) if (it.topic && !topics.some((t) => t.id === it.topic || slug(t.title) === slug(it.topic))) topics.push({ id: slug(it.topic), title: it.topic });

  const known = new Set(pack.questions.map((q) => (q.prompt || '').toLowerCase()));
  const newQs = (Array.isArray(reply.questions) ? reply.questions : []).filter((q) => q && q.prompt && !known.has(String(q.prompt).toLowerCase())).map((q) => ({ ...q, source: 'ai' }));
  const tools = [...pack.tools, ...(Array.isArray(reply.tools) ? reply.tools : [])];
  const next = normalizePack({ ...pack, exams, topics, questions: [...pack.questions, ...newQs], tools });
  report.questions = next.questions.length - pack.questions.length;
  report.tools = next.tools.length - pack.tools.length;
  if (!report.answers && !report.topics && !report.questions && !report.tools) throw new Error('Nothing in that reply matched this reviewer. Paste the whole reply, starting at {.');
  return { pack: syncExamQuestions(next), report };
}

// Fill in or extend topics by id or title. Arrays are added to, never wiped.
function mergeTopicLists(base, incoming, report = {}) {
  const out = base.map((t) => ({ ...t }));
  for (const t of incoming) {
    if (!t || !(t.title || t.id)) continue;
    const id = slug(t.id || t.title);
    const have = out.find((x) => x.id === id || slug(x.title) === slug(t.title || ''));
    if (!have) { out.push({ ...t, id }); report.topics = (report.topics || 0) + 1; continue; }
    let changed = false;
    for (const k of ['tldr', 'body']) if (t[k] && (!have[k] || have.tldrAuto)) { have[k] = t[k]; changed = true; if (k === 'tldr') have.tldrAuto = false; }
    for (const k of ['terms', 'facts', 'steps', 'edgeCases', 'remember', 'traps']) {
      if (!Array.isArray(t[k]) || !t[k].length) continue;
      const cur = Array.isArray(have[k]) ? have[k] : [];
      const sig = (x) => JSON.stringify(x).toLowerCase();
      const add = t[k].filter((x) => !cur.some((y) => sig(y) === sig(x)));
      if (add.length) { have[k] = [...cur, ...add]; changed = true; }
    }
    if (changed) report.topics = (report.topics || 0) + 1;
  }
  return out;
}

// Points for one sitting. marks: { [n]: { choice, pts } } (pts self-scored).
export function examScore(exam, marks = {}) {
  let earned = 0, graded = 0, total = 0;
  const rows = exam.items.map((it) => {
    total += it.points;
    const m = marks[it.n] || {};
    let pts = null;
    if (it.options.length && it.answerIndex >= 0 && Number.isInteger(m.choice) && !it.parts.length) pts = m.choice === it.answerIndex ? it.points : 0;
    else if (typeof m.pts === 'number') pts = Math.max(0, Math.min(it.points, m.pts));
    if (pts !== null) { earned += pts; graded += it.points; }
    return { n: it.n, points: it.points, pts, section: it.section };
  });
  const over = exam.gradedOver || total;
  return { earned, graded, total, over, percent: over ? Math.round((earned / over) * 1000) / 10 : 0, capped: Math.min(100, over ? Math.round((earned / over) * 1000) / 10 : 0), rows, ungraded: rows.filter((r) => r.pts === null).length };
}

export function needsAnswers(exam) {
  return exam.items.filter((it) => !it.answer && !it.solution).length;
}

const fmtNum = (n) => String(Math.round(n * 100) / 100);

function commonPrefix(names) {
  if (!names.length) return '';
  const words = names.map((n) => n.split(/\s+/));
  const out = [];
  for (let i = 0; i < words[0].length; i++) {
    const w = words[0][i];
    if (words.every((ws) => ws[i] === w) && !/^(long|exam|midterm|final|quiz|test|sample)$/i.test(w)) out.push(w);
    else break;
  }
  return out.join(' ');
}

function commonTitle(names) {
  if (names.length === 1) return names[0];
  const pre = commonPrefix(names);
  return pre ? pre + ' exam reviewer' : 'Exam reviewer';
}
