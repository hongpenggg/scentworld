// Pure set logic for comparing two places. No DOM, no AI: also imported by the Node unit tests.
import { strengthAt } from './time.js';

const keyOf = (smell) => String(smell.note ?? smell.label).trim().toLowerCase();

/**
 * Smells match on their library note, or on the label when there is no note.
 * Family weights are smell counts, or summed strengths when `hour` is given.
 * @returns {{shared:object[], onlyA:object[], onlyB:object[], families:{family:string,a:number,b:number}[]}}
 */
export function comparePlaces(a, b, getFamily, hour) {
  const index = (place) => {
    const map = new Map();
    for (const smell of place.smells) if (!map.has(keyOf(smell))) map.set(keyOf(smell), smell);
    return map;
  };
  const inA = index(a);
  const inB = index(b);
  const shared = [];
  const onlyA = [];
  const onlyB = [];
  for (const [key, smell] of inA) {
    const entry = { key, note: smell.note ?? null, label: smell.label };
    if (inB.has(key)) shared.push({ ...entry, a: smell, b: inB.get(key) });
    else onlyA.push({ ...entry, a: smell });
  }
  for (const [key, smell] of inB) {
    if (!inA.has(key)) onlyB.push({ key, note: smell.note ?? null, label: smell.label, b: smell });
  }
  const families = new Map();
  const add = (map, side) => {
    for (const smell of map.values()) {
      const family = (smell.note && getFamily(smell.note)) || 'Unclassified';
      const row = families.get(family) || { family, a: 0, b: 0 };
      row[side] += hour === undefined ? 1 : strengthAt(smell.day, hour);
      families.set(family, row);
    }
  };
  add(inA, 'a');
  add(inB, 'b');
  return {
    shared, onlyA, onlyB,
    families: [...families.values()].sort((x, y) => (y.a + y.b) - (x.a + x.b) || x.family.localeCompare(y.family)),
  };
}
