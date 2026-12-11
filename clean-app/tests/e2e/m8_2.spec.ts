import { expect, test } from '@playwright/test';

const M82_SLUGS = [
  'blur-image',
  'color-extractor',
  'colorize-image',
  'duotone-generator',
  'edge-detection',
  'emboss-image',
  'film-grain',
  'gamma-correction',
  'grayscale-image',
  'green-screen-remover',
  'halftone-generator',
  'hue-shift',
  'image-color-blindness',
  'image-effects',
  'image-filters',
  'image-palette',
  'image-pixelate',
  'invert-image',
  'photo-to-sketch',
  'pixel-art-maker',
  'posterize-image',
  'remove-background',
  'remove-white-background',
  'sepia-filter',
  'sharpen-image',
  'signature-extractor',
  'solarize-image',
  'threshold-image',
  'vignette-effect'
] as const;

test('M8.2 serves all 29 images filter/shader/extraction routes HTTP 200 and processes locally offline', async ({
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

  // 1. All 29 routes return HTTP 200 and render cleanly
  for (const slug of M82_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
  }

  // 2. Blur Image: Load sample -> verify live preview canvas & download button
  await page.goto('/tools/blur-image/');
  await page.getByTestId('load-sample-btn').click();
  const canvas = page.getByTestId('preview-canvas');
  await expect(canvas).toBeVisible();
  await expect(page.getByTestId('download-btn')).toBeVisible();
  const blurDataUrl = await canvas.evaluate((el) => (el as HTMLCanvasElement).toDataURL());
  expect(blurDataUrl.length).toBeGreaterThan(200);

  // 3. Color Extractor & Image Palette: Load sample -> verify swatches extracted
  await page.goto('/tools/color-extractor/');
  await page.getByTestId('load-sample-btn').click();
  await expect(page.getByTestId('palette-swatches')).toContainText('#');

  await page.goto('/tools/image-palette/');
  await page.getByTestId('load-sample-btn').click();
  await expect(page.getByTestId('palette-swatches')).toContainText('%');

  // 4. Background removal & signature extraction -> verify transparent alpha output
  for (const bgSlug of [
    'green-screen-remover',
    'remove-white-background',
    'remove-background',
    'signature-extractor'
  ]) {
    await page.goto(`/tools/${bgSlug}/`);
    await page.getByTestId('load-sample-btn').click();
    await expect(page.getByTestId('alpha-stats')).toContainText('Transparent');
    await expect(page.getByTestId('download-btn')).toContainText('PNG');
  }

  // 5. Offline verification after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/photo-to-sketch/');
  expect(offlineRes?.status()).toBe(200);
  await page.getByTestId('load-sample-btn').click();
  await expect(page.getByTestId('preview-canvas')).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
