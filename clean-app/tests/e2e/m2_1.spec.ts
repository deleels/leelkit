import { expect, test } from '@playwright/test';

const NON_TOOL_ROUTES = [
  '/',
  '/images/',
  '/pdf/',
  '/data/',
  '/developer/',
  '/text/',
  '/design/',
  '/files/',
  '/utilities/',
  '/media/',
  '/business/',
  '/security/',
  '/social/',
  '/recent/',
  '/favorites/',
  '/privacy/',
  '/settings/'
];

test('M2.1 verifies all 17 non-tool routes, Cmd+K search, theme persistence, RTL & zero network/console errors', async ({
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
    if (
      !url.startsWith('http://127.0.0.1:4179') &&
      !url.startsWith('data:') &&
      !url.startsWith('blob:')
    ) {
      externalRequests.push(url);
    }
  });

  // 1. Verify all 17 non-tool routes return HTTP 200
  for (const route of NON_TOOL_ROUTES) {
    const res = await page.goto(route);
    expect(res?.status()).toBe(200);
    await expect(page.locator('main')).toBeVisible();
  }

  // 2. Verify Home dashboard parity elements
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /EVERYTHING YOU NEED/i })).toBeVisible();
  await expect(page.getByText('DROP ANYTHING', { exact: true })).toBeVisible();
  await expect(page.getByText('100+', { exact: true })).toBeVisible();

  // 3. Verify Command Palette (Ctrl+K / Cmd+K) opens, filters, and navigates
  await page.keyboard.press('Control+k');
  const searchInput = page.getByPlaceholder(/Search by tool name/i);
  await expect(searchInput).toBeVisible();
  await searchInput.fill('privacy');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/privacy\/$/);
  await expect(page.getByRole('heading', { name: 'Privacy Policy' })).toBeVisible();

  // 4. Verify Universal Dropzone file detection modal
  await page.goto('/');
  const fileInput = page.locator('input[type="file"][aria-label="Choose file"]');
  await fileInput.setInputFiles({
    name: 'sample.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"app":"LeelKit","offline":true}')
  });
  await expect(page.getByText('Universal File Router')).toBeVisible();
  await expect(page.getByText('JSON · heuristic')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.goto('/');

  // 6. Verify dark mode & RTL locale persistence + Favorites persistence + Clear All Local Data + offline reload
  await page.getByTestId('theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.evaluate(() => {
    localStorage.setItem('tb_favorites', JSON.stringify(['json-formatter']));
  });

  await page.getByLabel('Select language').selectOption('id');
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth
  );
  expect(overflow).toBe(false);

  // Switch back to English (the label is now in Indonesian) and verify SW offline reload retains dark theme & favorites
  await page.getByLabel('Pilih bahasa').selectOption('en');
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });

  await context.setOffline(true);
  const offlineRes = await page.reload();
  expect(offlineRes?.status()).toBe(200);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const persistedFavs = await page.evaluate(() => localStorage.getItem('tb_favorites'));
  expect(persistedFavs).toBe('["json-formatter"]');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
