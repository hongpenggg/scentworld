// Validates data/src/** and merges it into the data/*.json files the browser fetches.
//   npm run data                      validate and write
//   npm run data:check                validate and fail if data/*.json is out of date
//   node scripts/build-data.mjs --src <dir> --out <dir>
// The record shapes are in docs/ATLAS_SPEC.md; how to edit them is in docs/DATA.md.
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tzlookup from 'tz-lookup';
import { CATALOG, families, getNoteFamily, noteId } from '../assets/js/library.js';
import { checkCountry, distanceKm, isCountryCode } from './geo.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Places whose zone legitimately differs from the lookup: place id -> reason. */
export const TZ_EXCEPTIONS = {
  'nida-curonian-spit': 'a few hundred metres from the Kaliningrad border; the lookup grid is too coarse',
  'aileu-coffee-hills': 'Timor-Leste keeps Asia/Dili; the lookup grid returns Indonesian Asia/Makassar',
};

/** Real islands missing from the 1:50m map: place id -> reason. Fix the pin instead whenever it is wrong. */
export const COUNTRY_EXCEPTIONS = {
  'banda-neira-spice-port': 'the Banda Islands are too small for the map',
};

const LAYERS = ['nature', 'food', 'ingredients', 'culture', 'urban'];
const BASES = ['documented', 'inferred', 'editorial'];
const FIELD_BASES = ['measured', 'sourced', 'estimate'];
const UNCITED = new Set(['editorial', 'estimate']);
const SOURCE_KINDS = ['official', 'scholarly', 'reference', 'journalism', 'travel', 'trade', 'brand', 'dataset'];
const MATERIALS = ['natural', 'synthetic', 'both', 'accord'];
const IFRA = ['prohibited', 'restricted', 'constituent', 'listed', 'specification', 'none-found', 'not-checked'];
const ROLES = ['grown', 'gathered', 'extracted', 'traded', 'invented', 'made'];
const FIELD_KEYS = ['botanical', 'extraction', 'character', 'volatility', 'molecules', 'origins', 'sustainability'];
const EXPECTED = { origins: 30, postcards: 15, tier1Cities: 40, tier1PerCity: 6, tier2Cities: 100 };
// Words that usually signal a stereotype, or a poverty or hygiene trope. Reword the sentence.
const WORDING = /\b(stench\w*|stink\w*|reek\w*|slums?|exotic\w*|primitive\w*|filth\w*|squalid|squalor|unwashed|third[- ]world|savages?|body odou?r)\b/i;
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const libraryNotes = new Set(Object.values(families).flat());

