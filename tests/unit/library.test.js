import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG, families, familyColors, getNoteFamily, noteId } from '../../assets/js/library.js';

const names = [...new Set(Object.values(families).flat())];

test('every family has a hex colour', () => {
  for (const family of Object.keys(families)) assert.match(familyColors[family], /^#[0-9a-f]{6}$/i, family);
});

test('note ids are kebab, unique and accent free', () => {
  const ids = names.map(noteId);
  for (const id of ids) assert.match(id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(noteId('Crème Brûlée'), 'creme-brulee');
  assert.equal(noteId('Musk (animalic)'), 'musk-animalic');
});

test('the first family wins; unknown names are Synthetic', () => {
  assert.equal(getNoteFamily('Neroli'), 'Floral');
  assert.equal(getNoteFamily('Sandalwood'), 'Woody');
  assert.equal(getNoteFamily('Nothing like this'), 'Synthetic');
});

test('the catalogue has unique keys and uses only library notes', () => {
  assert.equal(new Set(CATALOG.map((p) => p.key)).size, CATALOG.length);
  for (const perfume of CATALOG) {
    for (const note of [...perfume.top, ...perfume.heart, ...perfume.base]) {
      assert.ok(names.includes(note), `${perfume.name}: ${note}`);
    }
  }
});
