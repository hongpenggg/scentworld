import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comparePlaces } from '../../assets/js/atlas/compare.js';
import { getNoteFamily } from '../../assets/js/library.js';

const smell = (label, note, day = [1, 1, 1, 1]) => ({ label, note, day });
const a = { smells: [smell('Morning coffee', 'Coffee', [3, 0, 0, 0]), smell('Grilled fish', null), smell('Rose water', 'Rose')] };
const b = { smells: [smell('Espresso', 'Coffee'), smell('grilled fish', null), smell('Cedar logs', 'Cedar')] };

test('shared smells match on the note, or on the label when there is no note', () => {
  const result = comparePlaces(a, b, getNoteFamily);
  assert.deepEqual(result.shared.map((s) => s.note ?? s.label), ['Coffee', 'Grilled fish']);
  assert.deepEqual(result.onlyA.map((s) => s.note), ['Rose']);
  assert.deepEqual(result.onlyB.map((s) => s.note), ['Cedar']);
});

test('family balance counts each side, and weighs by strength when an hour is given', () => {
  const row = (result, family) => result.families.find((f) => f.family === family);
  const counted = comparePlaces(a, b, getNoteFamily);
  assert.deepEqual(row(counted, 'Gourmand'), { family: 'Gourmand', a: 1, b: 1 });
  assert.deepEqual(row(counted, 'Floral'), { family: 'Floral', a: 1, b: 0 });
  assert.deepEqual(row(counted, 'Unclassified'), { family: 'Unclassified', a: 1, b: 1 });
  assert.equal(row(comparePlaces(a, b, getNoteFamily, 6), 'Gourmand').a, 3);
  assert.equal(row(comparePlaces(a, b, getNoteFamily, 12), 'Gourmand').a, 0);
});

test('a place compared with itself shares everything', () => {
  const result = comparePlaces(a, a, getNoteFamily);
  assert.equal(result.shared.length, 3);
  assert.equal(result.onlyA.length + result.onlyB.length, 0);
});
