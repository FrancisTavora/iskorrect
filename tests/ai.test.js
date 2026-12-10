// Phase 7: on-device AI logic, with a fake engine (no WebGPU, no download).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, samples } from './helpers.js';
import {
  MODELS, modelId, getAiSettings, setAiSettings, aiReady, checkSupport,
  enrichPrompt, parseEnrichReply, mergeTopic, enrichPack, describeCounts,
  tweakPrompt, cleanTweakReply, aiTweak, ask, setEngineFactory, loadEngine, unloadEngine,
} from '../js/ai.js';

const packs = () => samples().map((s) => JSON.parse(readFileSync(s.fixturePath, 'utf8')));
const bio = () => packs().find((p) => /photosynthesis/i.test(p.title + p.subject)) || packs()[0];

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

// Fake WebLLM engine: replies with whatever reply(messages, req) returns.
function fakeEngine(reply) {
  const calls = [];
  return {
    calls,
    chat: { completions: { create: async (req) => { calls.push(req); return { choices: [{ message: { content: await reply(req.messages, req) } }] }; } } },
  };
}

test('model list has small and better, each with f16 and f32 builds', () => {
  assert.deepEqual(MODELS.map((m) => m.key), ['small', 'better']);
  for (const m of MODELS) assert.ok(m.f16.endsWith('-MLC') && m.f32.endsWith('-MLC') && m.f16 !== m.f32);
  assert.equal(modelId('small', true), MODELS[0].f16);
  assert.equal(modelId('nope', false), MODELS[0].f32);
});

test('AI settings default to off and survive junk', () => {
  const st = memStorage();
  assert.deepEqual(getAiSettings(st), { enabled: false, model: 'small', ready: '' });
  st.setItem('iskorrect:ai', '{bad json');
  assert.equal(getAiSettings(st).enabled, false);
  st.setItem('iskorrect:ai', JSON.stringify({ enabled: 'yes', model: 'huge', ready: 5 }));
  assert.deepEqual(getAiSettings(st), { enabled: false, model: 'small', ready: '' });
  setAiSettings({ enabled: true, model: 'better' }, st);
  assert.equal(aiReady(getAiSettings(st)), false, 'not ready until downloaded');
  setAiSettings({ ready: MODELS[1].f16 }, st);
  assert.equal(aiReady(getAiSettings(st)), true);
  assert.equal(getAiSettings(undefined).enabled, false, 'no storage (Node) is fine');
});

test('checkSupport: no WebGPU, no adapter, f16 and f32 GPUs', async () => {
  assert.equal((await checkSupport({})).ok, false);
  assert.equal((await checkSupport(undefined)).ok, false);
  assert.equal((await checkSupport({ gpu: { requestAdapter: async () => null } })).ok, false);
  assert.equal((await checkSupport({ gpu: { requestAdapter: async () => { throw new Error('x'); } } })).ok, false);
  assert.deepEqual(await checkSupport({ gpu: { requestAdapter: async () => ({ features: new Set(['shader-f16']) }) } }), { ok: true, f16: true, reason: '' });
  assert.equal((await checkSupport({ gpu: { requestAdapter: async () => ({ features: new Set() }) } })).f16, false);
});

test('enrich prompt includes the notes and what is already there', () => {
  const p = bio();
  const t = p.topics.find((x) => x.terms.length) || p.topics[0];
  const msgs = enrichPrompt(t, p);
  assert.equal(msgs.length, 2);
  assert.ok(msgs[1].content.includes(t.title));
  if (t.terms[0]) assert.ok(msgs[1].content.includes(t.terms[0].term));
  if (t.traps[0]) assert.ok(msgs[1].content.includes('do not repeat'));
  assert.ok(msgs[1].content.length < 9000, 'fits a 4k-token context');
});

test('parseEnrichReply cleans model output and rejects junk', () => {
  assert.equal(parseEnrichReply('no json here'), null);
  const r = parseEnrichReply('Sure! ```json\n{"tldr":"  Plants  make food. ","edgeCases":["No light means no light reactions.", 5, "x"],"traps":[{"statement":"Oxygen comes from CO2.","answer":"false","why":"From water."},{"statement":"Bad one","answer":"maybe"},{"statement":"a"}]}\n```');
  assert.equal(r.tldr, 'Plants make food.');
  assert.deepEqual(r.edgeCases, ['No light means no light reactions.']);
  assert.deepEqual(r.traps, [{ statement: 'Oxygen comes from CO2.', answer: false, why: 'From water.' }]);
  const many = parseEnrichReply(JSON.stringify({ edgeCases: Array.from({ length: 9 }, (_, i) => 'Edge case number ' + i) }));
  assert.equal(many.edgeCases.length, 3);
  assert.equal(many.tldr, '');
});

test('mergeTopic adds without overwriting the notes', () => {
  const t = { id: 'a', title: 'A', tldr: 'Mine.', tldrAuto: false, body: '', terms: [], facts: [], steps: [], edgeCases: ['Old edge.'], remember: [], traps: [{ statement: 'Old trap.', answer: false, why: '' }] };
  const r = mergeTopic(t, { tldr: 'AI tldr.', edgeCases: ['old edge', 'New edge case.'], traps: [{ statement: 'OLD TRAP', answer: true, why: '' }, { statement: 'New trap here.', answer: false, why: 'w' }] });
  assert.equal(r.topic.tldr, 'Mine.', 'a written TL;DR stays');
  assert.deepEqual(r.topic.edgeCases, ['Old edge.', 'New edge case.']);
  assert.equal(r.topic.traps.length, 2);
  assert.deepEqual(r.counts, { tldr: 0, edgeCases: 1, traps: 1 });
  assert.deepEqual(t.edgeCases, ['Old edge.'], 'input not mutated');
  const auto = mergeTopic({ ...t, tldr: 'First sentence.', tldrAuto: true }, { tldr: 'Better.', edgeCases: [], traps: [] });
  assert.equal(auto.topic.tldr, 'Better.');
  assert.equal(auto.topic.tldrAuto, false);
  assert.deepEqual(mergeTopic(t, null).counts, { tldr: 0, edgeCases: 0, traps: 0 });
});

