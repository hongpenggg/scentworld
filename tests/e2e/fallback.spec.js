import { test, expect, expectAccessible, place } from './helpers.js';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(type, ...args) {
      return /webgl/.test(type) ? null : original.call(this, type, ...args);
    };
  });
});

test('without WebGL every place is in a searchable list', async ({ page }) => {
  await page.goto('/#explore');
  await expect(page.getByRole('heading', { name: 'All places' })).toBeVisible();
  await expect(page.getByText('This browser cannot draw the globe')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Filter the list' }).fill(place.name);
  await page.getByRole('link', { name: new RegExp(place.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).first().click();
  await expect(page.getByRole('heading', { name: place.name, exact: true })).toBeVisible();
  await expectAccessible(page);
});
