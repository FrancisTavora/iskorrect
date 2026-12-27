// "See it step by step": a tool opened on one exact problem, below its explanation.
import { TOOLS, renderTool } from '../tools/index.js';
import { h } from './util.js';

export function toolDemo(see, name = 'See it step by step') {
  if (!see?.tool || !TOOLS[see.tool]) return null;
  const box = h('details', { class: 'demo' }, h('summary', {}, name));
  // built when first opened: a results page can hold dozens
  box.addEventListener('toggle', () => {
    if (!box.open || box.children.length > 1) return;
    const body = h('div', { class: 'tool' });
    box.append(body);
    renderTool(body, see.tool, see.input, { compact: true });
  });
  return box;
}

export const textbookNote = (q) => (q.kind === 'core' ? h('div', { class: 'muted small' }, 'Standard textbook version. If your teacher says it differently, follow your teacher.') : null);
