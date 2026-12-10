// Tier 3 UI: the "On-device AI" screen (#/ai), the AI card on a reviewer,
// and the tweak-box fallback. Nothing loads WebLLM until the user asks.
import {
  MODELS, modelInfo, modelId, getAiSettings, setAiSettings, aiReady, checkSupport,
  loadEngine, unloadEngine, deleteModel, enrichPack, describeCounts, aiTweak,
} from '../ai.js';
import { setTweakFallback } from './tweakbox.js';
import { h, toast } from './util.js';

let support = null; // cached checkSupport() result
const getSupport = () => (support ||= checkSupport());

const pct = (p) => Math.max(0, Math.min(100, Math.round((p || 0) * 100)));

// Called once at start-up. Only registers a function; loads nothing.
export function init() {
  const s = getAiSettings();
  setTweakFallback(aiReady(s) ? async (text, pack) => {
    const sup = await getSupport();
    if (!sup.ok) return null;
    const engine = await loadEngine(s.ready); // only the model already downloaded
    return aiTweak(engine, text, pack);
  } : null);
}

// ---------- #/ai screen ----------
export function render(el) {
  const root = h('div', { class: 'screen' });
  el.replaceChildren(root);
  let busy = false;
  const status = h('div', { class: 'ai-status', role: 'status', 'aria-live': 'polite' });

  const draw = async () => {
    const sup = await getSupport();
    const s = getAiSettings();
    const pick = (key) => h('label', { class: 'ai-model' + (s.model === key ? ' on' : '') },
      h('input', { type: 'radio', name: 'ai-model', value: key, checked: s.model === key, disabled: busy, onchange: () => { setAiSettings({ model: key }); draw(); } }),
      h('span', {}, h('b', {}, modelInfo(key).label + ' · ' + modelInfo(key).size), h('br'), h('span', { class: 'muted small' }, modelInfo(key).note)));
    const want = modelId(s.model, sup.f16);
    const on = s.enabled && s.ready === want;

    root.replaceChildren(
      h('h1', {}, 'On-device AI'),
      h('div', { class: 'card' },
        h('p', { class: 'ai-pill ' + (on ? 'ok' : 'muted') }, on ? '● On' : '○ Off'),
        h('p', {}, 'Optional. A small AI model runs inside your browser, so it is free and private. Your notes never leave this device.'),
        h('ul', {},
          h('li', {}, 'Adds TL;DRs, edge cases and true/false traps to a reviewer.'),
          h('li', {}, 'Understands tweaks the normal rules don\'t, like "make it chill".')),
        h('p', { class: 'muted small' }, 'Everything else in iskorrect works without it, offline too. AI can be wrong, so check what it adds.')),
      sup.ok ? h('div', { class: 'card' },
        h('h2', {}, 'Pick a model'),
        h('div', { class: 'ai-models', role: 'radiogroup', 'aria-label': 'Model' }, MODELS.map((m) => pick(m.key))),
        h('p', { class: 'ai-warn small' }, '⚠️ One-time download of ' + modelInfo(s.model).size + '. Use Wi-Fi. It stays on this device until you delete it.'),
        status,
        h('div', { class: 'row' },
          !on && h('button', { class: 'btn primary', disabled: busy, onclick: () => turnOn(want) }, s.ready === want ? 'Turn on' : 'Download and turn on'),
          on && h('button', { class: 'btn', disabled: busy, onclick: () => { setAiSettings({ enabled: false }); unloadEngine(); init(); toast('On-device AI is off'); draw(); } }, 'Turn off'),
          s.ready && h('button', { class: 'btn danger', disabled: busy, onclick: () => remove(s.ready) }, 'Delete download')))
        : h('div', { class: 'card' },
          h('h2', {}, 'Not available on this device'),
          h('p', { class: 'muted' }, sup.reason),
          h('p', { class: 'muted small' }, 'You can still use "Use a free chatbot" on the New screen for AI help.')),
    );
  };

  async function turnOn(id) {
    busy = true;
    await draw();
    const bar = h('span', { style: 'width:0%' });
    const text = h('p', { class: 'small' }, 'Starting…');
    status.replaceChildren(h('div', { class: 'bar' }, bar), text);
    try {
      await loadEngine(id, (p) => { bar.style.width = pct(p.progress) + '%'; text.textContent = p.text || 'Downloading…'; });
      setAiSettings({ enabled: true, ready: id });
      init();
      status.replaceChildren();
      toast('On-device AI is on');
    } catch (e) {
      status.replaceChildren(h('p', { class: 'error', role: 'alert' }, (e && e.message) || 'Could not start the model.'));
    }
    busy = false;
    draw();
  }

  async function remove(id) {
    if (!confirm('Delete the downloaded model from this device? You can download it again later.')) return;
    busy = true;
    await draw();
    try { await deleteModel(id); } catch { /* offline: the settings still turn off */ }
    setAiSettings({ enabled: false, ready: '' });
    init();
    busy = false;
    toast('Model deleted');
    draw();
  }

  draw();
}

