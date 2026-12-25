import fs from 'node:fs';
import path from 'node:path';
import { expect, test, visitIsStored, type Page } from './site';

const ROUTES: string[] = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'specs', 'routes.json'), 'utf8')
);

const fitsTheWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2);

test('after the download, all 67 pages open without a connection, page width, and brand identity', async ({
  page,
  site
}) => {
  test.setTimeout(300_000);

  expect(ROUTES).toHaveLength(67);

  const homeRes = await page.goto('/');
  expect(homeRes?.status()).toBe(200);
  await expect(page.locator('h1')).toBeVisible();

  await expect(page.getByText('LeelKit').first()).toBeVisible();

  await page.goto('/privacy/');
  await page.getByRole('button', { name: 'Download all tools' }).click();
  await expect(page.getByText('All tools are saved for offline use.')).toBeVisible({ timeout: 60_000 });

  await site.goOffline(page);

  for (const route of ROUTES) {
    const res = await page.goto(route, { waitUntil: 'domcontentloaded' });
    expect(res?.status(), `Expected HTTP 200 for ${route}`).toBe(200);
    await expect(page.locator('h1'), `Expected visible h1 for ${route}`).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    expect(await fitsTheWidth(page), `${route} is wider than the window`).toBe(true);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of ['/', '/pdf/', '/tools/pdf-merge/', '/tools/image-compress/']) {
    await page.goto(route, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toBeVisible();
    expect(await fitsTheWidth(page), `${route} is wider than a phone`).toBe(true);
  }

});

test('Compress PDF works offline after one online visit', async ({ page, site }) => {
  const compress = async () => {
    await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).click();
    await page.getByRole('main').getByRole('button', { name: 'Compress PDF', exact: true }).first().click();
    await expect(page.getByTestId('size-chart')).toContainText('smaller', { timeout: 30_000 });
  };

  await page.goto('/tools/pdf-compress/');
  await compress();
  await visitIsStored(page);

  await site.goOffline(page);
  const reloadRes = await page.reload();
  expect(reloadRes?.status()).toBe(200);
  await compress();
});
