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
import { skillsFor, solveQuestions, coreQuestions } from './solve/skills.js';
import { makeRng, shuffle, hashId } from './rng.js';
import { soundFact, strictFact, soundTerm, strictTerm, conceptsOf, listsOf, tablesOf, flipped, oneOpposite, stems, words as split } from './quality.js';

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

// What shape a phrase has. Wrong choices must have the same shape as the right
// one, or the odd one out gives the answer away.
const shapeOf = remember((t) => ({
  code: /[a-z][A-Z]|[_()]|\w\.\w/.test(t),
  acronym: /^\p{Lu}[\p{Lu}\d-]{1,6}$/u.test(t),
  name: /^\p{Lu}\p{Ll}+(?:\s+(?:\p{Lu}|de|ng|of|the)[\p{L}.]*)+$/u.test(t),
  plural: /(?:[^su]|sse)s$/i.test(t),
  doing: /\wing$/i.test(t),
  words: split(t).length,
}));
function shapeGap(a, b) {
  const x = shapeOf(a);
  const y = shapeOf(b);
  return (x.code !== y.code ? 3 : 0) + (x.acronym !== y.acronym ? 1 : 0) + (x.name !== y.name ? 0.5 : 0) + (x.plural !== y.plural ? 1.5 : 0) + (x.doing !== y.doing ? 0.7 : 0) + Math.min(2, Math.abs(x.words - y.words)) * 0.5;
}

// Two texts that say the same thing, or one inside the other, cannot be
// choices side by side: "tree" and "binary tree" would both look right.
const stemSet = remember((s) => stems(s));
function overlaps(a, b) {
  const A = stemSet(a);
  const B = stemSet(b);
  if (!A.size || !B.size) return normText(a) === normText(b);
  let both = 0;
  for (const w of A) if (B.has(w)) both++;
  return both === Math.min(A.size, B.size);
}

// "heap data structure" and "min-heap": a wider and a narrower name for one thing.
const EXTRA = /\b(?:data structures?|algorithms?|methods?|techniques?|circuits?|devices?|binary)\b/gi;
const sameCore = (a, b) => { const [x, y] = [a, b].map((s) => s.replace(EXTRA, ' ').trim()); return !!x && !!y && overlaps(x, y); };

// Would the sentence be right with this idea in it too? Yes when the notes say
// nearly the same of it: "Quicksort runs in O(n log n) time on average".
function alsoTrue(sentence, c, known) {
  c.said ||= known.filter((k) => c.forms.some((f) => hasWord(k, f)));
  const A = stemSet(sentence);
  const costs = costsIn(sentence).join();
  return c.said.some((k) => {
    if (costs && costsIn(k).join() !== costs) return false;
    const B = stemSet(k);
    let both = 0;
    for (const w of A) if (B.has(w)) both++;
    return both / (A.size + B.size - both) > 0.5;
  });
}

// "Quicksort is a sorting algorithm": the wider word is right wherever the
// narrower one is, so the two are never choices side by side.
function kindOf(narrow, wide, known) {
  return known.some((k) => /\b(?:is|are)\b/.test(k) && hasWord(k.slice(k.search(/\b(?:is|are)\b/)), wide) && hasWord(k.slice(0, k.search(/\b(?:is|are)\b/)), narrow));
}

// "O(n^2)" and "O( n² )" are one running time.
const costsIn = (s) => (String(s).match(/[OΘΩ]\s?\([^()]*(?:\([^()]*\))?[^()]*\)/g) || []).map((x) => x.replace(/[\s^]/g, '').replace(/²/g, '2').replace(/³/g, '3').toLowerCase());

const KNOWN_COSTS = [
  [/^merge[- ]?sorts?$/i, ['o(nlogn)']], [/^heap[- ]?sorts?$/i, ['o(nlogn)']], [/^quick[- ]?sorts?$/i, ['o(nlogn)', 'o(n2)']],
  [/^(?:insertion|bubble)[- ]?sorts?$/i, ['o(n)', 'o(n2)']], [/^selection[- ]?sorts?$/i, ['o(n2)']], [/^counting[- ]?sorts?$/i, ['o(n+k)', 'o(n)']],
  [/^radix[- ]?sorts?$/i, ['o(d(n+k))', 'o(n+k)', 'o(nk)', 'o(n)']], [/^binary search$/i, ['o(logn)', 'o(1)']], [/^linear search$/i, ['o(n)', 'o(1)']],
];

