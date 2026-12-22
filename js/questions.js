// Builds quiz questions from a pack, with no AI.
//
//   questionPool(pack, settings)   every question the pack can give (the bank)
//   buildQuestions(pack, settings) a practice set of settings.count questions
//   checkAnswer(question, response) true when the response is right
//
// Question types: tf, mc, id (identification and fill-in-the-blank), order.
// Everything is seeded: the same pack and settings give the same questions.
// See docs/PACK_FORMAT.md ("Questions the engine makes") for the shape.

import { normalizeSettings, QUESTION_TYPES } from './schema.js';
import { makeRng, shuffle, hashId } from './rng.js';

const TYPES = Object.keys(QUESTION_TYPES);
const BLANK = '_____';
const STOP = new Set('a an the of to in on at by for from with and or but is are was were be been being it its this that these those as into than then so such not no can will would should could may might has have had do does did which who whom whose what when where why how all any each every some most more less very also only just their there they them he she we you your our his her i if because about over under between through during before after up down out off again further once'.split(' '));

// ---------------------------------------------------------------- helpers

export function normText(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\b(the|a|an)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const words = (s) => normText(s).split(' ').filter((w) => w && !STOP.has(w));
// Comparing texts is the slow part with big packs, so remember their words.
const wordSets = new Map();
function wordSet(s) {
  let w = wordSets.get(s);
  if (!w) {
    if (wordSets.size > 20000) wordSets.clear();
    w = new Set(words(s));
    wordSets.set(s, w);
  }
  return w;
}
// Whole-word match. The plain search first skips nearly all the regex work.
const remember = (fn) => { const seen = new Map(); return (s) => { let v = seen.get(s); if (v === undefined) { if (seen.size > 20000) seen.clear(); v = fn(s); seen.set(s, v); } return v; }; };
const lower = remember((s) => s.toLowerCase());
const normKey = remember((s) => normText(s));
const hasWord = (text, w) => lower(text).includes(lower(w)) && wordRe(w).test(text);
const MAX_NOTES = 800; // terms and facts turned into questions at one time
const MAX_CANDS = 150; // wrong options compared per question; big packs are sampled
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRe = (w, flags = 'i') => new RegExp('(^|[^\\p{L}\\p{N}])(' + escapeRe(w) + ')(?=$|[^\\p{L}\\p{N}])', flags + 'u');

function similarity(a, b) {
  const A = wordSet(String(a));
  const B = wordSet(String(b));
  let both = 0;
  for (const w of A) if (B.has(w)) both++;
  const jac = A.size + B.size ? both / (A.size + B.size - both) : 0;
  const la = String(a).length;
  const lb = String(b).length;
  const len = Math.min(la, lb) / Math.max(la, lb, 1);
  return jac * 0.7 + len * 0.3;
}

function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

// "Deoxyribonucleic acid (DNA)" is right as the full name, the long name or "DNA".
export function answerVariants(text) {
  const t = String(text).trim();
  const out = [t];
  const paren = t.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
  if (paren) out.push(paren[1].trim(), paren[2].trim());
  for (const part of t.split(/\s*\/\s*/)) if (part !== t && part.length > 1) out.push(part);
  return [...new Set(out.filter(Boolean))];
}

// Picks `n` wrong options for `correct` from `cands` ([{ text, topic }]).
//   easy:   far-off options, other topics first
//   normal: same topic first, then other topics, in seeded random order
//   hard:   the closest-looking options, same topic first
// A candidate can carry `cmp`, the text used to judge closeness (for terms,
// their meaning), and `correctCmp` is the same for the right answer.
export function pickDistractors(correct, cands, topic, n, difficulty, rng, correctCmp = correct) {
  const seen = new Set([normKey(String(correct))]);
  const pool = [];
  if (cands.length > MAX_CANDS) {
    // keep the same topic, then an even spread of the rest from a seeded start
    const own = cands.filter((c) => c.topic === topic).slice(0, MAX_CANDS / 2);
    const rest = cands.filter((c) => c.topic !== topic);
    const step = Math.max(1, rest.length / (MAX_CANDS - own.length));
    const from = rng() * step;
    cands = own;
    for (let x = from; x < rest.length && cands.length < MAX_CANDS; x += step) cands.push(rest[Math.floor(x)]);
  }
  for (const c of cands) {
    const k = normKey(String(c.text));
    if (!k || seen.has(k)) continue;
    seen.add(k);
    pool.push({ ...c, sim: similarity(correctCmp, c.cmp ?? c.text), jitter: rng() });
  }
  const same = (c) => (c.topic === topic ? 1 : 0);
  if (difficulty === 'easy') pool.sort((a, b) => same(a) - same(b) || a.sim - b.sim || a.jitter - b.jitter);
  else if (difficulty === 'hard') pool.sort((a, b) => same(b) * 0.3 + b.sim - (same(a) * 0.3 + a.sim) || a.jitter - b.jitter);
  else pool.sort((a, b) => same(b) - same(a) || a.jitter - b.jitter);
  return pool.slice(0, n).map((c) => c.text);
}

function maskTerm(def, term) {
  let out = def;
  for (const v of answerVariants(term)) if (v.length >= 3) out = out.replace(new RegExp(wordRe(v).source, 'giu'), '$1' + BLANK);
  return out;
}

// The word or phrase worth blanking in a fact: a key term, else a number, else
// a name, else the longest meaningful word.
function blankTarget(fact, termNames, difficulty) {
  const found = termNames
    .filter((t) => t.length >= 3 && hasWord(fact, t))
    .sort((a, b) => b.length - a.length)[0];
  if (found) {
    const m = fact.match(wordRe(found));
    return { text: m[2], index: m.index + m[1].length, isTerm: true };
  }
  const tokens = [...fact.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)];
  const num = tokens.find((t) => /^\d[\d,.]*$/.test(t[0]));
  let pickTok = num;
  if (!pickTok) pickTok = tokens.find((t, i) => i > 0 && /^\p{Lu}/u.test(t[0]) && !STOP.has(t[0].toLowerCase()) && t[0].length >= 3);
  if (!pickTok) {
    const content = tokens.filter((t) => t[0].length >= 6 && !STOP.has(t[0].toLowerCase()));
    pickTok = content.sort((a, b) => b[0].length - a[0].length || a.index - b.index)[0];
  }
  if (!pickTok) return null;
  let text = pickTok[0];
  let index = pickTok.index;
  if (difficulty === 'hard') {
    // Hard: blank the next meaningful word too, so more of the fact is hidden.
    const i = tokens.indexOf(pickTok);
    const next = tokens[i + 1];
    if (next && !STOP.has(next[0].toLowerCase()) && /^\s+$/.test(fact.slice(index + text.length, next.index))) text = fact.slice(index, next.index + next[0].length);
  }
  return { text, index, isTerm: false };
}