/** How many catalogue fragrances list each note (once per fragrance). */
export function catalogueCounts() {
  const counts = new Map();
  for (const p of CATALOG) {
    for (const note of new Set([...p.top, ...p.heart, ...p.base])) counts.set(note, (counts.get(note) || 0) + 1);
  }
  return counts;
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim().length > 0;

function makeReport() {
  const errors = [];
  const warnings = [];
  return {
    errors,
    warnings,
    error: (file, id, message) => errors.push(`${file} [${id}]: ${message}`),
    warn: (file, id, message) => warnings.push(`${file} [${id}]: ${message}`),
  };
}

/** Field checkers bound to one record, so every message carries the file and id. */
function checker(report, ctx, file, id) {
  const fail = (message) => report.error(file, id, message);
  const check = {
    fail,
    warn: (message) => report.warn(file, id, message),
    keys(value, required, optional = [], where = 'record') {
      if (!isObject(value)) {
        fail(`${where} must be an object`);
        return false;
      }
      for (const key of required) if (!(key in value)) fail(`${where} is missing "${key}"`);
      for (const key of Object.keys(value)) {
        if (!required.includes(key) && !optional.includes(key)) fail(`${where} has unknown key "${key}"`);
      }
      return true;
    },
    text(value, where, max) {
      if (!isText(value)) fail(`${where} must be non-empty text`);
      else if (max && value.length >= max) fail(`${where} must be under ${max} characters (has ${value.length})`);
    },
    oneOf(value, allowed, where) {
      if (!allowed.includes(value)) fail(`${where} must be one of ${allowed.join(', ')} (got ${JSON.stringify(value)})`);
    },
    note(value, where) {
      if (!libraryNotes.has(value)) fail(`${where}: "${value}" is not a note in assets/js/library.js`);
    },
    coords(lat, lng, where = 'point') {
      const ok = Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180;
      if (!ok) fail(`${where}: lat/lng out of range or not numbers`);
      return ok;
    },
    /** Source ids must exist; `cited` says whether this claim needs one (true), must not have one (false), or may. */
    sources(ids, where, cited) {
      if (!Array.isArray(ids)) return fail(`${where} must be an array of source ids`);
      for (const id of ids) {
        ctx.used.add(id);
        if (!Object.hasOwn(ctx.sources, id)) fail(`${where}: unknown source "${id}"`);
      }
      if (cited === true && !ids.length) fail(`${where}: needs at least one source`);
      if (cited === false && ids.length) fail(`${where}: must be empty for an uncited basis`);
    },
    claim(basis, ids, allowed, where) {
      check.oneOf(basis, allowed, `${where} basis`);
      check.sources(ids, `${where} sources`, allowed.includes(basis) ? !UNCITED.has(basis) : undefined);
    },
  };
  return check;
}

/** Every authored string: placeholder text and suspicious wording. */
function scanText(value, check, where = '') {
  if (typeof value === 'string') {
    if (value.includes('PLACEHOLDER')) check.fail(`${where} contains PLACEHOLDER`);
    const word = value.match(WORDING);
    if (word) check.fail(`${where} uses "${word[0]}", on the wording review list; reword it`);
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) scanText(child, check, where ? `${where}.${key}` : key);
  }
}

async function readJson(file, label, report) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    report.error(label, '-', error.code === 'ENOENT' ? 'file is missing' : `invalid JSON: ${error.message}`);
    return undefined;
  }
}

/** All *.json files of one sub-folder, in name order. */
async function readFolder(src, name, report) {
  const dir = path.join(src, name);
  if (!existsSync(dir)) {
    report.error(name, '-', 'folder is missing');
    return [];
  }
  const files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort();
  if (!files.length) report.error(name, '-', 'folder has no .json files');
  const out = [];
  for (const file of files) {
    const label = `${name}/${file}`;
    const json = await readJson(path.join(dir, file), label, report);
    if (json !== undefined) out.push([label, json]);
  }
  return out;
}

async function readRecords(src, name, report) {
  const records = [];
  for (const [file, json] of await readFolder(src, name, report)) {
    if (!Array.isArray(json)) report.error(file, '-', 'must be a JSON array');
    else json.forEach((record, i) => records.push({ file, record, id: record?.id ?? `#${i}` }));
  }
  return records;
}

async function readArray(src, name, report) {
  const json = await readJson(path.join(src, name), name, report);
  if (json === undefined) return [];
  if (!Array.isArray(json)) {
    report.error(name, '-', 'must be a JSON array');
    return [];
  }
  return json.map((record, i) => ({ file: name, record, id: record?.id ?? record?.note ?? `#${i}` }));
}

function uniqueIds(records, report) {
  const seen = new Map();
  for (const { file, record, id } of records) {
    if (!isObject(record)) continue;
    if (!KEBAB.test(record.id ?? '')) report.error(file, id, 'id must be lowercase kebab-case');
    if (seen.has(record.id)) report.error(file, id, `duplicate id, also in ${seen.get(record.id)}`);
    else seen.set(record.id, file);
  }
}

