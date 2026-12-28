// Tweak box: "harder, 40 questions, only MC" -> pack.settings, with undo.
// Shown on every reviewer above the tabs. Tabs read the result from
// pack.settings (the reviewer re-renders after each change) and can also
// listen for the `iskorrect:settings` event on window: detail = { packId, settings }.
import { parseTweak, describeSettings } from '../tweaks.js';
import { h } from './util.js';

const undoStacks = new Map(); // packId -> [previous settings], this visit only
const lastMsg = new Map(); // packId -> message to show after the re-render

// Phase 7 hook: an async (text, pack) => parseTweak-shaped result or null.
// Called when the rule parser didn't understand all of the text.
let aiFallback = null;
export function setTweakFallback(fn) { aiFallback = typeof fn === 'function' ? fn : null; }

// Saves new settings for a pack and tells everyone. Other tabs may call this too.
export function saveSettings(ctx, pack, settings, { undoable = true } = {}) {
  if (undoable) {
    const stack = undoStacks.get(pack.id) || [];
    stack.push(pack.settings);
    if (stack.length > 20) stack.shift();
    undoStacks.set(pack.id, stack);
  }
  const saved = ctx.store.save({ ...pack, settings });
  window.dispatchEvent(new CustomEvent('iskorrect:settings', { detail: { packId: pack.id, settings } }));
  return saved;
}

export function render(el, pack, ctx) {
  const input = h('input', { type: 'text', id: 'tweak-input', placeholder: 'Try "harder, 40 questions, only MC"', autocomplete: 'off', enterkeyhint: 'done', 'aria-describedby': 'tweak-msg' });
  const msg = h('div', { class: 'tweak-msg', id: 'tweak-msg', role: 'status', 'aria-live': 'polite' });
  const chips = h('div', { class: 'tweak-now', 'aria-label': 'Current settings' });

  const showChips = () => {
    chips.replaceChildren(...describeSettings(pack.settings, pack).map((c) => h('span', { class: 'tchip' }, c)));
    const stack = undoStacks.get(pack.id);
    if (stack && stack.length) chips.append(h('button', { type: 'button', class: 'tchip btn-chip', onclick: undo, 'aria-label': 'Undo last tweak' }, '↶ Undo'));
  };

  const showMsg = (m) => {
    msg.replaceChildren();
    if (!m) return;
    msg.append(h('p', { class: m.ok ? 'ok' : '' }, m.text));
    if (m.examples) {
      msg.append(h('div', { class: 'row tweak-examples' }, m.examples.map((ex) =>
        h('button', { type: 'button', class: 'tchip btn-chip', onclick: () => { input.value = ex; input.focus(); } }, ex))));
    }
  };

  function done(m) {
    lastMsg.set(pack.id, m);
    ctx.reload(); // re-renders the reviewer (tabs, settings) and this box
  }

  function undo() {
    const stack = undoStacks.get(pack.id);
    if (!stack || !stack.length) return;
    const prev = stack.pop();
    saveSettings(ctx, pack, prev, { undoable: false });
    done({ ok: true, text: 'Undone.' });
  }

  async function apply(e) {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) { input.focus(); return; }
    let r = parseTweak(text, pack);
    // Phase 7: also ask the AI when the rules only got part of it ("make it chill, I keep failing the hard ones").
    if ((!r.ok || r.unknown?.length) && aiFallback) {
      msg.replaceChildren(h('p', { class: 'muted' }, 'Asking on-device AI…'));
      try { r = (await aiFallback(text, pack)) || r; } catch { /* keep the rule result */ }
    }
    if (!r.ok) {
      lastMsg.set(pack.id, null);
      showMsg({ ok: false, text: r.summary, examples: r.examples });
      return;
    }
    saveSettings(ctx, pack, r.settings);
    done({ ok: true, text: r.summary });
  }

  el.replaceChildren(h('form', { class: 'card tweak', onsubmit: apply },
    h('label', { for: 'tweak-input', class: 'tweak-label' }, 'Just say what you want'),
    h('div', { class: 'tweak-row' }, input, h('button', { class: 'btn primary small', type: 'submit' }, 'Apply')),
    msg, chips));
  showChips();
  showMsg(lastMsg.get(pack.id));
  lastMsg.delete(pack.id); // shown once; switching tabs clears it
}
