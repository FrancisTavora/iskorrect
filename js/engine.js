// One import for the UI: everything the engine offers. Pure logic, no DOM.
// See docs/ENGINE.md for what each function takes and returns.

export { FORMAT, QUESTION_TYPES, ASK_ABOUT, DEFAULT_SETTINGS, normalizePack, normalizeSettings, extractJson, slug, uid } from './schema.js';
export { notesToPack, parseFormat } from './generator.js';
export { questionPool, buildQuestions, checkAnswer, answerText, orderCorrectCount } from './questions.js';
export { buildMock, buildFocusMock, mockFormat, score } from './exam.js';
export { makeRng, shuffle, pick, hashString } from './rng.js';
