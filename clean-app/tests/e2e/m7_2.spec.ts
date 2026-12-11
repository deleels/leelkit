import { expect, test } from '@playwright/test';

const M72_SLUGS = [
  'caption-formatter',
  'hashtag-formatter',
  'instagram-post-image',
  'instagram-story-image',
  'line-break-formatter',
  'linkedin-banner-image',
  'linkedin-post-image',
  'og-image-maker',
  'profile-picture-maker',
  'social-character-counter',
  'social-image-maker',
  'social-image-resizer',
  'thread-splitter',
  'x-header-image',
  'x-post-image',
  'youtube-banner-image',
  'youtube-thumbnail-image'
] as const;

test('M7.2 serves all 17 social tool routes HTTP 200 and processes canvas & copy locally offline', async ({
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

  // 1. All 17 routes respond HTTP 200
  for (const slug of M72_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
  }

  // 2. Instagram Post Image (1080x1080) renders canvas and updates headline
  await page.goto('/tools/instagram-post-image/');
  const igCanvas = page.getByTestId('m72-social-canvas');
  await expect(igCanvas).toBeVisible();
  await page.locator('#m72-headline-input').fill('Offline Social Studio');
  await expect(async () => {
    const dims = await igCanvas.evaluate((el: HTMLCanvasElement) => ({
      w: el.width,
      h: el.height,
      len: el.toDataURL('image/png').length
    }));
    expect(dims.w).toBe(1080);
    expect(dims.h).toBe(1080);
    expect(dims.len).toBeGreaterThan(1000);
  }).toPass();

  // 3. YouTube Banner (2560x1440) with safe-zone toggle
  await page.goto('/tools/youtube-banner-image/');
  await expect(page.getByTestId('m72-social-canvas')).toBeVisible();
  const safeToggle = page.getByTestId('m72-safe-guide-toggle');
  await expect(safeToggle).toContainText('Safe Guides: ON');
  await safeToggle.click();
  await expect(safeToggle).toContainText('Safe Guides: OFF');

  // 4. OG Image Maker (1200x630) + live HTML meta tag snippet
  await page.goto('/tools/og-image-maker/');
  await page.locator('#m72-headline-input').fill('Custom OG Card Title');
  await expect(page.getByTestId('m72-og-meta-code')).toContainText('og:title');
  await expect(page.getByTestId('m72-og-meta-code')).toContainText('Custom OG Card Title');

  // 5. Profile Picture Maker (800x800)
  await page.goto('/tools/profile-picture-maker/');
  const pfpDims = await page
    .getByTestId('m72-social-canvas')
    .evaluate((el: HTMLCanvasElement) => ({ w: el.width, h: el.height }));
  expect(pfpDims).toEqual({ w: 800, h: 800 });

  // 6. Social Image Resizer multi-preset grid + ZIP export
  await page.goto('/tools/social-image-resizer/');
  await expect(page.getByTestId('m72-resizer-grid')).toBeVisible();
  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('m72-resizer-zip-btn').click();
  const zipDownload = await downloadPromise;
  expect(zipDownload.suggestedFilename()).toContain('.zip');

  // 7. Social Copy Tools
  await page.goto('/tools/hashtag-formatter/');
  await page.locator('#m72-copy-input').fill('web_dev, JavaScript, webdev, #OpenSource');
  await expect(page.getByTestId('m72-copy-output')).toContainText('#webDev #javaScript #openSource');

  await page.goto('/tools/line-break-formatter/');
  await page.locator('#m72-copy-input').fill('First line\n\nSecond line');
  await expect(page.getByTestId('m72-copy-output')).toContainText('First line\n\u2063\nSecond line');

  await page.goto('/tools/caption-formatter/');
  await page.locator('#m72-copy-input').fill('- Item one\n- Item two');
  await expect(page.getByTestId('m72-copy-output')).toContainText('• Item one');

  await page.goto('/tools/social-character-counter/');
  await page.locator('#m72-counter-input').fill('Hello Jellykit');
  await expect(page.locator('[data-platform-id="x-post"]')).toContainText('14 / 280');

  await page.goto('/tools/thread-splitter/');
  await page.locator('#m72-thread-input').fill('First post content\n---\nSecond post content');
  await expect(page.getByTestId('m72-thread-post-1')).toContainText('1/2');
  await expect(page.getByTestId('m72-thread-post-2')).toContainText('2/2');

  // 8. Offline navigation after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/thread-splitter/');
  expect(offlineRes?.status()).toBe(200);
  await expect(page.getByTestId('m72-thread-posts')).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
