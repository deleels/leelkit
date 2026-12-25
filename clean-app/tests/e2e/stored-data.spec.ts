import { expect, test, type Page } from './site';

const OLD_ENTRIES = {
  tb_favorites: '["pdf-organizer"]',
  tb_recents: '[{"slug":"pdf-merge","ts":1}]',
  tb_theme: 'dark',
  tb_locale: 'id',
  tb_sidebar_collapsed: '1',
  jk_favorites: '["json-formatter"]'
};

const storedKeys = (page: Page) => page.evaluate(() => Object.keys(localStorage).sort());
const databases = (page: Page) => page.evaluate(async () => (await indexedDB.databases()).map(({ name }) => name));
const offlineCopy = (page: Page) => page.evaluate(async () => {
  const names = await caches.keys();
  return Promise.all(names.map(async (name) => [name, (await (await caches.open(name)).keys()).map(({ url }) => url).sort()]));
});

async function downloadAllTools(page: Page) {
  await page.goto('/pdf/');
  await page.evaluate(async () => {
    localStorage.setItem('tb_season', 'night');
    await navigator.serviceWorker.ready;
  });
  await page.goto('/privacy/');
  await page.getByRole('button', { name: 'Download all tools' }).click();
  await expect(page.getByText('All tools are saved for offline use.')).toBeVisible({ timeout: 60_000 });
}

test('the entries of an older version go at the next visit, and the offline copy stays', async ({ page, site }) => {
  await downloadAllTools(page);
  await page.evaluate(async (entries) => {
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
    localStorage.setItem('someone_else', 'keep');
    await new Promise((resolve, reject) => {
      const request = indexedDB.open('leelkit-local-db', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('projects');
      request.onsuccess = () => { request.result.close(); resolve(null); };
      request.onerror = reject;
    });
  }, OLD_ENTRIES);
  expect(await databases(page)).toEqual(['leelkit-local-db']);
  const before = await offlineCopy(page);
  expect(before.flat(2).length).toBeGreaterThan(50);

  await page.reload();
  await expect(page.locator('h1')).toHaveText('Privacy Policy');
  expect(await storedKeys(page)).toEqual(['someone_else', 'tb_season']);
  await expect.poll(() => databases(page)).toEqual([]);
  expect(await offlineCopy(page)).toEqual(before);

  await site.goOffline(page);
  await page.goto('/tools/image-convert/');
  await expect(page.locator('input[type="file"]').first()).toBeAttached();
  await page.goto('/settings/');
  await expect(page.locator('h1')).toHaveText('Your files stay put.');
});

test('using the app stores nothing but the chosen scene, and the Privacy page deletes it', async ({ page }) => {
  await page.goto('/pdf/');
  await page.getByRole('main').getByRole('button', { name: 'Organize PDF' }).click();
  await expect(page.locator('h1')).toHaveText('Organize PDF');
  expect(await storedKeys(page)).toEqual([]);
  await page.evaluate(() => localStorage.setItem('tb_season', 'winter'));
  await page.goto('/');
  await page.getByRole('button', { name: 'Night', exact: true }).click();
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual({ tb_season: 'night' });

  await page.goto('/privacy/');
  await expect(page.locator('.jk-scene')).toHaveAttribute('data-scene', 'night');
  await page.getByRole('button', { name: 'Delete the chosen scene' }).click();
  await expect(page.getByText('The chosen scene is deleted.')).toBeVisible();
  await expect(page.locator('.jk-scene')).toHaveAttribute('data-scene', 'dawn');
  expect(await storedKeys(page)).toEqual([]);
  expect(await databases(page)).toEqual([]);
});

test('the offline copy keeps no address the visitor opened, and still opens it without a connection', async ({ page, site }) => {
  await page.goto('/pdf/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.goto('/tools/pdf-unlock/?from=mail');
  await expect(page.locator('h1')).toHaveText('Protect PDF');
  const kept = (await offlineCopy(page)).flat(2);
  expect(kept.length).toBeGreaterThan(5);
  expect(kept.filter((url) => /\/tools\/|\/pdf\/$|\?/.test(url))).toEqual([]);

  await site.goOffline(page);
  await page.reload();
  await expect(page.locator('h1')).toHaveText('Protect PDF');
  await expect(page).toHaveTitle(/Unlock PDF/);
});

test('a search for offline finds the page with the download', async ({ page }) => {
  await page.goto('/pdf/');
  await page.keyboard.press('Control+k');
  await page.keyboard.type('offline');
  await page.getByRole('dialog').getByRole('button', { name: 'Privacy' }).click();
  await expect(page.getByRole('button', { name: 'Download all tools' })).toBeVisible();
});

test('a tool used after an update opens without a connection, also when the browser kept the old page', async ({ page, site }) => {
  const open = async () => {
    await page.goto('/tools/pdf-compress/');
    await expect(page.getByRole('button', { name: 'Load Sample PDF', exact: true })).toBeVisible();
  };
  const scripts = async () => (await offlineCopy(page)).flat(2).filter((name) => name.endsWith('.js'));
  await open();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await open();
  site.publishUpdate();
  await page.goto('/privacy/');
  await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
  await expect.poll(async () => (await scripts()).filter((name) => !name.endsWith('-next.js'))).toEqual([]);
  await open();
  await open();
  await site.goOffline(page);
  await open();
});
