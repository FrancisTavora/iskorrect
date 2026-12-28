// Reviewer "pack" format. A pack is a plain JSON file anyone can share.
// See docs/PACK_FORMAT.md for the full description.

import { hashId } from './rng.js';

export const FORMAT = 'iskorrect/1';

export const QUESTION_TYPES = {
  tf: 'True or false',
  mc: 'Multiple choice',
  id: 'Identification',
  order: 'Order / sequence',
};

export const DEFAULT_SETTINGS = {
  types: { tf: 1, mc: 1, id: 1, order: 1 }, // weights, 0 = off. id includes fill-in-the-blank
  kinds: { term: 1, fact: 1, list: 1, steps: 1, trap: 1, solve: 1, core: 1 }, // what is asked about, 0 = leave out. See ASK_ABOUT
  difficulty: 'normal', // easy | normal | hard
  choices: 0, // options in a multiple choice: 3, 4, 5, or 0 to follow the difficulty
  count: 30, // questions in a practice set
  feedback: 'instant', // instant | end
  focus: [], // topic ids drilled twice as often
  hidden: [], // topic ids left out of quizzes
  hiddenTabs: [],
  mockFormat: [], // [{ type, count }] overrides pack.exam.format for mocks; [] = use the pack's
  seed: 1, // bump to get new questions on purpose
};

// What questions can be about, whatever their type.
export const ASK_ABOUT = {
  term: 'Definitions',
  fact: 'Facts and details',
  list: 'Lists and tables',
  steps: 'Steps in order',
  trap: 'Tricky statements',
  solve: 'Problems to solve',
  core: 'Textbook basics',
};

export const DIFFICULTIES = ['easy', 'normal', 'hard'];
export const FEEDBACK = ['instant', 'end'];

export function slug(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .slice(0, 40) || 'topic';
}

// Random id for things that are not content (e.g. a saved attempt). Packs get
// content-based ids so the same notes give the same pack.
export function uid(prefix = 'p') {
  return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

const str = (v) => (v == null ? '' : String(v)).trim();
const arr = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]);

