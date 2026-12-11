import { expect, test } from '@playwright/test';

const TEST_ROUTES = [
  { path: '/es/tools/json-formatter/', lang: 'es', dir: 'ltr' },
  { path: '/ja/', lang: 'ja', dir: 'ltr' },
  { path: '/hi/pdf/', lang: 'hi', dir: 'ltr' },
  { path: '/ar/', lang: 'ar', dir: 'rtl' },
  { path: '/ur/', lang: 'ur', dir: 'rtl' },
  { path: '/ar/tools/word-counter/', lang: 'ar', dir: 'rtl' }
] as const;

test('M11.1 serves localized LTR/RTL routes HTTP 200 offline, switches languages, and avoids overflow', async ({
  page,
  context
}) => {
  test.setTimeout(60_000);

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const externalRequests: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('request', (req) => {
    const url = req.url();
    if (
      !url.startsWith('http://127.0.0.1:4179') &&
      !url.startsWith('data:') &&
      !url.startsWith('blob:')
    ) {
      externalRequests.push(url);
    }
  });

  // 1. Activate Service Worker online before testing offline navigation
  const warmRes = await page.goto('/');
  expect(warmRes?.status()).toBe(200);
  await expect(page.locator('h1')).toBeVisible();
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });

  await context.setOffline(true);

  // 2. Verify all required localized routes offline (HTTP 200, lang, dir, h1, no horizontal overflow)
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

  // 3. Language switcher works offline across LTR <-> RTL locales
  await page.goto('/es/tools/json-formatter/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');

  const langSelect = page.locator('header select');
  await expect(langSelect).toBeVisible();

  await langSelect.selectOption('ar');
  await expect(page).toHaveURL(/\/ar\/tools\/json-formatter\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

  await langSelect.selectOption('ja');
  await expect(page).toHaveURL(/\/ja\/tools\/json-formatter\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');

  await langSelect.selectOption('en');
  await expect(page).toHaveURL(/\/tools\/json-formatter\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');

  // 4. Mobile viewport RTL check without horizontal overflow
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/ar/');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const mobileNoOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 2
  );
  expect(mobileNoOverflow).toBe(true);

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
