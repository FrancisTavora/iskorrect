import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchCoverage } from '../js/coverage.js';

const topics = [
  ['1 - Basics', 'Memory', 'Arrays', 'Linked lists'], ['2 - Stacks and Queues', 'Stacks', 'Queues'],
  ['4.1 - Trees Part 1', 'Traversals'], ['4.2 - Trees Part 2', 'Binary search trees'], ['4.3 - Trees Part 3', 'AVL trees'],
  ['5 - Heaps', 'Binary heap'], ['8 - Sorting', 'Insertion sort', 'Merge sort', 'Quicksort', 'Radix sort'],
].flatMap(([f, ...ts]) => ts.map((title) => ({ id: title, title, pages: f + '.pdf, slides 1–9' })));
const ids = (text) => matchCoverage(text, topics).ids;
const between = (a, b) => topics.slice(topics.findIndex((t) => t.id === a), topics.findIndex((t) => t.id === b) + 1).map((t) => t.id);

const cases = [
  ['a range takes everything between', 'The midterm will cover topics from Stacks to AVL Trees. Good luck!', between('Stacks', 'AVL trees')],
  ['Taglish range', 'mula stacks hanggang sa binary heap lang po', between('Stacks', 'Binary heap')],
  ['typing mistakes', 'From Merge srt to Radix sort', between('Merge sort', 'Radix sort')],
  ['file names work as ends', 'Coverage: Linked Lists up to Heaps', between('Linked lists', 'Binary heap')],
  ['up to', 'everything up to Queues', between('Memory', 'Queues')],
  ['chapter numbers, with 4 meaning all of 4.x', 'The exam covers Chapters 4 to 5.', between('Traversals', 'Binary heap')],
  ['a list of numbers', 'Modules 1, 4.2 and 5 only', ['Memory', 'Arrays', 'Linked lists', 'Binary search trees', 'Binary heap']],
  ['bullets', 'Exam coverage:\n- Queues\n- Quicksort\nBring your ID.', ['Queues', 'Quicksort']],
  ['a list in a sentence', 'Topics: stacks, queues, and heaps.', ['Stacks', 'Queues', 'Binary heap']],
  ['exceptions', 'Coverage: Insertion sort to Radix sort, except quicksort.', ['Insertion sort', 'Merge sort', 'Radix sort']],
  ['"is not included"', 'Topics from Insertion sort to Radix sort. Merge sort is not included.', ['Insertion sort', 'Quicksort', 'Radix sort']],
  ['only an exception', 'everything except sorting', between('Memory', 'Binary heap')],
  ['nothing about topics', 'Reminder: no classes tomorrow', []],
];
for (const [name, text, want] of cases) test('coverage: ' + name, () => assert.deepEqual(ids(text), want));

test('coverage: a Google Classroom screenshot, wrapped lines and buttons included', () => {
  const r = matchCoverage('Stream\nClasswork\nProf. Reyes\nDec 12\nHello class. Our 2nd long exam is on Friday, 1-3pm at the\nmain hall. Here are the topics from here to here: Binary search\ntrees to Insertion sort\nAdd class comment', topics);
  assert.deepEqual(r.ids, between('Binary search trees', 'Insertion sort'));
  assert.deepEqual(r.missing, []);
});

test('coverage: says what it could not find', () => {
  const r = matchCoverage('The exam is from Dynamic Programming to Heaps', topics);
  assert.deepEqual(r.missing, ['Dynamic Programming']);
  assert.deepEqual(r.ids, ['Binary heap']);
});