// ---------- Reviewer card ----------
const undo = new Map(); // packId -> pack before the last AI run (this visit only)
const flash = new Map(); // packId -> message to show once after re-render

export function renderReviewerTools(el, pack, ctx) {
  if (!aiReady()) { el.replaceChildren(); return; }
  const msg = h('div', { class: 'ai-status', role: 'status', 'aria-live': 'polite' });
  const run = h('button', { class: 'btn small', onclick: go }, '✨ Add TL;DRs, edge cases, traps');
  const back = undo.has(pack.id) && h('button', { class: 'btn small', onclick: revert }, '↶ Undo AI');
  el.replaceChildren(h('div', { class: 'card ai-tools' },
    h('div', { class: 'row' }, run, back),
    msg));
  const f = flash.get(pack.id);
  if (f) { msg.append(h('p', { class: f.ok ? 'ok small' : 'error small' }, f.text)); flash.delete(pack.id); }

  async function go() {
    run.disabled = true;
    if (back) back.disabled = true;
    const bar = h('span', { style: 'width:0%' });
    const text = h('p', { class: 'small' }, 'Loading on-device AI…');
    msg.replaceChildren(h('div', { class: 'bar' }, bar), text);
    try {
      const sup = await getSupport();
      if (!sup.ok) throw new Error(sup.reason);
      const engine = await loadEngine(getAiSettings().ready, (p) => { bar.style.width = pct(p.progress) + '%'; text.textContent = 'Loading model… ' + pct(p.progress) + '%'; });
      const before = ctx.store.get(pack.id) || pack;
      const r = await enrichPack(before, engine, {
        onStep: ({ done, total, title }) => {
          bar.style.width = pct(done / (total || 1)) + '%';
          text.textContent = title ? `Topic ${done + 1} of ${total}: ${title}` : 'Saving…';
        },
      });
      const added = describeCounts(r.counts);
      if (added) {
        undo.set(pack.id, before);
        ctx.store.save(r.pack);
        flash.set(pack.id, { ok: true, text: `Added ${added}. Check them in Learn, AI can be wrong.` + (r.failed ? ` ${r.failed} topic(s) failed.` : '') });
      } else {
        flash.set(pack.id, { ok: false, text: r.failed ? 'The AI reply could not be read. Try again.' : 'Nothing new to add from these notes.' });
      }
      ctx.reload();
    } catch (e) {
      run.disabled = false;
      if (back) back.disabled = false;
      msg.replaceChildren(h('p', { class: 'error small', role: 'alert' }, (e && e.message) || 'On-device AI failed.'));
    }
  }

  function revert() {
    const prev = undo.get(pack.id);
    if (!prev) return;
    ctx.store.save({ ...prev, settings: (ctx.store.get(pack.id) || pack).settings }); // keep tweaks made since
    undo.delete(pack.id);
    flash.set(pack.id, { ok: true, text: 'Removed what the AI added.' });
    ctx.reload();
  }
}

// ---------- Library link ----------
export function libraryCard() {
  const on = aiReady();
  return h('a', { class: 'card ai-link', href: '#/ai' },
    h('span', { 'aria-hidden': 'true' }, '✨'),
    h('span', {}, h('b', {}, 'On-device AI: ' + (on ? 'on' : 'off')), h('br'),
      h('span', { class: 'muted small' }, on ? 'Free, private, runs in your browser.' : 'Optional. Free and private. Tap to set up.')));
}
