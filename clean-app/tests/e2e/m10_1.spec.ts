import { expect, test } from '@playwright/test';

const M101_SLUGS = [
  'audio-converter',
  'audio-fade',
  'audio-inspector',
  'audio-joiner',
  'audio-pitch',
  'audio-spectrogram',
  'audio-speed',
  'audio-tempo',
  'audio-trimmer',
  'audio-volume',
  'audio-waveform',
  'binaural-beats',
  'dtmf-generator',
  'extract-audio',
  'frequency-sweep',
  'metronome',
  'noise-generator',
  'normalize-audio',
  'remove-silence',
  'reverse-audio',
  'stereo-to-mono',
  'tone-generator',
  'voice-recorder'
] as const;

test('M10.1 serves all 23 audio tool routes HTTP 200 offline and runs local DSP & synth flows', async ({
  page,
  context
}) => {
  test.setTimeout(90_000);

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
  const warmRes = await page.goto('/tools/audio-trimmer/');
  expect(warmRes?.status()).toBe(200);
  await expect(page.locator('h1')).toBeVisible();
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });

  await context.setOffline(true);

  // 2. Every M10.1 route returns HTTP 200 offline and renders h1
  for (const slug of M101_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
  }

  // 3. Interactive sample-load -> process -> output flows for file-based editors & DSP tools
  await page.goto('/tools/audio-trimmer/');
  await page.getByRole('button', { name: 'Load Sample Audio', exact: true }).click();
  await expect(page.getByTestId('audio-source-info')).toBeVisible();
  await page.getByRole('button', { name: 'Trim Audio', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  await page.goto('/tools/audio-joiner/');
  await page.getByRole('button', { name: 'Load Sample Audio', exact: true }).click();
  await expect(page.getByTestId('joiner-track-list')).toBeVisible();
  await page.getByRole('button', { name: /Join Tracks \(2\)/ }).click();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  await page.goto('/tools/audio-fade/');
  await page.getByRole('button', { name: 'Load Sample Audio', exact: true }).click();
  await page.getByRole('button', { name: 'Apply Fade', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  await page.goto('/tools/audio-volume/');
  await page.getByRole('button', { name: 'Load Sample Audio', exact: true }).click();
  await page.getByRole('button', { name: 'Apply Volume', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  await page.goto('/tools/normalize-audio/');
  await page.getByRole('button', { name: 'Load Sample Audio', exact: true }).click();
  await page.getByRole('button', { name: 'Normalize Audio', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  await page.goto('/tools/remove-silence/');
  await page.getByRole('button', { name: 'Load Sample Audio', exact: true }).click();
  await page.getByRole('button', { name: 'Remove Silence', exact: true }).click();
  await expect(page.getByTestId('silence-stats')).toBeVisible();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  await page.goto('/tools/reverse-audio/');
  await page.getByRole('button', { name: 'Load Sample Audio', exact: true }).click();
  await page.getByRole('button', { name: 'Reverse Audio', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  await page.goto('/tools/stereo-to-mono/');
  await page.getByRole('button', { name: 'Load Sample Audio', exact: true }).click();
  await page.getByRole('button', { name: 'Convert to Mono', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toContainText('1 ch');

  await page.goto('/tools/audio-converter/');
  await page.getByRole('button', { name: 'Load Sample Audio', exact: true }).click();
  await page.getByRole('button', { name: 'Convert Audio', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  await page.goto('/tools/audio-inspector/');
  await page.getByRole('button', { name: 'Load Sample Audio', exact: true }).click();
  await expect(page.getByTestId('audio-inspector-panel')).toContainText('RIFF/WAVE');

  await page.goto('/tools/audio-pitch/');
  await page.getByRole('button', { name: 'Load Sample Audio', exact: true }).click();
  await page.getByRole('button', { name: 'Apply Pitch Shift', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  await page.goto('/tools/audio-speed/');
  await page.getByRole('button', { name: 'Load Sample Audio', exact: true }).click();
  await page.getByRole('button', { name: 'Change Speed', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  await page.goto('/tools/audio-tempo/');
  await page.getByRole('button', { name: 'Load Sample Audio', exact: true }).click();
  await page.getByRole('button', { name: 'Stretch Tempo (Preserve Pitch)', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  await page.goto('/tools/audio-spectrogram/');
  await page.getByRole('button', { name: 'Load Sample Audio', exact: true }).click();
  await expect(page.getByTestId('spectrogram-panel')).toBeVisible();

  await page.goto('/tools/audio-waveform/');
  await page.getByRole('button', { name: 'Load Sample Audio', exact: true }).click();
  await expect(page.getByTestId('waveform-render-panel')).toBeVisible();

  await page.goto('/tools/extract-audio/');
  await page.getByRole('button', { name: 'Load Sample Media', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  await page.goto('/tools/voice-recorder/');
  await page.getByRole('button', { name: 'Load Sample Recording', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  // 4. Signal & synthesis tools
  await page.goto('/tools/tone-generator/');
  await page.getByRole('button', { name: 'Render WAV', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  await page.goto('/tools/binaural-beats/');
  await page.getByRole('button', { name: 'Render Binaural WAV', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toContainText('2 ch');

  await page.goto('/tools/dtmf-generator/');
  await page.getByRole('button', { name: 'Render WAV', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  await page.goto('/tools/frequency-sweep/');
  await page.getByRole('button', { name: 'Render Sweep WAV', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  await page.goto('/tools/noise-generator/');
  await page.getByRole('button', { name: 'Render Noise WAV', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  await page.goto('/tools/metronome/');
  await expect(page.getByTestId('metronome-beats')).toBeVisible();
  await page.getByRole('button', { name: 'Render Click Track WAV', exact: true }).click();
  await expect(page.getByTestId('audio-output-result')).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
