import { expect, test } from '@playwright/test';

const M83_SLUGS = [
  'add-caption',
  'add-text-to-image',
  'app-icon-generator',
  'browser-mockup',
  'contact-sheet',
  'favicon-generator',
  'image-border',
  'image-combine',
  'image-compare',
  'image-metadata',
  'image-redact',
  'image-to-ascii',
  'image-watermark',
  'laptop-mockup',
  'macos-window-frame',
  'meme-generator',
  'phone-mockup',
  'photo-editor',
  'placeholder-image',
  'remove-metadata',
  'screenshot-stitch-horizontal',
  'screenshot-stitch-vertical',
  'screenshot-studio',
  'text-favicon',
  'windows-window-frame'
] as const;

test('M8.3 serves all 25 images tool routes HTTP 200 and processes studio/mockup/redact flows offline', async ({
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

  // 1. All 25 routes return HTTP 200 and render cleanly
  for (const slug of M83_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
  }

  // 2. Photo Editor Studio: Load Sample -> adjust -> verify canvas rendered
  await page.goto('/tools/photo-editor/');
  await page.getByRole('button', { name: 'Load Sample', exact: true }).first().click();
  await expect(page.getByTestId('photo-editor-stage')).toBeVisible();

  // 3. Browser Mockup: Load Sample Screenshot -> edit URL -> canvas visible
  await page.goto('/tools/browser-mockup/');
  await page.getByRole('button', { name: 'Load Sample Screenshot', exact: true }).first().click();
  await expect(page.getByTestId('mockup-canvas')).toBeVisible();
  await page.getByLabel('Address bar URL', { exact: true }).fill('https://jellykitsite.github.io/demo');

  // 4. Image Redact: Load Sample -> add sample redaction box -> verify box list
  await page.goto('/tools/image-redact/');
  await page.getByRole('button', { name: 'Load Sample', exact: true }).first().click();
  await page.getByRole('button', { name: 'Add Sample Redaction Box', exact: true }).click();
  await expect(page.getByTestId('redact-box-list')).toContainText('#1 solid');

  // 5. Favicon Generator & Text Favicon
  await page.goto('/tools/favicon-generator/');
  await page.getByRole('button', { name: 'Load Sample Icon', exact: true }).first().click();
  await expect(page.getByTestId('favicon-html-snippet')).toContainText('favicon.ico');

  await page.goto('/tools/text-favicon/');
  await page.getByLabel('Favicon text or emoji', { exact: true }).fill('🚀');
  await expect(page.getByTestId('text-favicon-preview')).toBeVisible();

  // 6. Metadata & Remove Metadata & ASCII & Placeholder
  await page.goto('/tools/image-metadata/');
  await page.getByRole('button', { name: 'Load Sample', exact: true }).first().click();
  await expect(page.getByTestId('metadata-report')).toContainText('PNG');

  await page.goto('/tools/remove-metadata/');
  await page.getByRole('button', { name: 'Load Sample', exact: true }).first().click();
  await expect(page.getByTestId('remove-metadata-report')).toContainText('STRIPPED CHUNKS');

  await page.goto('/tools/image-to-ascii/');
  await page.getByRole('button', { name: 'Load Sample', exact: true }).first().click();
  await expect(page.getByTestId('ascii-output')).toBeVisible();

  await page.goto('/tools/placeholder-image/');
  await page.getByLabel('Placeholder label', { exact: true }).fill('HERO 800x450');
  await expect(page.getByTestId('placeholder-preview')).toBeVisible();

  // 7. Image Compare & Contact Sheet
  await page.goto('/tools/image-compare/');
  await page.getByRole('button', { name: 'Load Sample Pair', exact: true }).first().click();
  await expect(page.getByTestId('compare-stage')).toBeVisible();

  await page.goto('/tools/contact-sheet/');
  await page.getByRole('button', { name: 'Load Sample Images', exact: true }).first().click();
  await expect(page.getByTestId('stitch-canvas')).toBeVisible();

  // 8. Offline verification after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/screenshot-studio/');
  expect(offlineRes?.status()).toBe(200);
  await page.getByRole('button', { name: 'Load Sample Screenshot', exact: true }).first().click();
  await expect(page.getByTestId('mockup-canvas')).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