const subjectAt = (fact, w) => { const i = fact.search(wordRe(w)); return i >= 0 && i < 5; };

// Do the notes ever start a sentence with it? ("Quicksort runs ...")
const leads = (c, known) => (c.leads ??= known.some((k) => c.forms.some((f) => new RegExp('^(?:an? |the )?' + escapeRe(f) + '\\b', 'i').test(k))));

// "a divide and conquer sorting algorithm" fits merge sort and quicksort, so
// it cannot be asked as if it named one of them.
function fitsOthers(x, known) {
  const def = normKey(x.def);
  if (def.length < 8) return false;
  return known.some((k) => {
    const at = normKey(k).indexOf(def);
    return at > 0 && !answerVariants(x.term).some((v) => normKey(k).slice(0, at).split(' ').slice(-normKey(v).split(' ').length - 1).join(' ').includes(normKey(v)));
  });
}

// Wrong choices for a word taken out of a fact.
// In text read out of a file (`common` is given then), keep only ideas of the same family: a
// shared word ("next state", "present state"), a shared ending ("quicksort",
// "merge sort"), or words the lesson keeps using together ("edges", "vertices").
const SAME_THING = [['vertex', 'node'], ['vertice', 'node'], ['edge', 'arc'], ['array', 'list'], ['root', 'zero'], ['method', 'function']];
const lastWord = (s) => normText(s).split(' ').pop().replace(/s$/, '');
function sameFamily(a, c, known, common) {
  const [x, y] = [lastWord(a), lastWord(c.text)];
  if (x === y || x.length > 5 && y.length > 3 && x.endsWith(y) || y.length > 5 && x.length > 3 && y.endsWith(x)) return true;
  if ([...stemSet(c.text)].some((w) => stemSet(a).has(w))) return true;
  if (common(a) || common(c.text) || /\s/.test(a.trim()) || /\s/.test(c.text)) return false;
  c.said ||= known.filter((k) => c.forms.some((f) => hasWord(k, f)));
  return c.said.filter((k) => hasWord(k, a) || hasWord(k, x) || hasWord(k, x + 's')).length >= 3;
}

function wrongConcepts(answer, fact, topicId, concepts, n, diff, rng, known, common = null) {
  const own = concepts.find((c) => c.forms.some((f) => normKey(f) === normKey(answer)));
  const inFact = stemSet(fact);
  const mine = stemSet(answer);
  const costs = subjectAt(fact, answer) ? costsIn(fact) : [];
  const subject = subjectAt(fact, answer);
  let near = concepts;
  if (concepts.length > 300) near = concepts.filter((c) => c.topics.has(topicId)).concat(shuffle(concepts, rng).slice(0, 150));
  const pool = [];
  for (const c of near) {
    const theirs = [...stemSet(c.text)];
    if (overlaps(c.text, answer) || sameCore(c.text, answer) || common && (/^\p{L}+(?:ary|onic|ating)$/iu.test(c.text) || c.text.length > 4 && lower(fact).includes(lower(c.text).replace(/s$/, ''))) || theirs.every((w) => inFact.has(w))) continue;
    // match "instances" with "attributes", "instance" with "attribute"
    const text = c.forms.slice().sort((a, b) => shapeGap(answer, a) - shapeGap(answer, b))[0];
    const gap = shapeGap(answer, text);
    if (gap >= 2) continue;
    // "Final classes are derived from one superclass": a final class is a subclass too
    if (new RegExp('^(?:sub|super)' + lastWord(text).replace(/(?:es|s)$/i, '').replace(/[^\p{L}]/gu, '') + '(?:s|es)?$', 'i').test(lastWord(answer))) continue;
    if (SAME_THING.some((p) => p.includes(lastWord(answer)) && p.includes(lastWord(text)))) continue;
    if (common && !sameFamily(answer, c, known, common)) continue;
    if (alsoTrue(fact.replace(wordRe(answer), '$1' + text), c, known)) continue;
    if (kindOf(answer, c.text, known)) continue;
    // insertion sort is O(n²) too: only an idea whose own running times are known and differ
    if (costs.length && (!c.costs || costs.some((x) => c.costs.has(x)))) continue;
    const same = c.topics.has(topicId) ? 1 : 0;
    const share = theirs.some((w) => mine.has(w)) ? 1 : 0; // "left subtree" for "right subtree"
    const kin = own && own.def && c.def ? 1 : 0;
    const close = same + share * 1.5 + kin * 0.7 + (subject && leads(c, known) ? 1 : 0) + (own ? similarity(own.def || own.text, c.def || c.text) : 0);
    pool.push({ text, cost: gap + (diff === 'easy' ? close * 0.4 : diff === 'hard' ? -close * 1.5 : -close * 0.7) + rng() * (diff === 'hard' ? 0.4 : 1) });
  }
  pool.sort((a, b) => a.cost - b.cost);
  const out = [];
  for (const c of pool) if (out.length < n && !out.some((o) => overlaps(o, c.text))) out.push(c.text);
  return out;
}

