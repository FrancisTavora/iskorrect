// Reviewer "pack" format. A pack is a plain JSON file anyone can share.
// See docs/PACK_FORMAT.md for the full description.

export const FORMAT = 'iskorrect/1';

export const QUESTION_TYPES = {
  tf: 'True or false',
  mc: 'Multiple choice',
  id: 'Identification',
  order: 'Order / sequence',
};

export const DEFAULT_SETTINGS = {
  types: { tf: 1, mc: 1, id: 1, order: 1 }, // weights, 0 = off
  difficulty: 'normal', // easy | normal | hard
  count: 30,
  feedback: 'instant', // instant | end
  focus: [], // topic ids drilled twice as often
  hidden: [], // topic ids left out of quizzes
  hiddenTabs: [],
  seed: 1,
};

export function slug(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
    .slice(0, 40) || 'topic';
}

export function uid(prefix = 'p') {
  return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

const str = (v) => (v == null ? '' : String(v)).trim();
const arr = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]);

// Accepts anything that looks roughly like a pack (including what a chatbot
// returns) and turns it into a clean, complete pack. Throws on hopeless input.
export function normalizePack(raw) {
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
    .map((q, i) => {
      const type = ['tf', 'mc', 'id', 'order'].includes(q.type) ? q.type : q.options ? 'mc' : 'id';
      const out = {
        id: str(q.id) || 'q' + (i + 1),
        topic: findTopic(q.topic),
        type,
        prompt: str(q.prompt ?? q.question),
        why: str(q.why ?? q.explanation),
        source: ['author', 'classmate', 'ai'].includes(q.source) ? q.source : 'author',
      };
      if (type === 'tf') out.answer = toBool(q.answer);
      else if (type === 'mc' || type === 'order') {
        out.options = arr(q.options).map(str).filter(Boolean);
        out.answer = typeof q.answer === 'number' ? q.answer : out.options.findIndex((o) => o.toLowerCase() === str(q.answer).toLowerCase());
        out.type = 'mc';
      } else out.answer = arr(q.answer).map(str).filter(Boolean);
      return out;
    })
    .filter((q) => {
      if (!q.prompt) return false;
      if (q.type === 'tf') return q.answer !== null;
      if (q.type === 'mc') return q.options.length >= 2 && q.answer >= 0 && q.answer < q.options.length;
      return q.answer.length > 0;
    });

  const essays = arr(raw.essays)
    .map((e) => ({ prompt: str(e.prompt), model: str(e.model ?? e.answer), checklist: arr(e.checklist).map(str).filter(Boolean), topic: e.topic ? findTopic(e.topic) : '' }))
    .filter((e) => e.prompt);

  const exam = raw.exam && typeof raw.exam === 'object' ? raw.exam : {};
  return {
    format: FORMAT,
    id: str(raw.id) || uid(),
    title: str(raw.title) || 'Untitled reviewer',
    subject: str(raw.subject),
    description: str(raw.description),
    created: str(raw.created) || new Date().toISOString(),
    updated: new Date().toISOString(),
    exam: {
      date: str(exam.date),
      format: arr(exam.format)
        .map((f) => ({ type: f.type, count: Math.max(0, Math.min(500, parseInt(f.count, 10) || 0)) }))
        .filter((f) => QUESTION_TYPES[f.type] && f.count > 0),
    },
    focus: arr(raw.focus).map(findTopic),
    topics,
    questions,
    essays,
    notes: str(raw.notes),
    settings: { ...DEFAULT_SETTINGS, ...(raw.settings || {}), types: { ...DEFAULT_SETTINGS.types, ...((raw.settings || {}).types || {}) } },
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