test('enrichPack runs each visible topic, keeps id, settings and questions, survives bad replies', async () => {
  for (const p of packs()) {
    const hiddenId = p.topics.length > 1 ? p.topics[1].id : null;
    const pack = { ...p, settings: { ...p.settings, hidden: hiddenId ? [hiddenId] : [] } };
    let n = 0;
    const engine = fakeEngine(async () => (++n === 1 ? 'garbage' : JSON.stringify({ tldr: 'Simple tldr ' + n + '.', edgeCases: ['Edge case ' + n + ' from notes.'], traps: [{ statement: 'Trap statement ' + n + '.', answer: false, why: 'Because.' }] })));
    const steps = [];
    const r = await enrichPack(pack, engine, { onStep: (s) => steps.push(s) });
    const visible = pack.topics.length - (hiddenId ? 1 : 0);
    assert.equal(engine.calls.length, visible);
    assert.equal(r.failed, 1);
    assert.equal(r.pack.id, pack.id);
    assert.equal(r.pack.created, pack.created);
    assert.deepEqual(r.pack.settings, pack.settings);
    assert.equal(r.pack.questions.length, pack.questions.length);
    assert.equal(r.counts.edgeCases, visible - 1);
    assert.equal(r.counts.traps, visible - 1);
    if (hiddenId) assert.deepEqual(r.pack.topics[1], pack.topics[1], 'skipped topics untouched');
    assert.equal(steps.at(-1).done, visible);
    assert.ok(engine.calls.every((c) => c.response_format?.type === 'json_object'));
  }
});

test('ask retries without response_format when the model rejects it', async () => {
  const engine = fakeEngine(async (m, req) => { if (req.response_format) throw new Error('unsupported'); return ' {"a":1} '; });
  assert.equal(await ask(engine, [], { json: true }), '{"a":1}');
  assert.equal(engine.calls.length, 2);
});

test('describeCounts', () => {
  assert.equal(describeCounts({ tldr: 1, edgeCases: 2, traps: 0 }), '1 TL;DR, 2 edge cases');
  assert.equal(describeCounts({ tldr: 0, edgeCases: 0, traps: 0 }), '');
});

test('tweak prompt lists topics; reply cleaning', () => {
  const p = bio();
  const m = tweakPrompt('make it chill', p);
  for (const t of p.topics) assert.ok(m[1].content.includes(t.title));
  assert.equal(cleanTweakReply('NONE'), '');
  assert.equal(cleanTweakReply(''), '');
  assert.equal(cleanTweakReply('Commands: easier, 15 questions.\nextra line'), 'easier, 15 questions');
  assert.equal(cleanTweakReply('"only multiple choice"'), 'only multiple choice');
});

test('aiTweak goes through the rule parser, so bad replies change nothing', async () => {
  const p = bio();
  const ok = await aiTweak(fakeEngine(async () => 'easier, 15 questions'), 'i keep failing make it chill and like 15', p);
  assert.equal(ok.ok, true);
  assert.equal(ok.settings.difficulty, 'easy');
  assert.equal(ok.settings.count, 15);
  assert.match(ok.summary, /on-device AI read it as "easier, 15 questions"/);
  assert.equal(await aiTweak(fakeEngine(async () => 'NONE'), 'blah', p), null);
  assert.equal(await aiTweak(fakeEngine(async () => 'delete everything lol'), 'blah', p), null);
});

test('loadEngine is lazy, reuses one engine per model and swaps on change', async () => {
  const made = [];
  setEngineFactory(async (id, onProgress) => { onProgress && onProgress({ progress: 1, text: 'done' }); const e = { id, unloaded: false, unload() { this.unloaded = true; } }; made.push(e); return e; });
  assert.equal(made.length, 0, 'nothing loads until asked');
  const a = await loadEngine('m1');
  assert.equal(await loadEngine('m1'), a);
  const b = await loadEngine('m2');
  assert.notEqual(a, b);
  await new Promise((r) => setTimeout(r));
  assert.equal(a.unloaded, true, 'old model freed');
  await unloadEngine();
  assert.equal(b.unloaded, true);
  setEngineFactory(async () => { throw new Error('boom'); });
  await assert.rejects(loadEngine('m3'), /boom/);
  setEngineFactory(null);
});

test('the app never imports WebLLM on page load', () => {
  for (const f of ['index.html', 'js/app.js', 'js/ui/ai-settings.js', 'js/ui/reviewer.js', 'js/ui/library.js']) {
    const src = readFileSync(join(ROOT, f), 'utf8');
    assert.ok(!/web-llm|esm\.run|jsdelivr/.test(src), f + ' must not reference WebLLM directly');
  }
  const ai = readFileSync(join(ROOT, 'js/ai.js'), 'utf8');
  assert.ok(!/^import .*web-llm/m.test(ai), 'only dynamic import()');
});
