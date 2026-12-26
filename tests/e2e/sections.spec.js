import { test, expect, expectAccessible, place, otherPlace, notes } from './helpers.js';

const heading = (page, name) => page.getByRole('heading', { name, exact: true });
const note = notes.find((n) => n.name === 'Sandalwood') || notes[0];
const allergenNote = notes.find((n) => n.safety.allergens.names.length);

const VIEWS = [
  ['Explore', '#explore', 'Explore the scent atlas'],
  ['a place', `#explore/place/${place.id}`, place.name],
  ['a comparison', `#explore/compare/${place.id}/${otherPlace.id}`, 'Compare two places'],
  ['Compose', '#compose', 'Compose a memory'],
  ['Discover', '#discover', 'Notes'],
  ['a note profile', `#discover/note/${note.id}`, note.name],
  ['lessons', '#discover/learn', 'Lessons'],
];

for (const [what, hash, title] of VIEWS) {
  test(`${what} loads cleanly and passes the accessibility scan`, async ({ page }) => {
    await page.goto(`/${hash}`);
    await expect(heading(page, title).first()).toBeAttached();
    await page.waitForLoadState('networkidle');
    await expectAccessible(page);
  });
}

test('opens on Explore with a globe when there is no hash', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('application', { name: /Globe of smells/ })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Explore' })).toHaveAttribute('aria-current', 'page');
});

test('the navigation moves between the three sections', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Sections' });
  await nav.getByRole('link', { name: 'Compose' }).click();
  await expect(heading(page, 'Compose a memory')).toBeVisible();
  await nav.getByRole('link', { name: 'Discover' }).click();
  await expect(heading(page, 'Notes')).toBeVisible();
  await nav.getByRole('link', { name: 'Explore' }).click();
  await expect(page.getByRole('application', { name: /Globe of smells/ })).toBeVisible();
});

test('Compose does not download three.js or the music', async ({ page }) => {
  const urls = [];
  page.on('request', (request) => urls.push(request.url()));
  await page.goto('/#compose');
  await expect(heading(page, 'Compose a memory')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(urls.filter((u) => /three\.bundle|land\.json|\.mp3/.test(u))).toEqual([]);
});

test('a comparison deep link shows both places', async ({ page }) => {
  await page.goto(`/#explore/compare/${place.id}/${otherPlace.id}`);
  await expect(heading(page, 'Compare two places')).toBeVisible();
  await expect(heading(page, 'Shared')).toBeVisible();
  await expect(heading(page, `Only in ${place.name}`)).toBeVisible();
  await expect(heading(page, `Only in ${otherPlace.name}`)).toBeVisible();
});

test('a note profile can add its note to the formula', async ({ page }) => {
  await page.goto(`/#discover/note/${note.id}`);
  await expect(heading(page, note.name)).toBeVisible();
  await expect(heading(page, 'Safety')).toBeVisible();
  await page.getByRole('button', { name: 'Add to formula' }).click();
  await page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Compose' }).click();
  await expect(page.getByRole('button', { name: new RegExp(`^Remove ${note.name} from`) })).toBeVisible();
});

test('safety lists the allergens found and never prints raw objects', async ({ page }) => {
  await page.goto(`/#discover/note/${allergenNote.id}`);
  const safety = page.getByRole('region', { name: 'Safety' });
  await expect(safety.getByRole('listitem').filter({ hasText: allergenNote.safety.allergens.names[0] }).first()).toBeVisible();
  await expect(page.locator('main')).not.toContainText('[object');
});
