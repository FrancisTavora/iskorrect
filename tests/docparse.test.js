import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeDoc, analyzeText, packFromDocs, addDocs, niceName } from '../js/docparse.js';
import { pageLines, plainChars } from '../js/pdflines.js';
import { questionPool } from '../js/questions.js';
import { buildMock } from '../js/exam.js';

// Made-up pages in the layouts real study files use.
const line = (text, top, o = {}) => ({ text, x: 40, x2: 40 + text.length * 6, top, bottom: top + (o.size || 24), size: 24, font: 'a', ...o });
const slide = (n, lines) => ({ n, width: 720, height: 540, lines });
const page = (n, lines) => ({ n, width: 595, height: 842, lines });

const deck = [
  slide(1, [line('Tides', 250, { size: 44 })]),
  slide(2, [line('Objectives', 250, { size: 44 })]),
  slide(3, [line('To learn about the moon and the sea', 250)]),
  slide(4, [line('Spring tides', 250, { size: 44 })]),
  slide(5, [line('A spring tide is a tide with the largest range', 220), line('between high and low water.', 250)]),
  slide(6, [line('7   11   9', 200), line('0   1   2', 230)]),
  slide(7, [line('A spring tide is a tide with the largest range', 220), line('between high and low water.', 250), line('Spring tides happen at every new moon.', 310)]),
  slide(8, [line('Neap tides', 250, { size: 44 })]),
  slide(9, [line('Neap tides happen when the sun and moon pull at right angles.', 220)]),
];

test('slides: divider slides name the topics and animation repeats are dropped', () => {
  const d = analyzeDoc(deck, { name: 'Tides_Lecture.pdf' });
  assert.equal(d.kind, 'lessons');
  assert.ok(d.slides);
  assert.deepEqual(d.topics.map((t) => t.title), ['Spring tides', 'Neap tides']);
  const [spring] = d.topics;
  assert.deepEqual(spring.terms, [{ term: 'Spring tide', def: 'a tide with the largest range between high and low water' }]);
  assert.equal(spring.body.match(/largest range/g).length, 1);
  assert.ok(!/11/.test(spring.body), 'array drawings are left out');
  assert.equal(spring.pages, 'Tides_Lecture.pdf, slides 4–7');
});

test('slides: a title repeated on every slide gives way to the line under it', () => {
  const pages = Array.from({ length: 10 }, (_, k) => slide(k + 1, [line('Sea Science', 20, { size: 30 }), line(k < 5 ? 'Salt water' : 'Fresh water', 80), line('This water covers part ' + k + ' of the planet and moves around it.', 130)]));
  assert.deepEqual(analyzeDoc(pages, { name: 'x.pdf' }).topics.map((t) => t.title), ['Salt water', 'Fresh water']);
});

const handout = [page(1, [
  line('Handout on Rocks', 60, { size: 20, font: 'b' }),
  line('Igneous rock', 110, { size: 14, font: 'b' }),
  line('Igneous rock is a rock that forms when hot mag-', 135, { size: 11 }),
  line('ma cools down. It contains many small crystals.', 149, { size: 11 }),
  line('Note: Granite cools slowly under the ground.', 180, { size: 11 }),
  line('How to test a rock:', 210, { size: 11 }),
  line('1. Scratch the surface', 224, { size: 11 }),
  line('2. Check the streak color', 238, { size: 11 }),
  line('3. Drop some acid on it', 252, { size: 11 }),
  line('Review Questions', 300, { size: 14, font: 'b' }),
  line('1. What kind of rock is granite?', 325, { size: 11 }),
  line('2. Explain why crystals differ in size.', 345, { size: 11 }),
])];

test('handouts: headings, wrapped words, steps, notes, and problems at the end', () => {
  const d = analyzeDoc(handout, { name: 'rocks.pdf' });
  assert.equal(d.kind, 'mixed');
  assert.equal(d.topics.length, 1);
  const [t] = d.topics;
  assert.equal(t.title, 'Igneous rock');
  assert.match(t.body, /hot magma cools/);
  assert.equal(t.steps[0].items.length, 3);
  assert.deepEqual(t.remember, ['Granite cools slowly under the ground.']);
  assert.equal(d.exam.items.length, 2);
  const pack = packFromDocs([d]);
  assert.equal(pack.exams[0].items.length, 2);
  assert.ok(questionPool(pack).length > 0);
});

test('"read as" overrides what was detected', () => {
  assert.equal(analyzeDoc(handout, { name: 'r.pdf', kind: 'lessons' }).exam, null);
  assert.equal(analyzeDoc(handout, { name: 'r.pdf', kind: 'exam' }).topics.length, 0);
});

