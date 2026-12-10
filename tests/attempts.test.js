import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { notesToPack, buildMock, buildQuestions, score, checkAnswer } from '../js/engine.js';
import { makeAttempt, addAttempt, seeIt, fmtTime, MAX_ATTEMPTS } from '../js/attempts.js';

const samples = readdirSync(new URL('../samples/', import.meta.url)).filter((f) => f.endsWith('.md'));
const pack = (f) => notesToPack(readFileSync(new URL('../samples/' + f, import.meta.url), 'utf8'));

for (const f of samples) {
  test('full mock from ' + f + ' is scored and the topic breakdown adds up', () => {
    const p = pack(f);
    const mock = buildMock(p);
    const answers = {};
    mock.questions.forEach((q, i) => { if (i % 2 === 0) answers[q.id] = q.type === 'tf' ? q.answer : q.type === 'mc' ? q.answer : q.type === 'order' ? q.answer : q.answer[0]; });
    const r = score(mock.questions, answers, p);
    assert.equal(r.total, mock.questions.length);
    assert.equal(r.byTopic.reduce((a, t) => a + t.total, 0), r.total);
    assert.equal(r.byTopic.reduce((a, t) => a + t.correct, 0), r.correct);
    assert.ok(r.correct > 0);
  });
  test('seeIt works for every mistake in ' + f, () => {
    const p = pack(f);
    for (const q of buildQuestions(p, { ...p.settings, count: 60 })) {
      const s = seeIt(p, q);
      assert.ok(s === null || ['steps', 'term', 'fact', 'text'].includes(s.kind), q.src);
      if (s?.kind === 'steps') assert.ok(s.highlight.every((i) => i >= 0 && i < s.items.length));
    }
  });
}

test('attempt history keeps newest first, caps the list and keeps other keys', () => {
  const p = pack(samples[0]);
  const qs = buildQuestions(p);
  const r = score(qs, {}, p);
  let prog = { cards: { a: 1 } };
  for (let i = 0; i < MAX_ATTEMPTS + 5; i++) prog = addAttempt(prog, makeAttempt(r, { mode: 'practice', seconds: i }, new Date(2026, 0, 1, 0, 0, i)));
  assert.equal(prog.attempts.length, MAX_ATTEMPTS);
  assert.equal(prog.attempts[0].seconds, MAX_ATTEMPTS + 4);
  assert.deepEqual(prog.cards, { a: 1 });
});

test('fmtTime', () => { assert.equal(fmtTime(65), '1:05'); assert.equal(fmtTime(0), '0:00'); });
test('checkAnswer is what the UI relies on for order', () => {
  const p = pack('biology-photosynthesis.md');
  const q = buildQuestions(p, { ...p.settings, count: 80 }).find((x) => x.type === 'order');
  assert.ok(checkAnswer(q, q.answer));
});