// Choices in one style: "Attributes" next to "instance" points at the answer.
function sameCase(list) {
  if (list.some((t) => shapeOf(t).code)) return list;
  return list.map((t) => (/^\p{Ll}{2}/u.test(t) ? cap(t) : t));
}

const COUNTED = /^\s*(?:%|percent|base|children|people|men|members|km|kg|[\p{L}-]+\s\p{L}{3,}s\b|\p{L}{4,}s\b)/iu;

// The words in a fact worth asking for, best first: a term, an idea the notes
// come back to, a year or a counted number. Nothing worth it: no question.
// (A blank over "probably" or "outward" teaches nothing.)
function blankTargets(fact, concepts, difficulty) {
  const found = [];
  for (const c of concepts) {
    for (const v of c.forms) {
      if (v.length < 2 || !hasWord(fact, v)) continue;
      const m = fact.match(wordRe(v));
      const index = m.index + m[1].length;
      // part of a longer name ("hash" in "hash-table", "sampleMethod" in "sampleMethod()")
      if (/[-_.(’'‘]/.test(fact[index - 1] || '') && !/[\s(“"]/.test(fact[index - 1]) || /^(?:[-_(]|\.\w|[’']\p{L}{2})/u.test(fact.slice(index + m[2].length))) continue;
      // "Breadth-first search (BFS)": the short name beside it gives it away
      if (fact[index - 1] === '(' || /^\s*\(\p{Lu}{2,}s?\)/u.test(fact.slice(index + m[2].length))) continue;
      const rest = stemSet(fact.replace(wordRe(v), '$1'));
      if ([...stemSet(m[2])].some((w) => rest.has(w))) continue; // the rest gives it away
      found.push({ text: m[2], index, weight: c.weight, concept: c, isTerm: true });
      break;
    }
  }
  const inside = (x, y) => y !== x && y.index <= x.index && y.index + y.text.length >= x.index + x.text.length && y.text.length > x.text.length;
  const best = found.filter((x) => !found.some((y) => inside(x, y)));
  for (const m of fact.matchAll(/(?<![\p{L}\p{N}.,^(+\-*/=₀-₉])\d[\d,]*(?:\.\d+)?(?![\p{L}\p{N}^)+*/=-]|[.,]\d|\s*[+*/=^])/gu)) {
    const text = m[0].replace(/,$/, '');
    const year = /^(?:1\d|20)\d\d$/.test(text);
    const n = parseFloat(text.replace(/,/g, ''));
    const after = fact.slice(m.index + text.length);
    const before = fact.slice(0, m.index);
    if (year || n > (difficulty === 'hard' ? 1 : 2) && COUNTED.test(after) || n > 1 && /\b(?:base|of|is|are|at|exactly|about|than|radix)\s$/.test(before)) best.push({ text, index: m.index, weight: year ? 3 : 2.5, number: true });
  }
  return best.sort((a, b) => b.weight - a.weight || b.text.length - a.text.length);
}

