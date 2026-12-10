// Results screen: score, per-topic breakdown, and "Review your mistakes" with "See it".
import { answerText } from '../engine.js';
import { seeIt, fmtTime, MODE_LABEL } from '../attempts.js';
import { band, bar } from './practice.js';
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
    h('div', { class: 'muted small' }, (MODE_LABEL[o.mode] || 'Practice') + ' · ' + (o.seconds ? fmtTime(o.seconds) : '')),
    h('div', { class: 'pq-big ' + band(r.percent) }, r.percent + '%'),
    h('div', {}, h('b', {}, r.correct + ' of ' + r.total), ' correct' + (r.answered < r.total ? ' · ' + (r.total - r.answered) + ' skipped' : '')),
    bar(r.percent)));

  if (o.short?.length) out.push(h('p', { class: 'muted small' }, 'Your notes could not fill every section: ' + o.short.map((s) => s.type + ' ' + s.got + '/' + s.wanted).join(', ') + '.'));

  const topics = [...r.byTopic].filter((t) => t.total).sort((a, b) => a.percent - b.percent);
  out.push(h('div', { class: 'card' }, h('h2', {}, 'By topic'),
    topics.map((t) => h('div', { class: 'pq-topic' },
      h('div', { class: 'pq-hist-row' }, h('span', {}, t.title), h('b', { class: 'pq-pct ' + band(t.percent) }, t.correct + '/' + t.total)),
      bar(t.percent))),
    topics.length > 1 && topics[0].percent < 100 && h('p', { class: 'muted small' }, 'Weakest: ' + topics[0].title + '. Start there.')));

  out.push(h('div', { class: 'row' },
    h('button', { type: 'button', class: 'btn primary', onclick: o.onRetake }, 'Retake'),
    h('button', { type: 'button', class: 'btn', onclick: o.onNew }, '🔀 New questions'),
    h('button', { type: 'button', class: 'btn', onclick: o.onBack }, 'Back')));

  if (wrong.length) {
    out.push(h('h2', { class: 'pq-hist-h' }, 'Review your mistakes (' + wrong.length + ')'));
    out.push(h('ul', { class: 'list' }, wrong.map((q) => {
      const model = seeIt(pack, q);
      const slot = h('div', {});
      const btn = model && h('button', { type: 'button', class: 'btn small', 'aria-expanded': 'false', onclick: (e) => {
        const open = slot.childNodes.length > 0;
        slot.replaceChildren(...(open ? [] : [seeItView(model)]));
        e.currentTarget.setAttribute('aria-expanded', String(!open));
        e.currentTarget.textContent = open ? '👁 See it' : 'Hide';
      } }, '👁 See it');
      return h('li', { class: 'card pq-miss' },
        h('div', { class: 'pq-topic-tag' }, pack.topics.find((t) => t.id === q.topic)?.title || ''),
        h('div', { class: 'pq-prompt' }, q.prompt),
        h('div', { class: 'pq-ans low' }, 'You: ' + show(q, answers[q.id])),
        h('div', { class: 'pq-ans good' }, 'Answer: ' + answerText(q)),
        q.why && h('p', { class: 'muted' }, q.why),
        btn, slot);
    })));
  } else {
    out.push(h('div', { class: 'card empty' }, h('h2', {}, '🎉 No mistakes'), h('p', { class: 'muted' }, 'Try the Hard difficulty or a mock exam.')));
  }
  el.replaceChildren(h('div', { class: 'pq' }, out));
  window.scrollTo(0, 0);
}
