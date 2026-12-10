import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notesToPack } from '../js/generator.js';
import { DEFAULT_SETTINGS } from '../js/schema.js';
import { buildQuestions, buildMock } from '../js/engine.js';
import { parseTweak, describeSettings, resolveTopics, editDistance, EXAMPLES } from '../js/tweaks.js';
import { samples, NOW } from './helpers.js';

const packs = Object.fromEntries(samples().map((s) => [s.name, notesToPack(s.notes, { now: NOW })]));
const bio = packs['biology-photosynthesis'];
const cs = packs['cs-sorting'];
const hist = packs['history-philippine-revolution'];
const T = (tf, mc, id, order) => ({ tf, mc, id, order });

// [phrase, pack, expected partial settings]. Each phrase starts from the pack's own settings.
const CASES = [
  // question types
  ['more true or false', bio, { types: T(3, 1, 1, 1) }],
  ['more T/F', bio, { types: T(3, 1, 1, 1) }],
  ['more ture or flase', bio, { types: T(3, 1, 1, 1) }],
  ['only multiple choice', bio, { types: T(0, 1, 0, 0) }],
  ['mutliple choice only', bio, { types: T(0, 1, 0, 0) }],
  ['just MCQ', bio, { types: T(0, 1, 0, 0) }],
  ['only tf and mc', bio, { types: T(1, 1, 0, 0) }],
  ['no identification', bio, { types: T(1, 1, 0, 1) }],
  ['no identifcation', bio, { types: T(1, 1, 0, 1) }],
  ['no fill in the blanks', bio, { types: T(1, 1, 0, 1) }],
  ['no more order questions', bio, { types: T(1, 1, 1, 0) }],
  ['without sequencing', cs, { types: T(1, 1, 1, 0) }],
  ['fewer true or false', bio, { types: T(0.5, 1, 1, 1) }],
  ['mix all types', bio, { types: T(1, 1, 1, 1) }],
  // difficulty
  ['harder', bio, { difficulty: 'hard' }],
  ['hader', bio, { difficulty: 'hard' }],
  ['make it more challenging', bio, { difficulty: 'hard' }],
  ['easier', bio, { difficulty: 'easy' }],
  ['eazy mode', bio, { difficulty: 'easy' }],
  ['normal difficulty', bio, { difficulty: 'normal' }],
  // count
  ['50 questions', bio, { count: 50 }],
  ['fifty questions', bio, { count: 50 }],
  ['25 items', bio, { count: 25 }],
  ['give me 40', bio, { count: 40 }],
  ['40', bio, { count: 40 }],
  ['more questions', bio, { count: 40 }],
  ['1000 questions', bio, { count: 500 }],
  ['give me 20 mc', bio, { count: 20, types: T(0, 1, 0, 0) }],
  // feedback
  ['show answers at the end', bio, { feedback: 'end' }],
  ['answers at the end pls', bio, { feedback: 'end' }],
  ['dont show answers right away', bio, { feedback: 'end' }],
  ['answers right away', { ...bio, settings: { ...bio.settings, feedback: 'end' } }, { feedback: 'instant' }],
  // topics
  ['focus on photosynthesis', bio, { focus: ['overview'] }],
  ['focus on calvin', bio, { focus: ['calvin-cycle'] }],
  ['focsu on calvn cycle', bio, { focus: ['calvin-cycle'] }],
  ['focus on chapter 2 and 4', bio, { focus: ['light-dependent-reactions', 'cellular-respiration'] }],
  ['focus on the 3rd chapter', bio, { focus: ['calvin-cycle'] }],
  ['focus on stroma', bio, { focus: ['calvin-cycle'] }],
  ['focus on tejeros and biak na bato', hist, { focus: ['tejeros-and-biak-na-bato'] }],
  ['focus katipnan', hist, { focus: ['the-katipunan'] }],
  ['focus on quick sort', cs, { focus: ['quicksort'] }],
  ['focus on quicksort, merge sort', cs, { focus: ['quicksort', 'merge-sort'] }],
  ['clear focus', { ...cs, settings: { ...cs.settings, focus: ['quicksort'] } }, { focus: [] }],
  ['skip chapter 3', bio, { hidden: ['calvin-cycle'] }],
  ['skip ch. 2', bio, { hidden: ['light-dependent-reactions'] }],
  ['skip chapter 3 and 4', bio, { hidden: ['calvin-cycle', 'cellular-respiration'] }],
  ['skip chapters 2-3', bio, { hidden: ['light-dependent-reactions', 'calvin-cycle'] }],
  ['skip respiration', bio, { hidden: ['cellular-respiration'] }],
  ['skip rizal', hist, { hidden: ['jose-rizal-and-la-liga-filipina'] }],
  ['skip bubble sort and insertion sort', cs, { hidden: ['bubble-sort-and-insertion-sort'] }],
  ['chapters 1-2 only', bio, { hidden: ['calvin-cycle', 'cellular-respiration'] }],
  ['first chapter only', bio, { hidden: ['light-dependent-reactions', 'calvin-cycle', 'cellular-respiration'] }],
  ['bring back chapter 3', { ...bio, settings: { ...bio.settings, hidden: ['calvin-cycle'] } }, { hidden: [] }],
  // mock
  ['mock exam 20 TF 10 MC', bio, { mockFormat: [{ type: 'tf', count: 20 }, { type: 'mc', count: 10 }] }],
  ['mock exam: 20 tf, 10 mc and 5 identification', bio, { mockFormat: [{ type: 'tf', count: 20 }, { type: 'mc', count: 10 }, { type: 'id', count: 5 }] }],
  ['real exam has 30 multiple choice and 10 true or false', bio, { mockFormat: [{ type: 'mc', count: 30 }, { type: 'tf', count: 10 }] }],
  ['mock exam like the real one', { ...bio, settings: { ...bio.settings, mockFormat: [{ type: 'tf', count: 5 }] } }, { mockFormat: [] }],
  // tabs, seed, reset
  ['new questions', bio, { seed: 2 }],
  ['reshuffle', bio, { seed: 2 }],
  ['hide flashcards', bio, { hiddenTabs: ['flashcards'] }],
  ['hide flashcrds and essays', bio, { hiddenTabs: ['flashcards', 'written'] }],
  ['show flashcards', { ...bio, settings: { ...bio.settings, hiddenTabs: ['flashcards'] } }, { hiddenTabs: [] }],
  ['show everything', { ...bio, settings: { ...bio.settings, hiddenTabs: ['flashcards'], hidden: ['overview'], types: T(0, 1, 1, 1) } }, { hiddenTabs: [], hidden: [], types: T(1, 1, 1, 1) }],
  ['reset', { ...bio, settings: { ...bio.settings, difficulty: 'hard', count: 80, seed: 7 } }, { ...DEFAULT_SETTINGS }],
  // combos
  ['harder, 40 questions, only MC', bio, { difficulty: 'hard', count: 40, types: T(0, 1, 0, 0) }],
  ['harder 40 questions only mc', bio, { difficulty: 'hard', count: 40, types: T(0, 1, 0, 0) }],
  ['make it harder and give me 25 questions, answers at the end', bio, { difficulty: 'hard', count: 25, feedback: 'end' }],
  ['easier; skip chapter 1; no ordering', bio, { difficulty: 'easy', hidden: ['overview'], types: T(1, 1, 1, 0) }],
  ['only identification and true or false, 25 items', hist, { types: T(1, 0, 1, 0), count: 25 }],
  ['focus on chapter 2, hide flashcards then new questions', bio, { focus: ['light-dependent-reactions'], hiddenTabs: ['flashcards'], seed: 2 }],
];