// A believable false version of a true sentence, or null.
function falseFact(fact, topicId, concepts, targets, rng, known, diff, common) {
  const flip = flipped(fact, rng);
  if (flip && !known.some((k) => normKey(k) === normKey(flip.text))) return { ...flip, tier: 0 };
  const negative = /\b(?:no|not|never|cannot)\b/i.test(fact); // "there is no rule for X" is often true of Y too
  const maybe = /\b(?:can|may|could|might) (?:also )?be\b/i.test(fact); // "can be built from lists": who says other things cannot?
  for (const hit of targets) {
    if (common && maybe && !hit.number) continue;
    if (common && negative && !hit.number) continue;
    if (hit.number) {
      const n = parseFloat(hit.text.replace(/,/g, ''));
      let alt;
      if (Number.isInteger(n) && n >= 1000 && n <= 2100) alt = n + [-10, -3, -1, 1, 2, 5, 10][Math.floor(rng() * 7)];
      else if (Number.isInteger(n)) alt = n <= 1 ? n + 2 : [n + 1, n - 1, n * 2][Math.floor(rng() * 3)];
      else alt = Math.round(n * 2 * 100) / 100;
      return { text: fact.slice(0, hit.index) + alt + fact.slice(hit.index + hit.text.length), changed: hit.text, to: String(alt), tier: 0 };
    }
    const [other] = wrongConcepts(hit.text, fact, topicId, concepts, 1, diff === 'easy' ? 'normal' : 'hard', rng, known, common);
    if (!other || shapeGap(hit.text, other) >= 1.5) continue;
    const plain = /^\p{Lu}\p{Ll}[\p{Ll}\s-]*$/u.test(other); // "Attributes", not "Rizal" in a sentence that keeps capitals
    const to = hit.index === 0 && /^\p{Lu}/u.test(hit.text) ? cap(other) : plain && /^\p{Ll}/u.test(hit.text) ? other.charAt(0).toLowerCase() + other.slice(1) : other;
    // "an instance" but "a method"
    const head = fact.slice(0, hit.index).replace(/\b(a)n?(\s)$/i, (m, x, sp) => (/^[aeiou]/i.test(to) ? x + 'n' : x) + sp);
    return { text: head + to + fact.slice(hit.index + hit.text.length), changed: hit.text, to, tier: hit.weight >= 3 ? 0 : 1 };
  }
  return null;
}

