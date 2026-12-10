// Tier 3: optional on-device AI (WebLLM over WebGPU).
// Nothing here runs on a normal page load except reading the saved choice.
// The WebLLM library is only imported when the user turns AI on (or uses it),
// and it runs in a Web Worker (js/ai-worker.js) so the page stays smooth.
// Everything the model returns is checked: pack changes go through
// normalizePack(), tweak replies go through the rule parser (parseTweak).
// No DOM access, so Node can test it with a fake engine.
import { normalizePack, extractJson } from './schema.js';
import { parseTweak } from './tweaks.js';

export const WEBLLM_VERSION = '0.2.89';
export const WEBLLM_URL = `https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@${WEBLLM_VERSION}/+esm`;

// Small instruct models from WebLLM's prebuilt list. f16 builds need the
// "shader-f16" GPU feature; f32 builds work on every WebGPU device.
export const MODELS = [
  {
    key: 'small', label: 'Small', size: 'about 1 GB',
    note: 'Faster. Best for phones and most laptops.',
    f16: 'Llama-3.2-1B-Instruct-q4f16_1-MLC', f32: 'Llama-3.2-1B-Instruct-q4f32_1-MLC',
  },
  {
    key: 'better', label: 'Better', size: 'about 2.5 GB',
    note: 'Smarter but slower. Needs a strong graphics chip.',
    f16: 'Llama-3.2-3B-Instruct-q4f16_1-MLC', f32: 'Llama-3.2-3B-Instruct-q4f32_1-MLC',
  },
];

export const modelInfo = (key) => MODELS.find((m) => m.key === key) || MODELS[0];
export const modelId = (key, f16) => { const m = modelInfo(key); return f16 ? m.f16 : m.f32; };

// ---------- Saved choice ----------
// { enabled: bool, model: 'small'|'better', ready: '<model id that finished downloading>' }
const KEY = 'iskorrect:ai';
const DEFAULTS = { enabled: false, model: 'small', ready: '' };