async function readSources(src, report) {
  const sources = {};
  const origin = {};
  for (const [file, json] of await readFolder(src, 'sources', report)) {
    if (!isObject(json)) {
      report.error(file, '-', 'must be an object keyed by source id');
      continue;
    }
    for (const [id, source] of Object.entries(json)) {
      if (Object.hasOwn(sources, id)) report.error(file, id, `duplicate source id, also in ${origin[id]}`);
      sources[id] = source;
      origin[id] = file;
    }
  }
  return { sources, origin };
}

function validateSources(sources, origin, report) {
  for (const [id, source] of Object.entries(sources)) {
    const check = checker(report, { sources, used: new Set() }, origin[id], id);
    if (!KEBAB.test(id)) check.fail('source id must be lowercase kebab-case');
    if (!check.keys(source, ['title', 'publisher', 'url', 'kind', 'verified'], ['year'])) continue;
    check.text(source.title, 'title');
    check.text(source.publisher, 'publisher');
    let url;
    try {
      url = new URL(source.url);
    } catch { /* reported below */ }
    if (url?.protocol !== 'https:') check.fail('url must be a valid https URL');
    check.oneOf(source.kind, SOURCE_KINDS, 'kind');
    check.oneOf(source.verified, ['page', 'search'], 'verified');
    if ('year' in source && !(Number.isInteger(source.year) && source.year > 1000 && source.year < 2100)) {
      check.fail('year must be a four digit number');
    }
    if (String(source.title).includes('PLACEHOLDER')) check.fail('title contains PLACEHOLDER');
  }
}

/** January and July offsets, so the result does not depend on the day the check runs. */
function offsets(tz) {
  const format = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' });
  const year = new Date().getUTCFullYear();
  return [0, 6].map((month) => format.formatToParts(Date.UTC(year, month, 15))
    .find((p) => p.type === 'timeZoneName').value).join(' ');
}

function checkZone(place, check) {
  let own;
  try {
    own = offsets(place.tz);
  } catch {
    return check.fail(`tz "${place.tz}" is not a known time zone`);
  }
  const expected = tzlookup(place.lat, place.lng);
  if (place.tz === expected || Object.hasOwn(TZ_EXCEPTIONS, place.id)) return;
  let other;
  try {
    other = offsets(expected);
  } catch {
    return check.warn(`tz not verified: lookup gave unknown zone "${expected}"`);
  }
  if (own !== other) check.fail(`tz "${place.tz}" does not match the coordinates (lookup: "${expected}")`);
}

const normal = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function similarity(a, b) {
  let both = 0;
  for (const word of a) if (b.has(word)) both++;
  return both / (a.size + b.size - both);
}

