import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mulberry32, makeRng, shuffle, pick, hashString, hashId } from '../js/rng.js';

test('same seed gives the same sequence', () => {
  const a = mulberry32(42);
  const b = mulberry32(42);
  for (let i = 0; i < 20; i++) assert.equal(a(), b());
});

test('numbers are in [0, 1)', () => {
  const r = makeRng(7);
  for (let i = 0; i < 1000; i++) {
    const x = r();
    assert.ok(x >= 0 && x < 1);
  }
});

test('makeRng mixes parts into one seed', () => {
  assert.equal(makeRng(1, 'mock')(), makeRng(1, 'mock')());
  assert.notEqual(makeRng(1, 'mock')(), makeRng(1, 'practice')());
  assert.notEqual(makeRng(1, 'mock')(), makeRng(2, 'mock')());
});

test('shuffle is a seeded permutation and does not touch the input', () => {
  const arr = Array.from({ length: 30 }, (_, i) => i);
  const a = shuffle(arr, 5);
  assert.deepEqual(a, shuffle(arr, 5));
  assert.notDeepEqual(a, shuffle(arr, 6));
  assert.deepEqual([...a].sort((x, y) => x - y), arr);
  assert.equal(arr[0], 0);
});

test('pick returns one item or n different items', () => {
  const arr = ['a', 'b', 'c', 'd'];
  assert.ok(arr.includes(pick(arr, 3)));
  const three = pick(arr, 3, 3);
  assert.equal(new Set(three).size, 3);
  assert.equal(pick([], 1), undefined);
});

test('hashString and hashId are stable', () => {
  assert.equal(hashString('iskorrect'), hashString('iskorrect'));
  assert.notEqual(hashString('a'), hashString('b'));
  assert.match(hashId('x', 'p-'), /^p-[0-9a-z]{7,}$/);
});
