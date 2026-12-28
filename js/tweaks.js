// Tweaks by just saying it: turns plain requests like "harder, 40 questions,
// only MC" into settings changes. No AI, no DOM, so Node can test it.
//
//   parseTweak(text, pack, settings?) ->
//     { ok: true,  settings, changes: [label], notes: [string], unknown: [string], summary }
//     { ok: false, settings (unchanged), changes: [], notes, unknown, summary, examples }
//
// `settings` defaults to pack.settings. The result's settings are already
// cleaned by normalizeSettings(), ready to save as pack.settings.
// See docs/TWEAKS.md for every phrase it understands.
import { DEFAULT_SETTINGS, QUESTION_TYPES, ASK_ABOUT, normalizeSettings } from './schema.js';

export const TYPE_NAMES = { tf: 'true or false', mc: 'multiple choice', id: 'identification', order: 'ordering' };
export const TYPE_SHORT = { tf: 'TF', mc: 'MC', id: 'ID', order: 'ordering' };
export const TAB_NAMES = { exams: 'Exams', tools: 'Tools', learn: 'Learn', practice: 'Practice', flashcards: 'Flashcards', steps: 'Steps', written: 'Written', classmates: 'From classmates' };

export const EXAMPLES = [
  'harder, 40 questions, only MC',
  'more true or false',
  'no identification',
  'focus on chapter 2',
  'only definitions',
  '5 choices',
  'skip chapter 3',
  'show answers at the end',
  'mock exam 20 TF 10 MC',
  'new questions',
  'hide flashcards',
  'reset',
];

const DIFF = ['easy', 'normal', 'hard'];
const DIFF_LABEL = { easy: 'Easy questions', normal: 'Normal difficulty', hard: 'Hard questions' };

// ---------- text cleanup ----------

const NUM_WORDS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const ORDINALS = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10 };

// Words the rules know. Misspelled words close to one of these get fixed.
const VOCAB = new Set(`true false multiple choice choices identification identify ident sequence sequencing ordering order arrange
questions question items harder easier hard easy normal medium difficult difficulty challenging tougher simpler
flashcards flashcard cards learn lessons lesson practice steps written essays essay classmates classmate
focus concentrate prioritize emphasize drill chapter chapters topic topics module section unit part lecture
skip hide remove without exclude include unhide unskip show answers answer feedback instant immediately right away end
mock exam format only just more less fewer reset default defaults everything new different shuffle reshuffle randomize
definition definitions vocabulary facts details tables lists tricky trick traps
blanks blank fill please give make want back mostly mainly extra enable disable results after each every through
first second third last longer shorter clear stop unfocus restore bring add none turn
and the then also plus with of on in to at for me it my`.split(/\s+/));
const SHORT_FIX = ['skip', 'more', 'hide', 'only', 'easy', 'hard', 'show', 'mock', 'less'];

const FILLER = new Set(`please pls plz kindly can could would you u make it its i want like me give the a an to be set
now instead too so really very bit little lil just some of on in for let lets us do with go ok okay thanks thank hey um
maybe also and then is are should need my this that reviewer them those these all any type types mode level difficulty
questions question quiz items more please yes yeah alright sure try put get have na po`.split(/\s+/));

