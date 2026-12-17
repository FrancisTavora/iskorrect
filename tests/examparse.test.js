import test from 'node:test';
import assert from 'node:assert/strict';
import { parseExam, splitOptions } from '../js/examparse.js';
import { itemsToLines } from '../js/pdflines.js';

const SIMPLE = `Midterm Sample Exam
General Biology 1

I. True or False
1. Mitochondria are the powerhouse of the cell.
2. Plant cells do not have cell walls.

II. Multiple Choice
3. Which organelle makes proteins?
a. Nucleus
b. Ribosome
c. Golgi body
d. Vacuole
4. What carries genetic information? (2 pts)
A) Lipids  B) DNA  C) Glucose  D) Water
5. Which is NOT part of the cell theory?
*a) All living things are made of cells
b) Cells come from other cells

III. Identification
6. The control center of the cell.

Answer key: 1. True 2. False 3. b 4. B 6. Nucleus`;

test('plain text exam: sections, choices, T/F, answer key', () => {
  const ex = parseExam(SIMPLE);
  assert.equal(ex.title, 'Midterm Sample Exam');
  assert.deepEqual(ex.sections.map((s) => s.title), ['True or False', 'Multiple Choice', 'Identification']);
  assert.equal(ex.items.length, 6);
  const [a, b, c, d, e, f] = ex.items;
  assert.deepEqual(a.options, ['True', 'False']);
  assert.equal(a.answerIndex, 0);
  assert.equal(b.answerIndex, 1);
  assert.deepEqual(c.options, ['Nucleus', 'Ribosome', 'Golgi body', 'Vacuole']);
  assert.equal(c.answerIndex, 1);
  assert.equal(d.points, 2);
  assert.deepEqual(d.options, ['Lipids', 'DNA', 'Glucose', 'Water']);
  assert.equal(d.answerIndex, 1);
  assert.equal(e.answerIndex, 0, 'starred option is the answer');
  assert.equal(f.type, 'id');
  assert.equal(f.answer, 'Nucleus');
});

test('two choices on one line', () => {
  const o = splitOptions('A. 111, 000, 110   C. 000, 110, 001');
  assert.deepEqual(o.map((x) => [x.letter, x.text]), [['A', '111, 000, 110'], ['C', '000, 110, 001']]);
  const p = splitOptions('A. Cannot be determined C. n − 2');
  assert.deepEqual(p.map((x) => x.letter), ['A', 'C']);
});

test('points, sub-items, instructions, numbering guard', () => {
  const ex = parseExam(`Physics 71 Long Exam 2
Instructions
• This exam has 2 problems with a total of 20 points. The exam will be graded over 15 points.
Part 1 : Kinematics
1. [ 8 pts ] A ball is thrown upward at 20 m/s. Use g = 9.8 m/s^2. These are the steps you may use:
1. draw the situation
2. [ 12 pts ] A car accelerates from rest.
(a) [ 5 pts ] Find its speed after 3 s.
(b) [ 7 pts ] Find the distance covered.
−− END of the exam −−
3. this is not an item`);
  assert.equal(ex.points, 20);
  assert.equal(ex.gradedOver, 15);
  assert.equal(ex.sections[0].title, 'Kinematics');
  assert.equal(ex.items.length, 2, 'the inner "1." is not a new item, text after END is ignored');
  assert.match(ex.items[0].prompt, /draw the situation/);
  assert.deepEqual(ex.items[1].parts.map((p) => [p.label, p.points]), [['a', 5], ['b', 7]]);
  assert.equal(ex.items[1].type, 'problem');
});

// pdf.js-like text items: transform [a,b,c,d,x,y] with y measured from the page bottom
const H = 842;
const item = (str, x, top, size = 10, width) => ({ str, transform: [size, 0, 0, size, x, H - top], width: width ?? str.length * size * 0.5 });

test('PDF lines: subscripts, column gaps, figures, running footers', () => {
  const page1 = [
    item('Circuits Exam', 250, 74, 17),
    item('This exam has 2 problems with a total of 10 points and every item has its own points listed.', 69, 199),
    item('1. [ 5 pts ] Convert 15203', 66, 300), item('6', 66 + 26 * 5 + 1, 302, 7, 4), item(' to base 5. This line is long enough to be body text.', 66 + 26 * 5 + 6, 300),
    item('2. [ 5 pts ] Find the resistance between A and B in Figure 1 using what you know about series circuits.', 66, 330),
    item('R1', 200, 360), item('R2', 300, 360),
    item('n1', 210, 380), item('n2', 310, 380),
    item('Figure 1: Two resistors', 240, 420),
    item('A. 2R', 86, 440), item('C. R/2', 250, 440),
    item('B. R', 86, 452), item('D. 0', 250, 452),
    item('1    Semester 1', 295, 800),
  ];
  const page2 = [item('Answer key: 1. 2203 2. A', 66, 100), item('2    Semester 1', 295, 800)];
  const pages = [page1, page2].map((items, k) => ({ n: k + 1, width: 595, height: H, lines: itemsToLines(items, H) }));
  const line = pages[0].lines.find((l) => l.text.startsWith('1.'));
  assert.match(line.text, /15203_\{6\} to base 5/);
  const ex = parseExam(pages);
  assert.equal(ex.title, 'Circuits Exam');
  assert.equal(ex.items.length, 2);
  assert.equal(ex.figures.length, 1);
  assert.equal(ex.figures[0].label, 'Figure 1');
  assert.deepEqual(ex.items[1].figures, [ex.figures[0].id]);
  assert.doesNotMatch(ex.items[1].prompt, /R1|n1/, 'figure labels stay out of the text');
  assert.deepEqual(ex.items[1].options, ['2R', 'R', 'R/2', '0']);
  assert.equal(ex.items[1].answerIndex, 0);
  assert.equal(ex.items[0].answer, '2203');
  assert.ok(!ex.items.some((it) => /Semester/.test(it.prompt)), 'footer dropped');
  const box = ex.figures[0].box;
  assert.ok(box.y > 330 && box.y + box.h < 420, 'figure box sits between the text and the caption');
});