test('reviewers with worked answers at the back become an exam with solutions', () => {
  const l = (t, y, o) => line(t, y, { size: 12, ...o });
  const pages = [
    page(1, [l('Reminder: answers are at the end.', 80), l('1) Solve the following:', 110), l('f(x) = 2x - 4', 125), l('2) Find the area of the lot.', 150)]),
    page(2, [l('ANSWER KEY:', 80), l('1) Set it to zero', 100), l('2x = 4', 115), l('x = 2', 130), l('2)', 150), l('A = 5 * 4', 165), l('A = 20', 180)]),
  ];
  const d = analyzeDoc(pages, { name: '2ndExamReviewer.pdf' });
  assert.equal(d.kind, 'exam');
  assert.equal(d.exam.title, '2nd Exam Reviewer');
  assert.deepEqual(d.exam.items.map((it) => it.solution), ['Set it to zero\n2x = 4\nx = 2', 'A = 5 * 4\nA = 20']);
});

test('answer keys with a reason under each answer keep both', () => {
  const l = (t, y, o) => line(t, y, { size: 11, ...o });
  const d = analyzeDoc([page(1, [
    l('Quiz', 60, { size: 18 }), l('Chapter 1 - Water', 90, { size: 14 }), l('1. True or False: Ice floats on water.', 110), l('2. Which is a gas?', 130), l('A) Ice', 145), l('B) Steam', 160), l('Chapter 2 - Air', 180, { size: 14 }), l('3. True or False: Air has no weight.', 200),
    l('Answer Key', 300), l('1. TRUE', 320), l('It is less dense.', 333), l('2. B: Steam', 350), l('Water vapor is a gas.', 363), l('3. FALSE', 380), l('It weighs about 1.2 kg per cubic meter.', 393),
  ])], { name: 'quiz.pdf' });
  assert.deepEqual(d.exam.items.map((it) => [it.type, it.answerIndex, it.solution]), [['mc', 0, 'It is less dense.'], ['mc', 1, 'Water vapor is a gas.'], ['mc', 1, 'It weighs about 1.2 kg per cubic meter.']]);
  assert.equal(d.exam.items[1].options[1], 'Steam', 'the next heading is not glued to a choice');
  assert.equal(d.exam.items[2].section, 'Air');
});

test('typed text: exams are told apart from notes, and notes keep their questions', () => {
  assert.equal(analyzeText('1. What is a cell?\nA. A room\nB. A unit of life\n2. What is DNA?\nA. Acid\nB. Sugar').kind, 'exam');
  const n = analyzeText('# Cells\nCell: the unit of life\n1. Wash the slide\n2. Add the dye\nQ: What stores DNA?\nA: Nucleus');
  assert.equal(n.kind, 'lessons');
  const d = analyzeDoc(deck, { name: 'b.pdf' });
  const pack = packFromDocs([d, n]);
  const q = pack.questions[0];
  assert.equal(pack.topics.find((t) => t.id === q.topic).title, 'Cells');
});

test('adding a file with the same topic names keeps both and their questions', () => {
  const n = analyzeText('# Cells\nCell: the unit of life\nQ: What stores DNA?\nA: Nucleus');
  const pack = packFromDocs([n]);
  const more = addDocs(pack, [analyzeText('# Cells\nWall: the hard outside layer\nQ: What is the wall made of?\nA: Cellulose')]);
  assert.equal(new Set(more.topics.map((t) => t.id)).size, 2);
  assert.deepEqual(more.questions.map((q) => q.topic), more.topics.map((t) => t.id));
});

test('files are ordered by their numbers, and names are cleaned up', () => {
  const doc = (name, title) => ({ ...analyzeDoc(deck, { name }), topics: [{ title, body: 'x' }] });
  assert.deepEqual(packFromDocs([doc('10 - Ten.pdf', 'Ten'), doc('2 - Two.pdf', 'Two')]).topics.map((t) => t.title), ['Two', 'Ten']);
  assert.equal(niceName('Copy of 02_LECT_Slides.pdf'), '02 LECT Slides');
});

test('two-column pages are read one column at a time', () => {
  const items = [];
  const put = (str, x, y) => items.push({ str, x, transform: [10, 0, 0, 10, x, 842 - y], width: str.length * 4.6, fontName: 'f' });
  put('A heading across both of the columns on this page here', 150, 60);
  for (let k = 0; k < 30; k++) { put('left column text number ' + k + ' goes on and on', 40, 100 + k * 14); put('right column text number ' + k + ' goes on too', 320, 100 + k * 14); }
  const ls = pageLines(items, 595, 842);
  assert.match(ls[0].text, /heading/);
  assert.match(ls[30].text, /^left column text number 29/);
  assert.match(ls[31].text, /^right column text number 0/);
  assert.ok(ls[31].colX > 200);
});

