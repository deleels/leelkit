import { FEATURES } from '../features/list';
import { expect, test } from './guard';

const TRIED_OFFLINE = [
  'pdf-compress', 'pdf-merge', 'pdf-n-up', 'pdf-editor', 'pdf-remove-metadata', 'images-to-pdf',
  'image-convert', 'image-compress', 'image-combine', 'batch-convert'
];

for (const slug of TRIED_OFFLINE) {
  test(`${slug} works without a connection after one visit`, async ({ page, context }) => {
    await page.goto(`/tools/${slug}/`);
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await FEATURES[slug].run(page);
    await context.setOffline(true);
    expect((await page.reload())?.status()).toBe(200);
    await FEATURES[slug].run(page);
  });
}