// "Output is determined by ...": of what? The topic's name says it.
const BARE = /^(?:the )?(?:outputs?|inputs?|results?|values?|order|size|number|complexity|running time)\s+(?:is|are|can|cannot|depends?|changes?|must|will|does|has|have)\b/i;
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
  const nOpts = s.choices || (diff === 'easy' ? 3 : 4);

  // Text read out of a file is judged harder than notes someone typed.
  const okTerm = (x, t) => (t.pages ? strictTerm : soundTerm)(x.term, x.def);
  const okFact = (f, t) => (t.pages ? strictFact(f) : soundFact(f));
  // "Decoder" in the slides and "Decoders" in the handout are one term: ask the
  // fuller meaning, and never offer both as choices.
  const byName = new Map();
  for (const t of pack.topics) for (const x of t.terms) {
    if (!okTerm(x, t)) continue;
    const k = [...stems(x.term)].sort().join(' ') || x.term;
    if (!byName.has(k) || x.def.length > byName.get(k).x.def.length) byName.set(k, { x, t });
  }
  const main = new Set([...byName.values()].map((e) => e.x));
  const allTermObjs = pack.topics.flatMap((t) => t.terms.filter((x) => main.has(x)).map((x) => ({ ...x, topic: t.id })));
  const termCands = allTermObjs.map((x) => ({ text: x.term, cmp: x.def, topic: x.topic }));
  const defCands = allTermObjs.map((x) => ({ text: x.def, topic: x.topic }));
  const concepts = conceptsOf(pack.topics, okTerm);
  // running times written anywhere in the lesson about an idea
  for (const t of pack.topics) {
    const costs = costsIn([t.body, ...t.facts].join('\n'));
    if (costs.length) for (const c of concepts) if (overlaps(t.title, c.text)) c.costs = new Set([...(c.costs || []), ...costs]);
  }
  // ... and what everyone knows, for the times the slides give only one of them
  for (const c of concepts) for (const [re, costs] of KNOWN_COSTS) if (re.test(c.text)) c.costs = new Set([...(c.costs || []), ...costs]);
  const known = pack.topics.flatMap((t) => [...t.facts, ...t.terms.map((x) => x.term + ' is ' + x.def)]);
  const facts = pack.topics.flatMap((t) => t.facts);
  // "at most its parent" (max-heap) and "at least its parent" (min-heap): each is
  // right only under its own heading, so alone neither can be asked.
  // "root" in a chapter on roots: blanking it out asks nothing
  const common = remember((w) => facts.length >= 8 && facts.filter((f) => hasWord(f, w) || hasWord(f, w + 's')).length > facts.length * 0.15);
  const needsContext = oneOpposite(facts);
  const lists = new Map(pack.topics.map((t) => [t.id, listsOf(t)]));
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
    q.id = hashId([q.type, key, q.prompt + (q.code || '')].join('|'), 'g-');
    const same = [q.type, normKey(q.prompt), q.type === 'mc' ? normKey(q.options[q.answer]) : ''].join('|');
    if (ids.has(q.id) || q.kind !== 'solve' && q.kind !== 'authored' && ids.has(same)) return; // the same line in two files is asked once
    ids.add(q.id);
    ids.add(same);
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
      if (useTerm && !useTerm.has(i) || !main.has(x)) return;
      const src = 'term:' + t.id + ':' + i;
      const ref = { kind: 'term', topic: t.id, term: x.term };
      const why = x.term + ': ' + x.def;
      const masked = maskTerm(x.def, x.term);
      const only = !fitsOthers(x, facts);
      if (only) add({ topic: t.id, type: 'id', kind: 'term', prompt: cap(masked), answer: answerVariants(x.term), hint: diff === 'easy' ? hintFor(x.term) : '', why, ref, src, source: 'generated' }, src + ':id');

      let r = rngFor(src, 'mc-term');
      const wrongTerms = pickDistractors(x.term, termCands, t.id, nOpts - 1, diff, r, x.def);
      if (wrongTerms.length >= 2 && only) add(mc({ topic: t.id, kind: 'term', prompt: 'Which term matches this? ' + masked, why, ref, src, source: 'generated' }, x.term, wrongTerms, r), src + ':mc-term');

      r = rngFor(src, 'mc-def');
      const wrongDefs = pickDistractors(x.def, defCands.filter((d) => d.text.length <= 200 && similarity(d.text, x.def) < 0.75), t.id, nOpts - 1, diff, r);
      if (wrongDefs.length >= 2 && x.def.length <= 200) add(mc({ topic: t.id, kind: 'def', prompt: 'What does "' + x.term + '" mean?', why, ref, src, source: 'generated' }, x.def, wrongDefs, r), src + ':mc-def');

      add({ topic: t.id, type: 'tf', kind: 'term', prompt: '"' + x.term + '" means: ' + x.def, answer: true, why: 'True. ' + why, ref, src, source: 'generated' }, src + ':tf1');
      r = rngFor(src, 'tf-false');
      // a meaning that does not name the term itself (that would give it away)
      const [otherDef] = pickDistractors(x.def, defCands.filter((d) => similarity(d.text, x.def) < 0.75 && !answerVariants(x.term).some((v) => hasWord(d.text, v))), t.id, 1, diff, r);
      if (otherDef) {
        const owner = allTermObjs.find((y) => y.def === otherDef);
        add({ topic: t.id, type: 'tf', kind: 'term', prompt: '"' + x.term + '" means: ' + otherDef, answer: false, why: 'False. ' + why + (owner ? '. That meaning is ' + owner.term + '.' : ''), ref, src, source: 'generated' }, src + ':tf0');
      }
    });

    // --- facts
    const useFact = some(t, 'facts');
    t.facts.forEach((f, i) => {
      if (useFact && !useFact.has(i)) return;
      if (!okFact(f, t) || needsContext.has(f)) return;
      // "Merge sort is a divide and conquer algorithm" and the term "Merge sort"
      // ask the same thing, so a quiz takes only one of them.
      const twin = t.terms.findIndex((x) => x.def.length > 12 && f.toLowerCase().includes(x.def.toLowerCase()) && okTerm(x, t));
      const key = 'fact:' + t.id + ':' + i;
      const src = twin >= 0 ? 'term:' + t.id + ':' + twin : key;
      const ref = { kind: 'fact', topic: t.id, fact: f };
      // "It needs O(n) memory" means little alone: say what "it" is, unless
      // the topic title would give the answer away.
      const ctx = (hidden) => ((PRONOUN.test(f) || BARE.test(f) || /\b(?:this|the) (?:method|algorithm|technique|approach)\b/i.test(f) && !hasWord(f, t.title)) && !(hidden && t.title.toLowerCase().includes(hidden.toLowerCase())) ? t.title + ': ' : '');
      // "Merge sort: It needs O(n) ...": merge sort is already said
      const ideas = PRONOUN.test(f) ? concepts.filter((c) => !overlaps(c.text, t.title)) : concepts;
      const targets = blankTargets(f, ideas, diff);
      if (twin < 0) add({ topic: t.id, type: 'tf', kind: 'fact', prompt: ctx() + f, answer: true, why: 'True. ' + f, ref, src, source: 'generated', tier: targets.length ? 1 : 2 }, key + ':tf1');
      let r = rngFor(key, 'tf-false');
      const ff = falseFact(f, t.id, ideas, targets, r, known, diff, t.pages ? common : null);
      if (ff) add({ topic: t.id, type: 'tf', kind: 'fact', prompt: ctx(ff.changed) + ff.text, answer: false, why: 'False. It is "' + ff.changed + '", not "' + ff.to + '". ' + f, ref, src, source: 'generated', tier: ff.tier }, key + ':tf0');

      const b = targets[0];
      if (!b || twin >= 0 && b.concept && overlaps(b.text, t.terms[twin].term)) return;
      const prompt = ctx(b.text) + f.slice(0, b.index) + BLANK + f.slice(b.index + b.text.length);
      if (words(prompt).length < 4) return;
      // Typing the word is fair only when the notes make it a term, or it is a number.
      const only = b.number || !concepts.some((c) => c !== b.concept && !overlaps(c.text, b.text) && !c.forms.some((x) => hasWord(f, x)) && alsoTrue(f.replace(wordRe(b.text), '$1' + c.text), c, known));
      if (only && !(t.pages && !b.number && common(b.text)) && (b.number || b.weight >= 3 || b.text.includes(' ') && leads(b.concept, known))) add({ topic: t.id, type: 'id', kind: 'fill', prompt, answer: [...new Set([...answerVariants(b.text), ...(b.concept ? b.concept.forms : [])])], hint: diff === 'easy' ? hintFor(b.text) : '', why: f, ref, src, source: 'generated', tier: 1 }, key + ':fill');
      if (b.isTerm) {
        r = rngFor(key, 'mc-fill');
        const wrong = wrongConcepts(b.text, f, t.id, ideas, nOpts - 1, diff, r, known, t.pages ? common : null);
        if (wrong.length >= (t.pages ? 2 : Math.min(3, nOpts - 1))) {
          const [right, ...rest] = sameCase([b.text, ...wrong]);
          add(mc({ topic: t.id, kind: 'fill', prompt: 'Fill in the blank: ' + prompt.replace(/\b(a)n? _____/i, '$1(n) _____'), why: f, ref, src, source: 'generated', tier: 1 }, right, rest, r), key + ':mc-fill');
        }
      }
    });

    // --- lists: "Types of X:" and its bullets
    lists.get(t.id).forEach((list, i) => {
      const src = 'list:' + t.id + ':' + i;
      const all = list.items.join('; ');
      const why = list.ask + ': ' + all + '.';
      const base = { topic: t.id, kind: 'list', why, ref: { kind: 'fact', topic: t.id, fact: list.ask + ': ' + all }, src, source: 'generated' };
      // Wrong choices: items of other lists, then ideas from the notes.
      const outside = (r, n) => {
        const pool = [...lists.values()].flat().filter((l) => l !== list).flatMap((l) => l.items.map((text) => ({ text, topic: l.topic })))
          .concat(concepts.map((c) => ({ text: c.text, topic: c.topic })))
          .filter((c) => !hasWord(all, c.text) && ![...stemSet(c.text)].some((w) => stemSet(list.ask).has(w)) && !list.items.some((x) => overlaps(x, c.text)));
        const cost = (c) => shapeGap(list.items[0], c.text) + Math.abs(list.items[0].length - c.text.length) / 20 - (c.topic === t.id ? 0.5 : 0);
        const out = [];
        for (const c of shuffle(pool, r).sort((a, b) => cost(a) - cost(b))) if (out.length < n && !out.some((o) => overlaps(o, c.text))) out.push(c.text);
        return out;
      };
      let r = rngFor(src, 'not');
      const [odd] = outside(r, 1);
      if (odd) {
        const [right, ...rest] = sameCase([odd, ...shuffle(list.items, r).slice(0, nOpts - 1)]);
        if (rest.length >= 2) add(mc({ ...base, prompt: 'Which one does NOT belong? "' + list.ask + '"' }, right, rest, r), src + ':not');
      }
      list.items.forEach((item, k) => {
        r = rngFor(src, 'is', k);
        const wrong = outside(r, nOpts - 1);
        if (wrong.length < Math.min(3, nOpts - 1)) return;
        const [right, ...rest] = sameCase([item, ...wrong]);
        add(mc({ ...base, prompt: 'Which one belongs here? "' + list.ask + '"' }, right, rest, r), src + ':is:' + k);
      });
      if (list.items.every((x) => split(x).length <= 3)) add({ ...base, type: 'id', prompt: 'Give any one: "' + list.ask + '"', answer: list.items.flatMap(answerVariants), hint: diff === 'easy' ? list.items.length + ' answers are possible' : '' }, src + ':any');
    });

    // --- tables: a named row, a named column
    tablesOf(t).forEach((tab, ti) => tab.rows.forEach((row, ri) => {
      const src = 'table:' + t.id + ':' + ti + ':' + ri;
      const line = row[0] + ': ' + tab.head.slice(1).map((h, k) => h + ' = ' + row[k + 1]).join(', ');
      const base = { topic: t.id, kind: 'list', ref: { kind: 'fact', topic: t.id, fact: line }, src, source: 'generated' };
      for (let c = 1; c < tab.head.length; c++) {
        const right = row[c];
        const others = [...tab.rows.map((x) => x[c]), ...tab.rows.flatMap((x) => x.slice(1))].filter((v, k, a) => normText(v) !== normText(right) && a.findIndex((y) => normText(y) === normText(v)) === k);
        const r = rngFor(src, c);
        if (others.length >= 2) add(mc({ ...base, prompt: row[0] + ': what is under "' + tab.head[c] + '" in the table?', why: line }, right, shuffle(others, r).slice(0, nOpts - 1), r), src + ':' + c);
        const say = (v) => row[0] + ' | ' + tab.head[c] + ': ' + v;
        add({ ...base, type: 'tf', prompt: say(right), answer: true, why: 'True. ' + line }, src + ':t' + c);
        if (others.length) add({ ...base, type: 'tf', prompt: say(others[Math.floor(r() * others.length)]), answer: false, why: 'False. ' + line }, src + ':f' + c);
      }
    }));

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
          const wrong = pickDistractors(items[k + 1], same.concat(stepCands.filter((c) => !items.some((x) => normKey(x) === normKey(c.text)))), t.id, nOpts - 1, diff === 'easy' ? 'normal' : diff, r);
          if (wrong.length >= 2) add(mc({ topic: t.id, kind: 'next-step', prompt: 'In "' + list.title + '", what comes right after: ' + items[k].replace(/\.$/, '') + '?', why: 'Step ' + (k + 1) + ': ' + items[k] + ' → step ' + (k + 2) + ': ' + items[k + 1], ref: { kind: 'steps', topic: t.id, list: li, from: k, to: k + 1, highlight: k + 1 }, src: src + ':' + k, source: 'generated' }, items[k + 1], wrong, r), src + ':next:' + k);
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

  // --- methods the lessons teach (sorting, Newton's method, ...): fresh problems
  // with computed answers, and the textbook basics
  const found = skillsFor(pack.topics).filter((f) => !hidden.has(f.topic.id));
  const extra = [...(s.kinds.solve > 0 ? solveQuestions(found, rngFor, { hard: diff === 'hard' }) : []), ...(s.kinds.core > 0 ? coreQuestions(found) : [])];
  for (const { right, wrong, ...q } of extra) {
    const base = { ...q, ref: { kind: q.kind, topic: q.topic }, source: 'generated' };
    add(q.type === 'mc' ? mc(base, right, shuffle(wrong, rngFor(q.src, 'wrong', q.prompt)).slice(0, nOpts - 1), rngFor(q.src, q.prompt)) : q.type === 'id' ? { ...base, hint: diff === 'easy' ? 'Work it out on paper first' : '' } : base, q.src);
  }

  return out.filter((q) => (s.types[q.type] ?? 0) > 0 && (q.kind === 'authored' || s.kinds[aboutOf(q)] > 0));
}

