import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/solve/methods.js';
import * as J from '../js/solve/java.js';
import { makeRng } from '../js/rng.js';
import { skillsFor, toolsFor, cardsFor, solveQuestions, coreQuestions, detect, nextState, bairstow } from '../js/solve/skills.js';
import { matchCoverage, readCoverage } from '../js/coverage.js';
import { parseFormat } from '../js/generator.js';
import { checkAnswer, questionPool } from '../js/questions.js';
import { analyzeDoc } from '../js/docparse.js';
import { normalizePack } from '../js/schema.js';
import { findSheet, cutSheet } from '../js/pdflines.js';
import { strictFact, flipped, tablesOf } from '../js/quality.js';

// Everything here is made up. Never add text from real course files.
const topic = (id, title, body = '', more = {}) => ({ id, title, tldr: '', body, terms: [], facts: [], steps: [], edgeCases: [], remember: [], traps: [], ...more });
const last = (a) => a[a.length - 1];

test('sorting agrees with the built-in sort for every method', () => {
  const rng = makeRng('sorts');
  for (const algo of Object.keys(M.SORTS)) for (let k = 0; k < 20; k++) {
    const a = Array.from({ length: 2 + Math.floor(rng() * 9) }, () => Math.floor(rng() * 30));
    const r = M.sortSteps(algo, a);
    assert.deepEqual(r.sorted, [...a].sort((x, y) => x - y), algo + ' on ' + a);
  }
});

test('heaps stay heaps', () => {
  const rng = makeRng('heaps');
  for (const kind of ['max', 'min']) for (let k = 0; k < 20; k++) {
    const a = Array.from({ length: 1 + Math.floor(rng() * 10) }, () => Math.floor(rng() * 99));
    const { heap } = M.heapSteps(kind, 'build', a);
    assert.ok(M.isHeap(kind, heap));
    assert.deepEqual([...heap].sort(), [...a].sort());
  }
});

test('root finding ends at the root', () => {
  for (const [method, v] of [['bisection', { a: 1, b: 2 }], ['falsepos', { a: 1, b: 2 }], ['newton', { a: 2 }], ['secant', { a: 1, b: 2 }]]) {
    const r = M.rootSteps(method, { f: 'x^2 - 3', n: 25, ...v });
    assert.match(JSON.stringify(last(r.frames)), /1\.732/, method);
  }
});

test('decoder and multiplexer: the MUX gives back the same function', () => {
  const rng = makeRng('mux');
  for (let k = 0; k < 60; k++) {
    const vars = ['A', 'B', 'C', 'D'].slice(0, 2 + (k % 3));
    const n = vars.length;
    const ones = Array.from({ length: 1 << n }, (_, m) => m).filter(() => rng() < 0.5);
    const via = vars[Math.floor(rng() * n)];
    const r = M.blockSteps(vars, ones, via);
    for (let m = 0; m < 1 << n; m++) {
      const v = Object.fromEntries(vars.map((x, i) => [x, (m >> (n - 1 - i)) & 1]));
      const d = r.data[parseInt(r.sel.map((x) => v[x]).join(''), 2)];
      const out = d === '0' || d === '1' ? +d : d === via ? v[via] : 1 - v[via];
      assert.equal(out, +ones.includes(m), `${vars} ${ones} ${via} row ${m}`);
    }
  }
  assert.throws(() => M.blockSteps(['A', 'B'], [4], 'A'));
  assert.throws(() => M.blockSteps(['A', 'B'], [1], 'C'));
});

test('skills are found by what the lessons teach, also under a sub-heading', () => {
  const ids = (t) => skillsFor(t).map((x) => x.skill.id);
  assert.deepEqual(ids([topic('a', 'Merge sort')]), ['sort-merge']);
  assert.ok(ids([topic('a', 'Area rules', "### Simpson's rule\nUses three points.")]).includes('simpson'));
  assert.deepEqual(ids([topic('a', 'Tides', 'The moon pulls on the sea.')]), []);
  assert.deepEqual(toolsFor([topic('a', 'Decoders'), topic('b', 'Multiplexers')]).map((t) => [t.tool, t.presets.length]), [['blocks', 2]]);
  assert.ok(cardsFor([topic('a', 'Half adder')]).some((c) => /A ⊕ B/.test(c.def)));
});