test(`at least 40 phrases (have ${CASES.length})`, () => assert.ok(CASES.length >= 40));

for (const [phrase, pack, want] of CASES) {
  test(`"${phrase}"`, () => {
    const r = parseTweak(phrase, pack);
    assert.equal(r.ok, true, r.summary);
    assert.match(r.summary, /^Got it: /);
    for (const [k, v] of Object.entries(want)) assert.deepEqual(r.settings[k], v, `${k} for "${phrase}"`);
    assert.deepEqual(r.unknown, [], 'nothing left unread');
  });
}

test('unknown text gives examples, not a silent failure', () => {
  for (const t of ['blah blah', 'what is the meaning of life', '', '   ']) {
    const r = parseTweak(t, bio);
    assert.equal(r.ok, false);
    assert.deepEqual(r.settings, bio.settings, 'settings unchanged');
    assert.ok(r.examples.length >= 5);
    assert.match(r.summary, /Try one of these/);
  }
});

test('chapters that do not exist are explained', () => {
  const r = parseTweak('skip chapter 9', bio);
  assert.equal(r.ok, false);
  assert.match(r.summary, /no chapter 9.*4 topics/);
});

test('cannot turn off every type or skip every topic', () => {
  let r = parseTweak('no tf, no mc, no id, no order', bio);
  assert.ok(Object.values(r.settings.types).some((w) => w > 0));
  assert.match(r.summary, /every question type/);
  r = parseTweak('skip everything', bio);
  assert.equal(r.ok, false);
  assert.match(r.summary, /every topic/);
});