function validatePlaces(records, ctx, report) {
  uniqueIds(records, report);
  const good = [];
  for (const { file, record: place, id } of records) {
    const check = checker(report, ctx, file, id);
    const ok = check.keys(place, ['id', 'name', 'city', 'country', 'iso2', 'lat', 'lng', 'tz', 'tier', 'layers', 'smells', 'story', 'storyBasis', 'sources'], ['region', 'season']);
    if (!ok) continue;
    good.push({ file, place, id });
    scanText(place, check);
    for (const key of ['name', 'city', 'country']) check.text(place[key], key);
    for (const key of ['region', 'season']) if (key in place) check.text(place[key], key);
    check.text(place.story, 'story', 320);
    check.claim(place.storyBasis, place.sources, BASES, 'story');
    check.oneOf(place.tier, [1, 2, 3], 'tier');
    if (!Array.isArray(place.layers) || place.layers.length < 1 || place.layers.length > 3 || new Set(place.layers).size !== place.layers.length) {
      check.fail('layers must be 1 to 3 different layers');
    } else place.layers.forEach((layer) => check.oneOf(layer, LAYERS, 'layer'));

    if (!Array.isArray(place.smells) || place.smells.length < 3 || place.smells.length > 6) check.fail('needs 3 to 6 smells');
    for (const [i, smell] of (Array.isArray(place.smells) ? place.smells : []).entries()) {
      const where = `smells[${i}]`;
      if (!check.keys(smell, ['label', 'note', 'basis', 'sources', 'day'], [], where)) continue;
      check.text(smell.label, `${where}.label`);
      if (smell.note !== null) check.note(smell.note, `${where}.note`);
      check.claim(smell.basis, smell.sources, BASES, where);
      if (!Array.isArray(smell.day) || smell.day.length !== 4 || !smell.day.every((n) => Number.isFinite(n) && n >= 0 && n <= 3)) {
        check.fail(`${where}.day must be four strengths from 0 to 3`);
      }
    }

    const point = check.coords(place.lat, place.lng);
    if (!isCountryCode(place.iso2)) check.fail(`iso2 "${place.iso2}" is not an ISO 3166-1 code`);
    else if (point) {
      const result = checkCountry(place.iso2, place.lat, place.lng);
      if (!result.ok && !Object.hasOwn(COUNTRY_EXCEPTIONS, place.id)) check.fail(result.message);
      else if (result.unverified) check.warn(result.message);
    }
    if (point) checkZone(place, check);
  }

  // Near-duplicates. Sorted by latitude so only close neighbours are compared.
  const byLat = good.filter((g) => Number.isFinite(g.place.lat)).sort((a, b) => a.place.lat - b.place.lat);
  for (let i = 0; i < byLat.length; i++) {
    for (let j = i + 1; j < byLat.length && byLat[j].place.lat - byLat[i].place.lat < 0.002; j++) {
      const a = byLat[i];
      const b = byLat[j];
      const metres = distanceKm(a.place.lat, a.place.lng, b.place.lat, b.place.lng) * 1000;
      if (metres < 15) report.error(b.file, b.id, `same coordinates as ${a.id}`);
      else if (metres < 100) report.warn(b.file, b.id, `only ${Math.round(metres)} m from ${a.id}`);
    }
  }
  const stories = good.filter((g) => isText(g.place.story))
    .map((g) => ({ ...g, key: normal(g.place.story), words: new Set(normal(g.place.story).split(' ')) }));
  for (let i = 0; i < stories.length; i++) {
    for (let j = i + 1; j < stories.length; j++) {
      const a = stories[i];
      const b = stories[j];
      if (a.key === b.key) report.error(b.file, b.id, `same story as ${a.id}`);
      else if (a.words.size > 6 && similarity(a.words, b.words) > 0.85) report.warn(b.file, b.id, `story is nearly the same as ${a.id}`);
    }
  }
  countPlaces(good, report);
}

function countPlaces(good, report) {
  const cities = new Map();
  for (const { place } of good) {
    const key = `${place.city}, ${place.iso2}`;
    const city = cities.get(key) || { key, tiers: new Set(), count: 0 };
    city.tiers.add(place.tier);
    city.count++;
    cities.set(key, city);
  }
  const all = [...cities.values()];
  const listed = (list) => `${list.length} (${list.slice(0, 8).map((c) => `${c.key}: ${c.count}`).join('; ')}${list.length > 8 ? '; ...' : ''})`;
  const warn = (message) => report.warn('places', 'counts', message);
  for (const c of all.filter((x) => x.tiers.size > 1)) warn(`${c.key} mixes tiers ${[...c.tiers].join(' and ')}`);
  const tier = (n) => all.filter((c) => c.tiers.has(n));
  for (const n of [1, 2, 3]) warn(`tier ${n}: ${good.filter((g) => g.place.tier === n).length} places in ${tier(n).length} cities`);
  if (tier(1).length !== EXPECTED.tier1Cities) warn(`expected ${EXPECTED.tier1Cities} tier 1 cities, found ${tier(1).length}`);
  const short = tier(1).filter((c) => c.count < EXPECTED.tier1PerCity);
  if (short.length) warn(`tier 1 cities with fewer than ${EXPECTED.tier1PerCity} places: ${listed(short)}`);
  if (tier(2).length !== EXPECTED.tier2Cities) warn(`expected ${EXPECTED.tier2Cities} tier 2 cities, found ${tier(2).length}`);
  const off2 = tier(2).filter((c) => c.count < 2 || c.count > 3);
  if (off2.length) warn(`tier 2 cities without 2 or 3 places: ${listed(off2)}`);
  const off3 = tier(3).filter((c) => c.count !== 1);
  if (off3.length) warn(`tier 3 cities without exactly 1 place: ${listed(off3)}`);
}

