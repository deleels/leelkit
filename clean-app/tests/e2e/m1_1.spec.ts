import { expect, test } from '@playwright/test';

test('M1.1 boots LeelKit offline with zero external requests', async ({
  page,
  context
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const externalRequests: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('http://127.0.0.1:4179') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  // 1. Initial load & service worker activation
  const res = await page.goto('/');
  expect(res?.status()).toBe(200);
  await expect(page.getByText('LeelKit').first()).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });

  // 2. Offline reload verification
  await context.setOffline(true);
  const offlineRes = await page.reload();
  expect(offlineRes?.status()).toBe(200);
  await expect(page.getByText('LeelKit').first()).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
