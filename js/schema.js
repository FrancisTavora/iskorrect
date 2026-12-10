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
  difficulty: 'normal', // easy | normal | hard
  count: 30, // questions in a practice set
  feedback: 'instant', // instant | end
  focus: [], // topic ids drilled twice as often
  hidden: [], // topic ids left out of quizzes
  hiddenTabs: [],
  mockFormat: [], // [{ type, count }] overrides pack.exam.format for mocks; [] = use the pack's
  seed: 1, // bump to get new questions on purpose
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
  const topicsIn = arr(raw.topics);
  if (!topicsIn.length) throw new Error('The pack has no topics.');

  const used = new Set();
  const topics = topicsIn.map((t, i) => {
    let id = slug(t.id || t.title || 'topic-' + (i + 1));
    while (used.has(id)) id += '-' + (i + 1);
    used.add(id);
    return {
      id,
      title: str(t.title) || 'Topic ' + (i + 1),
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
    notes: str(raw.notes),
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
    source: ['author', 'classmate', 'ai'].includes(q.source) ? q.source : 'author',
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
  const s = raw && typeof raw === 'object' ? raw : {};
  const types = {};
  for (const k of Object.keys(QUESTION_TYPES)) {
    const w = Number((s.types || {})[k]);
    types[k] = Number.isFinite(w) && w >= 0 ? Math.min(w, 10) : DEFAULT_SETTINGS.types[k];
  }
  const ids = (v) => [...new Set(arr(v).map(str).filter((x) => x && (!topicIds || topicIds.has(x))))];
  const seed = Number(s.seed);
  return {
    types,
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
