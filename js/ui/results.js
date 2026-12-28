// Results screen: score, per-topic breakdown, and "Review your mistakes" with "See it".
import { answerText } from '../engine.js';
import { seeIt, fmtTime } from '../attempts.js';
import { band, bar, shortText } from './practice.js';
import { toolDemo, textbookNote } from './demo.js';
import { h } from './util.js';

function show(q, r) {
  if (r === undefined || r === null || r === '') return 'No answer';
  if (q.type === 'tf') return r ? 'True' : 'False';
  if (q.type === 'mc') return q.options[r] ?? 'No answer';
  if (q.type === 'order') return Array.isArray(r) && r.length ? r.map((k) => q.options[k]).join(' → ') : 'No answer';
  return String(r);
}

function seeItView(model) {
  if (!model) return null;
  if (model.kind === 'steps') {
    return h('div', { class: 'pq-see' }, h('b', {}, model.title),
      h('ol', { class: 'pq-steps' }, model.items.map((t, k) => h('li', { class: model.highlight.includes(k) ? 'hit' : (k >= model.from && k <= model.to ? 'in' : '') }, t))));
  }
  if (model.kind === 'term') return h('div', { class: 'pq-see pq-term' }, h('div', { class: 'pq-term-t' }, model.term), h('div', {}, model.def));
  if (model.kind === 'fact') return h('div', { class: 'pq-see' }, model.before, model.hit && h('mark', {}, model.hit), model.after);
  return h('div', { class: 'pq-see' }, h('b', {}, model.label + ': '), model.text);
}

export function renderResults(el, o) {
  const { pack, questions, answers, result: r } = o;
  const byId = new Map(questions.map((q) => [q.id, q]));
  const wrong = r.results.filter((x) => !x.correct).map((x) => byId.get(x.id)).filter(Boolean);
  const out = [];

  out.push(h('div', { class: 'card pq-score' },
    h('div', { class: 'muted small' }, o.title + (o.seconds ? ' · ' + fmtTime(o.seconds) : '')),
    h('div', { class: 'pq-big ' + band(r.percent) }, r.percent + '%'),
    h('div', {}, h('b', {}, r.correct + ' of ' + r.total), ' correct' + (r.answered < r.total ? ' · ' + (r.total - r.answered) + ' skipped' : '')),
    bar(r.percent)));

  if (o.short?.length) out.push(h('p', { class: 'muted small' }, shortText(o.short)));

  // One clear next move, the rest smaller.
  out.push(h('div', { class: 'pq-after' },
    wrong.length && o.missed ? h('button', { type: 'button', class: 'btn primary big', onclick: o.onMissed }, 'Fix your mistakes (' + o.missed + ')') : h('button', { type: 'button', class: 'btn primary big', onclick: o.onQuick }, 'Another quick quiz'),
    h('div', { class: 'row two' },
      h('button', { type: 'button', class: 'btn', onclick: o.onRetake }, 'Same questions again'),
      o.onNew ? h('button', { type: 'button', class: 'btn', onclick: o.onNew }, 'New questions') : h('a', { class: 'btn', href: o.home }, 'Done'))));

  const topics = [...r.byTopic].filter((t) => t.total).sort((a, b) => a.percent - b.percent);
  out.push(h('div', { class: 'card' }, h('h2', {}, 'By topic'),
    topics.map((t) => h('div', { class: 'pq-topic' },
      h('div', { class: 'pq-hist-row' }, h('span', {}, t.title), h('b', { class: 'pq-pct ' + band(t.percent) }, t.correct + '/' + t.total)),
      bar(t.percent))),
    ));

  if (wrong.length) {
    out.push(h('h2', { class: 'pq-hist-h' }, 'Review your mistakes (' + wrong.length + ')'));
    out.push(h('ul', { class: 'list' }, wrong.map((q) => {
      const model = seeIt(pack, q);
      const slot = h('div', {});
      const btn = model && h('button', { type: 'button', class: 'btn small', 'aria-expanded': 'false', onclick: (e) => {
        const open = slot.childNodes.length > 0;
        slot.replaceChildren(...(open ? [] : [seeItView(model)]));
        e.currentTarget.setAttribute('aria-expanded', String(!open));
        e.currentTarget.textContent = open ? 'See it' : 'Hide';
      } }, 'See it');
      return h('li', { class: 'card pq-miss' },
        h('div', { class: 'pq-topic-tag' }, pack.topics.find((t) => t.id === q.topic)?.title || ''),
        h('div', { class: 'pq-prompt' }, q.prompt),
        q.code && h('div', { class: 'rich pq-code' }, h('pre', {}, h('code', {}, q.code))),
        h('div', { class: 'pq-ans low' }, 'You: ' + show(q, answers[q.id])),
        h('div', { class: 'pq-ans good' }, 'Answer: ' + answerText(q)),
        q.why && h('p', { class: 'muted' }, q.why),
        toolDemo(q.see), textbookNote(q),
        btn, slot);
    })));
  } else {
    out.push(h('div', { class: 'card empty' }, h('h2', {}, 'No mistakes'), h('p', { class: 'muted' }, 'Try a mock exam, or make it harder in Customize.')));
  }
  el.replaceChildren(h('div', { class: 'pq' }, out));
  window.scrollTo(0, 0);
}
