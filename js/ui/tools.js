// Tools tab: interactive step-by-step tools. Type your own input and see every step.
// Shows the pack's tools (with the exam's own examples as presets) and lets you add more.
import { h, toast } from './util.js';
import { toolsFor } from '../solve/skills.js';
import * as steps from './steps.js';
import { TOOLS, renderTool } from '../tools/index.js';

export const id = 'tools';
export const label = 'Tools';
export const icon = '🧮';
export const hasContent = (p) => (p.tools || []).length > 0 || (p.exams || []).length > 0 || toolsFor(p.topics).length > 0;

export function render(el, pack, ctx) {
  const saved = pack.tools.filter((t) => TOOLS[t.tool]);
  const mine = [...saved, ...toolsFor(pack.topics).filter((t) => !saved.some((x) => x.tool === t.tool))];
  const others = Object.keys(TOOLS).filter((k) => !mine.some((t) => t.tool === k));
  const kids = [h('p', { class: 'muted small' }, 'Type your own input and see every step. Each tool starts on an example.')];
  for (const t of mine) kids.push(toolCard(t));
  if (!mine.length) kids.push(h('div', { class: 'card empty' }, h('p', { class: 'muted' }, 'No tools added yet. Add one below, or let a chatbot pick them when it solves your exam.')));
  if (steps.hasContent(pack) && !(pack.settings?.hiddenTabs || []).includes('steps')) {
    const box = h('div', {});
    steps.render(box, pack);
    kids.push(h('h2', {}, 'Steps from your notes'), box);
  }
  if (others.length) {
    const sel = h('select', { 'aria-label': 'Tool to add' }, others.map((k) => h('option', { value: k }, TOOLS[k].title + ' (' + TOOLS[k].subject + ')')));
    kids.push(h('div', { class: 'card' }, h('h3', {}, 'Add a tool'), h('div', { class: 'row' }, sel,
      h('button', { class: 'btn primary', type: 'button', onclick: () => {
        pack.tools = [...pack.tools, { tool: sel.value, title: '', presets: [] }];
        try { ctx.store.save(pack); } catch { toast('Could not save: device storage is full.'); return; }
        ctx.reload();
      } }, 'Add'))));
  }
  el.replaceChildren(...kids);

  function toolCard(t) {
    const def = TOOLS[t.tool];
    const body = h('div', { class: 'tool' });
    const show = (input) => { body.replaceChildren(); renderTool(body, t.tool, input); };
    const card = h('section', { class: 'card' },
      h('div', { class: 'muted small' }, def.subject),
      h('h2', {}, t.title || def.title),
      t.presets.length > 0 && h('div', { class: 'row tool-presets' }, t.presets.map((p) => h('button', { type: 'button', class: 'pq-chip', onclick: () => show(p.input) }, p.label))),
      body,
      !t.auto && h('button', { class: 'btn small danger', type: 'button', onclick: () => {
        pack.tools = pack.tools.filter((x) => x !== t);
        ctx.store.save(pack);
        ctx.reload();
      } }, 'Remove tool'));
    show(t.presets[0] ? t.presets[0].input : null);
    return card;
  }
}
