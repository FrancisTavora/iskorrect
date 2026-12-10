// Placeholder module for the "Written" tab. Its phase replaces render() and
// keeps the same exports: id, label, icon, hasContent(pack), render(el, pack, ctx).
export const id = 'written';
export const label = 'Written';
export const icon = '✍️';
export const hasContent = (p) => p.essays.length > 0;

export function render(el, pack, ctx) {
  el.innerHTML = '<div class="card empty"><h2>Written</h2><p class="muted">Coming soon.</p></div>';
}
