import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from './guard';

const ROUTES: string[] = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'specs', 'routes.json'), 'utf8')
);

const LOCALIZED_ROUTES = [
  { path: '/id/tools/pdf-merge/', lang: 'id', dir: 'ltr' },
  { path: '/id/', lang: 'id', dir: 'ltr' },
  { path: '/id/pdf/', lang: 'id', dir: 'ltr' }
] as const;

test('offline full crawl of all 78 routes, localized/RTL routes, and brand identity', async ({
  page,
  context
}) => {
  test.setTimeout(300_000);

  expect(ROUTES).toHaveLength(78);

  const homeRes = await page.goto('/');
  expect(homeRes?.status()).toBe(200);
  await expect(page.locator('h1')).toBeVisible();

  await expect(page.getByText('LeelKit').first()).toBeVisible();

  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });

  await context.setOffline(true);

  for (const route of ROUTES) {
    const res = await page.goto(route, { waitUntil: 'domcontentloaded' });
    expect(res?.status(), `Expected HTTP 200 for ${route}`).toBe(200);
    await expect(page.locator('h1'), `Expected visible h1 for ${route}`).toBeVisible();
  }

  for (const loc of LOCALIZED_ROUTES) {
    const res = await page.goto(loc.path, { waitUntil: 'domcontentloaded' });
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', loc.lang);
    await expect(page.locator('html')).toHaveAttribute('dir', loc.dir);

    const noOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2
    );
    expect(noOverflow, `Horizontal overflow on ${loc.path}`).toBe(true);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  for (const rtlPath of ['/id/']) {
    const res = await page.goto(rtlPath, { waitUntil: 'domcontentloaded' });
    expect(res?.status()).toBe(200);
    await expect(page.locator('html')).toHaveAttribute('lang', 'id');
    const mobileNoOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2
    );
    expect(mobileNoOverflow, `Mobile horizontal overflow on ${rtlPath}`).toBe(true);
  }

});

test('Compress PDF works offline after one online visit', async ({ page, context }) => {
  const compress = async () => {
    await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).click();
    await page.getByRole('main').getByRole('button', { name: 'Compress PDF', exact: true }).first().click();
    await expect(page.getByTestId('size-chart')).toContainText('smaller', { timeout: 30_000 });
  };

  await page.goto('/tools/pdf-compress/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await compress();

  await context.setOffline(true);
  const reloadRes = await page.reload();
  expect(reloadRes?.status()).toBe(200);
  await compress();
});