// Accepts anything that looks roughly like a pack (including what a chatbot
// returns) and turns it into a clean, complete pack. Throws on hopeless input.
// opts.now: ISO time to stamp created/updated with (tests pass a fixed one).
export function normalizePack(raw, opts = {}) {
  if (typeof raw === 'string') {
    raw = JSON.parse(extractJson(raw));
  }
  if (!raw || typeof raw !== 'object') throw new Error('That is not a reviewer pack.');
  let topicsIn = arr(raw.topics);
  const examsIn = arr(raw.exams).filter((e) => e && typeof e === 'object' && arr(e.items).length);
  if (!topicsIn.length && examsIn.length) topicsIn = topicsFromExams(examsIn);
  if (!topicsIn.length) throw new Error('The pack has no topics.');

  const used = new Set();
  const topics = topicsIn.map((t, i) => {
    let id = slug(t.id || t.title || 'topic-' + (i + 1));
    while (used.has(id)) id += '-' + (i + 1);
    used.add(id);
    return {
      id,
      title: str(t.title) || 'Topic ' + (i + 1),
      ...(str(t.pages) ? { pages: str(t.pages) } : {}), // where it came from, e.g. "Sorting.pdf, pages 40–72"
      ...(str(t.unit) ? { unit: str(t.unit).slice(0, 120) } : {}), // the chapter its file belongs to
      tldr: str(t.tldr),
      tldrAuto: !!t.tldrAuto,
      body: str(t.body),
      terms: arr(t.terms)
        .map((x) => ({ term: str(x.term), def: str(x.def ?? x.definition) }))
        .filter((x) => x.term && x.def),
      facts: arr(t.facts).map(str).filter(Boolean),
      steps: arr(t.steps)
        .map((s) => ({ title: str(s.title) || 'Steps', items: arr(s.items ?? s.steps).map((it) => (typeof it === 'string' ? it : str(it.text))).filter(Boolean) }))
        .filter((s) => s.items.length >= 2),
      edgeCases: arr(t.edgeCases).map(str).filter(Boolean),
      remember: arr(t.remember).map(str).filter(Boolean),
      traps: arr(t.traps)
        .map((x) => ({ statement: str(x.statement), answer: toBool(x.answer), why: str(x.why) }))
        .filter((x) => x.statement && x.answer !== null),
    };
  });

  const topicIds = new Set(topics.map((t) => t.id));
  const findTopic = (v) => {
    if (topicIds.has(v)) return v;
    const s = slug(v);
    if (topicIds.has(s)) return s;
    const byTitle = topics.find((t) => t.title.toLowerCase() === str(v).toLowerCase());
    return byTitle ? byTitle.id : topics[0].id;
  };

  const questions = arr(raw.questions)
    .map((q, i) => normalizeQuestion(q, i, findTopic))
    .filter(Boolean);

  const essays = arr(raw.essays)
    .map((e) => ({ prompt: str(e.prompt), model: str(e.model ?? e.answer), checklist: arr(e.checklist).map(str).filter(Boolean), topic: e.topic ? findTopic(e.topic) : '' }))
    .filter((e) => e.prompt);

  const exams = examsIn.map((e, i) => normalizeExam(e, i, findTopic)).filter((e) => e.items.length);
  const usedExam = new Set();
  for (const e of exams) { while (usedExam.has(e.id)) e.id += '-2'; usedExam.add(e.id); }
  const tools = arr(raw.tools)
    .map((t) => (typeof t === 'string' ? { tool: t } : t))
    .filter((t) => t && TOOL_IDS.includes(str(t.tool ?? t.id)))
    .map((t) => ({ tool: str(t.tool ?? t.id), title: str(t.title), presets: arr(t.presets).map((p) => ({ label: str(p && p.label) || 'Example', input: cleanInput(p && p.input) })).filter((p) => p.input != null) }));

  const exam = raw.exam && typeof raw.exam === 'object' ? raw.exam : {};
  return {
    format: FORMAT,
    id: str(raw.id) || hashId(JSON.stringify(topics), 'p-'),
    title: str(raw.title) || 'Untitled reviewer',
    subject: str(raw.subject),
    description: str(raw.description),
    created: str(raw.created) || opts.now || new Date().toISOString(),
    updated: opts.now || new Date().toISOString(),
    exam: {
      date: str(exam.date),
      format: normalizeFormat(exam.format),
    },
    focus: [...new Set(arr(raw.focus).map(findTopic))],
    topics,
    questions,
    essays,
    exams,
    tools: dedupeTools(tools),
    notes: str(raw.notes),
    ...(str(raw.coverage) ? { coverage: str(raw.coverage).slice(0, 5000) } : {}), // what the professor said the exam covers
    settings: normalizeSettings(raw.settings, topicIds),
  };
}

function normalizeQuestion(q, i, findTopic) {
  if (!q || typeof q !== 'object') return null;
  const type = QUESTION_TYPES[q.type] ? q.type : q.items ? 'order' : q.options ? 'mc' : 'id';
  const out = {
    id: str(q.id) || 'q' + (i + 1),
    topic: findTopic(q.topic),
    type,
    prompt: str(q.prompt ?? q.question),
    why: str(q.why ?? q.explanation),
    source: ['author', 'classmate', 'ai', 'exam'].includes(q.source) ? q.source : 'author',
  };
  if (!out.prompt) return null;
  if (type === 'tf') {
    out.answer = toBool(q.answer);
    if (out.answer === null) return null;
  } else if (type === 'mc') {
    out.options = arr(q.options).map(str).filter(Boolean);
    out.answer = typeof q.answer === 'number' ? q.answer : letterOrText(q.answer, out.options);
    if (out.options.length < 2 || !(out.answer >= 0 && out.answer < out.options.length)) return null;
  } else if (type === 'order') {
    // Stored as `items` in the correct order. Also accepts chatbot shapes:
    // { options, answer: [indices] } or { options, answer: [texts] }.
    let items = arr(q.items).map(str).filter(Boolean);
    if (!items.length) {
      const opts = arr(q.options).map(str).filter(Boolean);
      const ans = arr(q.answer);
      if (ans.length === opts.length && ans.every((a) => typeof a === 'number')) items = ans.map((k) => opts[k]).filter(Boolean);
      else if (ans.length >= 2) items = ans.map(str).filter(Boolean);
      else items = opts;
    }
    if (new Set(items).size < 2) return null;
    out.items = items;
  } else {
    out.answer = arr(q.answer).map(str).filter(Boolean);
    if (!out.answer.length) return null;
  }
  return out;
}

