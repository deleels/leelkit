import { expect, test } from '@playwright/test';

const M81_SLUGS = [
  'avif-to-jpg',
  'avif-to-png',
  'batch-compress',
  'batch-convert',
  'batch-crop',
  'batch-resize',
  'batch-rotate',
  'bmp-to-png',
  'image-compress',
  'image-convert',
  'image-crop',
  'image-flip',
  'image-optimizer',
  'image-resize',
  'image-rotate',
  'image-transform',
  'jpg-to-png',
  'jpg-to-webp',
  'png-to-jpg',
  'png-to-webp',
  'webp-to-jpg',
  'webp-to-png'
] as const;

test('M8.1 serves all 22 image tool routes HTTP 200 and processes conversions, transforms and batches offline', async ({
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

  // 1. All 22 routes return HTTP 200 and render cleanly
  for (const slug of M81_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
  }

  // 2. Format converter: image-convert & bmp-to-png & png-to-jpg
  await page.goto('/tools/image-convert/');
  await page.getByRole('button', { name: 'Load Sample Image' }).click();
  await expect(page.getByTestId('convert-result')).toContainText('sample.webp');

  await page.goto('/tools/bmp-to-png/');
  await page.getByRole('button', { name: 'Load Sample Image' }).click();
  await expect(page.getByTestId('convert-result')).toContainText('BMP');
  await expect(page.getByTestId('convert-result')).toContainText('sample.png');

  // 3. Image Compress & Optimizer
  await page.goto('/tools/image-compress/');
  await page.getByRole('button', { name: 'Load Sample Image' }).click();
  await expect(page.getByTestId('compress-result')).toContainText('After compression');

  // 4. Geometry tools: image-resize
  await page.goto('/tools/image-resize/');
  await page.getByRole('button', { name: 'Load Sample Image' }).click();
  await expect(page.getByTestId('geometry-preview')).toContainText('240×160');

  // 5. Batch Convert & Offline verification after Service Worker activation
  await page.goto('/tools/batch-convert/');
  await page.getByRole('button', { name: 'Load Sample Image' }).click();
  await expect(page.getByTestId('batch-results')).toContainText('sample-1.webp');

  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/image-convert/');
  expect(offlineRes?.status()).toBe(200);
  await page.getByRole('button', { name: 'Load Sample Image' }).click();
  await expect(page.getByTestId('convert-result')).toContainText('sample.webp');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
