import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { build } from '../../scripts/build-data.mjs';
import { edit, makeSource } from './fixtures.js';

const run = promisify(execFile);
const script = fileURLToPath(new URL('../../scripts/build-data.mjs', import.meta.url));
const PLACES = 'places/test.json';
const NOTES = 'notes/all.json';
const SOURCES = 'sources/test.json';

const has = (list, pattern) => assert.ok(list.some((line) => pattern.test(line)), `no line matches ${pattern}:\n${list.join('\n')}`);

test('the fixture tree is valid and merges deterministically', async (t) => {
  const dir = await makeSource(t);
  const first = await build(dir);
  assert.deepEqual(first.errors, []);
  const places = JSON.parse(first.files['places.json']);
  assert.deepEqual(places.map((p) => p.id), ['istanbul-galata-bridge', 'istanbul-spice-bazaar']);
  assert.equal(first.files['places.json'].trimEnd().includes('\n'), false, 'minified');

  // Reversing the authored order and the key order gives the same bytes.
  await edit(dir, PLACES, (list) => {
    list.reverse();
    list.forEach((p, i) => { list[i] = Object.fromEntries(Object.entries(p).reverse()); });
  });
  assert.deepEqual((await build(dir)).files, first.files);
  const coverage = JSON.parse(first.files['coverage.json']);
  assert.equal(coverage.places.total, 2);
  assert.equal(coverage.smells.total, 6);
});

// [what, file, change, expected message]
const BAD = [
  ['unknown key', PLACES, (j) => { j[0].mood = 'calm'; }, /unknown key "mood"/],
  ['missing key', PLACES, (j) => { delete j[0].story; }, /istanbul-spice-bazaar\]: record is missing "story"/],
  ['bad enum', PLACES, (j) => { j[0].layers = ['smoke']; }, /layer must be one of/],
  ['duplicate id', PLACES, (j) => { j[1].id = j[0].id; }, /duplicate id/],
  ['non-kebab id', PLACES, (j) => { j[0].id = 'Spice Bazaar'; }, /kebab-case/],
  ['unknown source', PLACES, (j) => { j[0].sources = ['nope-source']; }, /unknown source "nope-source"/],
  ['documented without a source', PLACES, (j) => { j[0].sources = []; }, /story sources: needs at least one source/],
  ['inferred smell without a source', PLACES, (j) => { j[0].smells[0].sources = []; }, /smells\[0\]: needs at least one source|smells\[0\] sources: needs/],
  ['editorial with a source', PLACES, (j) => { j[0].smells[1].sources = ['example-market']; }, /must be empty/],
  ['http URL', SOURCES, (j) => { j['example-market'].url = 'http://example.com'; }, /example-market\]: url must be a valid https URL/],
  ['unknown note on a smell', PLACES, (j) => { j[0].smells[0].note = 'Petrol'; }, /"Petrol" is not a note/],
  ['library note without a profile', NOTES, (j) => { j.shift(); }, /1 library notes have no profile: Rose/],
  ['second profile', NOTES, (j) => { j.push({ ...j[0], id: 'rose-two' }); }, /second profile for "Rose"/],
  ['wrong family', NOTES, (j) => { j[0].family = 'Woody'; }, /family must be "Floral"/],
  ['two smells only', PLACES, (j) => { j[0].smells.pop(); }, /3 to 6 smells/],
  ['strength out of range', PLACES, (j) => { j[0].smells[0].day = [0, 4, 0, 0]; }, /four strengths from 0 to 3/],
  ['long story', PLACES, (j) => { j[0].story = 'a'.repeat(320); }, /story must be under 320/],
  ['long summary', NOTES, (j) => { j[0].summary = 'a'.repeat(200); }, /summary must be under 200/],
  ['wrong time zone', PLACES, (j) => { j[0].tz = 'Europe/London'; }, /does not match the coordinates/],
  ['unknown time zone', PLACES, (j) => { j[0].tz = 'Mars/Olympus'; }, /not a known time zone/],
  ['wrong country', PLACES, (j) => { j[0].iso2 = 'FR'; }, /iso2 "FR" but the point is (in Turkey|at sea), \d+ km from FR/],
  ['not a country code', PLACES, (j) => { j[0].iso2 = 'ZZ'; }, /not an ISO 3166-1 code/],
  ['same coordinates', PLACES, (j) => { j[1].lat = j[0].lat; j[1].lng = j[0].lng; }, /same coordinates as/],
  ['same story', PLACES, (j) => { j[1].story = j[0].story; }, /same story as/],
  ['none-found without a source', NOTES, (j) => { j[0].safety.ifra.status = 'none-found'; }, /safety\.ifra\.src: needs at least one source/],
  ['checked allergens without a source', NOTES, (j) => { j[0].safety.allergens.status = 'checked'; }, /safety\.allergens\.src: needs/],
  ['sourced field without a source', NOTES, (j) => { j[0].fields.character.basis = 'sourced'; }, /fields\.character sources: needs/],
  ['estimate with a source', NOTES, (j) => { j[0].fields.character.src = ['example-material']; }, /fields\.character sources: must be empty/],
  ['wrong catalogue count', 'origins.json', (j) => { j[0].catalogueCount = 3; }, /catalogueCount is 3; the catalogue lists it 17 times/],
  ['ranks out of order', 'origins.json', (j) => { j[0].rank = 2; j[1].rank = 1; }, /listed more often in the catalogue/],
  ['frequent note skipped', 'origins.json', (j) => { j.shift(); j[0].rank = 1; }, /missing: Jasmine \(17\)/],
  ['one stop only', 'origins.json', (j) => { j[0].stops.pop(); }, /2 to 5 stops/],
  ['postcard for no place', 'postcards.json', (j) => { j[0].placeId = 'atlantis'; }, /placeId "atlantis" is not a place/],
  ['wording to review', PLACES, (j) => { j[0].story = 'An exotic market by the water.'; }, /uses "exotic"/],
  ['placeholder text', 'postcards.json', (j) => { j[0].text = 'PLACEHOLDER text'; }, /contains PLACEHOLDER/],
];

