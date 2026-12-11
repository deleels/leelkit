import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const LOCAL_ORIGIN = 'http://127.0.0.1:4179';
const ROUTES: string[] = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'specs', 'routes.json'), 'utf8')
);

const LOCALIZED_ROUTES = [
  { path: '/es/tools/json-formatter/', lang: 'es', dir: 'ltr' },
  { path: '/ja/', lang: 'ja', dir: 'ltr' },
  { path: '/hi/pdf/', lang: 'hi', dir: 'ltr' },
  { path: '/ar/', lang: 'ar', dir: 'rtl' },
  { path: '/ur/', lang: 'ur', dir: 'rtl' }
] as const;

test('M12.1 offline full crawl of all 568 routes, localized/RTL routes, and brand identity', async ({
  page,
  context
}) => {
  test.setTimeout(300_000);

  expect(ROUTES).toHaveLength(568);

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const externalRequests: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith(LOCAL_ORIGIN) && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  // 1. Activate Service Worker online, verify brand identity on /
  const homeRes = await page.goto('/');
  expect(homeRes?.status()).toBe(200);
  await expect(page.locator('h1')).toBeVisible();

  await expect(page.getByText('ToolBox').first()).toBeVisible();
  await expect(page.locator('footer')).toContainText('Vishal Arora');
  await expect(page.locator('footer')).toContainText('@arorabuilds');
  await expect(page.locator('footer')).toContainText('wickedcroc@gmail.com');
  await expect(page.getByText(/3\.0000000\+/).first()).toBeVisible();

  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });

  // 2. Switch offline and crawl ALL 568 English routes
  await context.setOffline(true);

  for (const route of ROUTES) {
    const res = await page.goto(route, { waitUntil: 'domcontentloaded' });
    expect(res?.status(), `Expected HTTP 200 for ${route}`).toBe(200);
    await expect(page.locator('h1'), `Expected visible h1 for ${route}`).toBeVisible();
  }

  // 3. Localized & RTL routes offline with zero horizontal overflow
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

  // Mobile RTL overflow check on /ar/ and /ur/
  await page.setViewportSize({ width: 390, height: 844 });
  for (const rtlPath of ['/ar/', '/ur/']) {
    const res = await page.goto(rtlPath, { waitUntil: 'domcontentloaded' });
    expect(res?.status()).toBe(200);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const mobileNoOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2
    );
    expect(mobileNoOverflow, `Mobile horizontal overflow on ${rtlPath}`).toBe(true);
  }

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});

test('M12.1 LaTeX Editor two-phase BusyTeX WASM compile (localhost -> offline reload)', async ({
  page,
  context
}) => {
  test.setTimeout(120_000);

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const blockedExternalRequests: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await context.route('**/*', async (route) => {
    const url = route.request().url();
    if (
      url.startsWith(LOCAL_ORIGIN) ||
      url.startsWith('http://localhost:4179') ||
      url.startsWith('data:') ||
      url.startsWith('blob:')
    ) {
      await route.continue();
    } else {
      blockedExternalRequests.push(url);
      await route.abort();
    }
  });

  // Phase A: Populate SW cache and compile against localhost
  const res = await page.goto('/tools/latex-editor/');
  expect(res?.status()).toBe(200);
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });

  await page.getByRole('button', { name: 'Compile' }).click();
  const canvasA = page.getByTestId('latex-pdf-page-1');
  await expect(canvasA).toBeVisible({ timeout: 60_000 });
  const boxA = await canvasA.boundingBox();
  expect(boxA?.width ?? 0).toBeGreaterThan(100);
  expect(boxA?.height ?? 0).toBeGreaterThan(100);
  await expect(page.getByText(/0 errors/)).toBeVisible();

  // Phase B: Switch offline, reload, modify document, and re-compile
  await context.setOffline(true);
  const reloadRes = await page.reload();
  expect(reloadRes?.status()).toBe(200);

  const editor = page.getByLabel('LaTeX source editor');
  await expect(editor).toBeVisible();
  const source = await editor.inputValue();
  await editor.fill(
    source.replace('Offline \\LaTeX\\ Research Note', 'M12.1 Offline Reloaded \\LaTeX\\ Note')
  );

  await page.getByRole('button', { name: 'Compile' }).click();
  const canvasB = page.getByTestId('latex-pdf-page-1');
  await expect(canvasB).toBeVisible({ timeout: 60_000 });
  const boxB = await canvasB.boundingBox();
  expect(boxB?.width ?? 0).toBeGreaterThan(100);
  expect(boxB?.height ?? 0).toBeGreaterThan(100);
  await expect(page.getByText(/0 errors/)).toBeVisible();

  expect(blockedExternalRequests).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