// ---- Exams: real exam papers with problems, figures, answers and solutions ----

// Interactive step-by-step tools a pack can turn on (js/tools/).
export const TOOL_IDS = ['resistor', 'base', 'kmap', 'truthtable', 'flipflop', 'detector', 'sort', 'heap', 'hash', 'graph', 'roots', 'numeric', 'states', 'design', 'blocks'];

const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0; };
// Only pictures stored inside the pack (data URLs) are allowed, so a shared
// pack can never load anything from the internet.
const safeImg = (v) => (typeof v === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : '');

function cleanInput(v) {
  if (v == null) return null;
  if (typeof v === 'string') return v.slice(0, 2000);
  if (typeof v !== 'object') return String(v);
  try { const s = JSON.stringify(v); return s.length > 4000 ? null : JSON.parse(s); } catch { return null; }
}

function normalizeSee(v) {
  if (!v) return null;
  if (typeof v === 'string') return v.trim() ? { text: v.trim().slice(0, 4000) } : null;
  if (typeof v !== 'object') return null;
  const tool = str(v.tool);
  if (tool && TOOL_IDS.includes(tool)) return { tool, input: cleanInput(v.input), text: str(v.text) };
  return str(v.text) ? { text: str(v.text) } : null;
}

function dedupeTools(tools) {
  const out = [];
  for (const t of tools) {
    const have = out.find((x) => x.tool === t.tool);
    if (have) have.presets.push(...t.presets.filter((p) => !have.presets.some((q) => JSON.stringify(q.input) === JSON.stringify(p.input))));
    else out.push(t);
  }
  return out;
}

function topicsFromExams(exams) {
  const seen = new Map();
  for (const e of exams) {
    for (const it of arr(e.items)) {
      const name = str(it.topic) || str(it.section) || str(e.name) || 'Exam';
      if (!seen.has(slug(name))) seen.set(slug(name), { id: slug(name), title: name });
    }
  }
  return [...seen.values()];
}

export function normalizeExam(e, i, findTopic) {
  const items = arr(e.items).map((it, k) => {
    if (!it || typeof it !== 'object') return null;
    const options = arr(it.options).map(str).filter(Boolean).slice(0, 8);
    const answer = str(it.answer);
    let answerIndex = Number.isInteger(it.answerIndex) ? it.answerIndex : -1;
    if (options.length && answer && answerIndex < 0) answerIndex = letterOrText(answer.replace(/^\(?([A-Ha-h])\)?[.):\s].*$/s, '$1'), options);
    if (!(answerIndex >= 0 && answerIndex < options.length)) answerIndex = -1;
    const out = {
      n: parseInt(it.n, 10) || k + 1,
      points: num(it.points),
      section: str(it.section),
      topic: findTopic(it.topic || it.section || e.name),
      prompt: str(it.prompt ?? it.question),
      parts: arr(it.parts).map((p) => ({ label: str(p && p.label), points: num(p && p.points), prompt: str(p && (p.prompt ?? p.question)) })).filter((p) => p.prompt),
      options,
      answer,
      answerIndex,
      solution: str(it.solution),
      see: normalizeSee(it.see),
      figures: arr(it.figures).map((f) => ({ src: safeImg(f && f.src), caption: str(f && f.caption) })).filter((f) => f.src || f.caption),
      source: ['exam', 'ai', 'author'].includes(it.source) ? it.source : 'exam',
      answeredBy: ['ai', 'author', 'key', ''].includes(it.answeredBy) ? it.answeredBy : '',
    };
    return out.prompt || out.parts.length ? out : null;
  }).filter(Boolean);
  const name = str(e.name ?? e.title) || 'Exam ' + (i + 1);
  return {
    id: slug(e.id || name) || 'exam-' + (i + 1),
    name,
    meta: str(e.meta),
    points: num(e.points) || items.reduce((a, it) => a + it.points, 0),
    gradedOver: num(e.gradedOver),
    minutes: Math.min(600, parseInt(e.minutes, 10) || 0),
    instructions: arr(e.instructions).map(str).filter(Boolean),
    sections: arr(e.sections).map((s) => ({ title: str(s && s.title), instructions: str(s && s.instructions) })).filter((s) => s.title),
    items,
  };
}

