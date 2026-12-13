import { expect, test } from '@playwright/test';

// Foundation smoke test (D0-M1-06). Each owner adds the tests for their own flows;
// M4 writes the full core loop (D4-M4-03).
test('health endpoint reports the database', async ({ request }) => {
  const res = await request.get('/api/health');
  expect(res.ok()).toBeTruthy();
  expect(await res.json()).toMatchObject({ status: 'ok' });
});

test('signed-out visitors are sent to sign-in', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/sign-in/);
});
