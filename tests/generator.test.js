import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { notesToPack, parseFormat, parseDefinition } from '../js/generator.js';
import { samples, NOW } from './helpers.js';

for (const s of samples()) {
  test(`${s.name}: matches its fixture`, () => {
    const pack = notesToPack(s.notes, { now: NOW });
    const fixture = JSON.parse(readFileSync(s.fixturePath, 'utf8'));
    assert.deepEqual(pack, fixture, 'If this change is intended, run: node tests/update-fixtures.mjs');
  });

  test(`${s.name}: same notes give the same pack`, () => {
    const a = notesToPack(s.notes, { now: NOW });
    const b = notesToPack(s.notes, { now: NOW });
    assert.deepEqual(a, b);
    assert.equal(notesToPack(s.notes).id, a.id);
  });

  test(`${s.name}: reads topics, terms, steps, traps, exam format and an essay`, () => {
    const p = notesToPack(s.notes);
    assert.ok(p.topics.length >= 4);
    assert.ok(p.subject);
    assert.ok(p.exam.format.length >= 3);
    assert.ok(p.essays.length >= 1 && p.essays[0].checklist.length >= 2 && p.essays[0].model);
    assert.ok(p.topics.every((t) => t.tldr && !t.tldrAuto), 'every sample topic has a TL;DR');
    assert.ok(p.topics.some((t) => t.steps.length));
    assert.ok(p.topics.some((t) => t.traps.length));
    assert.ok(p.questions.some((q) => q.source === 'classmate'));
    assert.ok(p.questions.some((q) => q.source === 'author' && q.type === 'mc'));
    assert.ok(p.topics.every((t) => !('cards' in t)));
  });
}

test('focus line picks topics by loose title match', () => {
  const p = notesToPack('Focus: calvin, light reactions\n## Light-dependent reactions\nLight splits water into oxygen and hydrogen ions.\n## Calvin cycle\nThe Calvin cycle builds sugar from carbon dioxide.');
  assert.deepEqual(p.focus, ['calvin-cycle']);
  const q = notesToPack('Focus: Calvin cycle and light-dependent reactions\n## Light-dependent reactions\nLight splits water into oxygen and hydrogen ions.\n## Calvin cycle\nThe Calvin cycle builds sugar from carbon dioxide.');
  assert.deepEqual(q.focus, ['calvin-cycle', 'light-dependent-reactions']);
});

test('repeated headings get unique topic ids and keep their own questions', () => {
  const p = notesToPack('## Review\nQ: One? A: yes thing\n## Review\nQ: Two? A: other thing');
  assert.deepEqual(p.topics.map((t) => t.id), ['review', 'review-2']);
  assert.deepEqual(p.questions.map((q) => q.topic), ['review', 'review-2']);
});

test('classmate questions are marked as such', () => {
  const p = notesToPack('## A\nClassmate: What is 2+2? A: 4\nQ: What is 3+3? A: 6');
  assert.deepEqual(p.questions.map((q) => q.source), ['classmate', 'author']);
});

test('numbered lists become steps, Q/A with options becomes mc', () => {
  const p = notesToPack('## Loop\nHow to loop:\n1. Start\n2. Check\n3. Repeat\n\nQ: Pick one\na) x\nb) y *\nc) z');
  assert.deepEqual(p.topics[0].steps, [{ title: 'How to loop', items: ['Start', 'Check', 'Repeat'] }]);
  assert.deepEqual(p.questions[0].options, ['x', 'y', 'z']);
  assert.equal(p.questions[0].answer, 1);
});

test('parseFormat understands common spellings', () => {
  assert.deepEqual(parseFormat('Exam: 20 TF 15 MC'), [{ type: 'tf', count: 20 }, { type: 'mc', count: 15 }]);
  assert.deepEqual(parseFormat('10 true or false, 5 identification, 3 fill in the blanks, 2 ordering'), [
    { type: 'tf', count: 10 }, { type: 'id', count: 5 }, { type: 'id', count: 3 }, { type: 'order', count: 2 },
  ]);
});

test('parseDefinition skips ordinary sentences', () => {
  assert.deepEqual(parseDefinition('Stroma: the fluid in the chloroplast'), { term: 'Stroma', def: 'the fluid in the chloroplast' });
  assert.equal(parseDefinition('The cycle must turn 6 times to make one glucose.'), null);
});

test('empty notes throw a friendly error', () => {
  assert.throws(() => notesToPack('   '), /Nothing to review/);
});
