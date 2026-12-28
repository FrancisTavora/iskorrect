// What the student knows: per-topic levels, the pile of missed questions, a
// saved quiz, and the one thing worth doing next. Pure: no DOM, no storage.
//
// Lives in the object store.getProgress() returns, next to other tabs' keys:
//   topics:   { [topicId]: '1101' }   latest answers, oldest first, 1 = right
//   missed:   [{ q, at }]             questions answered wrong, newest first
//   session:  a quiz that is not finished yet (see newSession)
import { normalizeSettings } from './schema.js';
import { skillsFor } from './solve/skills.js';
import { questionPool } from './questions.js';
import { makeRng, shuffle } from './rng.js';

export const KEEP = 12; // answers remembered per topic
export const MAX_MISSED = 80;
export const QUICK = 10; // questions in a quick quiz

export const LEVELS = {
  new: 'Not tried',
  weak: 'Weak',
  ok: 'Getting there',
  strong: 'Strong',
};

export function levelOf(recent) {
  if (!recent) return 'new';
  const p = [...recent].filter((c) => c === '1').length / recent.length;
  if (p >= 0.8 && recent.length >= 4) return 'strong';
  return p < 0.6 ? 'weak' : 'ok';
}

// Quizzes taken before topics were tracked still count.
function recentFor(progress, id) {
  const saved = progress?.topics?.[id];
  if (saved != null) return String(saved);
  let s = '';
  for (const a of progress?.attempts || []) {
    if (a.answered < a.total * 0.8) continue; // mostly skipped: it can't tell weak from not reached
    const t = (a.byTopic || []).find((x) => x.topic === id);
    if (t && t.total) s += '1'.repeat(t.correct) + '0'.repeat(Math.max(0, t.total - t.correct));
    if (s.length >= KEEP) break;
  }
  return s.length > KEEP ? squeeze(s) : s;
}
// Too many answers to keep: keep the same share of right ones.
function squeeze(s) {
  const right = Math.round(KEEP * [...s].filter((c) => c === '1').length / s.length);
  return '0'.repeat(KEEP - right) + '1'.repeat(right);
}

const quizzable = (t) => t.terms.length || t.facts.length || t.steps.length || t.traps.length;

// Topics the exam covers and a quiz can ask about.
export function studyTopics(pack) {
  const hidden = new Set(pack.settings?.hidden || []);
  const asked = new Set((pack.questions || []).map((q) => q.topic));
  const solvable = new Set(skillsFor(pack.topics).map((s) => s.topic.id));
  return pack.topics.filter((t) => !hidden.has(t.id) && (quizzable(t) || asked.has(t.id) || solvable.has(t.id)));
}

// [{ id, title, level, recent, percent }] in the reviewer's order
export function topicLevels(pack, progress) {
  return studyTopics(pack).map((t) => {
    const recent = recentFor(progress, t.id);
    return { id: t.id, title: t.title, recent, level: levelOf(recent), percent: recent ? Math.round(100 * [...recent].filter((c) => c === '1').length / recent.length) : null };
  });
}

export function countLevels(levels) {
  const n = { strong: 0, ok: 0, weak: 0, new: 0 };
  for (const t of levels) n[t.level]++;
  return n;
}

// Weakest first, then not tried, then the rest.
const RANK = { weak: 0, new: 1, ok: 2, strong: 3 };
export const weakestFirst = (levels) => [...levels].sort((a, b) => RANK[a.level] - RANK[b.level] || (a.percent ?? 0) - (b.percent ?? 0));

// Missed questions that still belong to this reviewer.
export function missedOf(pack, progress) {
  const ok = new Set(studyTopics(pack).map((t) => t.id));
  return (Array.isArray(progress?.missed) ? progress.missed : []).filter((m) => m?.q?.id && ok.has(m.q.topic)).map((m) => m.q);
}

// Remember a finished quiz. `results` is score().results.
export function recordResults(pack, progress, questions, results, now = new Date()) {
  const topics = { ...(progress?.topics || {}) };
  const byId = new Map(questions.map((q) => [q.id, q]));
  for (const r of results) {
    if (!r.answered && !r.skipped) continue; // never reached: says nothing
    const before = topics[r.topic] ?? recentFor(progress, r.topic);
    topics[r.topic] = (before + (r.correct ? '1' : '0')).slice(-KEEP);
  }
  const right = new Set(results.filter((r) => r.correct).map((r) => r.id));
  const wrong = results.filter((r) => !r.correct && (r.answered || r.skipped) && byId.has(r.id));
  const wrongIds = new Set(wrong.map((r) => r.id));
  const old = (progress?.missed || []).filter((m) => m?.q?.id && !right.has(m.q.id) && !wrongIds.has(m.q.id));
  const missed = [...wrong.map((r) => ({ q: byId.get(r.id), at: now.toISOString() })), ...old].slice(0, MAX_MISSED);
  return { ...(progress || {}), topics, missed };
}

