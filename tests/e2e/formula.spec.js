import { test, expect, place, placeNotes, pyramid, removeButton } from './helpers.js';

const FORMULA = 'Bergamot:30:top,Ylang%20Ylang:40:heart,Sandalwood:30:base';
const query = `?formula=${encodeURIComponent(FORMULA)}`;

async function expectRestored(page) {
  await expect(page.getByRole('heading', { name: 'Compose a memory' })).toBeVisible();
  await expect(removeButton(page, 'Bergamot', 'top')).toBeVisible();
  await expect(removeButton(page, 'Ylang Ylang', 'heart')).toBeVisible();
  await expect(removeButton(page, 'Sandalwood', 'base')).toBeVisible();
}

test('a shared link with no hash opens Compose with the formula', async ({ page }) => {
  await page.goto(`/${query}`);
  await expectRestored(page);
});

for (const old of ['/gemini.html', '/scentworldai/']) {
  test(`${old} redirects into the app and keeps the formula`, async ({ page }) => {
    await page.goto(`${old}${query}`);
    await page.waitForURL(/index\.html\?formula=.*#compose$/);
    await expectRestored(page);
  });
}

test('switching section keeps the formula', async ({ page }) => {
  await page.goto(`/${query}`);
  const nav = page.getByRole('navigation', { name: 'Sections' });
  await nav.getByRole('link', { name: 'Discover' }).click();
  await expect(page.getByRole('heading', { name: 'Notes', exact: true })).toBeVisible();
  await nav.getByRole('link', { name: 'Compose' }).click();
  await expectRestored(page);
  expect(new URL(page.url()).searchParams.get('formula')).toContain('Bergamot');
});

test('a place in the Atlas can be taken into Compose', async ({ page }) => {
  await page.goto(`/#explore/place/${place.id}`);
  await expect(page.getByRole('heading', { name: place.name, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Compose this place' }).click();
  await page.waitForURL(/#compose$/);
  for (const name of placeNotes) await expect(removeButton(page, name)).toBeVisible();
  await expect(pyramid(page).getByRole('button', { name: /^Remove / })).toHaveCount(placeNotes.length);
});
