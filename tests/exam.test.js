import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notesToPack } from '../js/generator.js';
import { buildMock, buildFocusMock, mockFormat, score } from '../js/exam.js';
import { checkAnswer } from '../js/questions.js';
import { normalizePack } from '../js/schema.js';
import { samples, NOW } from './helpers.js';

const packs = samples().map((s) => ({ name: s.name, pack: notesToPack(s.notes, { now: NOW }) }));

for (const { name, pack } of packs) {
  test(`${name}: mock matches the exam format exactly`, () => {
    const m = buildMock(pack);
    assert.deepEqual(m.short, []);
    assert.deepEqual(m.sections.map((s) => ({ type: s.type, count: s.count })), pack.exam.format);
    for (const s of m.sections) assert.ok(s.questions.every((q) => q.type === s.type));
    assert.equal(m.questions.length, pack.exam.format.reduce((a, f) => a + f.count, 0));
    assert.equal(new Set(m.questions.map((q) => q.id)).size, m.questions.length, 'no repeats');
  });

  test(`${name}: mock is the same for the same seed, different for a new one`, () => {
    assert.deepEqual(buildMock(pack), buildMock(pack));
    assert.notDeepEqual(buildMock(pack).questions.map((q) => q.id), buildMock(pack, { ...pack.settings, seed: 9 }).questions.map((q) => q.id));
  });

  test(`${name}: a perfect mock scores 100 and topic counts add up`, () => {
    const m = buildMock(pack);
    const answers = Object.fromEntries(m.questions.map((q) => [q.id, q.type === 'id' ? q.answer[0] : q.answer]));
    const r = score(m.questions, answers, pack);
    assert.equal(r.correct, m.questions.length);
    assert.equal(r.percent, 100);
    assert.deepEqual(r.mistakes, []);
    assert.equal(r.byTopic.reduce((a, t) => a + t.total, 0), r.total);
    assert.equal(Object.values(r.byType).reduce((a, t) => a + t.total, 0), r.total);
  });
}

test('settings.mockFormat overrides the pack format, and works with types off', () => {
  const { pack } = packs[0];
  const m = buildMock(pack, { ...pack.settings, types: { tf: 0, mc: 1, id: 1, order: 1 }, mockFormat: [{ type: 'tf', count: 20 }, { type: 'mc', count: 10 }] });
  assert.deepEqual(m.sections.map((s) => [s.type, s.count]), [['tf', 20], ['mc', 10]]);
});

test('no exam format: falls back to settings.count across types', () => {
  const pack = { ...packs[0].pack, exam: { date: '', format: [] } };
  const f = mockFormat(pack, { ...pack.settings, count: 20 });
  assert.equal(f.reduce((a, x) => a + x.count, 0), 20);
  assert.equal(buildMock(pack, { ...pack.settings, count: 20 }).questions.length, 20);
});

test('focus mock uses focus topics only, and asks for them when missing', () => {
  const { pack } = packs.find((p) => p.name === 'biology-photosynthesis');
  assert.ok(pack.focus.length);
  const m = buildFocusMock(pack);
  assert.equal(m.kind, 'focus');
  assert.ok(m.questions.length > 0);
  assert.ok(m.questions.every((q) => pack.focus.includes(q.topic)));
  const other = packs.find((p) => p.name === 'history-philippine-revolution').pack;
  assert.throws(() => buildFocusMock(other), /focus topics/);
  const viaSettings = buildFocusMock(other, { ...other.settings, focus: [other.topics[2].id] });
  assert.ok(viaSettings.questions.every((q) => q.topic === other.topics[2].id));
});

test('when the notes are too thin, the mock says what is short', () => {
  const tiny = normalizePack({ topics: [{ title: 'A', terms: [{ term: 'Alpha', def: 'the first letter' }, { term: 'Beta', def: 'the second letter' }] }], exam: { format: [{ type: 'tf', count: 10 }, { type: 'order', count: 1 }] } });
  const m = buildMock(tiny);
  assert.deepEqual(m.short, [{ type: 'tf', wanted: 10, got: 4 }, { type: 'order', wanted: 1, got: 0 }]);
});

test('score: wrong and skipped answers count as mistakes', () => {
  const { pack } = packs[1];
  const m = buildMock(pack);
  const [a, b, c] = m.questions;
  const answers = new Map([[a.id, a.type === 'id' ? a.answer[0] : a.answer]]);
  if (b.type === 'tf') answers.set(b.id, !b.answer);
  const r = score([a, b, c], answers, pack);
  assert.equal(r.total, 3);
  assert.equal(r.correct, 1);
  assert.equal(r.percent, 33);
  assert.deepEqual(r.mistakes, [b.id, c.id]);
  assert.equal(r.results[2].answered, false);
  assert.ok(checkAnswer(a, answers.get(a.id)));
  assert.ok(r.byTopic.every((t) => t.title));
});
