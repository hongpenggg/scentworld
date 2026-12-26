import { readFileSync } from 'node:fs';
import { test as base, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const data = (name) => JSON.parse(readFileSync(new URL(`../../data/${name}.json`, import.meta.url), 'utf8'));

// Tests pick records from whatever data is committed, so new data does not break them.
export const places = data('places');
export const notes = data('notes');
export const place = places.find((p) => p.smells.filter((s) => s.note).length >= 2);
export const otherPlace = places.find((p) => p.id !== place.id && p.city !== place.city) || places.find((p) => p.id !== place.id);
export const placeNotes = [...new Set(place.smells.map((s) => s.note).filter(Boolean))];

/** Every test fails on a console error, an uncaught exception, or a request that leaves this server. */
export const test = base.extend({
  // Message patterns a test causes on purpose.
  allowedErrors: [[], { option: true }],
  guard: [async ({ page, baseURL, allowedErrors }, use) => {
    const errors = [];
    const external = [];
    const origin = new URL(baseURL).origin;
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(`${message.text()} ${message.location().url || ''}`);
    });
    page.on('pageerror', (error) => errors.push(error.stack || error.message));
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (/^https?:$/.test(url.protocol) && url.origin !== origin) external.push(request.url());
    });
    await use();
    expect.soft(errors.filter((e) => !allowedErrors.some((p) => p.test(e))), 'console errors').toEqual([]);
    expect.soft(external, 'external requests').toEqual([]);
  }, { auto: true }],
});

export const pyramid = (page) => page.getByRole('region', { name: 'Fragrance pyramid' });
export const removeButton = (page, name, layer) =>
  pyramid(page).getByRole('button', { name: `Remove ${name} from ${layer ? `${layer} notes` : ''}`, exact: Boolean(layer) });

export async function expectAccessible(page) {
  // Let entrance transitions finish, or contrast is measured half faded.
  await page.waitForTimeout(600);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.impact} ${v.id}: ${v.help}\n${v.nodes.slice(0, 4).map((n) => `    ${n.target.join(' ')}`).join('\n')}`);
  expect(serious).toEqual([]);
}

// Compared with the device width: under mobile emulation window.innerWidth grows to fit overflow.
export const expectNoSideScroll = async (page) => {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
};

export { expect };