export function getAiSettings(storage = globalThis.localStorage) {
  try {
    const v = JSON.parse(storage?.getItem(KEY) || '{}');
    return {
      enabled: v.enabled === true,
      model: MODELS.some((m) => m.key === v.model) ? v.model : DEFAULTS.model,
      ready: typeof v.ready === 'string' ? v.ready : '',
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function setAiSettings(patch, storage = globalThis.localStorage) {
  const next = { ...getAiSettings(storage), ...patch };
  storage?.setItem(KEY, JSON.stringify(next));
  return next;
}

// True when AI is on and its model finished downloading on this device.
export const aiReady = (s = getAiSettings()) => s.enabled && !!s.ready;

// ---------- Support check ----------
// Resolves to { ok, f16, reason }. Never throws.
export async function checkSupport(nav = globalThis.navigator) {
  if (!nav || !nav.gpu) return { ok: false, f16: false, reason: 'This browser has no WebGPU. Try the latest Chrome or Edge on a computer, or Chrome on Android.' };
  try {
    const adapter = await nav.gpu.requestAdapter();
    if (!adapter) return { ok: false, f16: false, reason: 'WebGPU is here but no graphics chip is available to it.' };
    return { ok: true, f16: !!adapter.features?.has?.('shader-f16'), reason: '' };
  } catch {
    return { ok: false, f16: false, reason: 'WebGPU could not start on this device.' };
  }
}

// ---------- Engine (lazy, one at a time) ----------
async function defaultFactory(id, onProgress) {
  let lib;
  try {
    lib = await import(WEBLLM_URL);
  } catch {
    throw new Error('Could not load the AI library. Check your internet and try again.');
  }
  const worker = new Worker(new URL('./ai-worker.js', import.meta.url), { type: 'module' });
  try {
    const engine = await lib.CreateWebWorkerMLCEngine(worker, id, { initProgressCallback: (p) => onProgress && onProgress(p) });
    engine._worker = worker;
    return engine;
  } catch (e) {
    worker.terminate();
    throw e;
  }
}

let factory = defaultFactory;
let current = null; // { id, promise }

// Tests (and the browser check) swap in a fake engine maker.
export function setEngineFactory(fn) { factory = fn || defaultFactory; current = null; }

// Loads (or reuses) the engine for a model id. onProgress gets
// WebLLM's { progress: 0..1, text } while it downloads or warms up.
export function loadEngine(id, onProgress) {
  if (current && current.id === id) return current.promise;
  const old = current;
  if (old) old.promise.then((e) => unload(e)).catch(() => {});
  const promise = factory(id, onProgress);
  current = { id, promise };
  promise.catch(() => { if (current && current.promise === promise) current = null; });
  return promise;
}

function unload(engine) {
  try { engine.unload && engine.unload(); } catch { /* ignore */ }
  try { engine._worker && engine._worker.terminate(); } catch { /* ignore */ }
}

export async function unloadEngine() {
  const c = current;
  current = null;
  if (c) { try { unload(await c.promise); } catch { /* never loaded */ } }
}

// Removes a downloaded model from this device's storage.
export async function deleteModel(id) {
  await unloadEngine();
  const lib = await import(WEBLLM_URL);
  await lib.deleteModelAllInfoInCache(id);
}

// One chat call. Asks for JSON when json is true, and retries without
// response_format if this model doesn't support it.
export async function ask(engine, messages, { json = false, maxTokens = 600 } = {}) {
  const req = { messages, temperature: 0.2, max_tokens: maxTokens };
  let res;
  if (json) {
    try { res = await engine.chat.completions.create({ ...req, response_format: { type: 'json_object' } }); }
    catch { res = null; }
  }
  if (!res) res = await engine.chat.completions.create(req);
  return String(res?.choices?.[0]?.message?.content || '').trim();
}

// ---------- Enrich a pack: TL;DRs, edge cases, traps ----------
const MAX_ADD = 3; // per topic, per run
const MAX_LIST = 8; // cap on a topic's edgeCases / traps
const cut = (s, n) => { s = String(s); return s.length > n ? s.slice(0, n) + '…' : s; };
const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const key = (s) => clean(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function enrichPrompt(topic, pack) {
  const lines = [`Subject: ${pack.subject || pack.title || 'unknown'}`, `Topic: ${topic.title}`];
  if (topic.tldr && !topic.tldrAuto) lines.push(`TL;DR: ${topic.tldr}`);
  if (topic.body) lines.push(`Notes:\n${cut(topic.body, 2400)}`);
  if (topic.terms.length) lines.push('Key terms:\n' + topic.terms.slice(0, 15).map((t) => `- ${t.term}: ${cut(t.def, 200)}`).join('\n'));
  if (topic.facts.length) lines.push('Facts:\n' + topic.facts.slice(0, 15).map((f) => `- ${cut(f, 200)}`).join('\n'));
  for (const s of topic.steps.slice(0, 2)) lines.push(`${s.title}:\n` + s.items.slice(0, 10).map((it, i) => `${i + 1}. ${cut(it, 120)}`).join('\n'));
  if (topic.edgeCases.length) lines.push('Edge cases already listed (do not repeat):\n' + topic.edgeCases.map((e) => `- ${cut(e, 150)}`).join('\n'));
  if (topic.traps.length) lines.push('Traps already listed (do not repeat):\n' + topic.traps.map((t) => `- ${cut(t.statement, 150)}`).join('\n'));
  return [
    {
      role: 'system',
      content: 'You help a student review for an exam. Use ONLY the notes given. Never invent facts. Reply with one JSON object and nothing else.',
    },
    {
      role: 'user',
      content: `${lines.join('\n\n')}

Write JSON with exactly these keys:
{"tldr": "1-2 short sentences anyone can understand",
 "edgeCases": ["an exception or special case from the notes"],
 "traps": [{"statement": "a statement that sounds right but is wrong", "answer": false, "why": "short reason, from the notes"}]}
At most ${MAX_ADD} edgeCases and ${MAX_ADD} traps. Use [] if the notes don't support any.`,
    },
  ];
}

// Turns a model reply into { tldr, edgeCases, traps }, dropping anything malformed.
export function parseEnrichReply(text) {
  let raw;
  try { raw = JSON.parse(extractJson(String(text))); } catch { return null; }
  if (!raw || typeof raw !== 'object') return null;
  const list = (v) => (Array.isArray(v) ? v : []);
  const bool = (v) => (v === true || v === false ? v : /^(true|false)$/i.test(String(v)) ? /^true$/i.test(String(v)) : null);
  return {
    tldr: cut(clean(raw.tldr || raw.TLDR || raw['TL;DR']), 300),
    edgeCases: list(raw.edgeCases || raw.edge_cases).map(clean).filter((s) => s.length > 5).map((s) => cut(s, 300)).slice(0, MAX_ADD),
    traps: list(raw.traps)
      .map((t) => (t && typeof t === 'object' ? { statement: cut(clean(t.statement), 300), answer: bool(t.answer), why: cut(clean(t.why), 300) } : null))
      .filter((t) => t && t.statement.length > 5 && t.answer !== null)
      .slice(0, MAX_ADD),
  };
}

// Adds the model's results to one topic. Never removes or rewrites what the
// notes said: a TL;DR is only filled when it was empty or auto-made.
export function mergeTopic(topic, add) {
  const out = { ...topic, edgeCases: [...topic.edgeCases], traps: [...topic.traps] };
  const counts = { tldr: 0, edgeCases: 0, traps: 0 };
  if (!add) return { topic: out, counts };
  if (add.tldr && (!topic.tldr || topic.tldrAuto)) { out.tldr = add.tldr; out.tldrAuto = false; counts.tldr = 1; }
  const seen = new Set([...out.edgeCases.map(key), ...out.traps.map((t) => key(t.statement))]);
  for (const e of add.edgeCases) {
    if (out.edgeCases.length >= MAX_LIST || seen.has(key(e))) continue;
    seen.add(key(e)); out.edgeCases.push(e); counts.edgeCases++;
  }
  for (const t of add.traps) {
    if (out.traps.length >= MAX_LIST || seen.has(key(t.statement))) continue;
    seen.add(key(t.statement)); out.traps.push(t); counts.traps++;
  }
  return { topic: out, counts };
}

// Runs every topic (skipping ones the user skipped) through the model.
// onStep({ done, total, title }) reports progress. Returns
// { pack, counts: { tldr, edgeCases, traps }, failed }.
export async function enrichPack(pack, engine, { onStep, isCancelled } = {}) {
  const hidden = new Set(pack.settings?.hidden || []);
  const todo = pack.topics.filter((t) => !hidden.has(t.id));
  const counts = { tldr: 0, edgeCases: 0, traps: 0 };
  let failed = 0, done = 0;
  const byId = new Map(pack.topics.map((t) => [t.id, t]));
  for (const t of todo) {
    if (isCancelled && isCancelled()) break;
    onStep && onStep({ done, total: todo.length, title: t.title });
    let add = null;
    try { add = parseEnrichReply(await ask(engine, enrichPrompt(t, pack), { json: true })); } catch { add = null; }
    if (!add) failed++;
    const r = mergeTopic(t, add);
    byId.set(t.id, r.topic);
    for (const k of Object.keys(counts)) counts[k] += r.counts[k];
    done++;
  }
  onStep && onStep({ done, total: todo.length, title: '' });
  const next = normalizePack({ ...pack, topics: pack.topics.map((t) => byId.get(t.id)) });
  next.created = pack.created;
  return { pack: next, counts, failed };
}

export function describeCounts(c) {
  const parts = [];
  if (c.tldr) parts.push(c.tldr + (c.tldr === 1 ? ' TL;DR' : ' TL;DRs'));
  if (c.edgeCases) parts.push(c.edgeCases + (c.edgeCases === 1 ? ' edge case' : ' edge cases'));
  if (c.traps) parts.push(c.traps + (c.traps === 1 ? ' trap' : ' traps'));
  return parts.join(', ');
}

// ---------- Tweak fallback ----------
// The model never writes settings itself. It rewrites the request into
// phrases the rule parser knows; parseTweak then does the real work, so
// a bad reply can only fail, never break settings.
const COMMANDS = [
  'harder', 'easier', 'normal difficulty', '<N> questions', 'more questions', 'fewer questions',
  'more true or false', 'more multiple choice', 'more identification', 'more ordering',
  'fewer multiple choice', 'only multiple choice', 'only true or false', 'only tf and mc',
  'no identification', 'no ordering', 'no true or false', 'mix all types',
  'show answers at the end', 'answers right away',
  'focus on <topic>', 'clear focus', 'skip <topic>', '<topic> only', 'bring back <topic>',
  'mock exam <N> TF <N> MC <N> ID', 'mock exam like the real one',
  'new questions', 'hide flashcards', 'show flashcards', 'hide steps', 'hide written', 'show everything', 'reset',
];

export function tweakPrompt(text, pack) {
  const topics = pack.topics.map((t, i) => `${i + 1}. ${t.title}`).join('\n');
  return [
    {
      role: 'system',
      content: 'You translate a student\'s request into commands for a quiz app. Reply with ONLY the commands, separated by commas, on one line. If no command fits, reply NONE.',
    },
    {
      role: 'user',
      content: `Commands (replace <N> with a number and <topic> with a topic name or "chapter N"):
${COMMANDS.join('\n')}

Topics in this reviewer:
${topics}

Examples:
Request: i keep failing the hard ones, make it chill and give me like 15 → easier, 15 questions
Request: don't show me the answer until i finish → show answers at the end
Request: the prof said its all multiple choice → only multiple choice

Request: ${cut(text, 300)}`,
    },
  ];
}

// Cleans the model's reply into one line of commands, or '' for none.
export function cleanTweakReply(reply) {
  let s = String(reply || '').split('\n').map((l) => l.trim()).find(Boolean) || '';
  s = s.replace(/^(commands?|answer|reply)\s*:\s*/i, '').replace(/^[`"'*]+|[`"'*.]+$/g, '').trim();
  if (!s || /^none\b/i.test(s)) return '';
  return cut(s, 200);
}

// parseTweak-shaped result, or null when the model couldn't help.
export async function aiTweak(engine, text, pack) {
  const line = cleanTweakReply(await ask(engine, tweakPrompt(text, pack), { maxTokens: 60 }));
  if (!line) return null;
  const r = parseTweak(line, pack);
  if (!r.ok) return null;
  return { ...r, summary: `${r.summary} (on-device AI read it as "${line}")` };
}
