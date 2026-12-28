// Turns plain notes into a reviewer pack, with no AI.
// It understands a few light conventions (see docs/NOTES_FORMAT.md) but also
// copes with ordinary notes: headings become topics, "Term: meaning" lines
// become key terms, numbered lists become step-by-step walkthroughs, and
// every other sentence becomes a fact that questions can be built from.

import { normalizePack, slug } from './schema.js';
import { hashId } from './rng.js';

const BULLET = /^(?:[-*•+▪◦]|\d+[.)]|[a-z][.)](?=\s))\s+/i;
const NUMBERED = /^(\d+)[.)]\s+/;
const DEF_SEPARATORS = /\s*(?::|=|\s[—–-]\s|—|–)\s*/;
const LABEL = (names) => new RegExp('^(?:' + names + ')\\s*[:\\-–—]\\s*', 'i');
const L_TLDR = LABEL('tl;?dr|summary|in short');
const L_REMEMBER = LABEL('remember|note|important|tip|key point|!');
const L_EDGE = LABEL('edge(?: case)?s?|exception|special case');
const L_TRUE = LABEL('t|true');
const L_FALSE = LABEL('f|false');
const L_Q = LABEL('q|question');
const L_A = LABEL('a|ans|answer');
const L_WHY = LABEL('why|explanation|because');
const L_ESSAY = LABEL('essay|discuss|explain question');
const L_MODEL = LABEL('model(?: answer)?|sample answer');
const L_SUBJECT = LABEL('subject|course');
const L_EXAM = LABEL('exam(?: format)?');
const L_FOCUS = LABEL('focus(?: on)?(?: topics?)?');
const L_CLASSMATE = LABEL('classmate(?: q(?:uestion)?)?|cq|recalled(?: q(?:uestion)?)?');
const OPTION = /^(\*)?\s*\(?([a-h])[).]\s+(.+?)\s*(\*|✓|\(correct\))?$/i;

