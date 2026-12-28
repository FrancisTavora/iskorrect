// What is worth asking: made-up notes only, never text from real course files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { soundFact, strictFact, strictTerm, conceptsOf, listsOf, tablesOf, flipped, oneOpposite } from '../js/quality.js';
import { questionPool, buildQuestions } from '../js/questions.js';
import { normalizePack } from '../js/schema.js';
import { buildPrompt } from '../js/prompt.js';
import { parseTweak } from '../js/tweaks.js';

const make = (topics, extra = {}) => normalizePack({ format: 'iskorrect/1', title: 'T', topics, ...extra });
const kiln = make([
  { id: 'a', title: 'Kilns', pages: 'clay.pdf, slides 1-9',
    body: 'Kinds of kilns:\n- gas kiln\n- wood kiln\n- salt kiln\n\n| Ware | Heat | Color |\n|---|---|---|\n| Raku | low | black |\n| Stoneware | high | grey |\n| Porcelain | highest | white |',
    terms: [{ term: 'Bisque', def: 'clay that was fired once and has no glaze yet' }, { term: 'Glaze', def: 'a glassy coat that melts onto the clay' }, { term: 'Slip', def: 'liquid clay used to join two pieces' }, { term: 'Where m', def: 'is the number of' }],
    facts: ['A glaze firing is always hotter than the first firing.', 'Slip can be colored with metal oxides.', 'The kiln cools for at most twelve hours before', 'As shown in the figure above, the cone bends.'] },
  { id: 'b', title: 'Wheel', facts: ['The wheel turns counterclockwise in most studios.', 'Bisque absorbs water from the glaze.'], terms: [{ term: 'Bat', def: 'a removable board placed on the wheel' }] },
]);

test('cut-off lines, page talk and orders to the student are not facts', () => {
  assert.ok(strictFact('The kiln cools slowly to protect the pots.'));
  for (const s of ['The kiln cools slowly for the', 'As shown in the figure above, the kiln cools.', 'Convert the number to base 6 and add it.', 'You should submit the kiln report to your teacher.', 'To learn how kilns are used in studios.', 'Then it is hotter than the first firing of the pots.']) assert.ok(!strictFact(s), s);
  assert.ok(soundFact('it needs a slow and even heat'), 'typed notes are judged more gently');
  assert.ok(!strictTerm('Where m', 'the number of pots in the kiln'));
});

test('junk notes never become questions', () => {
  const text = JSON.stringify(questionPool(kiln));
  assert.ok(!/Where m|figure above|hours before/.test(text));
});

test('lists and tables in a lesson are asked about', () => {
  assert.equal(listsOf(kiln.topics[0])[0].items.length, 3);
  assert.equal(tablesOf(kiln.topics[0])[0].rows.length, 3);
  const pool = questionPool(kiln).filter((q) => q.kind === 'list');
  const cell = pool.find((q) => q.type === 'mc' && /^Raku/.test(q.prompt) && /Color/.test(q.prompt));
  assert.equal(cell.options[cell.answer], 'black');
  for (const q of pool.filter((x) => /belongs here/.test(x.prompt))) assert.equal(q.options.filter((o) => /(gas|wood|salt) kiln/i.test(o)).length, 1, q.prompt);
});

test('false statements use a real opposite', () => {
  assert.match(flipped('A glaze firing is always hotter than the first.', () => 0).text, /never|last/);
  assert.equal(flipped('Slip can be colored with metal oxides.', () => 0), null);
});

test('facts that contradict each other without their heading are left out', () => {
  const both = ['The value of a node is at most its parent.', 'The value of a node is at least its parent.'];
  assert.equal(oneOpposite([...both, 'A tree has one root.']).size, 2);
  const pack = make([{ id: 'x', title: 'Heaps', facts: both }]);
  assert.equal(questionPool(pack).length, 0);
});

test('a wrong choice is never something the notes say is also right', () => {
  const pack = make([{ id: 's', title: 'Sorts', terms: [{ term: 'Alpha sort', def: 'splits the list in half' }, { term: 'Beta sort', def: 'picks one item and compares' }, { term: 'Gamma sort', def: 'counts how many of each' }, { term: 'Delta sort', def: 'swaps neighbors' }],
    facts: ['Alpha sort runs in O(n log n) time.', 'Beta sort runs in O(n log n) time on average.', 'Gamma sort runs in O(n + k) time.', 'Delta sort runs in O(n²) time.'] }]);
  const pool = questionPool(pack);
  for (const q of pool.filter((x) => x.kind === 'fill' && x.ref.fact.startsWith('Alpha'))) assert.ok(q.type !== 'id' && !q.options.includes('Beta sort'), q.prompt);
  assert.ok(!pool.some((q) => q.type === 'tf' && !q.answer && /^Beta sort runs in O\(n log n\) time\.$/.test(q.prompt)));
});

