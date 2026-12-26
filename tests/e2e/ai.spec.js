import { test, expect } from './helpers.js';

const open = '/?formula=Rose%3A100%3Aheart';

test('the AI writes a scene and a critique', async ({ page }) => {
  const bodies = [];
  await page.route('**/api/openrouter', (route) => {
    const body = route.request().postDataJSON();
    bodies.push(body);
    return route.fulfill({
      json: body.task === 'dream' ? { name: 'Rose At Dusk', description: 'The garden cools.' } : { critique: 'Try a green top note.' },
    });
  });
  await page.goto(open);
  await page.getByRole('button', { name: 'Dream up a scene' }).click();
  await expect(page.getByRole('heading', { name: 'Rose At Dusk' })).toBeVisible();
  await expect(page.getByText('Written by AI from your notes.')).toBeVisible();
  await page.getByRole('button', { name: 'Consult the Alchemist' }).click();
  await expect(page.getByText('Try a green top note.')).toBeVisible();
  expect(bodies).toEqual(['dream', 'critique'].map((task) => ({ task, mix: { top: [], heart: ['Rose'], base: [] } })));
});

test.describe('when the service fails', () => {
  // The browser logs the failed request itself.
  test.use({ allowedErrors: [/Failed to load resource.*(api\/openrouter|status of (404|502))/] });

  test('it says so and the composer carries on', async ({ page }) => {
    await page.route('**/api/openrouter', (route) => route.fulfill({ status: 502, json: { error: 'AI request failed' } }));
    await page.goto(open);
    await page.getByRole('button', { name: 'Dream up a scene' }).click();
    await expect(page.getByText('The AI service did not give a usable answer. Please try again.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Dream up a scene' })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Remove Rose from heart notes' })).toBeVisible();
  });

  test('a host without a server is explained', async ({ page }) => {
    await page.goto(open);
    await page.getByRole('button', { name: 'Consult the Alchemist' }).click();
    await expect(page.getByText('AI writing is not available on this copy of ScentWorld')).toBeVisible();
  });
});
