import { expect, test } from '@playwright/test';

const M83_SLUGS = [
  'contact-sheet',
  'image-combine',
  'image-metadata',
  'image-redact',
  'image-watermark',
  'remove-metadata',
  'screenshot-stitch-horizontal',
  'screenshot-stitch-vertical'
] as const;

test('M8.3 serves all 8 images tool routes HTTP 200 and processes metadata, stitch and redact flows offline', async ({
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

  // 1. All 8 routes return HTTP 200 and render cleanly
  for (const slug of M83_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
  }

  // 2. Image Redact: Load Sample -> add sample redaction box -> verify box list
  await page.goto('/tools/image-redact/');
  await page.getByRole('button', { name: 'Load Sample Image', exact: true }).first().click();
  await page.getByRole('button', { name: 'Add Sample Redaction Box', exact: true }).click();
  await expect(page.getByTestId('redact-box-list')).toContainText('#1 solid');

  // 3. Metadata & Remove Metadata
  await page.goto('/tools/image-metadata/');
  await page.getByRole('button', { name: 'Load Sample Image', exact: true }).first().click();
  await expect(page.getByTestId('metadata-report')).toContainText('PNG');

  await page.goto('/tools/remove-metadata/');
  await page.getByRole('button', { name: 'Load Sample Image', exact: true }).first().click();
  await expect(page.getByTestId('remove-metadata-report')).toContainText('Stripped chunks');

  // 4. Contact Sheet
  await page.goto('/tools/contact-sheet/');
  await page.getByRole('button', { name: 'Load Sample Images', exact: true }).first().click();
  await expect(page.getByTestId('stitch-canvas')).toBeVisible();

  // 5. Offline verification after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/image-combine/');
  expect(offlineRes?.status()).toBe(200);
  await page.getByRole('button', { name: 'Load Sample Images', exact: true }).first().click();
  await expect(page.getByTestId('stitch-canvas')).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
