// Runs in the 390 px "mobile" project only.
import { test, expect, expectAccessible, expectNoSideScroll, place, removeButton } from './helpers.js';

for (const width of [390, 360]) {
  test(`no sideways scrolling at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const hash of ['#explore', `#explore/place/${place.id}`, '#compose', '#discover', '#discover/learn']) {
      await page.goto(`/${hash}`);
      await page.waitForLoadState('networkidle');
      await expectNoSideScroll(page);
    }
  });
}

test('the note library opens as a drawer and adds a note', async ({ page }) => {
  await page.goto('/#compose');
  await page.getByRole('button', { name: 'Add notes' }).click();
  await page.getByRole('searchbox', { name: 'Search notes' }).fill('Vetiver');
  await page.getByRole('button', { name: 'Vetiver', exact: true }).click();
  await page.getByRole('group', { name: 'Choose a layer' }).getByRole('button', { name: /^Base notes/ }).click();
  await expect(removeButton(page, 'Vetiver', 'base')).toBeVisible();
});

test('a place panel fits the screen and passes the accessibility scan', async ({ page }) => {
  await page.goto(`/#explore/place/${place.id}`);
  await expect(page.getByRole('heading', { name: place.name, exact: true })).toBeVisible();
  await expectAccessible(page);
});
