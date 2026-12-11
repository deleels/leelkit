import { expect, test } from '@playwright/test';

const M102_SLUGS = [
  'gif-frames',
  'gif-maker-media',
  'mute-video',
  'screen-recorder',
  'video-compress',
  'video-converter',
  'video-crop',
  'video-frames',
  'video-inspector',
  'video-resize',
  'video-rotate',
  'video-speed',
  'video-thumbnails',
  'video-to-gif',
  'video-trim',
  'webcam-photo',
  'webcam-recorder'
] as const;

test('M10.2 serves all 17 video/GIF/capture tool routes HTTP 200 offline and runs local media flows', async ({
  page,
  context
}) => {
  test.setTimeout(120_000);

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

  // 1. Activate and claim Service Worker before going offline
  const warmRes = await page.goto('/tools/gif-frames/');
  expect(warmRes?.status()).toBe(200);
  await expect(page.locator('h1')).toBeVisible();
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });

  await context.setOffline(true);

  // 2. Every M10.2 route returns HTTP 200 offline and renders h1
  for (const slug of M102_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
  }

  // 3. GIF tools: gif-frames & gif-maker-media
  await page.goto('/tools/gif-frames/');
  await page.getByRole('button', { name: 'Load Sample GIF', exact: true }).click();
  await expect(page.getByTestId('gif-frames-gallery')).toContainText('#1');
  await expect(page.getByRole('button', { name: 'Download All PNGs (ZIP)', exact: true })).toBeVisible();

  await page.goto('/tools/gif-maker-media/');
  await page.getByRole('button', { name: 'Load Sample Frames', exact: true }).click();
  await expect(page.getByTestId('gif-maker-media-result')).toContainText('4 frames');
  await expect(page.getByRole('button', { name: /Download GIF/ })).toBeVisible();

  // 4. Video Inspector: MP4 + WebM container/box inspection
  await page.goto('/tools/video-inspector/');
  await page.getByRole('button', { name: 'Load Sample MP4', exact: true }).click();
  await expect(page.getByTestId('video-inspector-result')).toContainText('MP4 / ISOBMFF');
  await expect(page.getByTestId('video-inspector-result')).toContainText('1280×720');
  await page.getByRole('button', { name: 'Sample WebM', exact: true }).click();
  await expect(page.getByTestId('video-inspector-result')).toContainText('WebM / EBML');
  await expect(page.getByTestId('video-inspector-result')).toContainText('640×360');

  // 5. Video frame/thumbnail/GIF extraction from synthesized playable sample video
  await page.goto('/tools/video-frames/');
  await page.getByRole('button', { name: 'Load Sample Video', exact: true }).click();
  const extractBtn = page.getByRole('button', { name: 'Extract Frames', exact: true });
  await expect(extractBtn).toBeEnabled({ timeout: 15_000 });
  await extractBtn.click();
  await expect(page.getByTestId('video-frames-result')).toContainText('#1', { timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Download ZIP', exact: true })).toBeVisible();

  await page.goto('/tools/video-thumbnails/');
  await page.getByRole('button', { name: 'Load Sample Video', exact: true }).click();
  const sheetBtn = page.getByRole('button', { name: 'Generate Contact Sheet', exact: true });
  await expect(sheetBtn).toBeEnabled({ timeout: 15_000 });
  await sheetBtn.click();
  await expect(page.getByTestId('video-thumbnails-result')).toContainText('Contact Sheet', {
    timeout: 20_000
  });

  await page.goto('/tools/video-to-gif/');
  await page.getByRole('button', { name: 'Load Sample Video', exact: true }).click();
  const toGifBtn = page.getByRole('button', { name: 'Convert to GIF', exact: true });
  await expect(toGifBtn).toBeEnabled({ timeout: 15_000 });
  await toGifBtn.click();
  await expect(page.getByTestId('video-to-gif-result')).toContainText('frames', { timeout: 20_000 });

  // 6. Video transform workspace tools (sample load -> process -> downloadable output)
  const transformTools = [
    { slug: 'video-trim', action: 'Trim Video', testId: 'video-trim-result' },
    { slug: 'video-crop', action: 'Crop Video', testId: 'video-crop-result' },
    { slug: 'video-resize', action: 'Resize Video', testId: 'video-resize-result' },
    { slug: 'video-rotate', action: 'Rotate & Flip', testId: 'video-rotate-result' },
    { slug: 'video-speed', action: 'Apply Speed', testId: 'video-speed-result' },
    { slug: 'mute-video', action: 'Mute Video', testId: 'mute-video-result' },
    { slug: 'video-compress', action: 'Compress Video', testId: 'video-compress-result' },
    { slug: 'video-converter', action: 'Convert Video', testId: 'video-converter-result' }
  ] as const;

  for (const item of transformTools) {
    await page.goto(`/tools/${item.slug}/`);
    await page.getByRole('button', { name: 'Load Sample Video', exact: true }).click();
    const runBtn = page.getByRole('button', { name: item.action, exact: true });
    await expect(runBtn).toBeEnabled({ timeout: 15_000 });
    await runBtn.click();
    await expect(page.getByTestId(item.testId)).toBeVisible();
    await expect(page.getByRole('button', { name: /Download (WEBM|MP4)/ })).toBeVisible({
      timeout: 20_000
    });
  }

  // 7. Capture capability tools render cleanly offline
  await page.goto('/tools/screen-recorder/');
  await expect(page.getByTestId('screen-recorder-result')).toContainText('MediaDevices:');

  await page.goto('/tools/webcam-photo/');
  await expect(page.getByTestId('webcam-photo-result')).toContainText('MediaDevices:');

  await page.goto('/tools/webcam-recorder/');
  await expect(page.getByTestId('webcam-recorder-result')).toContainText('MediaRecorder:');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
