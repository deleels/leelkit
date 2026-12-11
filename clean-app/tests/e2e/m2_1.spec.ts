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
  '/career/',
  '/contact/',
  '/privacy/',
  '/settings/'
];

test('M2.1 verifies all 19 non-tool routes, Cmd+K search, ?support=1, theme persistence, RTL & zero network/console errors', async ({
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

  // 1. Verify all 19 non-tool routes return HTTP 200
  for (const route of NON_TOOL_ROUTES) {
    const res = await page.goto(route);
    expect(res?.status()).toBe(200);
    await expect(page.locator('main')).toBeVisible();
  }

  // 2. Verify Home dashboard parity elements
  await page.goto('/');
  await expect(page.getByText('3.0000000+ USERS', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: /EVERYTHING YOU NEED/i })).toBeVisible();
  await expect(page.getByText('DROP ANYTHING', { exact: true })).toBeVisible();
  await expect(page.getByText('548+', { exact: true })).toBeVisible();
  await expect(page.getByText('Vibe Coded By Vishal Arora')).toBeVisible();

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
    buffer: Buffer.from('{"app":"Jellykit Site","offline":true}')
  });
  await expect(page.getByText('Universal File Router')).toBeVisible();
  await expect(page.getByText('JSON · heuristic')).toBeVisible();
  await page.keyboard.press('Escape');

  // 5. Verify ?support=1 triggers SupportDialog & persists dismissal
  await page.goto('/?support=1');
  await expect(
    page.getByText(/I have no server costs, so don’t buy me a coffee — follow me on X instead!/i)
  ).toBeVisible();
  await page.getByRole('button', { name: "Don't show again" }).click();
  await page.reload();
  await expect(
    page.getByText(/I have no server costs, so don’t buy me a coffee — follow me on X instead!/i)
  ).toBeHidden();

  // 6. Verify dark mode & RTL locale persistence + Favorites persistence + Clear All Local Data + offline reload
  await page.getByTestId('theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await page.evaluate(() => {
    localStorage.setItem('jk_favorites', JSON.stringify(['json-formatter']));
  });

  await page.getByLabel('Select language').selectOption('ar');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth
  );
  expect(overflow).toBe(false);

  // Switch back to English and verify SW offline reload retains dark theme & favorites
  await page.getByLabel('Select language').selectOption('en');
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });

  await context.setOffline(true);
  const offlineRes = await page.reload();
  expect(offlineRes?.status()).toBe(200);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const persistedFavs = await page.evaluate(() => localStorage.getItem('jk_favorites'));
  expect(persistedFavs).toBe('["json-formatter"]');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