function letterOrText(v, options) {
  const s = str(v);
  const letter = s.match(/^\(?([a-h])\)?\.?$/i);
  if (letter) return letter[1].toLowerCase().charCodeAt(0) - 97;
  return options.findIndex((o) => o.toLowerCase() === s.toLowerCase());
}

export function normalizeFormat(format) {
  return arr(format)
    .map((f) => ({ type: f && f.type, count: Math.max(0, Math.min(500, parseInt(f && f.count, 10) || 0)) }))
    .filter((f) => QUESTION_TYPES[f.type] && f.count > 0);
}

// Cleans a settings object (from a pack, a tweak, or the UI). Unknown values
// fall back to the defaults, so the engine never sees junk.
export function normalizeSettings(raw, topicIds) {
  const known = topicIds && new Set(topicIds); // a Set or a list
  const s = raw && typeof raw === 'object' ? raw : {};
  const types = {};
  for (const k of Object.keys(QUESTION_TYPES)) {
    const w = Number((s.types || {})[k]);
    types[k] = Number.isFinite(w) && w >= 0 ? Math.min(w, 10) : DEFAULT_SETTINGS.types[k];
  }
  const kinds = {};
  for (const k of Object.keys(ASK_ABOUT)) {
    const w = Number((s.kinds || {})[k] ?? 1);
    kinds[k] = Number.isFinite(w) && w >= 0 ? Math.min(w, 10) : 1;
  }
  if (!Object.values(kinds).some((w) => w > 0)) for (const k of Object.keys(kinds)) kinds[k] = 1;
  const ids = (v) => [...new Set(arr(v).map(str).filter((x) => x && (!known || known.has(x))))];
  const seed = Number(s.seed);
  return {
    types,
    kinds,
    choices: [3, 4, 5].includes(Number(s.choices)) ? Number(s.choices) : 0,
    difficulty: DIFFICULTIES.includes(s.difficulty) ? s.difficulty : DEFAULT_SETTINGS.difficulty,
    count: Math.max(1, Math.min(500, parseInt(s.count, 10) || DEFAULT_SETTINGS.count)),
    feedback: FEEDBACK.includes(s.feedback) ? s.feedback : DEFAULT_SETTINGS.feedback,
    focus: ids(s.focus),
    hidden: ids(s.hidden),
    hiddenTabs: arr(s.hiddenTabs).map(str).filter(Boolean),
    mockFormat: normalizeFormat(s.mockFormat),
    seed: Number.isFinite(seed) ? Math.floor(seed) >>> 0 : DEFAULT_SETTINGS.seed,
  };
}

function toBool(v) {
  if (v === true || v === false) return v;
  const s = str(v).toLowerCase();
  if (['true', 't', 'yes', '1'].includes(s)) return true;
  if (['false', 'f', 'no', '0'].includes(s)) return false;
  return null;
}

// Chatbots often wrap JSON in prose or ``` fences. Pull out the object.
export function extractJson(text) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced) text = fenced[1];
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('No JSON found. Paste the whole reply.');
  return text.slice(start, end + 1);
}
