// Mock exams and scoring.
//
//   buildMock(pack, settings)      matches the real exam format exactly
//   buildFocusMock(pack, settings) same format, focus topics only
//   score(questions, answers, pack) totals plus per-topic and per-type breakdowns

import { normalizeSettings, QUESTION_TYPES } from './schema.js';
import { questionPool, pickSpread, allocate, checkAnswer } from './questions.js';
import { makeRng, shuffle } from './rng.js';

const TYPES = Object.keys(QUESTION_TYPES);

// The format a mock follows: settings.mockFormat (from a tweak), else the
// pack's exam format, else settings.count split across the types the pack has.
export function mockFormat(pack, settings) {
  const s = normalizeSettings(settings ?? pack.settings, new Set(pack.topics.map((t) => t.id)));
  if (s.mockFormat.length) return s.mockFormat;
  if (pack.exam && pack.exam.format && pack.exam.format.length) return pack.exam.format;
  const pool = questionPool(pack, { ...s, types: { tf: 1, mc: 1, id: 1, order: 1 } });
  const available = Object.fromEntries(TYPES.map((t) => [t, pool.filter((q) => q.type === t).length]));
  const want = allocate(s.count, s.types, available);
  return TYPES.filter((t) => want[t] > 0).map((type) => ({ type, count: want[type] }));
}

// Returns {
//   kind: 'mock' | 'focus', format, seed,
//   sections: [{ type, label, count, questions }],   in the exam's order
//   questions: [...all questions, section by section],
//   short: [{ type, wanted, got }]   types the notes could not fill
// }
export function buildMock(pack, settings, opts = {}) {
  const s = normalizeSettings(settings ?? pack.settings, new Set(pack.topics.map((t) => t.id)));
  const format = opts.format || mockFormat(pack, s);
  const kind = opts.kind || 'mock';
  // A mock follows the exam format, so a type turned off for practice still
  // counts here; hidden topics stay hidden.
  let pool = questionPool(pack, { ...s, types: { tf: 1, mc: 1, id: 1, order: 1 } });
  if (opts.topics) pool = pool.filter((q) => opts.topics.includes(q.topic));
  const rng = makeRng(s.seed, kind);
  const focus = s.focus.length ? s.focus : pack.focus;
  const used = new Map();
  const taken = new Set();
  const sections = [];
  const short = [];
  for (const f of format) {
    const left = pool.filter((q) => q.type === f.type && !taken.has(q.id));
    const qs = shuffle(pickSpread(left, f.count, { focus: kind === 'mock' ? focus : [], rng, used }), rng);
    qs.forEach((q) => taken.add(q.id));
    if (qs.length < f.count) short.push({ type: f.type, wanted: f.count, got: qs.length });
    sections.push({ type: f.type, label: QUESTION_TYPES[f.type], count: qs.length, questions: qs });
  }
  return { kind, format, seed: s.seed, sections, questions: sections.flatMap((x) => x.questions), short };
}

// Focus topics are settings.focus, else pack.focus. Throws a friendly error
// when there are none, so the UI can ask the student to pick some.
export function buildFocusMock(pack, settings) {
  const s = normalizeSettings(settings ?? pack.settings, new Set(pack.topics.map((t) => t.id)));
  const topics = s.focus.length ? s.focus : pack.focus;
  if (!topics.length) throw new Error('Pick focus topics first.');
  return buildMock(pack, s, { kind: 'focus', topics });
}

// answers: { [questionId]: response } (or a Map). Unanswered counts as wrong.
// Returns {
//   correct, total, answered, percent,
//   byTopic: [{ topic, title, correct, total, percent }]  in pack order,
//   byType:  { tf: { correct, total }, ... }              only types present,
//   results: [{ id, topic, type, correct, answered, response }],
//   mistakes: [question ids answered wrong or skipped]
// }
export function score(questions, answers, pack) {
  const get = (id) => (answers instanceof Map ? answers.get(id) : answers ? answers[id] : undefined);
  const results = questions.map((q) => {
    const response = get(q.id);
    const answered = response != null && response !== '' && !(Array.isArray(response) && !response.length);
    return { id: q.id, topic: q.topic, type: q.type, correct: answered && checkAnswer(q, response), answered, response };
  });
  const tally = (list) => {
    const correct = list.filter((r) => r.correct).length;
    return { correct, total: list.length, percent: list.length ? Math.round((correct / list.length) * 100) : 0 };
  };
  const order = pack ? pack.topics.map((t) => t.id) : [];
  const topicIds = [...new Set(results.map((r) => r.topic))].sort((a, b) => idx(order, a) - idx(order, b));
  const title = (id) => (pack && (pack.topics.find((t) => t.id === id) || {}).title) || id;
  const byType = {};
  for (const t of TYPES) {
    const list = results.filter((r) => r.type === t);
    if (list.length) {
      const { correct, total } = tally(list);
      byType[t] = { correct, total };
    }
  }
  return {
    ...tally(results),
    answered: results.filter((r) => r.answered).length,
    byTopic: topicIds.map((topic) => ({ topic, title: title(topic), ...tally(results.filter((r) => r.topic === topic)) })),
    byType,
    results,
    mistakes: results.filter((r) => !r.correct).map((r) => r.id),
  };
}

function idx(order, id) {
  const i = order.indexOf(id);
  return i < 0 ? order.length : i;
}