function falseFact(fact, topicId, termObjs, rng) {
  // 1) swap a key term for another term of the same kind (closest meaning)
  const inFact = termObjs.filter((t) => t.term.length >= 3 && hasWord(fact, t.term));
  if (inFact.length) {
    const hit = inFact.sort((a, b) => b.term.length - a.term.length)[0];
    const near = termObjs.length > 400 ? termObjs.filter((t) => t.topic === topicId || t.topic === hit.topic).concat(termObjs.slice(0, 200)) : termObjs;
    const cands = near.filter((t) => !hasWord(fact, t.term) && !hasWord(t.term, hit.term)).map((t) => ({ text: t.term, cmp: t.def, topic: t.topic }));
    const [other] = pickDistractors(hit.term, cands, topicId, 1, 'hard', rng, hit.def);
    if (other) return { text: fact.replace(wordRe(hit.term), '$1' + other), changed: hit.term, to: other };
  }
  // 2) change a number
  const m = fact.match(/(^|[^\d.])(\d+(?:\.\d+)?)(?![\d.])/);
  if (m) {
    const n = parseFloat(m[2]);
    let alt;
    if (Number.isInteger(n) && n >= 1000 && n <= 2100) alt = n + [-10, -3, -1, 1, 2, 5, 10][Math.floor(rng() * 7)];
    else if (Number.isInteger(n)) alt = n <= 1 ? n + 2 : [n + 1, n - 1, n * 2][Math.floor(rng() * 3)];
    else alt = Math.round(n * 2 * 100) / 100;
    if (alt !== n) return { text: fact.slice(0, m.index + m[1].length) + alt + fact.slice(m.index + m[0].length), changed: m[2], to: String(alt) };
  }
  return null;
}

