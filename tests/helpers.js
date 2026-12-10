import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SAMPLES_DIR = join(ROOT, 'samples');
export const NOW = '2026-01-01T00:00:00.000Z';

// [{ name, notes, fixturePath }]
export function samples() {
  return readdirSync(SAMPLES_DIR)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => ({ name: f.replace(/\.md$/, ''), notes: readFileSync(join(SAMPLES_DIR, f), 'utf8'), fixturePath: join(SAMPLES_DIR, f.replace(/\.md$/, '.pack.json')) }));
}
