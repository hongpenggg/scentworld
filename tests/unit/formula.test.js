import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addNote, decodeFormula, encodeFormula, entries, getMix, setMix, total } from '../../assets/js/composer.js';

test('a formula survives the trip through a share link', () => {
  setMix({ top: ['Bergamot'], heart: ['Rose', 'Crème Brûlée'], base: ['Musk (animalic)', 'Sandalwood'] });
  const before = getMix();
  const text = encodeFormula();
  const decoded = decodeFormula(new URLSearchParams(new URLSearchParams({ formula: text }).toString()).get('formula'));
  assert.deepEqual(decoded.map((d) => [d.name, d.layer]), entries().map((e) => [e.name, e.layer]));
  setMix({});
  setMix(Object.fromEntries(['top', 'heart', 'base'].map((l) => [l, decoded.filter((d) => d.layer === l).map((d) => d.name)])));
  assert.deepEqual(getMix(), before);
});

test('links made before Atlas still decode', () => {
  assert.deepEqual(decodeFormula('Rose:40:heart,Ylang%20Ylang:35:top,Cedar:25:base'), [
    { name: 'Rose', pct: 40, layer: 'heart' },
    { name: 'Ylang Ylang', pct: 35, layer: 'top' },
    { name: 'Cedar', pct: 25, layer: 'base' },
  ]);
});

test('damaged parts are dropped and numbers clamped', () => {
  assert.deepEqual(decodeFormula('%E0%A4%A:1:top,:5:top,Rose:5:attic,Oud:900:base,Iris:nope'), [
    { name: 'Oud', pct: 100, layer: 'base' },
    { name: 'Iris', pct: 0, layer: 'heart' },
  ]);
  assert.deepEqual(decodeFormula(null), []);
});

test('shares add up to 100 and a note is not added twice to a layer', () => {
  setMix({});
  for (const name of ['Rose', 'Iris', 'Violet']) assert.equal(addNote('heart', name), true);
  assert.equal(addNote('heart', 'Rose'), false);
  assert.equal(total(), 100);
});
