// Placeholder module for the "Practice" tab. Its phase replaces render() and
// keeps the same exports: id, label, icon, hasContent(pack), render(el, pack, ctx).
export const id = 'practice';
export const label = 'Practice';
export const icon = '📝';
export const hasContent = (p) => p.questions.length > 0 || p.topics.some((t) => t.terms.length || t.facts.length);

export function render(el, pack, ctx) {
  el.innerHTML = '<div class="card empty"><h2>Practice</h2><p class="muted">Coming soon.</p></div>';
}
