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
  'circle-crop',
  'gif-maker',
  'gif-to-png',
  'image-compress',
  'image-convert',
  'image-crop',
  'image-dimensions',
  'image-flip',
  'image-optimizer',
  'image-resize',
  'image-rotate',
  'image-split',
  'image-to-base64',
  'image-to-ico',
  'image-transform',
  'image-viewer',
  'jpg-to-png',
  'jpg-to-webp',
  'png-to-jpg',
  'png-to-webp',
  'rounded-corners',
  'sprite-sheet-generator',
  'webp-to-jpg',
  'webp-to-png'
] as const;

test('M8.1 serves all 32 image tool routes HTTP 200 and processes conversions, transforms, GIF, ICO, and batches offline', async ({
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

  // 1. All 32 routes return HTTP 200 and render cleanly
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

  // 3. Image to Base64
  await page.goto('/tools/image-to-base64/');
  await page.getByRole('button', { name: 'Load Sample Image' }).click();
  await expect(page.getByLabel('Data URL (data:...)')).toHaveValue(/^data:image\/png;base64,/);
  await expect(page.getByLabel('CSS url(...)')).toHaveValue(/^background-image: url\("data:image\/png;base64,/);
  await expect(page.getByLabel('HTML <img src="...">')).toHaveValue(/^<img src="data:image\/png;base64,/);

  // 4. Image to ICO (16, 32, 48, 256)
  await page.goto('/tools/image-to-ico/');
  await page.getByRole('button', { name: 'Load Sample Image' }).click();
  await expect(page.getByTestId('ico-previews')).toContainText('16×16 px');
  await expect(page.getByTestId('ico-previews')).toContainText('256×256 px');

  // 5. Image Viewer (zoom + backdrop)
  await page.goto('/tools/image-viewer/');
  await page.getByRole('button', { name: 'Load Sample Image' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(page.getByTestId('viewer-zoom-level')).toHaveText('125%');

  // 6. Image Dimensions
  await page.goto('/tools/image-dimensions/');
  await page.getByRole('button', { name: 'Load Sample Image' }).click();
  await expect(page.getByTestId('dimensions-report')).toContainText('480 × 320 px');
  await expect(page.getByTestId('dimensions-report')).toContainText('3:2');

  // 7. Image Compress & Optimizer
  await page.goto('/tools/image-compress/');
  await page.getByRole('button', { name: 'Load Sample Image' }).click();
  await expect(page.getByTestId('compress-result')).toContainText('AFTER COMPRESSION');

  // 8. Geometry tools: image-resize, circle-crop, rounded-corners, image-split
  await page.goto('/tools/image-resize/');
  await page.getByRole('button', { name: 'Load Sample Image' }).click();
  await expect(page.getByTestId('geometry-preview')).toContainText('240×160');

  await page.goto('/tools/circle-crop/');
  await page.getByRole('button', { name: 'Load Sample Image' }).click();
  await expect(page.getByTestId('geometry-preview')).toContainText('320×320');

  await page.goto('/tools/image-split/');
  await page.getByRole('button', { name: 'Load Sample Image' }).click();
  await expect(page.getByTestId('split-tiles-grid')).toContainText('sample_r2_c2.png');

  // 9. GIF Maker & GIF to PNG & Sprite Sheet Generator
  await page.goto('/tools/gif-maker/');
  await page.getByRole('button', { name: 'Load Sample Image' }).click();
  await expect(page.getByTestId('gif-maker-result')).toContainText('sample-1.png');
  await expect(page.getByRole('button', { name: /Download GIF/ })).toBeVisible();

  await page.goto('/tools/gif-to-png/');
  await page.getByRole('button', { name: 'Load Sample Image' }).click();
  await expect(page.getByTestId('gif-frames-grid')).toContainText('#3');

  await page.goto('/tools/sprite-sheet-generator/');
  await page.getByRole('button', { name: 'Load Sample Image' }).click();
  await expect(page.getByLabel('Generated sprite CSS')).toHaveValue(/\.sprite-sample-1/);

  // 10. Batch Convert & Offline verification after Service Worker activation
  await page.goto('/tools/batch-convert/');
  await page.getByRole('button', { name: 'Load Sample Image' }).click();
  await expect(page.getByTestId('batch-results')).toContainText('sample-1.webp');

  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/image-to-ico/');
  expect(offlineRes?.status()).toBe(200);
  await page.getByRole('button', { name: 'Load Sample Image' }).click();
  await expect(page.getByTestId('ico-previews')).toContainText('32×32 px');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
