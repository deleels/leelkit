import { expect, test } from './site';

test('boots LeelKit offline with zero external requests', async ({
  page,
  site
}) => {
  const res = await page.goto('/');
  expect(res?.status()).toBe(200);
  await expect(page.getByText('LeelKit').first()).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });

  await site.goOffline(page);
  const offlineRes = await page.reload();
  expect(offlineRes?.status()).toBe(200);
  await expect(page.getByText('LeelKit').first()).toBeVisible();


});