for (const [what, file, change, expected] of BAD) {
  test(`rejects ${what}`, async (t) => {
    const dir = await makeSource(t);
    await edit(dir, file, change);
    const { errors, files } = await build(dir);
    has(errors, expected);
    assert.equal(files, undefined);
  });
}

test('lists every problem, not just the first', async (t) => {
  const dir = await makeSource(t);
  await edit(dir, PLACES, (j) => { j[0].tier = 9; j[1].tz = 'Europe/London'; });
  const { errors } = await build(dir);
  has(errors, /spice-bazaar\]: tier/);
  has(errors, /galata-bridge\]: tz/);
});

test('warns about unused sources and short place counts', async (t) => {
  const dir = await makeSource(t);
  await edit(dir, SOURCES, (j) => { j['example-unused'] = { ...j['example-market'] }; });
  const { errors, warnings } = await build(dir);
  assert.deepEqual(errors, []);
  has(warnings, /example-unused\]: source is not cited/);
  has(warnings, /tier 1 cities with fewer than 6 places: 1 \(Istanbul, TR: 2\)/);
});

test('command line: writes, then --check passes until the output is stale', async (t) => {
  const dir = await makeSource(t);
  const out = path.join(dir, 'merged');
  const args = [script, '--src', dir, '--out', out];
  await run(process.execPath, args);
  await run(process.execPath, [...args, '--check']);
  await writeFile(path.join(out, 'places.json'), '[]\n');
  await assert.rejects(run(process.execPath, [...args, '--check']), /Out of date: places\.json/);
  assert.equal(await readFile(path.join(out, 'places.json'), 'utf8'), '[]\n', 'check never writes');
});

test('command line: invalid data exits non-zero and writes nothing', async (t) => {
  const dir = await makeSource(t);
  await edit(dir, PLACES, (j) => { j[0].tier = 9; });
  const out = path.join(dir, 'merged');
  await assert.rejects(run(process.execPath, [script, '--src', dir, '--out', out]), /Nothing written/);
  await assert.rejects(readFile(path.join(out, 'places.json')), /ENOENT/);
});
