// Builds a throwaway copy of tests/fixtures/src. Note profiles are generated: the validator
// wants one for every library note, which is too much to keep as a fixture file.
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { families, getNoteFamily, noteId } from '../../assets/js/library.js';

const fixtures = fileURLToPath(new URL('../fixtures/src', import.meta.url));

const note = (name) => ({
  id: noteId(name),
  name,
  family: getNoteFamily(name),
  material: 'both',
  summary: 'A test profile.',
  fields: {
    character: { value: ['soft'], basis: 'estimate', src: [] },
    volatility: { value: 'Medium', basis: 'estimate', src: [], layer: 'heart' },
  },
  safety: {
    ifra: { status: 'not-checked', detail: '', src: [] },
    allergens: { status: 'not-checked', names: [], src: [] },
  },
});

export const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));
export const writeJson = (file, value) => writeFile(file, JSON.stringify(value));

export async function makeSource(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'scentworld-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await cp(fixtures, dir, { recursive: true });
  await mkdir(path.join(dir, 'notes'));
  await writeJson(path.join(dir, 'notes/all.json'), [...new Set(Object.values(families).flat())].map(note));
  return dir;
}

/** Change one JSON file of the copy in place. */
export async function edit(dir, file, change) {
  const target = path.join(dir, file);
  const json = await readJson(target);
  change(json);
  await writeJson(target, json);
}
