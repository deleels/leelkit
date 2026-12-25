import fs from 'node:fs';
import { expect, test, type Page } from './guard';

async function serveLikeGitHubPages(page: Page) {
  expect(fs.existsSync('dist-web/id')).toBe(false);
  await page.route('**/id/**', (route) => route.fulfill({ path: 'dist-web/404.html', contentType: 'text/html' }));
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
