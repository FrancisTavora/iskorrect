import test from 'node:test';
import assert from 'node:assert/strict';
import { samples, NOW } from './helpers.js';
import { notesToPack, score, checkAnswer } from '../js/engine.js';
import { levelOf, topicLevels, recordResults, missedOf, quickQuiz, nextStep, newSession, sessionOf, doneCount, isAnswered, countLevels, weakestFirst, countdown, daysUntil, QUICK, KEEP, MAX_MISSED } from '../js/mastery.js';

const packs = samples().map((s) => notesToPack(s.notes, { now: NOW }));
const pack = packs[0];
const rightAnswer = (q) => (q.type === 'id' ? q.answer[0] : q.answer);
const wrongAnswer = (q) => (q.type === 'tf' ? !q.answer : q.type === 'mc' ? (q.answer + 1) % q.options.length : q.type === 'order' ? [...q.answer].reverse() : 'zzzz');
const take = (p, prog, qs, pick) => {
  const answers = Object.fromEntries(qs.map((q) => [q.id, pick(q)]));
  return recordResults(p, prog, qs, score(qs, answers, p).results);
};

test('levels follow the latest answers', () => {
  assert.equal(levelOf(''), 'new');
  assert.equal(levelOf('0'), 'weak');
  assert.equal(levelOf('1'), 'ok'); // one lucky answer is not "strong"
  assert.equal(levelOf('1111'), 'strong');
  assert.equal(levelOf('0111'), 'ok');
});

test('a quick quiz has 10 different questions from covered topics only', () => {
  for (const p of packs) {
    const hidden = p.topics[0].id;
    const q = { ...p, settings: { ...p.settings, hidden: [hidden] } };
    const quiz = quickQuiz(q, {});
    assert.equal(quiz.length, QUICK);
    assert.equal(new Set(quiz.map((x) => x.id)).size, QUICK);
    assert.ok(quiz.every((x) => x.topic !== hidden));
    assert.deepEqual(quickQuiz(q, {}), quiz, 'same turn, same quiz');
    assert.notDeepEqual(quickQuiz(q, {}, { turn: 1 }).map((x) => x.id), quiz.map((x) => x.id));
  }
});

test('a topic quiz stays on its topic, and types turned off stay off', () => {
  const p = { ...pack, settings: { ...pack.settings, types: { tf: 0, mc: 1, id: 0, order: 0 } } };
  const quiz = quickQuiz(p, {}, { topic: p.topics[1].id });
  assert.ok(quiz.length > 0);
  assert.ok(quiz.every((q) => q.topic === p.topics[1].id && q.type === 'mc'));
});

test('weak topics come up more than strong ones', () => {
  const [a, b, ...rest] = pack.topics.map((t) => t.id);
  const topics = { [a]: '0000', [b]: '111111' };
  for (const id of rest) topics[id] = '1111';
  let weak = 0, strong = 0;
  for (let turn = 0; turn < 30; turn++) for (const q of quickQuiz(pack, { topics }, { turn })) { if (q.topic === a) weak++; if (q.topic === b) strong++; }
  assert.ok(weak > strong * 1.5, weak + ' vs ' + strong);
});

test('wrong answers go on the pile and a right one takes them off', () => {
  const quiz = quickQuiz(pack, {});
  assert.ok(quiz.every((q) => checkAnswer(q, rightAnswer(q)) && !checkAnswer(q, wrongAnswer(q))));
  const p1 = take(pack, { written: { 0: 'keep' } }, quiz, wrongAnswer);
  assert.equal(missedOf(pack, p1).length, quiz.length);
  assert.deepEqual(p1.written, { 0: 'keep' });
  assert.equal(nextStep(pack, p1).kind, 'missed');
  const p2 = take(pack, p1, missedOf(pack, p1), rightAnswer);
  assert.equal(missedOf(pack, p2).length, 0);
});