test('computed problems: the right answer is never also a wrong choice', () => {
  const found = skillsFor(['Heaps max-heap', 'Merge sort', 'Quicksort', 'Bisection method root', 'Combinational circuits decoder', 'Adders', 'Subtractors', 'Decoders', 'Multiplexers', 'Encoders binary', 'Magnitude comparators', 'Parity checker', 'Demultiplexers'].map((t, i) => topic('t' + i, t)));
  assert.ok(found.length >= 13);
  for (let s = 0; s < 60; s++) for (const q of solveQuestions(found, (...k) => makeRng(s, ...k), { hard: s % 2 === 1 })) {
    assert.doesNotMatch(JSON.stringify(q), /NaN|undefined|Infinity/);
    if (q.type !== 'mc') continue;
    assert.ok(q.wrong.length >= 2 && !q.wrong.includes(q.right) && new Set(q.wrong).size === q.wrong.length, q.prompt);
  }
  for (const q of coreQuestions(found)) if (q.type === 'mc') assert.ok(!q.wrong.includes(q.right));
});

test('typed numbers: sign matters, rounding does not', () => {
  const q = { type: 'id', kind: 'solve', answer: ['-1.1403'] };
  for (const ok of ['-1.1403', '−1.14', '-1.140']) assert.ok(checkAnswer(q, ok), ok);
  for (const no of ['1.1403', '-1.2', '-1', '']) assert.ok(!checkAnswer(q, no), no);
});

const pages = (t, file, n, unit = '') => ({ ...t, pages: `${file}, slides ${n}`, ...(unit ? { unit } : {}) });
test('coverage: chapters by number, by name, and files numbered another way', () => {
  const t = [
    pages(topic('plan', 'Planning a garden'), '5.1 - Plan.pdf', '1–4', 'Chapter 5: Planning'),
    pages(topic('soil', 'Soil'), '6.1 - Soil.pdf', '1–4', 'Chapter 7: Basics'),
    pages(topic('garden', 'Garden basics'), '6.1 - Soil.pdf', '5–8', 'Chapter 7: Basics'),
    pages(topic('trees', 'Trees'), '9.1 - Trees.pdf', '1–4', 'Chapter 9: Trees'),
  ];
  assert.deepEqual(matchCoverage('Coverage: Chapters 5 and 6 – Garden basics\nExam Type: 15-item Multiple Choice', t).ids, ['plan', 'soil', 'garden']);
  assert.deepEqual(matchCoverage('Coverage: Chapter 4 (Trees)', t).ids, ['trees'], 'the name beats a number that fits nothing');
  assert.ok(!readCoverage('Coverage: Trees\nExam Type: 15-item Multiple Choice').some((c) => /multiple/i.test(c.text)));
});

test('exam format out of an announcement', () => {
  assert.deepEqual(parseFormat('Exam Type: 15-item Multiple Choice').map((f) => [f.type, f.count]), [['mc', 15]]);
});

const line = (text, top, o = {}) => ({ text, x: 40, x2: 40 + text.length * 6, top, bottom: top + 24, size: 24, font: 'a', ...o });
const slide = (n, lines) => ({ n, width: 720, height: 540, lines });
test('slides: a sub-point that appears later goes under its own bullet', () => {
  const T = (n) => line('Moon tides', 20, { size: 40 });
  const d = analyzeDoc([
    slide(1, [T(), line('• Spring tide', 100), line('• Neap tide', 140)]),
    slide(2, [T(), line('• Spring tide', 100), line('• a tide which has the largest range', 140, { x: 80 })]),
    slide(3, [T(), line('• Spring tide', 100), line('• a tide which has the largest range', 140, { x: 80 }), line('• Neap tide', 180), line('• a tide which has the smallest range', 220, { x: 80 })]),
    slide(4, [line('Waves', 20, { size: 40 }), line('Waves are caused by wind over the sea.', 100)]),
  ], { name: 'x.pdf' });
  assert.deepEqual(d.topics[0].terms.map((t) => [t.term, /largest/.test(t.def)]), [['Spring tide', true], ['Neap tide', false]]);
});

test('one term in two files is asked once and never against itself', () => {
  const rock = (id, term, def) => pages(topic(id, term, def, { terms: [{ term, def }] }), id + '.pdf', '1');
  const pack = normalizePack({ id: 'x', title: 'x', topics: [rock('a', 'Volcano', 'an opening in the crust where lava comes out'), rock('b', 'Volcanoes', 'an opening in the crust where lava, ash and gas come out of the ground'), rock('c', 'Glacier', 'a large body of ice that moves slowly over land'), rock('d', 'Delta', 'land built by a river where it meets the sea')] });
  const pool = questionPool(pack);
  assert.ok(pool.length);
  for (const q of pool) if (q.type === 'mc') assert.ok(q.options.filter((o) => /^volcano/i.test(o)).length < 2, q.options.join());
});

