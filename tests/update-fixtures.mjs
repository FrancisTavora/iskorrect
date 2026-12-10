// Rewrites samples/*.pack.json from samples/*.md. Run after an intended
// change to the generator: node tests/update-fixtures.mjs
import { writeFileSync } from 'node:fs';
import { notesToPack } from '../js/generator.js';
import { samples, NOW } from './helpers.js';

for (const s of samples()) {
  writeFileSync(s.fixturePath, JSON.stringify(notesToPack(s.notes, { now: NOW }), null, 2) + '\n');
  console.log('wrote', s.fixturePath);
}