test('questions never reached change nothing, "I don’t know" counts as wrong', () => {
  const quiz = quickQuiz(pack, {}).slice(0, 2);
  const res = score(quiz, {}, pack).results;
  const none = recordResults(pack, {}, quiz, res);
  assert.equal(missedOf(pack, none).length, 0);
  assert.deepEqual(none.topics, {});
  assert.equal(missedOf(pack, recordResults(pack, {}, quiz, res.map((r) => ({ ...r, skipped: true })))).length, 2);
});

test('memory stays small', () => {
  let prog = {};
  for (let turn = 0; turn < 40; turn++) prog = take(pack, prog, quickQuiz(pack, prog, { turn }), wrongAnswer);
  assert.ok(prog.missed.length <= MAX_MISSED);
  assert.ok(Object.values(prog.topics).every((s) => s.length <= KEEP));
});

test('scores from before topics were tracked still count', () => {
  const id = pack.topics[0].id;
  const old = { attempts: [{ percent: 25, byTopic: [{ topic: id, correct: 5, total: 20 }] }] };
  const t = topicLevels(pack, old).find((x) => x.id === id);
  assert.equal(t.level, 'weak');
  assert.equal(t.percent, 25);
  assert.equal(weakestFirst(topicLevels(pack, old))[0].id, id);
});

test('next step goes: first quiz, continue, weakest topic, untried, mock', () => {
  assert.equal(nextStep(pack, {}).kind, 'first');
  const session = newSession({ mode: 'quick', questions: quickQuiz(pack, {}) });
  assert.deepEqual(nextStep(pack, { session }), { kind: 'resume', done: 0, total: 10, mode: 'quick', title: '' });
  const levels = topicLevels(pack, {});
  const all = (s) => Object.fromEntries(levels.map((t) => [t.id, s]));
  assert.equal(nextStep(pack, { topics: { ...all('1111'), [levels[1].id]: '000' } }).topic, levels[1].id);
  assert.equal(nextStep(pack, { topics: { [levels[0].id]: '1111' } }).kind, levels.length > 1 ? 'new' : 'mock');
  assert.equal(nextStep(pack, { topics: all('1111') }).kind, 'mock');
  assert.equal(countLevels(topicLevels(pack, { topics: all('1111') })).strong, levels.length);
});

test('a saved quiz survives JSON and counts what is done', () => {
  const s = JSON.parse(JSON.stringify(newSession({ mode: 'quick', questions: quickQuiz(pack, {}) })));
  s.answers[s.questions[0].id] = rightAnswer(s.questions[0]);
  s.locked.push(s.questions[0].id, s.questions[1].id);
  assert.equal(doneCount(sessionOf({ session: s })), 2);
  assert.equal(sessionOf({}), null);
  assert.equal(isAnswered({ answer: [0, 1, 2] }, [0]), false);
});

test('exam countdown', () => {
  const now = new Date(2026, 11, 26, 23, 30);
  assert.equal(countdown('2026-12-26', now), 'Exam today');
  assert.equal(countdown('2026-12-27', now), 'Exam tomorrow');
  assert.equal(countdown('2027-01-02', now), 'Exam in 7 days');
  assert.equal(countdown('2026-12-20', now), '');
  assert.equal(daysUntil('soon', now), null);
});

test('an old mock that was mostly skipped does not make every topic weak', () => {
  const id = pack.topics[0].id;
  const old = { attempts: [{ answered: 4, total: 40, percent: 2, byTopic: [{ topic: id, correct: 1, total: 10 }] }] };
  assert.equal(topicLevels(pack, old).find((x) => x.id === id).level, 'new');
});

test('a reviewer that is only a past exam sends you to the exam', () => {
  const p = { ...pack, exams: [{ id: 'e1' }], topics: [{ ...pack.topics[0], terms: [], facts: [], steps: [], traps: [] }], questions: [] };
  assert.equal(nextStep(p, {}).kind, 'exam');
});
