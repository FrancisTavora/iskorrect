// Placeholder module for the "Learn" tab. Its phase replaces render() and
// keeps the same exports: id, label, icon, hasContent(pack), render(el, pack, ctx).
export const id = 'learn';
export const label = 'Learn';
export const icon = '📖';
export const hasContent = (p) => p.topics.some((t) => t.tldr || t.body || t.edgeCases.length || t.remember.length || t.traps.length);

export function render(el, pack, ctx) {
  el.innerHTML = '<div class="card empty"><h2>Learn</h2><p class="muted">Coming soon.</p></div>';
}
