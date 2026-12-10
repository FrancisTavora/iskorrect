import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notesToPack } from '../js/generator.js';
import { questionPool, buildQuestions, checkAnswer, answerText, orderCorrectCount, allocate, answerVariants } from '../js/questions.js';
import { samples, NOW } from './helpers.js';

const packs = samples().map((s) => ({ name: s.name, pack: notesToPack(s.notes, { now: NOW }) }));
const with_ = (pack, extra) => ({ ...pack.settings, ...extra });

function checkShape(q) {
  assert.ok(q.id && q.topic && q.prompt, 'id, topic and prompt');
  assert.ok(typeof q.why === 'string');
  if (q.type === 'tf') assert.equal(typeof q.answer, 'boolean');
  if (q.type === 'mc') {
    assert.ok(q.options.length >= 3, 'mc has at least 3 options: ' + q.prompt);
    assert.ok(q.answer >= 0 && q.answer < q.options.length);
    assert.equal(new Set(q.options.map((o) => o.toLowerCase())).size, q.options.length, 'mc options are different: ' + q.prompt);
  }
  if (q.type === 'id') assert.ok(Array.isArray(q.answer) && q.answer.length >= 1);
  if (q.type === 'order') {
    assert.equal(q.options.length, q.items.length);
    assert.deepEqual([...q.answer].sort((a, b) => a - b), q.items.map((_, i) => i));
    assert.deepEqual(q.answer.map((k) => q.options[k]), q.items);
    assert.ok(q.answer.some((v, i) => v !== i), 'order is shown shuffled');
  }
}

for (const { name, pack } of packs) {
  test(`${name}: the bank has all 5 question types`, () => {
    const pool = questionPool(pack);
    const has = (fn) => pool.some(fn);
    assert.ok(has((q) => q.type === 'tf'), 'true or false');
    assert.ok(has((q) => q.type === 'mc'), 'multiple choice');
    assert.ok(has((q) => q.type === 'id' && q.kind === 'term'), 'identification');
    assert.ok(has((q) => q.type === 'id' && q.kind === 'fill' && q.prompt.includes('_____')), 'fill in the blank');
    assert.ok(has((q) => q.type === 'order'), 'ordering');
    assert.ok(pool.length >= 80, 'a big bank: ' + pool.length);
  });

  test(`${name}: every question is well formed, ids are unique`, () => {
    for (const diff of ['easy', 'normal', 'hard']) {
      const pool = questionPool(pack, with_(pack, { difficulty: diff }));
      pool.forEach(checkShape);
      assert.equal(new Set(pool.map((q) => q.id)).size, pool.length);
    }
  });

  test(`${name}: the right answer is always accepted`, () => {
    for (const q of questionPool(pack)) {
      const right = q.type === 'id' ? q.answer[0] : q.answer;
      assert.ok(checkAnswer(q, right), q.prompt);
      assert.ok(answerText(q));
    }
  });

  test(`${name}: same pack and seed give the exact same questions`, () => {
    assert.deepEqual(buildQuestions(pack), buildQuestions(JSON.parse(JSON.stringify(pack))));
    assert.deepEqual(questionPool(pack), questionPool(pack));
  });

  test(`${name}: a new seed reshuffles`, () => {
    const a = buildQuestions(pack, with_(pack, { seed: 1 }));
    const b = buildQuestions(pack, with_(pack, { seed: 2 }));
    assert.notDeepEqual(a.map((q) => q.id), b.map((q) => q.id));
  });

  test(`${name}: count, type weights and hidden topics are respected`, () => {
    assert.equal(buildQuestions(pack, with_(pack, { count: 25 })).length, 25);
    const onlyMc = buildQuestions(pack, with_(pack, { types: { tf: 0, mc: 1, id: 0, order: 0 }, count: 15 }));
    assert.equal(onlyMc.length, 15);
    assert.ok(onlyMc.every((q) => q.type === 'mc'));
    const hide = pack.topics[0].id;
    assert.ok(questionPool(pack, with_(pack, { hidden: [hide] })).every((q) => q.topic !== hide));
    const mixed = buildQuestions(pack, with_(pack, { count: 40 }));
    const tf = mixed.filter((q) => q.type === 'tf').length;
    const mc = mixed.filter((q) => q.type === 'mc').length;
    assert.ok(Math.abs(tf - mc) <= 1, 'equal weights give about equal counts');
    assert.equal(new Set(mixed.map((q) => q.topic)).size, pack.topics.length, 'every topic shows up');
  });

  test(`${name}: difficulty changes the questions`, () => {
    const easy = questionPool(pack, with_(pack, { difficulty: 'easy' }));
    const hard = questionPool(pack, with_(pack, { difficulty: 'hard' }));
    assert.ok(easy.filter((q) => q.type === 'mc' && q.kind !== 'authored').every((q) => q.options.length === 3));
    assert.ok(hard.filter((q) => q.type === 'mc' && q.kind !== 'authored').every((q) => q.options.length === 4));
    assert.ok(easy.filter((q) => q.type === 'id' && q.source === 'generated').every((q) => q.hint));
    assert.ok(hard.every((q) => !q.hint));
  });
}