test('filler and half sentences are not facts', () => {
  for (const s of ['Below are some examples of the commonly used rocks.', 'As discussed in the previous lessons, these rocks are made of minerals.', '(Some examples use sand and clay since they are common.)', 'Step 2: The weight of the rock was not given in the problem.', 'Large form (n selection lines)', 'Rock that cools slowly, and forms large crystals', 'Result: 10-fold increase in speed of cooling']) assert.ok(!strictFact(s), s);
  assert.ok(strictFact('Granite is made of large crystals because it cools slowly.'));
  assert.equal(flipped('These walls are made of basic clay and sand.', makeRng(1)), null);
  assert.deepEqual(tablesOf(topic('a', 'Rocks', '| 1. Granite | 4. Marble |\n| 2. Basalt | 5. Slate |\n| 3. Shale | 6. Gneiss |')), []);
});

test('handout prints: four slides on a sheet come apart in order', () => {
  const at = (s, x, y) => ({ str: s, width: s.length * 5, transform: [10, 0, 0, 10, x, y] });
  const sheet = (k) => ({ n: k, width: 600, height: 800, items: [[40, 700], [340, 700], [40, 300], [340, 300]].flatMap(([x, y], i) => [at('Sea Science', x, y), at(`idea ${k}${'abcd'[i]}`, x, y - 60)]) });
  const sheets = [1, 2, 3, 4].map(sheet);
  const g = findSheet(sheets);
  assert.ok(g);
  assert.deepEqual([g.cols, g.rows], [2, 2]);
  assert.deepEqual(cutSheet(sheets[0], g).map((c) => c.items.find((i) => /^idea/.test(i.str)).str), ['idea 1a', 'idea 1b', 'idea 1c', 'idea 1d']);
  assert.equal(findSheet([1, 2, 3].map((n) => ({ n, width: 600, height: 800, items: [at('One page ' + n, 40, 700)] }))), null);
});

// ------------------------------------------------------------ v1.8

const lesson = (title, body) => [{ id: 't', title, tldr: '', body, terms: [], facts: [], steps: [] }];

test('Java lessons get computed questions, other "interfaces" and "threads" do not', () => {
  const found = skillsFor(lesson('Method overriding', 'In Java, a subclass can override a method.'));
  assert.deepEqual(found.map((f) => f.skill.id), ['java-override']);
  assert.deepEqual(skillsFor(lesson('User interfaces', 'Threads of a screw and interfaces of a cell.')), []);
  assert.deepEqual(toolsFor(lesson('Method overriding', 'In Java, a subclass can override a method.')), [], 'no step tool for these');
});

test('casts follow the rules of Java', () => {
  const w = { top: 'Animal', mid: 'Dog', low: 'Puppy', other: 'Cat', face: 'Trainable' };
  assert.match(J.castResult(w, 'top', 'mid', 'mid'), /runs$/);
  assert.match(J.castResult(w, 'top', 'mid', 'low'), /ClassCast/);
  assert.match(J.castResult(w, 'other', 'other', 'mid'), /not compile/, 'siblings');
  assert.match(J.castResult(w, 'top', 'other', 'face'), /ClassCast/, 'an interface may be added lower down');
  assert.match(J.castResult(w, 'mid', 'top', 'mid'), /not compile/, 'a superclass object in a subclass variable');
  assert.equal(J.versionOf(w, 'low', ['top', 'mid']), 'mid');
  assert.equal(J.versionOf(w, 'other', ['top', 'mid']), 'top');
});

test('pattern detectors, state equations and Bairstow', () => {
  assert.deepEqual(detect('10101', '101', true), [2, 4]);
  assert.deepEqual(detect('10101', '101', false), [2]);
  assert.deepEqual(nextState('JK', ['x', "x'", 'A', "A'"], 0, 1, 1), [1, 0]);
  assert.deepEqual(nextState('T', ['x', 'A'], 1, 1, 1), [0, 0]);
  // (x² − 3x + 2)(x + 5): r = 3, s = −2 divides exactly
  const k = bairstow([1, 2, -13, 10], 3, -2);
  assert.deepEqual(k.b.slice(2), [0, 0]);
});

test('questions about a program carry its code, and differ between seeds', () => {
  const found = skillsFor(lesson('Typecasting', 'Typecasting in Java and instanceof.'));
  const qs = solveQuestions(found, (...k) => makeRng(1, ...k));
  assert.ok(qs.some((q) => /new \w+\(\)/.test(q.code || '')));
  for (const q of qs) assert.ok(!/\ba (?:Animal|Employee|Account)\b/.test(q.why), q.why);
});

test('a file with the same name as one of its topics is taken whole', () => {
  const t = (id, title, file) => ({ id, title, pages: file + ', slides 1–4' });
  const topics = [t('a', 'Queues', 'Lecture05-Queues-modified.pdf'), t('b', 'Circular buffers', 'Lecture05-Queues-modified.pdf'), t('c', 'Trees', 'Lecture06-Trees.pdf')];
  assert.deepEqual(matchCoverage('Coverage: Queues', topics).ids, ['a', 'b']);
});