function clean(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[’‘`]/g, "'")
    .replace(/\bi'd\b/g, 'i would')
    .replace(/'/g, '')
    .replace(/&/g, ' and ')
    .replace(/\btrue\s*[/\\-]\s*false\b/g, 'true or false')
    .replace(/\bt\s*[/\\]\s*f\b/g, 'tf')
    .replace(/\b(ch|chap|sec|no|pt)\./g, '$1 ')
    .replace(/(\d)\s*-\s*(\d)/g, '$1 to $2')
    .replace(/(\d)\.(\d)/g, '$1§$2') // keep decimals out of the "." separator
    .replace(/[.!?:]/g, ',')
    .replace(/§/g, '.')
    .replace(/[^a-z0-9,;.\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function wordsToNumbers(s) {
  return s
    .replace(/\b(?:a |one )?hundred\b/g, '100')
    .replace(/\b(twenty|thirty|forty|fourty|fifty|sixty|seventy|eighty|ninety)[ ]?(one|two|three|four|five|six|seven|eight|nine)\b/g,
      (_, t, o) => String(NUM_WORDS[t] + ({ one: 1 }[o] || NUM_WORDS[o])))
    .replace(/\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fourty|fifty|sixty|seventy|eighty|ninety)\b/g, (w) => String(NUM_WORDS[w]));
}

// Optimal string alignment distance (Levenshtein plus swapped letters).
export function editDistance(a, b) {
  if (a === b) return 0;
  const d = [];
  for (let i = 0; i <= a.length; i++) d[i] = [i];
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

const allowed = (len) => (len >= 7 ? 2 : len >= 4 ? 1 : 0);

function fixTypos(s, packWords) {
  return s.replace(/[a-z]+/g, (w) => {
    if (VOCAB.has(w) || FILLER.has(w) || packWords.has(w) || NUM_WORDS[w] || ORDINALS[w]) return w;
    for (const p of packWords) if (p.length >= 4 && editDistance(w, p) <= allowed(Math.min(w.length, p.length))) return w; // a topic word, leave it
    if (w.length === 3) {
      const hit = SHORT_FIX.find((v) => v[0] === w[0] && editDistance(w, v) === 1);
      return hit || w;
    }
    let best = w, bestD = allowed(w.length) + 1;
    for (const v of VOCAB) {
      if (Math.abs(v.length - w.length) > 2 || v.length < 4) continue;
      const dd = editDistance(w, v);
      if (dd < bestD && dd <= allowed(Math.min(w.length, v.length))) { best = v; bestD = dd; }
    }
    return best;
  });
}

// Question types become single tokens: @tf @mc @id @order.
const Q = '(?:\\s(?:questions?|items?|qs?|ones|type|part|section))?';
function typeTokens(s) {
  return s
    .replace(new RegExp('\\b(?:true or false|true false|truefalse|t or f|tf|tof|true or falses|trues? and falses?)' + Q + '\\b', 'g'), '@tf')
    .replace(new RegExp('\\b(?:multiple choices?|multi choices?|multichoice|multiple|mcqs?|mcs?)' + Q + '\\b', 'g'), '@mc')
    .replace(new RegExp('\\b(?:fill in the blanks?|fill in blanks?|fill the blanks?|fill ins?|fill in|blanks?|identifications?|identify|ident|ids?)' + Q + '\\b', 'g'), '@id')
    .replace(new RegExp('\\b(?:ordering|sequencing|sequences?|arrangement|arranging|arrange|order)' + Q + '\\b', 'g'), '@order');
}

// What to ask about becomes #term, #fact, #list, #steps, #trap. A word that is
// in a topic's title ("hash tables", "linked lists") means the topic instead.
const KIND_WORDS = [
  ['term', 'definitions?|defs?|vocab(?:ulary)?|terms?(?: and definitions?)?|terminolog(?:y|ies)'],
  ['fact', 'facts?(?: and details?)?|details?'],
  ['list', 'enumerations?|lists?(?: and tables?)?|tables?'],
  ['steps', 'procedures?|step(?:s)? questions?|steps in order'],
  ['solve', '(?:problems?(?: to solve| solving)?|comput(?:ation(?:al|s)?|ing|ed)(?: problems?| items?)?|solving|calculations?)'],
  ['core', '(?:textbook )?basics|textbook (?:facts|questions)'],
  ['trap', '(?:tricky|trick|trap) (?:questions?|statements?|ones|items?)|traps?'],
];
function kindTokens(s, pack) {
  const titles = (pack.topics || []).map((t) => ' ' + clean(t.title) + ' ').join(' ');
  for (const [k, re] of KIND_WORDS) {
    s = s.replace(new RegExp('\\b(?:' + re + ')\\b(?: questions?| items?)?', 'g'), (m) => (m.split(' ').some((w) => w.length > 3 && w !== 'questions' && titles.includes(' ' + w.replace(/s$/, ''))) ? m : '#' + k));
  }
  return s;
}
const KINDS_RE = '((?:#\\w+\\s?)+)';
const kindsIn = (s) => [...new Set((s.match(/#(\w+)/g) || []).map((x) => x.slice(1)))].filter((k) => k in ASK_ABOUT);
const kindList = (ks) => ks.map((k) => ASK_ABOUT[k].toLowerCase()).join(' and ');

// ---------- topics ----------

const TOPIC_STOP = new Set('the on about topic topics chapter part of a an my questions stuff things only more just in for to and or with from'.split(' '));
const words = (s) => clean(s).replace(/[,;.]/g, ' ').split(' ').filter(Boolean);

function topicText(t) {
  const terms = (t.terms || []).map((x) => x.term + ' ' + x.def).join(' ');
  return ' ' + words([t.title, t.tldr, t.body, (t.facts || []).join(' '), terms, (t.steps || []).map((x) => x.title + ' ' + x.items.join(' ')).join(' ')].join(' ')).join(' ') + ' ';
}

function wordScore(w, t) {
  if (w === t) return 1;
  if (w.length >= 3 && t.startsWith(w)) return 0.9;
  if (t.length >= 4 && w.startsWith(t)) return 0.85;
  const d = editDistance(w, t);
  if (d <= allowed(Math.min(w.length, t.length))) return 0.75;
  return 0;
}

// Loose topic lookup: title words first (typos and partial words allowed),
// then topics whose content mentions every word.
export function resolveTopics(phrase, pack) {
  const topics = pack.topics || [];
  const ids = [];
  const tokens = String(phrase).match(/§\d+|§!\d+/g) || [];
  const missing = [];
  for (const tk of tokens) {
    if (tk.startsWith('§!')) missing.push(Number(tk.slice(2)));
    else ids.push(topics[Number(tk.slice(1))].id);
  }
  const rest = String(phrase).replace(/§!?\d+/g, ' ').split(' ').filter((w) => w && !TOPIC_STOP.has(w) && !FILLER.has(w));
  if (/^\s*(?:everything|all(?: topics| chapters| of (?:it|them))?|every (?:topic|chapter))\s*$/.test(String(phrase))) return { ids: topics.map((t) => t.id), missing, found: true };
  if (!rest.length) return { ids: [...new Set(ids)], missing, found: ids.length > 0 || missing.length > 0 };
  const scored = topics.map((t) => {
    const tw = words(t.title + ' ' + t.id.replace(/-/g, ' ')).filter((w) => !TOPIC_STOP.has(w));
    const sc = rest.reduce((sum, w) => sum + Math.max(0, ...tw.map((x) => wordScore(w, x))), 0) / rest.length;
    return { t, sc };
  });
  const top = Math.max(0, ...scored.map((x) => x.sc));
  if (top >= 0.7) {
    ids.push(...scored.filter((x) => x.sc >= top - 0.05).map((x) => x.t.id));
    return { ids: [...new Set(ids)], missing, found: true };
  }
  // Content match: every word (or a close spelling) appears in the topic.
  const content = topics.map((t) => {
    const txt = topicText(t);
    let hits = 0;
    for (const w of rest) {
      if (w.length < 3) return { t, hits: 0 };
      const re = new RegExp(' ' + w.replace(/[^a-z0-9]/g, ''), 'g');
      const n = (txt.match(re) || []).length;
      if (!n) return { t, hits: 0 };
      hits += n;
    }
    return { t, hits };
  });
  const max = Math.max(0, ...content.map((x) => x.hits));
  if (max > 0) {
    ids.push(...content.filter((x) => x.hits > 0 && x.hits >= max / 2).map((x) => x.t.id));
    return { ids: [...new Set(ids)], missing, found: true };
  }
  return { ids: [...new Set(ids)], missing, found: ids.length > 0, unknown: rest.join(' ') };
}

// "chapter 3", "ch 2 to 4", "first topic" -> §index tokens (§!n when out of range).
const CH = '(?:chapters?|chaps?|ch|topics?|lessons?|parts?|units?|modules?|sections?|lectures?|lec)';
function chapterTokens(s, pack) {
  const topics = pack.topics || [];
  const n = topics.length;
  const byNumber = (k) => {
    // A topic titled "Chapter 3 ..." or "3. ..." wins over position.
    const i = topics.findIndex((t) => new RegExp('^(?:' + CH + '\\s*)?' + k + '\\b').test(clean(t.title)));
    if (i >= 0) return '§' + i;
    return k >= 1 && k <= n ? '§' + (k - 1) : '§!' + k;
  };
  return s
    .replace(new RegExp('\\b(\\d+)(?:st|nd|rd|th)\\s(' + CH + ')\\b', 'g'), '$2 $1')
    .replace(new RegExp('\\b' + CH + '\\s?(\\d+)(?:\\s(?:to|through|thru|until)\\s(?:' + CH + '\\s?)?(\\d+))?\\b', 'g'), (_, a, b) => {
      const from = Number(a), to = b ? Number(b) : from;
      const out = [];
      for (let k = Math.min(from, to); k <= Math.max(from, to) && out.length < 50; k++) out.push(byNumber(k));
      return out.join(' ');
    })
    .replace(new RegExp('\\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last)\\s' + CH + '\\b', 'g'), (_, o) =>
      (o === 'last' ? (n ? '§' + (n - 1) : '§!0') : byNumber(ORDINALS[o])));
}

function protectTitles(s, pack) {
  const list = (pack.topics || []).map((t, i) => ({ i, title: clean(t.title).replace(/[,;.]/g, ' ').replace(/\s+/g, ' ').trim() }))
    .filter((x) => x.title.length >= 3)
    .sort((a, b) => b.title.length - a.title.length);
  for (const { i, title } of list) {
    const esc = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    s = s.replace(new RegExp('\\b' + esc + '\\b', 'g'), '§' + i);
  }
  return s;
}

// ---------- rules ----------

const TAB_RE = {
  flashcards: 'flash ?cards?|cards',
  learn: 'learn|lessons?|lesson notes',
  practice: 'practice|quiz(?:zes)?',
  steps: 'steps?|walk ?throughs?|step tracer|tracer',
  written: 'written|essays?|problems|written questions',
  classmates: '(?:from )?classmates?(?: questions)?',
  exams: 'exams?|answer ?keys?|past exams?|exam papers?',
  tools: 'tools?|calculators?|simulators?',
};
const TAB_ALT = Object.values(TAB_RE).join('|');
const tabOf = (w) => Object.keys(TAB_RE).find((k) => new RegExp('^(?:' + TAB_RE[k] + ')$').test(w));

const HIDE_V = '(?:hide|no|remove|without|turn off|disable|drop|close|skip|get rid of|dont show|dont need|dont want|no more)';
const SHOW_V = '(?:show|unhide|bring back|add back|put back|restore|turn on|enable)';
const OFF_V = '(?:no|without|skip|remove|drop|turn off|disable|exclude|hide|stop|dont want|dont give|dont include|get rid of|no more|zero|none of)';
const TYPES_RE = '((?:@\\w+\\s?)+)';
const typesIn = (s) => [...new Set((s.match(/@(tf|mc|id|order)\b/g) || []).map((x) => x.slice(1)))];

function typeList(ts) {
  return ts.map((t) => TYPE_NAMES[t]).join(' and ');
}

// Each rule: [regex, handler(m, st) -> true if it changed or decided something].
// Rules run in order; a matched part is cut out so later rules don't see it.
const RULES = [
  // Reset and show everything
  [/\b(?:reset(?: (?:all|everything|settings|it|the settings))?|start over|(?:back to |use )?(?:the )?default(?:s| settings)?|factory reset|clear (?:all|everything|settings))\b/, (m, st) => {
    st.s = clone(DEFAULT_SETTINGS);
    st.add('Back to default settings');
    st.mode = null;
  }],
  [/\b(?:show|unhide|bring back|restore)(?: me)?(?: the)? (?:everything|all(?: tabs| topics| of it)?)\b|^\s*everything\s*$/, (m, st) => {
    st.s.hiddenTabs = [];
    st.s.hidden = [];
    for (const k of Object.keys(st.s.types)) if (!(st.s.types[k] > 0)) st.s.types[k] = 1;
    st.add('Showing everything');
  }],
  // New questions
  [/\b(?:(?:new|different|fresh|other|another)(?: set of| batch of)? (?:questions?|set|items|batch|ones|quiz|seed)|re ?shuffle(?: (?:it|them|the questions|questions))?|shuffle(?: (?:it|them|the questions|questions))?|randomi[sz]e|regenerate|new seed)\b/, (m, st) => {
    st.s.seed = ((st.s.seed >>> 0) + 1) >>> 0;
    st.add('New questions');
  }],
  // Choices in a multiple choice question
  [/\b([2-9]) (?:choices|options)(?: each| per (?:question|item|@mc))?\b|\b(?:choices|options)(?: to| =)? ([2-9])\b/, (m, st) => {
    const n = Math.max(3, Math.min(5, Number(m[1] || m[2])));
    if (n !== Number(m[1] || m[2])) st.note('Multiple choice can have 3 to 5 choices.');
    st.s.choices = n;
    st.setLabel('choices', n + ' choices each');
  }],
  // What to ask about
  [new RegExp('\\b(?:only|just|purely)(?: (?:give me|ask|do|use))?(?: about)? ' + KINDS_RE + '|' + KINDS_RE + '(?:only|lang)\\b'), (m, st) => {
    if (!st.onlyKinds) { for (const k of Object.keys(st.s.kinds)) st.s.kinds[k] = 0; st.onlyKinds = true; }
    for (const k of kindsIn(m[0])) st.s.kinds[k] = 1;
    st.setLabel('kinds', 'Only ' + kindList(Object.keys(st.s.kinds).filter((k) => st.s.kinds[k] > 0)));
    st.mode = 'only';
  }],
  [new RegExp('\\b' + OFF_V + '(?: the| any| more)? ' + KINDS_RE), (m, st) => {
    const ks = kindsIn(m[0]);
    if (Object.keys(st.s.kinds).every((k) => ks.includes(k) || !(st.s.kinds[k] > 0))) { st.note("Can't leave out everything."); return; }
    for (const k of ks) st.s.kinds[k] = 0;
    st.add('No ' + kindList(ks));
    st.mode = 'off';
  }],
  [new RegExp('\\b(?:more|extra|lots of|mostly|mainly|focus on|add|include|bring back|with)(?: of)?(?: the)? ' + KINDS_RE), (m, st) => {
    const ks = kindsIn(m[0]);
    const back = /^(?:add|include|bring back|with)/.test(m[0]);
    for (const k of ks) st.s.kinds[k] = back ? Math.max(1, st.s.kinds[k]) : 3;
    st.add((back ? 'With ' : 'More ') + kindList(ks));
    st.mode = back ? 'on' : 'more';
  }],
  // Mock exam format
  [/\b(?:(?:reset|default|normal|clear)(?: the)? mock(?: exam| test)?(?: format)?|mock(?: exam| test)? (?:like|same as|following|matching|that matches|from) (?:the )?(?:real|actual|notes?|pack|reviewer)(?: one| exam| format)?)\b/, (m, st) => {
    st.s.mockFormat = [];
    st.add('Mock exam follows the real exam format');
  }],
  [/\b(?:mock(?: exam| test)?|exam format|real exam(?: has| is)?|actual exam(?: has| is)?|exam has|exam is|format)\b/, (m, st) => {
    st.mode = 'mock';
    return 'mode';
  }],
  [/(?<![§!\d])(\d+)\s?@(\w+)|@(\w+)\s?(?<![§!\d])(\d+)\b/g, (m, st, all) => {
    const pairs = all.map((x) => ({ type: x[2] || x[3], count: Number(x[1] || x[4]) }));
    if (st.mode === 'mock' || pairs.length > 1) {
      if (!st.mockStarted) { st.s.mockFormat = []; st.mockStarted = true; }
      for (const p of pairs) {
        const f = st.s.mockFormat.find((x) => x.type === p.type);
        if (f) f.count = p.count; else st.s.mockFormat.push(p);
      }
      st.s.mockFormat = st.s.mockFormat.filter((f) => f.count > 0);
      st.mode = 'mock';
      st.setLabel('mock', 'Mock exam: ' + st.s.mockFormat.map((f) => f.count + ' ' + TYPE_SHORT[f.type]).join(', '));
      return;
    }
    // "give me 20 MC": a 20-question set of only that type.
    const p = pairs[0];
    for (const k of Object.keys(st.s.types)) st.s.types[k] = k === p.type ? Math.max(1, st.s.types[k]) : 0;
    st.s.count = clampCount(p.count, st);
    st.add(st.s.count + ' questions, only ' + TYPE_NAMES[p.type]);
  }, true],
  // Feedback timing
  [/\b(?:(?:show |give |see |check |reveal )?(?:me )?(?:the )?(?:answers?|feedback|results?|corrections?|score|checking)(?: only)? (?:at|in|until|after|by) the end|answers? (?:last|later)|no (?:instant|immediate) (?:feedback|answers?|checking)|dont show (?:the )?answers?(?: (?:right away|immediately|yet|until the end))?|exam mode|end feedback|at the end|after (?:i finish|the quiz|everything))\b/, (m, st) => {
    st.s.feedback = 'end';
    st.add('Answers at the end');
  }],
  [/\b(?:(?:show |give |see |check )?(?:me )?(?:the )?(?:answers?|feedback|results?)? ?(?:right away|immediately|instantly|after each(?: question| one)?|as i go|every question|each question)|instant(?: feedback| answers?| checking)?|immediate feedback|right away)\b/, (m, st) => {
    st.s.feedback = 'instant';
    st.add('Answers right away');
  }],
  // Difficulty
  [/\b(?:harder|more (?:difficult|challenging)|tougher|level up|challenge me|step it up|make it hard(?:er)?)\b/, (m, st) => setDiff(st, Math.min(2, DIFF.indexOf(st.s.difficulty) + 1), true)],
  [/\b(?:easier|simpler|less (?:difficult|hard)|not so hard|too hard|tone it down|make it easy(?:er)?)\b/, (m, st) => setDiff(st, Math.max(0, DIFF.indexOf(st.s.difficulty) - 1), true)],
  [/\b(?:hardest|very hard|hard(?: mode| questions| difficulty)?|difficult|challenging|tough|expert)\b/, (m, st) => setDiff(st, 2)],
  [/\b(?:easiest|very easy|easy(?: mode| questions| difficulty)?|simple|beginner)\b/, (m, st) => setDiff(st, 0)],
  [/\b(?:normal|medium|average|moderate|regular)(?: difficulty| mode| level| questions)?\b/, (m, st) => setDiff(st, 1)],
  // Tabs
  [new RegExp('\\b' + SHOW_V + '(?: the| my)? (' + TAB_ALT + ')(?: tab| section| page| tabs)?(?: back)?\\b|\\b(' + TAB_ALT + ')(?: tab)? back\\b'), (m, st) => {
    const tab = tabOf(m[1] || m[2]);
    st.s.hiddenTabs = st.s.hiddenTabs.filter((t) => t !== tab);
    st.add('Showing ' + TAB_NAMES[tab]);
    st.mode = 'showTab';
  }],
  [new RegExp('\\b' + HIDE_V + '(?: the| my)? (' + TAB_ALT + ')(?: tab| section| page| tabs)?\\b'), (m, st) => {
    const tab = tabOf(m[1]);
    if (!st.s.hiddenTabs.includes(tab)) st.s.hiddenTabs.push(tab);
    st.add(TAB_NAMES[tab] + ' hidden');
    st.mode = 'hideTab';
  }],
  // Question types
  [/\b(?:all (?:question )?types|all kinds|mix(?:ed)?(?: (?:types|it up|of everything))?|every type|any type|all @\w+ types)\b/, (m, st) => {
    for (const k of Object.keys(st.s.types)) st.s.types[k] = 1;
    st.add('All question types');
  }],
  [new RegExp('\\b(?:only|just|purely|exclusively)(?: (?:give me|do|use|have))? ' + TYPES_RE + '|' + TYPES_RE + '(?:only|lang)\\b'), (m, st) => {
    const ts = typesIn(m[0]);
    if (!st.onlyStarted) { for (const k of Object.keys(st.s.types)) st.s.types[k] = 0; st.onlyStarted = true; }
    for (const t of ts) st.s.types[t] = 1;
    st.setLabel('only', 'Only ' + Object.keys(st.s.types).filter((k) => st.s.types[k] > 0).map((k) => TYPE_NAMES[k]).join(' and '));
    st.mode = 'only';
  }],
  [new RegExp('\\b' + OFF_V + '(?: the| any| more)? ' + TYPES_RE + '|' + TYPES_RE + '(?:off)\\b'), (m, st) => {
    const ts = typesIn(m[0]);
    const before = { ...st.s.types };
    for (const t of ts) st.s.types[t] = 0;
    if (!Object.values(st.s.types).some((w) => w > 0)) {
      st.s.types = before;
      st.note("Can't turn off every question type.");
      return;
    }
    st.add('No ' + typeList(ts));
    st.mode = 'off';
  }],
  [new RegExp('\\b(?:more|extra|lots of|a lot of|plenty of|mostly|mainly|heavy on|add more|focus on|increase)(?: of)?(?: the)? ' + TYPES_RE), (m, st) => {
    const ts = typesIn(m[0]);
    for (const t of ts) { const w = st.s.types[t]; st.s.types[t] = w <= 0 ? 1 : Math.min(10, w < 3 ? 3 : w + 2); }
    st.add('More ' + typeList(ts));
    st.mode = 'more';
  }],
  [new RegExp('\\b(?:less|fewer|not (?:so|as) many|reduce|cut down(?: on)?|cut back(?: on)?|lessen|decrease)(?: of)?(?: the)? ' + TYPES_RE), (m, st) => {
    const ts = typesIn(m[0]);
    for (const t of ts) { const w = st.s.types[t]; st.s.types[t] = w > 1 ? 1 : w > 0 ? 0.5 : 0; }
    st.add('Fewer ' + typeList(ts));
    st.mode = 'less';
  }],
  [new RegExp('\\b(?:add|include|turn on|enable|bring back|with|add back|put back|i want|give me|some)(?: some| the)? ' + TYPES_RE + '(?:back)?|' + TYPES_RE + '(?:back|on)\\b'), (m, st) => {
    const ts = typesIn(m[0]);
    for (const t of ts) st.s.types[t] = Math.max(1, st.s.types[t]);
    st.add('With ' + typeList(ts));
    st.mode = 'on';
  }],
  // Question count
  [/(?<![§!\d])\b(\d+)(?: (more|less|fewer))? (?:questions?|items?|qs?|numbers?|problems)\b|\b(?:questions?|items?|count|number of questions)(?: to| =| of| at| is)? (\d+)\b|\b(?:give me|make it|set it to|set to|i want|do|make|only|just|up to|around|about)(?: only| just)? (\d+)\b|^\s*(\d+)\s*$/, (m, st) => {
    const n = Number(m[1] || m[3] || m[4] || m[5]);
    const cur = st.s.count;
    const want = m[2] === 'more' ? cur + n : m[2] ? cur - n : n;
    st.s.count = clampCount(want, st);
    st.setLabel('count', st.s.count + ' questions');
  }],
  [/\b(?:more|longer|bigger|extra) (?:questions?|set|quiz|items)\b|\bmore of them\b/, (m, st) => {
    st.s.count = clampCount(st.s.count + 10, st);
    st.setLabel('count', st.s.count + ' questions');
  }],
  [/\b(?:fewer|less|shorter|smaller) (?:questions?|set|quiz|items)\b/, (m, st) => {
    st.s.count = clampCount(Math.max(5, st.s.count - 10), st);
    st.setLabel('count', st.s.count + ' questions');
  }],
  // Focus topics (cleared or set)
  [/\b(?:no|clear|stop|remove|reset|drop|forget)(?: the| my)? focus(?:ing)?(?: (?:topics?|on .*))?$|\b(?:unfocus|dont focus)(?: on)?(?: .*)?$/, (m, st) => {
    const rest = m[0].replace(/^.*?\b(?:focus(?:ing)?|unfocus)(?: on)?\s*/, '').replace(/^(?:topics?)\s*/, '');
    if (rest.trim()) {
      const r = resolveTopics(rest, st.pack);
      if (!r.found || !r.ids.length) return topicMiss(st, rest, r);
      st.s.focus = st.s.focus.filter((x) => !r.ids.includes(x));
      st.add('Not focusing on ' + titles(st, r.ids));
    } else {
      st.s.focus = [];
      st.add('No focus topics');
    }
  }],
  [/\b(?:focus(?: more)?(?: on)?|concentrate(?: on)?|drill|prioriti[sz]e|zero in on|more (?:on|about|of)|mostly|mainly|emphasi[sz]e|study|review|work on|more)\s+(.+)$/, (m, st) => {
    const r = resolveTopics(m[1], st.pack);
    if (!r.found) return 'no';
    if (!r.ids.length) return topicMiss(st, m[1], r);
    if (!st.focusStarted) { st.s.focus = []; st.focusStarted = true; }
    for (const id of r.ids) {
      if (!st.s.focus.includes(id)) st.s.focus.push(id);
      st.s.hidden = st.s.hidden.filter((x) => x !== id);
    }
    st.setLabel('focus', 'Focus on ' + titles(st, st.s.focus));
    if (r.missing.length) missingNote(st, r.missing);
    st.mode = 'focus';
  }],
  // "chapters 1 to 2 only", "just calvin cycle": quiz only those topics
  [/\b(?:only|just|exclusively)\s+(.+)$|^(.+?)\s(?:only|lang)$/, (m, st) => {
    const phrase = m[1] || m[2];
    const r = resolveTopics(phrase, st.pack);
    if (!r.found) return 'no';
    if (!r.ids.length) return topicMiss(st, phrase, r);
    if (!st.onlyTopics) st.onlyTopics = [];
    st.onlyTopics.push(...r.ids);
    st.s.hidden = (st.pack.topics || []).map((t) => t.id).filter((id) => !st.onlyTopics.includes(id));
    st.s.focus = st.s.focus.filter((id) => st.onlyTopics.includes(id));
    st.setLabel('onlyTopics', 'Only ' + titles(st, [...new Set(st.onlyTopics)]));
    if (r.missing.length) missingNote(st, r.missing);
    st.mode = 'onlyTopics';
  }],
  // Skip / bring back topics
  [/\b(?:unskip|unhide|include|bring back|add back|put back|restore|dont skip|show|add)\s+(.+?)(?: back)?$|^(.+?) back$/, (m, st) => {
    const r = resolveTopics(m[1] || m[2], st.pack);
    if (!r.found) return 'no';
    if (!r.ids.length) return topicMiss(st, m[1] || m[2], r);
    st.s.hidden = st.s.hidden.filter((x) => !r.ids.includes(x));
    st.add('Bringing back ' + titles(st, r.ids));
    st.mode = 'unskip';
  }],
  [/\b(?:skip|hide|no|without|remove|drop|exclude|leave out|ignore|forget|cut|dont include|dont need|dont want|dont study|not|except|minus)\s+(.+)$/, (m, st) => {
    const r = resolveTopics(m[1], st.pack);
    if (!r.found) return 'no';
    if (!r.ids.length) return topicMiss(st, m[1], r);
    const all = (st.pack.topics || []).map((t) => t.id);
    const next = [...new Set([...st.s.hidden, ...r.ids])];
    if (all.length && all.every((id) => next.includes(id))) {
      st.note("Can't skip every topic.");
      return;
    }
    st.s.hidden = next;
    st.s.focus = st.s.focus.filter((x) => !r.ids.includes(x));
    st.setLabel('skip', 'Skipping ' + titles(st, st.s.hidden));
    if (r.missing.length) missingNote(st, r.missing);
    st.mode = 'skip';
  }],
];

// Verb to put in front of a clause that has none, from the clause before it.
// "skip chapter 3 and 4" -> "skip chapter 3", "skip chapter 4".
const CARRY = { onlyTopics: 'only', mock: 'mock', only: 'only', more: 'more', less: 'less', off: 'no', on: 'add', focus: 'focus on', skip: 'skip', unskip: 'bring back', hideTab: 'hide', showTab: 'show' };

function clone(x) { return JSON.parse(JSON.stringify(x)); }
function clampCount(n, st) {
  if (n > 500) { st.note('500 questions is the most.'); return 500; }
  if (n < 1) { st.note('At least 1 question.'); return 1; }
  return n;
}
function setDiff(st, i, step) {
  const d = DIFF[i];
  if (step && st.s.difficulty === d && !st.diffTouched) st.note(d === 'hard' ? 'That is already the hardest level.' : 'That is already the easiest level.');
  st.s.difficulty = d;
  st.diffTouched = true;
  st.setLabel('diff', DIFF_LABEL[d]);
}
function titles(st, ids) {
  const map = new Map((st.pack.topics || []).map((t) => [t.id, t.title]));
  return ids.map((id) => map.get(id) || id).join(', ');
}
function missingNote(st, nums) {
  const n = (st.pack.topics || []).length;
  st.note('There is no chapter ' + nums.join(', ') + ' (this reviewer has ' + n + ' topic' + (n === 1 ? '' : 's') + ').');
}
function topicMiss(st, phrase, r) {
  if (r.missing.length) missingNote(st, r.missing);
  else st.note('No topic matches "' + phrase.trim() + '".');
}

function parseClause(clause, st, depth = 0) {
  const modeBefore = st.mode;
  const topicMode = /^(focus|skip|unskip|onlyTopics)$/.test(modeBefore || '');
  if (depth === 0 && topicMode && /^\s*\d+\s*$/.test(clause)) {
    st.mode = modeBefore;
    return parseClause(CARRY[modeBefore] + ' chapter ' + clause, st, 1);
  }
  let c = kindTokens(typeTokens(chapterTokens(clause, st.pack)), st.pack).trim();
  let hit = false;
  let verbOnly = false;
  if (depth === 0 && modeBefore !== 'mock') st.mode = null;
  for (const [re, fn, global] of RULES) {
    if (global) {
      const all = [...c.matchAll(re)];
      if (!all.length) continue;
      fn(all[0], st, all);
      for (const m of all) c = c.replace(m[0], ' ');
      c = c.replace(/\s+/g, ' ').trim();
      hit = true;
      continue;
    }
    let guard = 0;
    let m;
    while ((m = c.match(re)) && guard++ < 5) {
      const r = fn(m, st);
      if (r === 'no') break;
      c = c.replace(m[0], ' ').replace(/\s+/g, ' ').trim();
      if (r === 'mode') verbOnly = true;
      else hit = true;
    }
  }
  const left = c.split(/\s+/).filter((w) => w && !FILLER.has(w) && w !== 'mock' && !/^[@#]/.test(w));
  const leftover = c.trim() && left.length ? left.join(' ').replace(/§!?\d+/g, (t) => t) : '';
  if (!hit && depth === 0 && modeBefore && CARRY[modeBefore]) {
    st.mode = modeBefore;
    return parseClause(CARRY[modeBefore] + ' ' + clause, st, 1);
  }
  return { hit, leftover, verbOnly: verbOnly && !leftover };
}

// ---------- public API ----------

export function parseTweak(text, pack, settings) {
  pack = pack || { topics: [] };
  const topicIds = new Set((pack.topics || []).map((t) => t.id));
  const start = normalizeSettings(settings || pack.settings || DEFAULT_SETTINGS, topicIds.size ? topicIds : undefined);
  const labels = [];
  const keys = new Map();
  const notes = [];
  const st = {
    pack,
    s: clone(start),
    mode: null,
    add: (l) => { if (!labels.includes(l)) labels.push(l); },
    setLabel: (key, l) => {
      if (keys.has(key)) labels[keys.get(key)] = l;
      else { keys.set(key, labels.length); labels.push(l); }
    },
    note: (n) => { if (!notes.includes(n)) notes.push(n); },
  };
  const packWords = new Set((pack.topics || []).flatMap((t) => words(t.title + ' ' + t.id.replace(/-/g, ' ')).concat((t.terms || []).flatMap((x) => words(x.term)))));
  const raw = String(text || '').trim();
  let s = wordsToNumbers(fixTypos(protectTitles(clean(raw), pack), packWords));
  const clauses = s.split(/[,;]|\b(?:and|then|plus|also|but|as well as|tapos)\b/).map((x) => x.trim()).filter(Boolean);
  const unknown = [];
  for (const cl of clauses) {
    const { hit, leftover, verbOnly } = parseClause(cl, st);
    if (verbOnly) continue;
    if (!hit) unknown.push(cl.replace(/§(\d+)/g, (_, i) => clean(pack.topics[i].title)));
    else if (leftover && !/^[\d\s]+$/.test(leftover)) unknown.push(leftover.replace(/§(\d+)/g, (_, i) => clean(pack.topics[i].title)).replace(/§!(\d+)/g, 'chapter $1'));
  }
  const out = normalizeSettings(st.s, topicIds.size ? topicIds : undefined);
  const ok = labels.length > 0;
  let summary;
  if (ok) {
    summary = 'Got it: ' + labels.map((l, i) => (i ? l[0].toLowerCase() + l.slice(1) : l)).join(', ') + '.';
    if (notes.length) summary += ' ' + notes.join(' ');
    if (unknown.length) summary += ' Not sure what "' + unknown.join('", "') + '" means, so I left it.';
  } else {
    summary = (notes.length ? notes.join(' ') + ' ' : "Sorry, I didn't get that. ") + 'Try one of these:';
  }
  const res = { ok, settings: ok ? out : start, changes: labels, notes, unknown, summary };
  if (!ok) res.examples = EXAMPLES;
  return res;
}

// Short chips describing the current settings, for the tweak box and other tabs.
export function describeSettings(settings, pack) {
  const s = normalizeSettings(settings || (pack && pack.settings));
  const out = [s.count + ' questions', { easy: 'Easy', normal: 'Normal', hard: 'Hard' }[s.difficulty], s.feedback === 'end' ? 'Answers at the end' : 'Answers right away'];
  const on = Object.keys(QUESTION_TYPES).filter((k) => s.types[k] > 0);
  const allSame = on.length === 4 && new Set(on.map((k) => s.types[k])).size === 1;
  if (on.length === 1) out.push('Only ' + TYPE_SHORT[on[0]]);
  else if (!allSame) out.push(on.map((k) => TYPE_SHORT[k] + (s.types[k] > 1 ? '+' : s.types[k] < 1 ? '−' : '')).join(' · '));
  const ask = Object.keys(ASK_ABOUT);
  const about = ask.filter((k) => s.kinds[k] > 0);
  if (about.length === 1) out.push('Only ' + ASK_ABOUT[about[0]].toLowerCase());
  else {
    if (about.length < ask.length) out.push('No ' + ask.filter((k) => !(s.kinds[k] > 0)).map((k) => ASK_ABOUT[k].toLowerCase()).join(', '));
    const more = about.filter((k) => s.kinds[k] > 1);
    if (more.length) out.push('More ' + more.map((k) => ASK_ABOUT[k].toLowerCase()).join(', '));
  }
  if (s.choices) out.push(s.choices + ' choices');
  const t = new Map(((pack && pack.topics) || []).map((x) => [x.id, x.title]));
  if (s.focus.length) out.push('Focus: ' + s.focus.map((id) => t.get(id) || id).join(', '));
  if (s.hidden.length) out.push('Skipping: ' + (s.hidden.length > 3 ? s.hidden.length + ' topics' : s.hidden.map((id) => t.get(id) || id).join(', ')));
  if (s.mockFormat.length) out.push('Mock: ' + s.mockFormat.map((f) => f.count + ' ' + TYPE_SHORT[f.type]).join(' + '));
  if (s.hiddenTabs.length) out.push('Hidden: ' + s.hiddenTabs.map((k) => TAB_NAMES[k] || k).join(', '));
  return out;
}
