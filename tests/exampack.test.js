import test from 'node:test';
import assert from 'node:assert/strict';
import { parseExam } from '../js/examparse.js';
import { examFromParsed, packFromExams, mergeReply, examScore, addExams, needsAnswers } from '../js/exampack.js';
import { normalizePack } from '../js/schema.js';

const EXAM_A = `Circuits 1 Long Exam 1
This exam has 3 problems with a total of 20 points. The exam will be graded over 15 points.
Part 1 : Resistors
1. [ 5 pts ] Two 100 ohm resistors are in parallel. What is the total?
A. 200   C. 50
B. 100   D. 25
2. [ 10 pts ] Build 60 ohms from 100 ohm resistors. [Figure 1: resistor loop]
(a) [ 4 pts ] Draw it.
(b) [ 6 pts ] Show the math.
Part 2 : Logic
3. [ 5 pts ] Is NAND complete? Answer: Yes`;

const EXAM_B = `Circuits 1 Exam 2
1. [ 10 pts ] Convert 15203_{6} to base 5.`;

function build() {
  return packFromExams([examFromParsed(parseExam(EXAM_A)), examFromParsed(parseExam(EXAM_B))]);
}

test('exams become one reviewer with topics from the parts', () => {
  const p = build();
  assert.equal(p.title, 'Circuits 1 exam reviewer');
  assert.equal(p.exams.length, 2);
  assert.deepEqual(p.topics.map((t) => t.title), ['Resistors', 'Logic', 'Circuits 1 Exam 2']);
  const [a] = p.exams;
  assert.equal(a.points, 20);
  assert.equal(a.gradedOver, 15);
  assert.equal(a.items[0].topic, 'resistors');
  assert.equal(a.items[2].answer, 'Yes');
  assert.equal(a.items[2].answeredBy, 'key');
  assert.equal(needsAnswers(a), 2);
  // a normalized pack survives a second pass unchanged in shape
  assert.deepEqual(normalizePack(p).exams[0].items[1].parts, a.items[1].parts);
});

test('chatbot reply fills answers, solutions, topics, questions and tools', () => {
  const p = build();
  const reply = 'Here you go!\n```json\n' + JSON.stringify({
    answers: [
      { exam: 'Circuits 1 Long Exam 1', n: 1, answer: 'C', solution: '1. 100 ∥ 100 = 50\n2. So **C**.', see: { tool: 'resistor', input: '100 | 100' } },
      { exam: 'Exam 2', n: 1, answer: '20022_{5}', solution: 'To decimal first.', topic: 'Number systems' },
      { exam: 'Long Exam 1', n: 99, answer: 'x' },
    ],
    topics: [{ id: 'resistors', tldr: 'Parallel makes it smaller.', remember: ['Two equal resistors in parallel give half.'] }],
    questions: [{ type: 'tf', topic: 'resistors', prompt: 'Parallel resistance is always smaller than the smallest resistor.', answer: true }],
    tools: [{ tool: 'resistor', presets: [{ label: 'Exam 1 #1', input: '100 | 100' }] }, { tool: 'hack' }],
  }) + '\n```';
  const { pack, report } = mergeReply(p, reply);
  assert.equal(report.answers, 2);
  assert.deepEqual(report.unmatched, ['Long Exam 1 #99']);
  const it = pack.exams[0].items[0];
  assert.equal(it.answerIndex, 2);
  assert.equal(it.answeredBy, 'ai');
  assert.equal(it.see.tool, 'resistor');
  assert.equal(pack.exams[1].items[0].topic, 'number-systems');
  assert.ok(pack.topics.find((t) => t.id === 'number-systems'));
  assert.equal(pack.topics.find((t) => t.id === 'resistors').tldr, 'Parallel makes it smaller.');
  assert.deepEqual(pack.tools.map((t) => t.tool), ['resistor'], 'unknown tools are dropped');
  assert.ok(pack.questions.some((q) => q.source === 'ai'));
  assert.ok(pack.questions.some((q) => q.source === 'exam' && q.answer === 2), 'answered MC goes to practice');
  assert.throws(() => mergeReply(p, '{"answers": []}'), /Nothing in that reply/);
});

test('figures only accept pictures stored in the pack', () => {
  const p = normalizePack({ exams: [{ name: 'E', items: [{ n: 1, prompt: 'x', figures: [{ src: 'https://evil.example/x.png', caption: 'Figure 1' }, { src: 'data:image/png;base64,iVBORw0KGgo=', caption: 'ok' }] }] }] });
  assert.deepEqual(p.exams[0].items[0].figures.map((f) => f.src), ['', 'data:image/png;base64,iVBORw0KGgo=']);
});

test('scoring: choices are checked, problems use your own points', () => {
  const { pack } = mergeReply(build(), { answers: [{ exam: 1, n: 1, answer: 'C' }] });
  const exam = pack.exams[0];
  const s = examScore(exam, { 1: { choice: 2 }, 2: { pts: 7 }, 3: { pts: 99 } });
  assert.equal(s.earned, 5 + 7 + 5);
  assert.equal(s.over, 15);
  assert.equal(s.percent, 113.3);
  assert.equal(s.capped, 100);
  assert.equal(examScore(exam, { 1: { choice: 0 } }).earned, 0);
  assert.equal(examScore(exam, {}).ungraded, 3);
});

test('adding another exam keeps the existing ones', () => {
  const p = packFromExams([examFromParsed(parseExam(EXAM_A))]);
  const q = addExams(p, [examFromParsed(parseExam(EXAM_B))]);
  assert.equal(q.exams.length, 2);
  assert.equal(q.id, p.id);
});