const PRONOUN = /^(it|its|it's|they|their|them|he|his|she|her|this|these|those|that)\b/i;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ------------------------------------------------------------- the bank

// Every question the pack can give with these settings. Hidden topics and
// types with weight 0 are left out. Each question has a stable `id`, and a
// `src` naming the note it came from (used to avoid near-duplicates).
export function questionPool(pack, settings) {
  const s = normalizeSettings(settings ?? pack.settings, new Set(pack.topics.map((t) => t.id)));
  const diff = s.difficulty;
  const seed = s.seed;
  const hidden = new Set(s.hidden);
  const topics = pack.topics.filter((t) => !hidden.has(t.id));
  const nOpts = diff === 'easy' ? 3 : 4;

  const allTermObjs = pack.topics.flatMap((t) => t.terms.map((x) => ({ ...x, topic: t.id })));
  const termCands = allTermObjs.map((x) => ({ text: x.term, cmp: x.def, topic: x.topic }));
  const defCands = allTermObjs.map((x) => ({ text: x.def, topic: x.topic }));
  const allTermNames = allTermObjs.map((x) => x.term);
  const stepCands = pack.topics.flatMap((t) => t.steps.flatMap((l) => l.items.map((it) => ({ text: it, topic: t.id }))));

  // A whole book has thousands of notes, and asking about all of them would
  // stall a phone. Each topic then gives a seeded share, so "New questions"
  // brings up different ones.
  const notes = topics.reduce((a, t) => a + t.terms.length + t.facts.length, 0);
  const share = notes > MAX_NOTES ? Math.max(3, Math.ceil(MAX_NOTES / topics.length / 2)) : Infinity;
  const some = (t, kind) => (t[kind].length > share ? new Set(shuffle(t[kind].map((_, i) => i), makeRng(seed, 'share', kind, t.id)).slice(0, share)) : null);

  const out = [];
  const ids = new Set();
  const add = (q, key) => {
    q.id = hashId([q.type, key, q.prompt].join('|'), 'g-');
    if (ids.has(q.id)) return;
    ids.add(q.id);
    out.push(q);
  };
  const rngFor = (...k) => makeRng(seed, diff, ...k);
  const mc = (q, correct, wrong, rng) => {
    const opts = shuffle([correct, ...wrong], rng);
    return { ...q, type: 'mc', options: opts, answer: opts.indexOf(correct) };
  };

  for (const t of topics) {

    // --- terms
    const useTerm = some(t, 'terms');
    t.terms.forEach((x, i) => {
      if (useTerm && !useTerm.has(i)) return;
      const src = 'term:' + t.id + ':' + i;
      const ref = { kind: 'term', topic: t.id, term: x.term };
      const why = x.term + ': ' + x.def;
      const masked = maskTerm(x.def, x.term);
      add({ topic: t.id, type: 'id', kind: 'term', prompt: cap(masked), answer: answerVariants(x.term), hint: diff === 'easy' ? hintFor(x.term) : '', why, ref, src, source: 'generated' }, src + ':id');

      let r = rngFor(src, 'mc-term');
      const wrongTerms = pickDistractors(x.term, termCands, t.id, nOpts - 1, diff, r, x.def);
      if (wrongTerms.length >= 2) add(mc({ topic: t.id, kind: 'term', prompt: 'Which term matches this? ' + masked, why, ref, src, source: 'generated' }, x.term, wrongTerms, r), src + ':mc-term');

      r = rngFor(src, 'mc-def');
      const wrongDefs = pickDistractors(x.def, defCands, t.id, nOpts - 1, diff, r);
      if (wrongDefs.length >= 2) add(mc({ topic: t.id, kind: 'def', prompt: 'What does "' + x.term + '" mean?', why, ref, src, source: 'generated' }, x.def, wrongDefs, r), src + ':mc-def');

      add({ topic: t.id, type: 'tf', kind: 'term', prompt: '"' + x.term + '" means: ' + x.def, answer: true, why: 'True. ' + why, ref, src, source: 'generated' }, src + ':tf1');
      r = rngFor(src, 'tf-false');
      // a meaning that does not name the term itself (that would give it away)
      const [otherDef] = pickDistractors(x.def, defCands.filter((d) => !answerVariants(x.term).some((v) => hasWord(d.text, v))), t.id, 1, diff, r);
      if (otherDef) {
        const owner = allTermObjs.find((y) => y.def === otherDef);
        add({ topic: t.id, type: 'tf', kind: 'term', prompt: '"' + x.term + '" means: ' + otherDef, answer: false, why: 'False. ' + why + (owner ? '. That meaning is ' + owner.term + '.' : ''), ref, src, source: 'generated' }, src + ':tf0');
      }
    });

    // --- facts
    const useFact = some(t, 'facts');
    t.facts.forEach((f, i) => {
      if (useFact && !useFact.has(i)) return;
      const src = 'fact:' + t.id + ':' + i;
      const ref = { kind: 'fact', topic: t.id, fact: f };
      // "It needs O(n) memory" means little alone: say what "it" is, unless
      // the topic title would give the answer away.
      const ctx = (hidden) => (PRONOUN.test(f) && !(hidden && t.title.toLowerCase().includes(hidden.toLowerCase())) ? t.title + ': ' : '');
      add({ topic: t.id, type: 'tf', kind: 'fact', prompt: ctx() + f, answer: true, why: 'True. ' + f, ref, src, source: 'generated' }, src + ':tf1');
      let r = rngFor(src, 'tf-false');
      const ff = falseFact(f, t.id, allTermObjs, r);
      if (ff) add({ topic: t.id, type: 'tf', kind: 'fact', prompt: ctx(ff.changed) + ff.text, answer: false, why: 'False. It is "' + ff.changed + '", not "' + ff.to + '". ' + f, ref, src, source: 'generated' }, src + ':tf0');

      const b = blankTarget(f, allTermNames, diff);
      if (!b) return;
      const prompt = ctx(b.text) + f.slice(0, b.index) + BLANK + f.slice(b.index + b.text.length);
      if (words(prompt).length < 3) return;
      add({ topic: t.id, type: 'id', kind: 'fill', prompt, answer: answerVariants(b.text), hint: diff === 'easy' ? hintFor(b.text) : '', why: f, ref, src, source: 'generated' }, src + ':fill');
      if (b.isTerm) {
        r = rngFor(src, 'mc-fill');
        const own = allTermObjs.find((y) => y.term.toLowerCase() === b.text.toLowerCase());
        const wrong = pickDistractors(b.text, termCands.filter((c) => !hasWord(f, c.text)), t.id, nOpts - 1, diff, r, own ? own.def : b.text);
        if (wrong.length >= 2) add(mc({ topic: t.id, kind: 'fill', prompt: 'Fill in the blank: ' + prompt, why: f, ref, src, source: 'generated' }, b.text, wrong, r), src + ':mc-fill');
      }
    });

    // --- traps
    t.traps.forEach((x, i) => {
      const src = 'trap:' + t.id + ':' + i;
      add({ topic: t.id, type: 'tf', kind: 'trap', prompt: x.statement, answer: x.answer, why: (x.answer ? 'True. ' : 'False. ') + (x.why || ''), ref: { kind: 'trap', topic: t.id, trap: i }, src, source: 'generated' }, src);
    });

    // --- steps
    t.steps.forEach((list, li) => {
      const src = 'steps:' + t.id + ':' + li;
      const items = list.items;
      const window = diff === 'easy' ? 4 : diff === 'hard' ? 10 : 6;
      if (items.length >= 3) {
        for (let start = 0; start < items.length; start += window) {
          let chunk = items.slice(start, start + window);
          if (chunk.length < 3) {
            if (start === 0) break;
            chunk = items.slice(Math.max(0, items.length - window));
            start = items.length;
          }
          const s0 = items.indexOf(chunk[0]);
          const label = chunk.length === items.length ? '' : ' (steps ' + (s0 + 1) + '–' + (s0 + chunk.length) + ')';
          add(orderQ({ topic: t.id, kind: 'steps', prompt: 'Put the steps of "' + list.title + '" in order' + label + '.', items: chunk, why: list.title + ': ' + chunk.map((c, k) => s0 + k + 1 + '. ' + c).join(' → '), ref: { kind: 'steps', topic: t.id, list: li, from: s0, to: s0 + chunk.length - 1 }, src, source: 'generated' }, rngFor(src, 'order', start)), src + ':order:' + start);
        }
      }
      // "What comes right after ...?"
      if (items.length >= 3) {
        for (let k = 0; k < items.length - 1; k++) {
          const r = rngFor(src, 'next', k);
          const same = items.filter((_, j) => j !== k && j !== k + 1).map((text) => ({ text, topic: t.id }));
          const wrong = pickDistractors(items[k + 1], same.concat(stepCands.filter((c) => !items.includes(c.text))), t.id, nOpts - 1, diff === 'easy' ? 'normal' : diff, r);
          if (wrong.length >= 2) add(mc({ topic: t.id, kind: 'next-step', prompt: 'In "' + list.title + '", what comes right after: ' + items[k] + '?', why: 'Step ' + (k + 1) + ': ' + items[k] + ' → step ' + (k + 2) + ': ' + items[k + 1], ref: { kind: 'steps', topic: t.id, list: li, from: k, to: k + 1, highlight: k + 1 }, src: src + ':' + k, source: 'generated' }, items[k + 1], wrong, r), src + ':next:' + k);
        }
      }
    });
  }

  // --- questions written in the notes (or by a chatbot)
  for (const q of pack.questions) {
    if (hidden.has(q.topic)) continue;
    const src = 'q:' + q.id;
    const base = { topic: q.topic, kind: 'authored', prompt: q.prompt, why: q.why, ref: { kind: 'question', topic: q.topic, question: q.id }, src, source: q.source };
    let made;
    if (q.type === 'tf') made = { ...base, type: 'tf', answer: q.answer };
    else if (q.type === 'mc') made = mc(base, q.options[q.answer], q.options.filter((_, k) => k !== q.answer), rngFor(src));
    else if (q.type === 'order') made = orderQ(base, rngFor(src), q.items);
    else made = { ...base, type: 'id', answer: q.answer.flatMap(answerVariants) };
    add(made, src);
  }

  return out.filter((q) => (s.types[q.type] ?? 0) > 0);
}

function hintFor(text) {
  const w = String(text).trim();
  if (/^\d[\d,.]*$/.test(w)) return 'A number';
  return 'Starts with "' + w.charAt(0).toUpperCase() + '", ' + w.replace(/\s/g, '').length + ' letters';
}

// An order question shows `options` shuffled; `answer` lists option indexes in
// the right order. `items` keeps the right order for the explanation.
function orderQ(q, rng, items = q.items) {
  const idx = items.map((_, i) => i);
  let perm = shuffle(idx, rng);
  for (let tries = 0; tries < 5 && perm.every((v, i) => v === i); tries++) perm = shuffle(idx, rng);
  if (perm.every((v, i) => v === i)) perm = idx.slice(1).concat(0);
  const options = perm.map((i) => items[i]);
  return { ...q, type: 'order', items: items.slice(), options, answer: items.map((_, i) => perm.indexOf(i)) };
}

// ---------------------------------------------------------- picking a set

// Picks `n` questions from `pool`, spread across topics (focus topics twice as
// often), avoiding two questions from the same note until it has to.
export function pickSpread(pool, n, { focus = [], rng, used = new Set() } = {}) {
  const byTopic = new Map();
  for (const q of shuffle(pool, rng)) {
    if (!byTopic.has(q.topic)) byTopic.set(q.topic, []);
    byTopic.get(q.topic).push(q);
  }
  // Variety: within a topic, alternate kinds (term, fact, trap, steps ...).
  for (const [k, list] of byTopic) byTopic.set(k, interleaveBy(list, (q) => q.kind));
  const focusSet = new Set(focus);
  const picked = [];
  const takenIds = new Set();
  for (const pass of [0, 1]) {
    let progress = true;
    while (picked.length < n && progress) {
      progress = false;
      const round = shuffle([...byTopic.keys()].flatMap((k) => (focusSet.has(k) ? [k, k] : [k])), rng);
      for (const k of round) {
        if (picked.length >= n) break;
        const list = byTopic.get(k);
        const i = list.findIndex((q) => !takenIds.has(q.id) && (pass === 1 || !used.has(q.src)));
        if (i < 0) continue;
        const [q] = list.splice(i, 1);
        takenIds.add(q.id);
        used.add(q.src);
        picked.push(q);
        progress = true;
      }
    }
  }
  return picked;
}

function interleaveBy(list, keyFn) {
  const groups = new Map();
  for (const x of list) {
    const k = keyFn(x);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(x);
  }
  const out = [];
  const gs = [...groups.values()];
  for (let i = 0; out.length < list.length; i++) for (const g of gs) if (g[i]) out.push(g[i]);
  return out;
}

// Splits `count` across types by weight, never asking a type for more than it has.
export function allocate(count, weights, available) {
  const types = Object.keys(weights).filter((t) => weights[t] > 0 && available[t] > 0);
  const want = Object.fromEntries(types.map((t) => [t, 0]));
  let left = Math.min(count, types.reduce((a, t) => a + available[t], 0));
  while (left > 0) {
    const open = types.filter((t) => want[t] < available[t]);
    if (!open.length) break;
    const total = open.reduce((a, t) => a + weights[t], 0);
    const share = open.map((t) => ({ t, x: (left * weights[t]) / total }));
    let given = 0;
    for (const { t, x } of share) {
      const g = Math.min(Math.floor(x), available[t] - want[t]);
      want[t] += g;
      given += g;
    }
    if (given === 0) {
      // hand out the remainder one at a time, biggest share first
      share.sort((a, b) => (b.x % 1) - (a.x % 1) || weights[b.t] - weights[a.t] || TYPES.indexOf(a.t) - TYPES.indexOf(b.t));
      for (const { t } of share) {
        if (left - given <= 0) break;
        if (want[t] < available[t]) { want[t]++; given++; }
      }
    }
    left -= given;
  }
  return want;
}

// A practice set: settings.count questions, mixed types, spread over topics.
// `settings` defaults to pack.settings. Returns an array of questions.
export function buildQuestions(pack, settings) {
  const s = normalizeSettings(settings ?? pack.settings, new Set(pack.topics.map((t) => t.id)));
  const pool = questionPool(pack, s);
  const available = Object.fromEntries(TYPES.map((t) => [t, pool.filter((q) => q.type === t).length]));
  const want = allocate(s.count, s.types, available);
  const rng = makeRng(s.seed, 'practice');
  const focus = s.focus.length ? s.focus : pack.focus;
  const used = new Set();
  const picked = [];
  for (const t of TYPES) {
    if (!want[t]) continue;
    picked.push(...pickSpread(pool.filter((q) => q.type === t), want[t], { focus, rng, used }));
  }
  return shuffle(picked, rng);
}

// ---------------------------------------------------------------- checking

// response: tf → true/false, mc → option index, id → typed text,
// order → array of option indexes in the order the student put them.
export function checkAnswer(q, response) {
  if (response == null || response === '') return false;
  if (q.type === 'tf') {
    const r = typeof response === 'string' ? /^(t|true|yes)$/i.test(response.trim()) ? true : /^(f|false|no)$/i.test(response.trim()) ? false : null : response;
    return r === q.answer;
  }
  if (q.type === 'mc') return Number(response) === q.answer;
  if (q.type === 'order') return Array.isArray(response) && response.length === q.answer.length && response.every((v, i) => Number(v) === q.answer[i]);
  const got = normText(response);
  if (!got) return false;
  return q.answer.some((a) => {
    const want = normText(a);
    if (got === want) return true;
    if (/\d/.test(want)) return got.replace(/[\s,]/g, '') === want.replace(/[\s,]/g, '');
    const tol = want.length >= 10 ? 2 : want.length >= 5 ? 1 : 0;
    return tol > 0 && levenshtein(got, want) <= tol;
  });
}

// For order questions: how many positions are right (for partial feedback).
export function orderCorrectCount(q, response) {
  if (q.type !== 'order' || !Array.isArray(response)) return 0;
  return q.answer.filter((v, i) => Number(response[i]) === v).length;
}

// The right answer as text, for results screens.
export function answerText(q) {
  if (q.type === 'tf') return q.answer ? 'True' : 'False';
  if (q.type === 'mc') return q.options[q.answer];
  if (q.type === 'order') return q.items.join(' → ');
  return q.answer[0];
}
