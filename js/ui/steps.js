// Placeholder module for the "Steps" tab. Its phase replaces render() and
// keeps the same exports: id, label, icon, hasContent(pack), render(el, pack, ctx).
export const id = 'steps';
export const label = 'Steps';
export const icon = '🪜';
export const hasContent = (p) => p.topics.some((t) => t.steps.length);

export function render(el, pack, ctx) {
  el.innerHTML = '<div class="card empty"><h2>Steps</h2><p class="muted">Coming soon.</p></div>';
}
