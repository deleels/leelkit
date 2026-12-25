import { FEATURES } from '../features/list';
import { expect, test } from './guard';

const TRIED_OFFLINE = [
  'pdf-compress', 'pdf-merge', 'pdf-n-up', 'pdf-editor', 'pdf-remove-metadata', 'images-to-pdf',
  'image-convert', 'image-compress', 'image-combine', 'batch-convert'
];

async function notStored(): Promise<string[]> {
  const urls = performance.getEntriesByType('resource').map((entry) => entry.name).filter((url) => /^https?:/.test(url));
  const found = await Promise.all(urls.map((url) => caches.match(url, { ignoreVary: true })));
  return urls.filter((_, n) => !found[n]);
}

test('keeps the files that the compressor loads in the background, also when the offline helper starts late', async ({ page, context }) => {
  await page.addInitScript(() => {
    const register = navigator.serviceWorker.register.bind(navigator.serviceWorker);
    navigator.serviceWorker.register = async (...args) => {
      await new Promise((start) => window.addEventListener('start-helper', start, { once: true }));
      return register(...args);
    };
  });
  await page.goto('/tools/pdf-compress/');
  await FEATURES['pdf-compress'].run(page);
  await page.evaluate(() => window.dispatchEvent(new Event('start-helper')));
  const stored = () => page.evaluate(async () => {
    const names = await caches.keys();
    const requests = await Promise.all(names.map(async (name) => (await caches.open(name)).keys()));
    return requests.flat().map(({ url }) => url.split('/').pop()?.split('-').slice(0, -1).join('-'));
  });
  await expect.poll(stored).toEqual(expect.arrayContaining(['compress.worker', 'compress-task.worker', 'kernel', 'harfbuzz-subset']));
  await context.setOffline(true);
  await page.reload();
  await FEATURES['pdf-compress'].run(page);
});

for (const slug of TRIED_OFFLINE) {
  test(`${slug} works without a connection after one visit`, async ({ page, context }) => {
    await page.goto(`/tools/${slug}/`);
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await FEATURES[slug].run(page);
    await expect.poll(() => page.evaluate(notStored), 'files that are missing without a connection').toEqual([]);
    await context.setOffline(true);
    expect((await page.reload())?.status()).toBe(200);
    await FEATURES[slug].run(page);
  });
}