test('equation letters become plain ones, superscripts are left alone', () => {
  assert.equal(plainChars('𝑂 𝑛 ﬁnd x²'), 'O n find x²');
});

test('a 1,200-page book stays fast and bounded', () => {
  const pages = Array.from({ length: 1200 }, (_, k) => {
    const lines = [];
    if (k % 50 === 0) lines.push(line('Chapter ' + (k / 50 + 1) + ' Waves', 60, { size: 22, font: 'b' }));
    for (let s = 0; s < 3; s++) {
      lines.push(line('Section Wave' + k + 'x' + s, 100 + s * 200, { size: 14, font: 'b' }));
      for (let j = 0; j < 4; j++) lines.push(line('Wave number ' + k + ' of kind ' + s + ' carries energy across the ocean for ' + j + ' days.', 130 + s * 200 + j * 14, { size: 11 }));
    }
    return page(k + 1, lines);
  });
  const t0 = performance.now();
  const d = analyzeDoc(pages, { name: 'waves.pdf' });
  assert.ok(d.topics.length > 20 && d.topics.length <= 150);
  const pack = packFromDocs([d]);
  assert.ok(buildMock(pack).questions.length >= 20);
  assert.ok(performance.now() - t0 < 8000);
});

// Bullets drawn as shapes leave no mark in the text.
test('bullets without bullet characters stay apart, wrapped lines stay together', () => {
  const size = { size: 24 };
  const d = analyzeDoc([slide(1, [
    line('Kinds of boats', 60, { size: 44 }),
    line('Canoe: a narrow boat moved with a paddle', 160, size),
    line('Raft: a flat boat made of logs', 190, size),
    line('Ferry: a boat that carries people and cars over a river', 220, size),
    line('Boats float because they push away water, and the', 260, size),
    line('water pushes back on them.', 290, size),
  ])], { name: 'Boats.pdf', kind: 'lessons' });
  const t = d.topics[0];
  assert.deepEqual(t.terms.map((x) => x.term), ['Canoe', 'Raft', 'Ferry']);
  assert.match(t.body, /push away water, and the water pushes back on them\./);
});

const put = (items, str, x, y, size = 18) => items.push({ str, x, transform: [size, 0, 0, size, x, 540 - y], width: str.length * size * 0.46, fontName: 'f' });

test('two columns on a slide are read one at a time, a table stays a table', () => {
  const two = [];
  put(two, 'Rivers and lakes', 60, 50, 32);
  ['• Rivers flow to the sea', '• Rivers carry sand', '• Rivers change course'].forEach((s, i) => put(two, s, 40, 140 + i * 34));
  ['• Lakes are closed in', '• Lakes hold still water', '• Lakes may dry out'].forEach((s, i) => put(two, s, 400, 152 + i * 34));
  const ls = pageLines(two, 720, 540);
  assert.deepEqual(ls.map((l) => l.text.replace(/^• /, '').split(' ')[0]), ['Rivers', 'Rivers', 'Rivers', 'Rivers', 'Lakes', 'Lakes', 'Lakes']);
  assert.ok(ls[4].colX > 200 && ls[4].para);
  const table = [];
  put(table, 'Rivers and lakes', 60, 50, 32);
  [['River', 'Length in km'], ['Agno', '206 long'], ['Pampanga', '260 long'], ['Cagayan', '505 long']].forEach(([a, b], i) => { put(table, a, 40, 140 + i * 34); put(table, b, 400, 140 + i * 34); });
  assert.ok(pageLines(table, 720, 540).every((l) => !l.colX));
});

test('the story of a sample program is not a fact of the lesson', () => {
  const d = analyzeDoc([
    slide(1, [line('Loops', 60, { size: 44 }), line('A loop repeats a block of code until its condition is false.', 160)]),
    slide(2, [line('Loops', 60, { size: 44 }), line('A bakery has a name and a list of cakes for sale.', 160), line('Every cake can be sold to a customer only once.', 220)]),
  ], { name: 'Loops.pdf', kind: 'lessons' });
  assert.ok(d.topics.flatMap((t) => [...t.facts, ...t.terms.map((x) => x.def)]).every((f) => !/bakery|cake/.test(f)));
  assert.match(JSON.stringify(d.topics), /repeats a block/);
});