// Which of ASK_ABOUT (schema.js) a question falls under.
const ABOUT = { term: 'term', def: 'term', fact: 'fact', fill: 'fact', list: 'list', steps: 'steps', 'next-step': 'steps', trap: 'trap', solve: 'solve', core: 'core' };
export const aboutOf = (q) => ABOUT[q.kind] || 'fact';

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
export function pickSpread(pool, n, { focus = [], rng, used = new Map(), kinds = {} } = {}) {
  const byTopic = new Map();
  for (const q of shuffle(pool, rng)) {
    if (!byTopic.has(q.topic)) byTopic.set(q.topic, []);
    byTopic.get(q.topic).push(q);
  }
  // Variety: within a topic, alternate kinds (term, fact, trap, steps ...). The
  // stronger questions come first (tier 0), plain ones only when more are needed.
  for (const [k, list] of byTopic) byTopic.set(k, [0, 1, 2].flatMap((tier) => interleaveBy(list.filter((q) => (q.tier || 0) === tier), (q) => q.kind, (q) => kinds[aboutOf(q)] || 1)));
  const focusSet = new Set(focus);
  const picked = [];
  const takenIds = new Set();
  let lean = 0; // more true (+) or more false (-) statements so far
  // One question per note; a second only when there is nothing else.
  // Fewer questions beat asking the same thing over and over.
  for (const most of [1, 2]) {
    let progress = true;
    while (picked.length < n && progress) {
      progress = false;
      const round = shuffle([...byTopic.keys()].flatMap((k) => (focusSet.has(k) ? [k, k] : [k])), rng);
      for (const k of round) {
        if (picked.length >= n) break;
        const list = byTopic.get(k);
        const free = (q) => !takenIds.has(q.id) && (used.get(q.src) || 0) < most;
        let i = list.findIndex(free);
        // keep true and false about even, or answering "true" every time would score well
        if (i >= 0 && list[i].type === 'tf' && lean !== 0 && list[i].answer === lean > 0) {
          const j = list.findIndex((q) => free(q) && q.type === 'tf' && q.answer !== list[i].answer);
          if (j >= 0) i = j;
        }
        if (i < 0) continue;
        const [q] = list.splice(i, 1);
        takenIds.add(q.id);
        used.set(q.src, (used.get(q.src) || 0) + 1);
        picked.push(q);
        if (q.type === 'tf') lean += q.answer ? 1 : -1;
        progress = true;
      }
    }
  }
  return picked;
}