test('partly understood: applies what it can, names the rest', () => {
  const r = parseTweak('harder, and make it purple', bio);
  assert.equal(r.ok, true);
  assert.equal(r.settings.difficulty, 'hard');
  assert.equal(r.unknown.length, 1);
  assert.match(r.summary, /purple/);
});

test('tweaks stack on the current settings', () => {
  let s = parseTweak('harder', bio).settings;
  s = parseTweak('harder', bio, s).settings;
  assert.equal(s.difficulty, 'hard');
  const r = parseTweak('harder', bio, s);
  assert.match(r.summary, /hardest/);
  s = parseTweak('easier', bio, s).settings;
  assert.equal(s.difficulty, 'normal');
  s = parseTweak('more tf', bio, s).settings;
  s = parseTweak('more tf', bio, s).settings;
  assert.equal(s.types.tf, 5);
  s = parseTweak('new questions', bio, s).settings;
  s = parseTweak('new questions', bio, s).settings;
  assert.equal(s.seed, 3);
});

test('focusing a skipped topic brings it back, skipping a focus topic drops it', () => {
  let s = parseTweak('skip calvin cycle', bio).settings;
  s = parseTweak('focus on calvin', bio, s).settings;
  assert.deepEqual(s.hidden, []);
  assert.deepEqual(s.focus, ['calvin-cycle']);
  s = parseTweak('skip calvin', bio, s).settings;
  assert.deepEqual(s.focus, []);
});

test('result settings work with the engine', () => {
  const r = parseTweak('only mc, 12 questions, skip chapter 1', bio);
  const qs = buildQuestions(bio, r.settings);
  assert.equal(qs.length, 12);
  assert.ok(qs.every((q) => q.type === 'mc' && q.topic !== 'overview'));
  const m = buildMock(bio, parseTweak('mock exam 6 tf 4 mc', bio).settings);
  assert.deepEqual(m.sections.map((x) => [x.type, x.count]), [['tf', 6], ['mc', 4]]);
});

test('every example in EXAMPLES is understood', () => {
  for (const ex of EXAMPLES) assert.equal(parseTweak(ex, bio).ok, true, ex);
});

test('works without a pack', () => {
  const r = parseTweak('harder, 20 questions');
  assert.equal(r.ok, true);
  assert.equal(r.settings.count, 20);
});

test('helpers', () => {
  assert.equal(editDistance('ture', 'true'), 1);
  assert.equal(editDistance('calvn', 'calvin'), 1);
  assert.deepEqual(resolveTopics('merge', cs).ids, ['merge-sort']);
  const chips = describeSettings(parseTweak('focus on quicksort, only mc, hide flashcards', cs).settings, cs);
  assert.ok(chips.includes('Focus: Quicksort'));
  assert.ok(chips.some((c) => c.startsWith('Hidden: Flashcards')));
});
