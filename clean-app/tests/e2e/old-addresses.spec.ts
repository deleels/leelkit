import fs from 'node:fs';
import { OLD_ADDRESSES } from '../../src/utils/old-addresses';
import { expect, test, type Page } from './guard';

const OLD_PAGES = Object.keys(OLD_ADDRESSES);

async function serveLikeGitHubPages(page: Page) {
  for (const old of ['/id/', ...OLD_PAGES]) expect(fs.existsSync(`dist-web${old}`), `${old} is still built`).toBe(false);
  await page.route(({ pathname }) => pathname.startsWith('/id/') || OLD_PAGES.includes(pathname), (route) =>
    route.fulfill({ path: 'dist-web/404.html', contentType: 'text/html' }));
}

const isEnglish = async (page: Page, heading: string) => {
  await expect(page.locator('h1')).toHaveText(heading);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
};

test('an old Indonesian address opens the same English page', async ({ page, baseURL }) => {
  await serveLikeGitHubPages(page);
  for (const [old, now, heading] of [
    ['/id/', '/', 'Your files stay put.'],
    ['/id/pdf/', '/pdf/', 'PDF'],
    ['/id/settings/', '/settings/', 'Settings'],
    ['/id/tools/pdf-merge/?from=mail#top', '/tools/pdf-merge/?from=mail#top', 'Organize PDF']
  ]) {
    await page.goto(old);
    await isEnglish(page, heading);
    expect(page.url()).toBe(`${baseURL}${now}`);
  }
});

test('the address of a removed page opens its replacement and keeps the rest of the address', async ({ page, baseURL }) => {
  await serveLikeGitHubPages(page);
  for (const [old, now] of Object.entries(OLD_ADDRESSES)) {
    for (const asked of [old, `/id${old}`]) {
      await page.goto(`${asked}?from=mail#top`);
      await expect(page.locator('h1')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Page not found' })).toHaveCount(0);
      expect(page.url()).toBe(`${baseURL}${now}?from=mail#top`);
    }
  }
});

for (const [old, button] of [
  ['/tools/pdf-bates/', 'Download PDF'],
  ['/tools/pdf-booklet/', 'Create 4-Up (1 sheets)'],
  ['/tools/pdf-extract-odd-even/', 'Extract 2 Selected'],
  ['/tools/pdf-interleave/', 'Merge 2 PDFs'],
  ['/tools/pdf-restrict/', 'Encrypt & Protect PDF'],
  ['/tools/pdf-delete-pages/', 'Export Organized PDF (4)'],
  ['/tools/pdf-duplicate/', 'Export Organized PDF (4)'],
  ['/tools/pdf-rotate/', 'Export Organized PDF (4)']
]) {
  test(`${old} opens a tool that takes a file`, async ({ page }) => {
    await serveLikeGitHubPages(page);
    await page.goto(old);
    const main = page.getByRole('main');
    await main.getByRole('button', { name: /^Load Sample PDFs?$/ }).click();
    await expect(main.getByRole('button', { name: button, exact: true }).first()).toBeVisible();
  });
}

test('an old Indonesian address opens the English page without a connection', async ({ page, context, baseURL }) => {
  await page.goto('/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await context.setOffline(true);
  await page.goto('/id/privacy/');
  await isEnglish(page, 'Privacy Policy');
  expect(page.url()).toBe(`${baseURL}/privacy/`);
});

test('a browser that saved Indonesian shows English and keeps its favorites', async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tb_locale', 'id');
    localStorage.setItem('tb_favorites', JSON.stringify(['pdf-organizer']));
  });
  await page.goto('/favorites/');
  await isEnglish(page, 'Your tools');
  await page.getByRole('main').getByRole('button', { name: 'Organize PDF' }).click();
  await isEnglish(page, 'Organize PDF');
  expect(page.url()).toBe(`${baseURL}/tools/pdf-organizer/`);
});
