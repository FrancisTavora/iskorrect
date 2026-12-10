// Placeholder module for the "From classmates" tab. Its phase replaces render() and
// keeps the same exports: id, label, icon, hasContent(pack), render(el, pack, ctx).
export const id = 'classmates';
export const label = 'From classmates';
export const icon = '👥';
export const hasContent = (p) => p.questions.some((q) => q.source === 'classmate');

export function render(el, pack, ctx) {
  el.innerHTML = '<div class="card empty"><h2>From classmates</h2><p class="muted">Coming soon.</p></div>';
}