test('ideas: terms, with singular and plural', () => {
  const c = conceptsOf(kiln.topics, (x) => x.term !== 'Where m');
  assert.ok(c.some((x) => x.text === 'Bisque' && x.weight === 3));
  assert.ok(!c.some((x) => /^(?:always|most|water from)$/i.test(x.text)));
});

test('kinds and choices steer the questions; old settings still work', () => {
  const s = kiln.settings;
  const only = { ...s, kinds: { term: 1, fact: 0, list: 0, steps: 0, trap: 0, solve: 0, core: 0 } };
  assert.ok(questionPool(kiln, only).length > 0);
  assert.ok(questionPool(kiln, only).every((q) => q.ref.kind === 'term'));
  const three = questionPool(kiln, { ...s, choices: 3 }).filter((q) => q.type === 'mc');
  assert.ok(three.length && three.every((q) => q.options.length === 3));
  const old = { ...kiln, settings: { types: { tf: 1, mc: 1, id: 1, order: 1 }, count: 10 } };
  assert.ok(buildQuestions(old).length > 5);
});

test('true and false stay balanced, one note is not asked over and over', () => {
  const qs = buildQuestions(kiln, { ...kiln.settings, count: 100 });
  const per = {};
  for (const q of qs) per[q.src] = (per[q.src] || 0) + 1;
  assert.ok(Math.max(...Object.values(per)) <= 8);
  const tf = buildQuestions(kiln, { ...kiln.settings, types: { tf: 1, mc: 0, id: 0, order: 0 }, count: 6 });
  const yes = tf.filter((q) => q.answer).length;
  assert.ok(Math.abs(yes * 2 - tf.length) <= 2, yes + ' of ' + tf.length);
});

test('tweaks: what to ask about and choices', () => {
  assert.deepEqual(parseTweak('only definitions', kiln).settings.kinds, { term: 1, fact: 0, list: 0, steps: 0, trap: 0, solve: 0, core: 0 });
  assert.equal(parseTweak('no lists, 5 choices', kiln).settings.choices, 5);
  assert.equal(parseTweak('no lists', kiln).settings.kinds.list, 0);
  // a topic about lists means the topic
  const lists = make([{ id: 'l', title: 'Linked lists', facts: ['A linked list has nodes joined by links.'] }, { id: 't', title: 'Trees', facts: ['A tree has exactly one root node.'] }]);
  const r = parseTweak('focus on lists', lists).settings;
  assert.deepEqual([r.focus, r.kinds.list], [['l'], 1]);
});

test('the copy prompt follows the options', () => {
  const p = buildPrompt('my notes', { settings: { count: 45, difficulty: 'hard', types: { tf: 0, mc: 3, id: 1, order: 0 }, choices: 5, kinds: { trap: 0 } }, only: 'heaps', lang: 'taglish', style: 'simple' });
  for (const want of ['about 45', 'strict professor', '5 options', 'Cover only this: heaps', 'Taglish', 'Do not ask about: tricky statements', 'my notes']) assert.ok(p.includes(want), want);
  assert.ok(!p.includes('tf (true or false)'));
  assert.ok(!/undefined|NaN/.test(buildPrompt()));
});

test('halves of sentences, drawing labels and class diagrams are not asked', () => {
  for (const s of ['Would have to wait until that engine stops running in full.', 'When a pump starts and takes the valve, other pumps', 'Paint to create an illusion of depth on a wall', 'A parrot has a name and an age that anyone may read.', 'Glass: if it is heated for too long it becomes soft and bends.']) assert.equal(strictFact(s), false, s);
  assert.equal(strictFact('When a pump starts, the other pumps have to wait for the valve.'), true);
  assert.equal(strictTerm('Can be used to', 'open the valve and close the pump again'), false);
  assert.equal(strictTerm('x y', '204 Paint Colour of the wall'), false);
  assert.deepEqual(tablesOf({ id: 't', title: 'Birds', body: '| Bird | Parrot |\n| name | name |\n| sing() | sing() |\n| fly() | fly() |' }), []);
  assert.equal(flipped('A subclass is derived from one superclass in every program.', () => 0), null);
});
