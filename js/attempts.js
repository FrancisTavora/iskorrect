// Pure helpers for the Practice tab (no DOM): attempt history and the "See it" model.
export const MAX_ATTEMPTS = 30;

// Build the small record we keep per finished quiz. Answers are not kept, only the totals.
export function makeAttempt(result, meta, now = new Date()) {
  return {
    at: now.toISOString(),
    mode: meta.mode, // a key of MODE_LABEL
    feedback: meta.feedback || 'end',
    seconds: Math.max(0, Math.round(meta.seconds || 0)),
    correct: result.correct,
    total: result.total,
    answered: result.answered,
    percent: result.percent,
    byTopic: result.byTopic.map((t) => ({ topic: t.topic, title: t.title, correct: t.correct, total: t.total })),
  };
}

// progress is the object store.getProgress() returns; other tabs keep their own keys in it.
export function addAttempt(progress, attempt, max = MAX_ATTEMPTS) {
  const list = [attempt, ...(Array.isArray(progress?.attempts) ? progress.attempts : [])].slice(0, max);
  return { ...(progress || {}), attempts: list };
}

export function fmtTime(sec) {
  sec = Math.max(0, Math.round(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return m + ':' + String(s).padStart(2, '0');
}

export const MODE_LABEL = { practice: 'Practice', mock: 'Mock exam', focus: 'Focus mock', quick: 'Quick quiz', topic: 'Topic quiz', missed: 'Fix your mistakes' };

// What "See it" should show for a mistake. Returns a plain description the UI draws:
//  { kind: 'steps', title, items, highlight: [indexes] }  step list with the right step(s) marked
//  { kind: 'term', term, def }                           the term card
//  { kind: 'fact', before, hit, after }                  the fact, with the answer highlighted
//  { kind: 'text', text, label }                         anything else (trap, written question)
//  null                                                  nothing useful to show
export function seeIt(pack, q) {
  const ref = q.ref || {};
  const topic = pack.topics.find((t) => t.id === (ref.topic || q.topic));
  if (!topic) return q.why ? { kind: 'text', label: 'Why', text: q.why } : null;
  if (ref.kind === 'steps') {
    const list = topic.steps[ref.list];
    if (list) {
      const hi = ref.highlight != null ? [ref.highlight] : Array.from({ length: ref.to - ref.from + 1 }, (_, i) => ref.from + i);
      return { kind: 'steps', title: list.title, items: list.items, highlight: hi, from: ref.from, to: ref.to };
    }
  }
  if (ref.kind === 'term') {
    const x = topic.terms.find((t) => t.term === ref.term);
    if (x) return { kind: 'term', term: x.term, def: x.def };
  }
  if (ref.kind === 'fact') {
    const fact = ref.fact || '';
    const ans = q.type === 'tf' ? null : q.type === 'mc' ? q.options[q.answer] : q.answer?.[0];
    if (ans) {
      const i = fact.toLowerCase().indexOf(String(ans).toLowerCase());
      if (i >= 0) return { kind: 'fact', before: fact.slice(0, i), hit: fact.slice(i, i + String(ans).length), after: fact.slice(i + String(ans).length) };
    }
    return { kind: 'fact', before: fact, hit: '', after: '' };
  }
  if (ref.kind === 'trap') {
    const t = topic.traps[ref.trap];
    if (t) return { kind: 'text', label: t.answer ? 'True' : 'False', text: t.statement + (t.why ? ' ' + t.why : '') };
  }
  if (topic.tldr) return { kind: 'text', label: topic.title, text: topic.tldr };
  return q.why ? { kind: 'text', label: 'Why', text: q.why } : null;
}
