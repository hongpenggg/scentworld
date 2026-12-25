// Joins the note profiles with the library, so every note has an entry even before it has a profile.
import { families, familyColors, CATALOG, noteId } from '../library.js';

export const LAYERS = ['top', 'heart', 'base'];
export const MATERIALS = { natural: 'Natural', synthetic: 'Synthetic', both: 'Natural and synthetic forms', accord: 'Accord' };

export const FIELDS = [
  ['botanical', 'Botanical origin'],
  ['extraction', 'Extraction'],
  ['character', 'Olfactory character'],
  ['volatility', 'Volatility'],
  ['molecules', 'Key molecules'],
  ['origins', 'Geographical origins'],
  ['sustainability', 'Sustainability']
];
// The seven fields above, plus the IFRA check and the allergen check.
export const COVERAGE_TOTAL = FIELDS.length + 2;

export const familyColor = (family) => familyColors[family] || '#74848F';

/** A claim marked sourced or measured without a source is shown as an estimate. */
export function fieldBasis(field) {
  if (field.basis === 'estimate') return 'estimate';
  return field.src && field.src.length ? field.basis : 'estimate';
}

export const hasValue = (field) =>
  Boolean(field) && (Array.isArray(field.value) ? field.value.length > 0 : String(field.value ?? '').trim() !== '');

export function ifraStatus(profile) {
  const ifra = profile?.safety?.ifra;
  // "none found" is only meaningful when we can say where we looked.
  if (!ifra || ifra.status === 'not-checked' || !ifra.src?.length) return 'not-checked';
  return ifra.status;
}

export function allergenStatus(profile) {
  const a = profile?.safety?.allergens;
  return a && a.status === 'checked' && a.src?.length ? 'checked' : 'not-checked';
}

export function coverage(profile) {
  if (!profile) return 0;
  let n = FIELDS.filter(([key]) => hasValue(profile.fields?.[key]) && fieldBasis(profile.fields[key]) !== 'estimate').length;
  if (ifraStatus(profile) !== 'not-checked') n += 1;
  if (allergenStatus(profile) === 'checked') n += 1;
  return n;
}

export const fold = (s) => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function buildIndex(profiles) {
  const byId = new Map();
  const add = (name, family, profile) => {
    const id = profile?.id || noteId(name);
    if (byId.has(id)) return;
    const layer = profile?.fields?.volatility?.layer;
    byId.set(id, {
      id,
      name,
      family,
      profile: profile || null,
      layer: LAYERS.includes(layer) ? layer : null,
      material: profile?.material || null,
      covered: coverage(profile),
      search: fold([name, ...(profile?.aliases || []), family].join(' ')),
      nameSearch: fold([name, ...(profile?.aliases || [])].join(' '))
    });
  };
  for (const p of profiles) add(p.name, p.family, p);
  for (const [family, names] of Object.entries(families)) for (const name of names) add(name, family, null);
  const list = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  const byName = new Map(list.map((n) => [n.name, n]));
  return { list, byId, byName, familyNames: [...new Set([...Object.keys(families), ...list.map((n) => n.family)])].filter((f) => list.some((n) => n.family === f)) };
}

/** Catalogue fragrances listing this note, with the pyramid levels it appears at. */
export function catalogueUses(name) {
  return CATALOG.map((p) => ({ perfume: p, layers: LAYERS.filter((l) => p[l]?.includes(name)) }))
    .filter((u) => u.layers.length);
}

/** Notes listed in the same catalogue fragrances, most frequent first. */
export function companions(name) {
  const counts = new Map();
  for (const { perfume } of catalogueUses(name)) {
    for (const other of new Set(LAYERS.flatMap((l) => perfume[l] || []))) {
      if (other !== name) counts.set(other, (counts.get(other) || 0) + 1);
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