function validateNotes(records, ctx, report) {
  uniqueIds(records, report);
  const seen = new Map();
  for (const { file, record: note, id } of records) {
    const check = checker(report, ctx, file, id);
    if (!check.keys(note, ['id', 'name', 'family', 'material', 'summary', 'fields', 'safety'], ['aliases'])) continue;
    scanText(note, check);
    check.note(note.name, 'name');
    if (seen.has(note.name)) check.fail(`second profile for "${note.name}", also in ${seen.get(note.name)}`);
    seen.set(note.name, file);
    if (note.id !== noteId(note.name)) check.fail(`id must be "${noteId(note.name)}"`);
    if (libraryNotes.has(note.name) && note.family !== getNoteFamily(note.name)) {
      check.fail(`family must be "${getNoteFamily(note.name)}" as in the library`);
    }
    if ('aliases' in note && !(Array.isArray(note.aliases) && note.aliases.every(isText))) check.fail('aliases must be a list of names');
    check.oneOf(note.material, MATERIALS, 'material');
    check.text(note.summary, 'summary', 200);

    if (check.keys(note.fields, ['character', 'volatility'], FIELD_KEYS, 'fields')) {
      for (const [key, field] of Object.entries(note.fields)) {
        const where = `fields.${key}`;
        const required = key === 'volatility' ? ['value', 'basis', 'src', 'layer'] : ['value', 'basis', 'src'];
        if (!check.keys(field, required, [], where)) continue;
        const values = Array.isArray(field.value) ? field.value : [field.value];
        if (!values.length || !values.every(isText)) check.fail(`${where}.value must be text or a list of texts`);
        check.claim(field.basis, field.src, FIELD_BASES, where);
        if (key === 'volatility') check.oneOf(field.layer, ['top', 'heart', 'base'], `${where}.layer`);
      }
    }

    if (!check.keys(note.safety, ['ifra', 'allergens'], [], 'safety')) continue;
    const { ifra, allergens } = note.safety;
    if (check.keys(ifra, ['status', 'detail', 'src'], [], 'safety.ifra')) {
      check.oneOf(ifra.status, IFRA, 'safety.ifra.status');
      if (typeof ifra.detail !== 'string') check.fail('safety.ifra.detail must be text');
      check.sources(ifra.src, 'safety.ifra.src', ifra.status === 'not-checked' ? undefined : true);
    }
    if (check.keys(allergens, ['status', 'names', 'src'], [], 'safety.allergens')) {
      check.oneOf(allergens.status, ['checked', 'not-checked'], 'safety.allergens.status');
      if (!Array.isArray(allergens.names) || !allergens.names.every(isText)) check.fail('safety.allergens.names must be a list of names');
      else if (allergens.status === 'not-checked' && allergens.names.length) check.fail('safety.allergens lists names but says not-checked');
      check.sources(allergens.src, 'safety.allergens.src', allergens.status === 'checked' ? true : undefined);
    }
  }
  const missing = [...libraryNotes].filter((name) => !seen.has(name));
  if (missing.length) {
    report.error('notes', '-', `${missing.length} library notes have no profile: ${missing.slice(0, 15).join(', ')}${missing.length > 15 ? ', ...' : ''}`);
  }
}

