import { expect, test, visitIsStored } from './site';

const NON_TOOL_ROUTES = [
  '/',
  '/images/',
  '/pdf/',
  '/privacy/'
];

test('verifies all 4 non-tool routes, Cmd+K search, a saved scene & zero network/console errors', async ({
  page,
  site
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
    localStorage.setItem('tb_season', 'night');
  });

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth
  );
  expect(overflow).toBe(false);

  await page.reload();
  await expect(page.locator('.jk-scene')).toHaveAttribute('data-scene', 'night');
  await visitIsStored(page);

  await site.goOffline(page);
  const offlineRes = await page.reload();
  expect(offlineRes?.status()).toBe(200);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('.jk-scene')).toHaveAttribute('data-scene', 'night');
});
