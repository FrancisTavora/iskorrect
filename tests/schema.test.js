import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePack, normalizeSettings, extractJson, DEFAULT_SETTINGS } from '../js/schema.js';

const base = (extra = {}) => ({ title: 'T', topics: [{ title: 'Cells' }, { title: 'Energy' }], ...extra });

test('order questions stay order questions (bug fix)', () => {
  const p = normalizePack(base({ questions: [{ type: 'order', topic: 'Cells', prompt: 'Order these', items: ['one', 'two', 'three'] }] }));
  assert.equal(p.questions.length, 1);
  assert.equal(p.questions[0].type, 'order');
  assert.deepEqual(p.questions[0].items, ['one', 'two', 'three']);
});

test('order questions accept chatbot shapes', () => {
  const p = normalizePack(base({
    questions: [
      { type: 'order', prompt: 'A', options: ['c', 'a', 'b'], answer: [1, 2, 0] },
      { type: 'order', prompt: 'B', options: ['x', 'y'], answer: ['y', 'x'] },
      { type: 'order', prompt: 'C', options: ['only'] },
    ],
  }));
  assert.deepEqual(p.questions.map((q) => q.items), [['a', 'b', 'c'], ['y', 'x']]);
});

test('mc answers can be an index, a letter or the option text', () => {
  const p = normalizePack(base({
    questions: [
      { type: 'mc', prompt: 'A', options: ['x', 'y', 'z'], answer: 2 },
      { type: 'mc', prompt: 'B', options: ['x', 'y', 'z'], answer: 'b' },
      { type: 'mc', prompt: 'C', options: ['x', 'y', 'z'], answer: 'Z' },
      { type: 'mc', prompt: 'D', options: ['x', 'y'], answer: 'nope' },
    ],
  }));
  assert.deepEqual(p.questions.map((q) => q.answer), [2, 1, 2]);
});

test('questions point at topics by id, slug or title', () => {
  const p = normalizePack(base({ questions: [{ type: 'tf', topic: 'Energy', prompt: 'x', answer: 'true' }, { type: 'tf', topic: 'cells', prompt: 'y', answer: 'F' }] }));
  assert.deepEqual(p.questions.map((q) => [q.topic, q.answer]), [['energy', true], ['cells', false]]);
});

test('duplicate topic titles get unique ids', () => {
  const p = normalizePack({ topics: [{ title: 'Intro' }, { title: 'Intro' }] });
  assert.equal(new Set(p.topics.map((t) => t.id)).size, 2);
});

test('same input gives the same pack id; opts.now stamps the dates', () => {
  const a = normalizePack(base(), { now: '2026-01-01T00:00:00.000Z' });
  const b = normalizePack(base(), { now: '2026-01-01T00:00:00.000Z' });
  assert.deepEqual(a, b);
  assert.equal(a.created, '2026-01-01T00:00:00.000Z');
});

test('settings are cleaned', () => {
  const s = normalizeSettings({ types: { tf: 0, mc: 'x', id: 2 }, difficulty: 'insane', count: 9999, feedback: 'end', focus: ['cells', 'nope'], mockFormat: [{ type: 'tf', count: '5' }, { type: 'essay', count: 3 }], seed: 3.7 }, new Set(['cells']));
  assert.deepEqual(s.types, { tf: 0, mc: 1, id: 2, order: 1 });
  assert.equal(s.difficulty, 'normal');
  assert.equal(s.count, 500);
  assert.equal(s.feedback, 'end');
  assert.deepEqual(s.focus, ['cells']);
  assert.deepEqual(s.mockFormat, [{ type: 'tf', count: 5 }]);
  assert.equal(s.seed, 3);
  assert.deepEqual(normalizeSettings(undefined), { ...DEFAULT_SETTINGS, types: { ...DEFAULT_SETTINGS.types } });
});

test('exam format drops unknown types and zero counts', () => {
  const p = normalizePack(base({ exam: { format: [{ type: 'tf', count: 10 }, { type: 'mc', count: 0 }, { type: 'essay', count: 2 }, { type: 'order', count: 3 }] } }));
  assert.deepEqual(p.exam.format, [{ type: 'tf', count: 10 }, { type: 'order', count: 3 }]);
});

test('settings with a skipped topic work with a list of topic ids too', () => {
  // Custom quiz and Mock exam pass a list; this used to throw once a topic was skipped
  const s = normalizeSettings({ hidden: ['heaps', 'gone'], focus: ['stacks'] }, ['stacks', 'heaps']);
  assert.deepEqual([s.hidden, s.focus], [['heaps'], ['stacks']]);
});

test('extractJson pulls JSON out of chatbot prose', () => {
  assert.equal(extractJson('Sure! ```json\n{"a":1}\n``` Hope it helps'), '{"a":1}');
  assert.equal(extractJson('Here: {"a":{"b":2}} done'), '{"a":{"b":2}}');
  assert.throws(() => extractJson('no json here'), /No JSON/);
});

test('hopeless input throws a friendly error', () => {
  assert.throws(() => normalizePack(null), /not a reviewer pack/);
  assert.throws(() => normalizePack({ topics: [] }), /no topics/);
});