function validateOrigins(records, ctx, report) {
  const counts = catalogueCounts();
  const notes = new Set();
  const ranks = new Set();
  for (const { file, record: origin, id } of records) {
    const check = checker(report, ctx, file, id);
    if (!check.keys(origin, ['note', 'rank', 'catalogueCount', 'intro', 'stops'])) continue;
    scanText(origin, check);
    check.note(origin.note, 'note');
    if (notes.has(origin.note)) check.fail('second entry for this note');
    notes.add(origin.note);
    check.text(origin.intro, 'intro');
    const actual = counts.get(origin.note) || 0;
    if (origin.catalogueCount !== actual) check.fail(`catalogueCount is ${origin.catalogueCount}; the catalogue lists it ${actual} times`);
    if (!Number.isInteger(origin.rank) || origin.rank < 1 || origin.rank > records.length) check.fail(`rank must be 1 to ${records.length}`);
    else if (ranks.has(origin.rank)) check.fail(`rank ${origin.rank} is used twice`);
    ranks.add(origin.rank);
    if (!Array.isArray(origin.stops) || origin.stops.length < 2 || origin.stops.length > 5) {
      check.fail('needs 2 to 5 stops');
      continue;
    }
    for (const [i, stop] of origin.stops.entries()) {
      const where = `stops[${i}]`;
      if (!check.keys(stop, ['place', 'country', 'lat', 'lng', 'role', 'text', 'basis', 'src'], [], where)) continue;
      check.text(stop.place, `${where}.place`);
      check.text(stop.country, `${where}.country`);
      check.text(stop.text, `${where}.text`);
      check.coords(stop.lat, stop.lng, where);
      check.oneOf(stop.role, ROLES, `${where}.role`);
      check.claim(stop.basis, stop.src, BASES, where);
    }
  }
  // Ranks follow frequency, and nothing left out is more frequent than something kept.
  const ranked = records.map((r) => r.record).filter((o) => isObject(o) && counts.has(o.note)).sort((a, b) => a.rank - b.rank);
  for (let i = 1; i < ranked.length; i++) {
    if (counts.get(ranked[i].note) > counts.get(ranked[i - 1].note)) {
      report.error('origins.json', ranked[i].note, `ranked below ${ranked[i - 1].note} but listed more often in the catalogue`);
    }
  }
  if (ranked.length) {
    const lowest = Math.min(...ranked.map((o) => counts.get(o.note)));
    const skipped = [...counts].filter(([note, n]) => n > lowest && !notes.has(note) && libraryNotes.has(note));
    if (skipped.length) {
      report.error('origins.json', '-', `more frequent than a listed note but missing: ${skipped.map(([n, c]) => `${n} (${c})`).join(', ')}`);
    }
  }
  if (records.length !== EXPECTED.origins) report.warn('origins.json', '-', `expected ${EXPECTED.origins} notes, found ${records.length}`);
}

function validatePostcards(records, placeIds, ctx, report) {
  uniqueIds(records, report);
  for (const { file, record: card, id } of records) {
    const check = checker(report, ctx, file, id);
    if (!check.keys(card, ['id', 'city', 'country', 'placeId', 'title', 'text', 'notes', 'basis', 'src'])) continue;
    scanText(card, check);
    for (const key of ['city', 'country', 'title', 'text']) check.text(card[key], key);
    if (!placeIds.has(card.placeId)) check.fail(`placeId "${card.placeId}" is not a place`);
    if (!Array.isArray(card.notes) || !card.notes.length) check.fail('notes must list at least one note');
    else card.notes.forEach((note) => check.note(note, 'notes'));
    check.claim(card.basis, card.src, BASES, 'postcard');
  }
  if (records.length !== EXPECTED.postcards) report.warn('postcards.json', '-', `expected ${EXPECTED.postcards} postcards, found ${records.length}`);
}

function tally(list, key) {
  const out = {};
  for (const item of list) {
    const k = key(item);
    out[k] = (out[k] || 0) + 1;
  }
  return out;
}

