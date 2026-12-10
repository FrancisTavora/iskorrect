// Placeholder module for the "Flashcards" tab. Its phase replaces render() and
// keeps the same exports: id, label, icon, hasContent(pack), render(el, pack, ctx).
export const id = 'flashcards';
export const label = 'Flashcards';
export const icon = '🗂';
export const hasContent = (p) => p.topics.some((t) => t.terms.length);

export function render(el, pack, ctx) {
  el.innerHTML = '<div class="card empty"><h2>Flashcards</h2><p class="muted">Coming soon.</p></div>';
}
