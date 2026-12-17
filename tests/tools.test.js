// The tools' logic, checked on worked exam examples (CS 20 style problems).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/tools/logic.js';

test('resistor networks', () => {
  assert.equal(L.resistance(L.parseR('100 | (100 + 100|100)')), 60);
  const steps = [];
  L.resistance(L.parseR('1k + 1k'), steps);
  assert.deepEqual(steps.map((s) => [s.kind, s.result]), [['series', 2000]]);
  assert.throws(() => L.parseR('100 + '), /expected a number/);
  assert.throws(() => L.parseR('(100'), /missing \)/);
});

test('base conversion with steps', () => {
  const r = L.convertBase('15203', 6, 5);
  assert.equal(r.decimal, 2451);
  assert.equal(r.out, '34301');
  assert.deepEqual(r.divisions.map((d) => d.r), [1, 0, 3, 4, 3]);
  assert.equal(L.convertBase('11011000.01001101', 2, 10).out, '216.30078125');
  assert.throws(() => L.convertBase('19', 8, 10), /not valid in base 8/);
});

test('K-map: BCD prime detector with dont-cares', () => {
  const k = L.kmapSolve(4, [2, 3, 5, 7], [10, 11, 12, 13, 14, 15]);
  assert.equal(k.sop, 'B′C + BD');
  assert.equal(k.pos, '(B + C)(B′ + D)');
  assert.throws(() => L.kmapSolve(3, [9]), /out of range/);
});

test('truth tables', () => {
  const t = L.truthTable("AB' + A'C");
  assert.deepEqual(t.vars, ['A', 'B', 'C']);
  assert.deepEqual(t.ones, [1, 3, 4, 5]);
  assert.deepEqual(L.truthTable('A ^ B').ones, [1, 2]);
});

test('flip-flop simulator', () => {
  const q1 = L.runFlipFlops([{ t: 'JK', a: '1', b: '1' }, { t: 'D', a: "Q2'" }, { t: 'JK', a: 'Q2', b: 'Q1' }], '111', 3);
  assert.deepEqual(q1.map((r) => r.after), ['000', '110', '001']);
  const q2 = L.runFlipFlops([{ t: 'JK', a: '1', b: '0' }, { t: 'D', a: 'Q2' }, { t: 'JK', a: 'Q2', b: 'Q1' }], '011', 4);
  assert.deepEqual(q2.map((r) => r.after), ['100', '111', '110', '111']);
  const cnt = L.runFlipFlops([{ t: 'T', a: 'Q1Q0' }, { t: 'T', a: 'Q0' }, { t: 'T', a: '1' }], '000', 8);
  assert.deepEqual(cnt.map((r) => parseInt(r.after, 2)), [1, 2, 3, 4, 5, 6, 7, 0]);
  assert.throws(() => L.runFlipFlops([{ t: 'D', a: 'Q2' }, { t: 'D', a: 'Q2' }, { t: 'D', a: 'Q2' }], '12', 3), /3 bits/);
});

test('pattern detector', () => {
  const d = L.buildDetector('10011', true);
  assert.equal(L.runDetector(d, '100110011', false).out, '000010001');
  assert.equal(L.runDetector(d, '100110011', true).out, '000010001');
  const no = L.buildDetector('101', false);
  assert.equal(L.runDetector(no, '10101', true).out, '00100', 'no overlap: the last 1 is not reused');
  assert.equal(L.runDetector(L.buildDetector('101', true), '10101', true).out, '00101');
});