test('focus topics show up about twice as often', () => {
  const { pack } = packs.find((p) => p.name === 'history-philippine-revolution');
  const focus = pack.topics[1].id;
  const count = (qs) => qs.filter((q) => q.topic === focus).length;
  const plain = buildQuestions(pack, with_(pack, { count: 40, focus: [] }));
  const focused = buildQuestions(pack, with_(pack, { count: 40, focus: [focus] }));
  assert.ok(count(focused) > count(plain), `${count(focused)} > ${count(plain)}`);
});

test('identification forgives case, accents, "the", and small typos', () => {
  const q = { type: 'id', answer: answerVariants('Deoxyribonucleic acid (DNA)') };
  for (const r of ['DNA', 'dna', 'deoxyribonucleic acid', 'Deoxyribonucleic Acid (DNA)', 'deoxyribonucleic acd']) assert.ok(checkAnswer(q, r), r);
  for (const r of ['RNA', '', 'acid']) assert.ok(!checkAnswer(q, r), r);
  assert.ok(checkAnswer({ type: 'id', answer: ['the Stroma'] }, 'stroma'));
  assert.ok(checkAnswer({ type: 'id', answer: ['Dapitan'] }, 'Dápitan'));
  assert.ok(!checkAnswer({ type: 'id', answer: ['1896'] }, '1897'), 'numbers must be exact');
  assert.ok(!checkAnswer({ type: 'id', answer: ['ATP'] }, 'ADP'), 'short answers must be exact');
});

test('tf, mc and order checking', () => {
  assert.ok(checkAnswer({ type: 'tf', answer: false }, false));
  assert.ok(checkAnswer({ type: 'tf', answer: true }, 'True'));
  assert.ok(!checkAnswer({ type: 'tf', answer: true }, undefined));
  assert.ok(checkAnswer({ type: 'mc', answer: 2 }, '2'));
  const o = { type: 'order', items: ['a', 'b', 'c'], options: ['c', 'a', 'b'], answer: [1, 2, 0] };
  assert.ok(checkAnswer(o, [1, 2, 0]));
  assert.ok(!checkAnswer(o, [2, 1, 0]));
  assert.equal(orderCorrectCount(o, [1, 0, 2]), 1);
});

test('allocate splits by weight and never over-asks', () => {
  assert.deepEqual(allocate(10, { tf: 1, mc: 1, id: 0, order: 1 }, { tf: 50, mc: 50, id: 50, order: 2 }), { tf: 4, mc: 4, order: 2 });
  assert.deepEqual(allocate(9, { tf: 2, mc: 1, id: 0, order: 0 }, { tf: 50, mc: 50, id: 0, order: 0 }), { tf: 6, mc: 3 });
  assert.deepEqual(allocate(100, { tf: 1, mc: 1, id: 1, order: 1 }, { tf: 3, mc: 2, id: 0, order: 1 }), { tf: 3, mc: 2, order: 1 });
});

test('authored questions keep their source and pass through', () => {
  const { pack } = packs.find((p) => p.name === 'cs-sorting');
  const pool = questionPool(pack);
  const authored = pool.filter((q) => q.kind === 'authored');
  assert.equal(authored.length, pack.questions.length);
  assert.ok(authored.some((q) => q.source === 'classmate'));
  const mc = authored.find((q) => q.type === 'mc');
  assert.equal(mc.options[mc.answer], 'O(n²)');
});