// A short quiz that goes where it helps: a few missed questions, then mostly
// weak and untried topics, with some of the rest so nothing is forgotten.
// `turn` changes the questions each time (pass how many quizzes were taken).
export function quickQuiz(pack, progress, { count = QUICK, topic = null, turn = 0 } = {}) {
  const base = normalizeSettings(pack.settings, new Set(pack.topics.map((t) => t.id)));
  const s = { ...base, seed: base.seed + turn };
  const rng = makeRng(s.seed, 'quick', topic || '');
  const types = s.types;
  let pool = questionPool(pack, s).filter((q) => types[q.type] > 0);
  if (topic) pool = pool.filter((q) => q.topic === topic);
  const out = [];
  const ids = new Set();
  const srcs = new Set();
  const take = (q) => { ids.add(q.id); if (q.src) srcs.add(q.src); out.push(q); };
  const missed = missedOf(pack, progress).filter((q) => (!topic || q.topic === topic) && types[q.type] > 0);
  for (const q of shuffle(missed, rng).slice(0, Math.ceil(count * 0.3))) take(q);

  const weight = { weak: 4, new: 3, ok: 2, strong: 1 };
  const focus = new Set(s.focus.length ? s.focus : pack.focus || []);
  const lv = new Map(topicLevels(pack, progress).map((t) => [t.id, weight[t.level] * (focus.has(t.id) ? 2 : 1)]));
  const groups = new Map();
  for (const q of shuffle(pool, rng)) {
    if (!groups.has(q.topic)) groups.set(q.topic, []);
    groups.get(q.topic).push(q);
  }
  // The type used least so far goes first, and stronger questions (a lower
  // `tier`, when the question maker gives one) before plain ones.
  const used = { tf: 0, mc: 0, id: 0, order: 0 };
  const cost = (q) => used[q.type] / (types[q.type] || 1) + (q.tier ?? 1);
  for (const strict of [true, false]) {
    const open = new Set(groups.keys());
    while (out.length < count && open.size) {
      const list = [...open];
      let r = rng() * list.reduce((a, k) => a + (lv.get(k) || 1), 0);
      const k = list.find((x) => (r -= lv.get(x) || 1) < 0) ?? list.at(-1);
      const cands = groups.get(k).filter((q) => !ids.has(q.id) && !(strict && q.src && srcs.has(q.src)));
      if (!cands.length) { open.delete(k); continue; }
      const q = cands.reduce((a, b) => (cost(b) < cost(a) ? b : a));
      used[q.type]++;
      take(q);
    }
  }
  return shuffle(out, rng);
}

// A quiz in progress. Questions are kept whole, so an app update or a changed
// setting can never swap them halfway.
export function newSession({ mode, title = '', questions, sections = null, short = [], feedback = 'instant', minutes = 0 }) {
  return {
    mode, title, questions, short, feedback, minutes,
    sections: sections && sections.map((x) => ({ label: x.label, n: x.questions.length })),
    answers: {}, locked: [], i: 0, spent: 0, at: new Date().toISOString(),
  };
}
export function sessionOf(progress) {
  const s = progress?.session;
  return s && Array.isArray(s.questions) && s.questions.length ? s : null;
}
export const isAnswered = (q, a) => a !== undefined && a !== null && String(a).trim() !== '' && !(Array.isArray(a) && a.length < q.answer.length);
export const doneCount = (s) => s.questions.filter((q) => isAnswered(q, s.answers[q.id]) || s.locked.includes(q.id)).length;

// The one thing to do next: { kind, ... }.
export function nextStep(pack, progress) {
  const s = sessionOf(progress);
  if (s) return { kind: 'resume', done: doneCount(s), total: s.questions.length, mode: s.mode, title: s.title };
  if (progress?.examSitting && (pack.exams || []).some((e) => e.id === progress.examSitting.exam)) return { kind: 'sitting' };
  const levels = topicLevels(pack, progress);
  const missed = missedOf(pack, progress).length;
  const lessons = studyTopics(pack).some(quizzable);
  if (!lessons && pack.exams?.length && missed < 3) return { kind: 'exam' }; // the paper itself beats a quiz cut from it
  if (!levels.length) return { kind: 'learn' };
  const n = countLevels(levels);
  if (n.new === levels.length) return { kind: 'first' };
  if (missed >= 3) return { kind: 'missed', count: missed };
  const weak = weakestFirst(levels).filter((t) => t.level === 'weak');
  if (weak.length) return { kind: 'topic', topic: weak[0].id, title: weak[0].title };
  if (n.new) return { kind: 'new', count: n.new };
  if (n.ok) return { kind: 'quick' };
  return { kind: 'mock' };
}

// Whole days from today to an exam date (YYYY-MM-DD); null when there is none.
export function daysUntil(date, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date || '');
  if (!m) return null;
  return Math.round((Date.UTC(+m[1], m[2] - 1, +m[3]) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
}
export function countdown(date, now) {
  const d = daysUntil(date, now);
  if (d == null || d < 0) return '';
  return d === 0 ? 'Exam today' : d === 1 ? 'Exam tomorrow' : 'Exam in ' + d + ' days';
}