// A group with weight 3 gives three for every one of the others.
function interleaveBy(list, keyFn, weightFn = () => 1) {
  const groups = new Map();
  for (const x of list) {
    const k = keyFn(x);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(x);
  }
  const out = [];
  const gs = [...groups.values()].map((g) => ({ g, step: Math.max(1, Math.round(weightFn(g[0]))) }));
  while (out.length < list.length) for (const { g, step } of gs) out.push(...g.splice(0, step));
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
  const used = new Map();
  const picked = [];
  for (const t of TYPES) {
    if (!want[t]) continue;
    picked.push(...pickSpread(pool.filter((q) => q.type === t), want[t], { focus, rng, used, kinds: s.kinds }));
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
  if (q.kind === 'solve') { const ok = sameNumbers(q.answer, response); if (ok != null) return ok; }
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

// Computed answers: "-1.14" is not "1.14", "0.50" is "0.5", and rounding one
// digit earlier or later is fine. null when the answer is not plain numbers.
const numbers = (s) => {
  const parts = String(s).replace(/[−–]/g, '-').replace(/^\s*[a-z]\w*\s*=\s*/i, '').trim().split(/[\s,;]+/).filter(Boolean);
  return parts.length && parts.every((p) => /^-?(?:\d+\.?\d*|\.\d+)$/.test(p)) ? parts : null;
};
function sameNumbers(answers, response) {
  const want = answers.map(numbers);
  if (want.some((w) => !w)) return null;
  const got = numbers(response);
  if (!got) return false;
  return want.some((w) => w.length === got.length && w.every((x, i) => {
    if (!x.includes('.')) return Number(x) === Number(got[i]);
    const places = Math.min(x.split('.')[1].length, (got[i].split('.')[1] || '').length);
    return places >= Math.min(2, x.split('.')[1].length) && Math.abs(Number(x) - Number(got[i])) <= 1.0001 * 10 ** -places;
  }));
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
