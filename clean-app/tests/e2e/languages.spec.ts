import { expect, test } from './guard';

const TEST_ROUTES = [
  { path: '/id/tools/pdf-merge/', lang: 'id', dir: 'ltr' },
  { path: '/id/', lang: 'id', dir: 'ltr' },
  { path: '/id/pdf/', lang: 'id', dir: 'ltr' },
  { path: '/id/tools/image-compress/', lang: 'id', dir: 'ltr' }
] as const;

test('serves localized routes HTTP 200 offline, switches languages, and avoids overflow', async ({
  page,
  context
}) => {
  test.setTimeout(60_000);

  const warmRes = await page.goto('/');
  expect(warmRes?.status()).toBe(200);
  await expect(page.locator('h1')).toBeVisible();
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });

  await context.setOffline(true);

  for (const route of TEST_ROUTES) {
    const res = await page.goto(route.path);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();

    await expect(page.locator('html')).toHaveAttribute('lang', route.lang);
    await expect(page.locator('html')).toHaveAttribute('dir', route.dir);

    const noOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2
    );
    expect(noOverflow).toBe(true);
  }

  await page.goto('/tools/pdf-merge/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  const langSelect = page.locator('header select');
  await expect(langSelect).toBeVisible();

  await langSelect.selectOption('id');
  await expect(page).toHaveURL(/\/id\/tools\/pdf-merge\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');

  await langSelect.selectOption('en');
  await expect(page).toHaveURL(/\/tools\/pdf-merge\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/id/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  const mobileNoOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 2
  );
  expect(mobileNoOverflow).toBe(true);

});