function coverage({ sources, places, notes, origins, postcards }) {
  const smells = places.flatMap((p) => p.smells);
  const fields = notes.flatMap((n) => Object.values(n.fields));
  const list = Object.values(sources);
  return {
    places: { total: places.length, byTier: tally(places, (p) => p.tier), storyBasis: tally(places, (p) => p.storyBasis) },
    smells: { total: smells.length, basis: tally(smells, (s) => s.basis), withNote: smells.filter((s) => s.note !== null).length },
    notes: {
      total: notes.length,
      fieldBasis: tally(fields, (f) => f.basis),
      ifra: tally(notes, (n) => n.safety.ifra.status),
      allergens: tally(notes, (n) => n.safety.allergens.status),
    },
    origins: { total: origins.length, stops: origins.reduce((sum, o) => sum + o.stops.length, 0) },
    postcards: { total: postcards.length },
    sources: { total: list.length, kind: tally(list, (s) => s.kind), verified: tally(list, (s) => s.verified) },
  };
}

/** Object keys in a fixed order, so the same records always give the same bytes. Arrays keep their order. */
function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (!isObject(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortKeys(value[key])]));
}
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const serialise = (value) => `${JSON.stringify(sortKeys(value))}\n`;

/** Reads and validates a source folder. `files` (name -> contents) is only present when there are no errors. */
export async function build(src) {
  const report = makeReport();
  const { sources, origin } = await readSources(src, report);
  const places = await readRecords(src, 'places', report);
  const notes = await readRecords(src, 'notes', report);
  const origins = await readArray(src, 'origins.json', report);
  const postcards = await readArray(src, 'postcards.json', report);

  const ctx = { sources, used: new Set() };
  validateSources(sources, origin, report);
  validatePlaces(places, ctx, report);
  validateNotes(notes, ctx, report);
  validateOrigins(origins, ctx, report);
  validatePostcards(postcards, new Set(places.map((p) => p.record?.id)), ctx, report);
  for (const id of Object.keys(sources)) {
    if (!ctx.used.has(id)) report.warn(origin[id], id, 'source is not cited anywhere');
  }

  const result = { errors: report.errors, warnings: report.warnings };
  if (report.errors.length) return result;
  const data = {
    sources,
    places: places.map((r) => r.record).sort((a, b) => byText(a.id, b.id)),
    notes: notes.map((r) => r.record).sort((a, b) => byText(a.id, b.id)),
    origins: origins.map((r) => r.record).sort((a, b) => a.rank - b.rank),
    postcards: postcards.map((r) => r.record).sort((a, b) => byText(a.id, b.id)),
  };
  result.files = Object.fromEntries(Object.entries({ ...data, coverage: coverage(data) })
    .map(([name, value]) => [`${name}.json`, serialise(value)]));
  return result;
}

function option(args, name, fallback) {
  const i = args.indexOf(name);
  return i === -1 || !args[i + 1] ? fallback : path.resolve(args[i + 1]);
}

async function main(args) {
  const src = option(args, '--src', path.join(root, 'data/src'));
  const out = option(args, '--out', path.join(root, 'data'));
  const { errors, warnings, files } = await build(src);
  for (const line of warnings) console.warn(`warning  ${line}`);
  for (const line of errors) console.error(`error    ${line}`);
  if (errors.length) {
    console.error(`\n${errors.length} errors, ${warnings.length} warnings. Nothing written.`);
    return 1;
  }
  if (args.includes('--check')) {
    const stale = [];
    for (const [name, contents] of Object.entries(files)) {
      const current = await readFile(path.join(out, name), 'utf8').catch(() => null);
      if (current !== contents) stale.push(name);
    }
    if (stale.length) {
      console.error(`Out of date: ${stale.join(', ')}. Run "npm run data" and commit the result.`);
      return 1;
    }
    console.log(`Data is up to date (${warnings.length} warnings).`);
    return 0;
  }
  await mkdir(out, { recursive: true });
  for (const [name, contents] of Object.entries(files)) await writeFile(path.join(out, name), contents);
  console.log(`Wrote ${Object.keys(files).length} files to ${out} (${warnings.length} warnings).`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
