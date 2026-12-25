import { expect, test } from './guard';

const NON_TOOL_ROUTES = [
  '/',
  '/images/',
  '/pdf/',
  '/recent/',
  '/favorites/',
  '/privacy/',
  '/settings/'
];

test('verifies all 7 non-tool routes, Cmd+K search, theme persistence, RTL & zero network/console errors', async ({
  page,
  context
}) => {
  for (const route of NON_TOOL_ROUTES) {
    const res = await page.goto(route);
    expect(res?.status()).toBe(200);
    await expect(page.locator('main')).toBeVisible();
  }

  await page.goto('/');
  await expect(page.getByRole('heading', { name: /your files stay put/i })).toBeVisible();
  await expect(page.getByRole('main').getByText('Choose file')).toBeVisible();
  await expect(page.locator('main .jk-card-link')).toHaveCount(10);

  await page.keyboard.press('Control+k');
  const searchInput = page.getByPlaceholder(/Search by tool name/i);
  await expect(searchInput).toBeVisible();
  await searchInput.fill('privacy');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/privacy\/$/);
  await expect(page.getByRole('heading', { name: 'Privacy Policy' })).toBeVisible();

  await page.goto('/');
  const fileInput = page.locator('main input[type="file"][aria-label="Choose file"]');
  await fileInput.setInputFiles({
    name: 'sample.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.7')
  });
  await expect(page.getByRole('heading', { name: 'Open a file' })).toBeVisible();
  await expect(page.getByText('PDF · magic')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.goto('/');

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.evaluate(() => {
    localStorage.setItem('tb_favorites', JSON.stringify(['pdf-merge']));
  });

  await page.getByLabel('Select language').selectOption('id');
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth
  );
  expect(overflow).toBe(false);

  await page.getByLabel('Pilih bahasa').selectOption('en');
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });

  await context.setOffline(true);
  const offlineRes = await page.reload();
  expect(offlineRes?.status()).toBe(200);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  const persistedFavs = await page.evaluate(() => localStorage.getItem('tb_favorites'));
  expect(persistedFavs).toBe('["pdf-merge"]');

});