// opts: { title, id, now } — id and now default to values derived from the
// notes, so the same notes always give the same pack.
export function notesToPack(text, opts = {}) {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  const headings = lines.map((l) => l.match(/^(#{1,6})\s+(.+?)\s*#*$/)).filter(Boolean);
  const h1 = headings.filter((m) => m[1].length === 1);
  let titleLine = null;
  if (h1.length === 1 && headings[0] === h1[0] && headings.some((m) => m[1].length > 1)) titleLine = h1[0][2];
  const topicLevel = Math.min(7, ...headings.filter((m) => m[2] !== titleLine || m[1].length > 1).map((m) => m[1].length));

  const pack = { id: opts.id || hashId(text, 'p-'), title: opts.title || titleLine || '', subject: '', topics: [], questions: [], essays: [], exam: { format: [] }, focus: [], notes: text };
  const usedIds = new Set();
  let focusText = [];
  let topic = null;
  const getTopic = () => {
    if (!topic) newTopic(opts.title || titleLine || 'Overview');
    return topic;
  };
  function newTopic(title) {
    let id = slug(title);
    for (let n = 2; usedIds.has(id); n++) id = slug(title).slice(0, 36) + '-' + n;
    usedIds.add(id);
    topic = { id, title, tldr: '', body: [], terms: [], facts: [], steps: [], edgeCases: [], remember: [], traps: [] };
    pack.topics.push(topic);
  }

  let q = null; // question being read
  let essay = null;
  let seq = null; // numbered list being read
  let prevPlain = ''; // previous non-empty line, for step titles
  let lastNum = 0;

  const flushQ = () => {
    if (!q) return;
    const t = getTopic();
    if (q.options.length >= 2) {
      let answer = q.options.findIndex((o) => o.correct);
      if (answer < 0 && q.answerText) {
        const letter = q.answerText.trim().match(/^\(?([a-h])\)?(?:[).\s]|$)/i);
        if (letter) answer = letter[1].toLowerCase().charCodeAt(0) - 97;
        else answer = q.options.findIndex((o) => o.text.toLowerCase() === q.answerText.toLowerCase());
      }
      if (answer >= 0 && answer < q.options.length) pack.questions.push({ topic: t.id, type: 'mc', prompt: q.prompt, options: q.options.map((o) => o.text), answer, why: q.why, source: q.source });
    } else if (q.answerText) {
      const tf = q.answerText.toLowerCase();
      if (['true', 'false', 't', 'f'].includes(tf)) pack.questions.push({ topic: t.id, type: 'tf', prompt: q.prompt, answer: tf[0] === 't', why: q.why, source: q.source });
      else pack.questions.push({ topic: t.id, type: 'id', prompt: q.prompt, answer: q.answerText.split(/\s*(?:\||;| or )\s*/).filter(Boolean), why: q.why, source: q.source });
    }
    q = null;
  };
  const flushEssay = () => {
    if (essay) pack.essays.push({ ...essay, topic: getTopic().id });
    essay = null;
  };
  const endSeq = () => {
    if (seq && seq.items.length >= 2) getTopic().steps.push(seq);
    else if (seq) seq.items.forEach((s) => getTopic().body.push('- ' + s));
    seq = null;
    lastNum = 0;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushQ();
      flushEssay();
      continue;
    }

    const h = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (h) {
      flushQ(); flushEssay(); endSeq();
      if (h[2] === titleLine && h[1].length === 1) continue;
      if (h[1].length <= topicLevel) newTopic(h[2]);
      else getTopic().body.push('### ' + h[2]);
      prevPlain = h[2] + ':';
      continue;
    }

    const num = line.match(NUMBERED);
    const content = clean(line.replace(BULLET, ''));

    // question in progress: options, answer, why
    if (q) {
      const opt = content.match(OPTION) || line.match(OPTION);
      if (opt && !L_A.test(content)) {
        q.options.push({ text: clean(opt[3]), correct: !!(opt[1] || opt[4]) });
        continue;
      }
      if (L_A.test(content)) { q.answerText = content.replace(L_A, ''); continue; }
      if (L_WHY.test(content)) { q.why = content.replace(L_WHY, ''); continue; }
      flushQ();
    }
    if (essay) {
      if (L_MODEL.test(content)) { essay.model = content.replace(L_MODEL, ''); continue; }
      if (BULLET.test(line)) { essay.checklist.push(content); continue; }
      if (essay.model) { essay.model += '\n' + content; continue; }
      flushEssay();
    }

    if (num) {
      const n = parseInt(num[1], 10);
      if (!seq || n === 1 || n !== lastNum + 1) {
        endSeq();
        const title = /:\s*$/.test(prevPlain) ? prevPlain.replace(/:\s*$/, '').replace(/^#+\s*/, '') : getTopic().title;
        seq = { title, items: [] };
      }
      seq.items.push(content);
      lastNum = n;
      continue;
    }
    if (seq && !BULLET.test(line) && !/^\s/.test(rawLine)) endSeq();
    else if (seq && /^\s/.test(rawLine)) { seq.items[seq.items.length - 1] += ' — ' + content; continue; }
    else if (seq) endSeq();

    prevPlain = content;
    const t = getTopic();

    if (L_SUBJECT.test(content) && !pack.subject) { pack.subject = content.replace(L_SUBJECT, ''); continue; }
    if (L_EXAM.test(content)) { const f = parseFormat(content); if (f.length) { pack.exam.format = f; continue; } }
    if (L_TLDR.test(content)) { t.tldr = content.replace(L_TLDR, ''); continue; }
    if (L_EDGE.test(content)) { t.edgeCases.push(content.replace(L_EDGE, '')); continue; }
    if (L_TRUE.test(content) && /^(t|true)\s*[:\-–—]/i.test(content)) { t.traps.push(trap(content.replace(L_TRUE, ''), true)); continue; }
    if (L_FALSE.test(content) && /^(f|false)\s*[:\-–—]/i.test(content)) { t.traps.push(trap(content.replace(L_FALSE, ''), false)); continue; }
    if (L_FOCUS.test(content)) { focusText.push(...content.replace(L_FOCUS, '').split(/\s*(?:,|;|\band\b)\s*/).filter(Boolean)); continue; }
    if (L_REMEMBER.test(content)) { t.remember.push(content.replace(L_REMEMBER, '')); continue; }
    if (L_Q.test(content) || L_CLASSMATE.test(content)) {
      const classmate = !L_Q.test(content);
      q = { prompt: content.replace(classmate ? L_CLASSMATE : L_Q, ''), options: [], answerText: '', why: '', source: classmate ? 'classmate' : 'author' };
      const inlineA = q.prompt.match(/^(.*?)\s+(?:A|Answer)\s*:\s*(.+)$/);
      if (inlineA) { q.prompt = inlineA[1]; q.answerText = inlineA[2]; }
      continue;
    }
    if (L_ESSAY.test(content)) { essay = { prompt: content.replace(L_ESSAY, ''), model: '', checklist: [] }; continue; }

    const def = parseDefinition(content);
    if (def) { t.terms.push(def); continue; }

    t.body.push(BULLET.test(line) ? '- ' + content : content);
    for (const s of sentences(content)) if (s.length >= 20 && s.split(/\s+/).length >= 4) t.facts.push(s);
  }
  flushQ(); flushEssay(); endSeq();

  pack.topics = pack.topics.filter((t) => t.body.length || t.terms.length || t.steps.length || t.traps.length || t.remember.length || t.edgeCases.length || pack.questions.some((x) => x.topic === t.id) || pack.essays.some((e) => e.topic === t.id));
  // "Focus: photosynthesis, chapter 2" matches topic titles loosely.
  for (const f of focusText) {
    const want = slug(f);
    const hit = pack.topics.find((t) => t.id === want) || pack.topics.find((t) => t.id.includes(want) || want.includes(t.id) || t.title.toLowerCase().includes(f.toLowerCase()));
    if (hit && !pack.focus.includes(hit.id)) pack.focus.push(hit.id);
  }
  for (const t of pack.topics) {
    t.body = t.body.join('\n');
    if (!t.tldr) {
      t.tldr = t.facts[0] || (t.terms[0] ? t.terms[0].term + ': ' + t.terms[0].def : '');
      t.tldrAuto = true;
    }
  }
  if (!pack.title) pack.title = pack.topics.length === 1 ? pack.topics[0].title : 'My reviewer';
  if (!pack.topics.length) throw new Error('Nothing to review yet. Paste some notes first.');
  return normalizePack(pack, { now: opts.now });
}

function clean(s) {
  return s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/__(.+?)__/g, '$1').replace(/\s+/g, ' ').trim();
}

export function parseDefinition(line) {
  // **Term** meaning, or Term: meaning / Term - meaning / Term = meaning
  const bold = line.match(/^\*\*(.+?)\*\*\s*[:\-–—=]?\s*(.{3,})$/);
  let term, def;
  if (bold) [, term, def] = bold;
  else {
    const m = line.split(DEF_SEPARATORS);
    if (m.length < 2) return null;
    const sep = line.match(DEF_SEPARATORS);
    term = line.slice(0, sep.index);
    def = line.slice(sep.index + sep[0].length);
  }
  term = clean(term);
  def = clean(def);
  const words = term.split(/\s+/).length;
  if (!term || !def || words > 7 || term.length > 70 || def.length < 3) return null;
  if (/[.!?]$/.test(term) || /https?$/i.test(term) || /^\d+$/.test(term)) return null;
  if (/^(the|a|an|this|it|they|he|she|we|i|if|when|because|so|but|and)\b/i.test(term) && words > 3) return null;
  return { term, def };
}

export function sentences(text) {
  return text
    .replace(/([.!?])\s+(?=[A-Z0-9"“(])/g, '$1\u0000')
    .split('\u0000')
    .map((s) => s.trim())
    .filter(Boolean);
}

function trap(text, answer) {
  const parts = text.split(/\s*(?:\||\bbecause\b|\bwhy\s*:)\s*/i);
  return { statement: parts[0], answer, why: parts.slice(1).join(' ') };
}

// "Exam: 20 true or false, 15 multiple choice, 5 identification"
export function parseFormat(text) {
  const out = [];
  const re = /(\d+)\s*(?:-?\s*items?\s*(?:of\s*)?)?(t\/?f|true[\s-]*(?:or|\/)?[\s-]*false|tf|mcq?|multiple[\s-]*choice|id|identification|fill[\s-]*in(?:[\s-]*the[\s-]*blanks?)?|order(?:ing)?|sequenc\w*)/gi;
  let m;
  while ((m = re.exec(text))) {
    const k = m[2].toLowerCase();
    const type = /^t|true/.test(k) ? 'tf' : /^m/.test(k) ? 'mc' : /^(id|fill)/.test(k) ? 'id' : 'order';
    out.push({ type, count: parseInt(m[1], 10) });
  }
  // "Multiple choice (15 items)", "Identification: 10 items"
  if (!out.length) {
    const back = /(true[\s-]*or[\s-]*false|multiple[\s-]*choice|identification|fill in the blanks?|ordering)\s*(?:test|questions?)?\s*[:(–—-]\s*(\d{1,3})\s*(?:items?|questions?|numbers?|nos?\b)/gi;
    while ((m = back.exec(text))) out.push({ type: /^t/i.test(m[1]) ? 'tf' : /^m/i.test(m[1]) ? 'mc' : /^o/i.test(m[1]) ? 'order' : 'id', count: +m[2] });
  }
  return out;
}
