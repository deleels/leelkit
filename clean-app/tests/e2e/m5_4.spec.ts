import { expect, test } from '@playwright/test';
import QRCode from 'qrcode';

const M54_SLUGS = [
  'add-days',
  'age-calculator',
  'barcode-generator',
  'countdown-timer',
  'date-difference',
  'dice-roller',
  'duration-calculator',
  'ean-barcode',
  'iso-8601-formatter',
  'pomodoro-timer',
  'qr-generator',
  'qr-scanner',
  'random-color',
  'random-name',
  'random-number',
  'random-picker',
  'relative-time',
  'stopwatch',
  'time-calculator',
  'timer',
  'timezone-converter',
  'unix-timestamp',
  'upc-barcode',
  'vcard-qr',
  'week-number',
  'wifi-qr',
  'working-days',
  'world-clock'
] as const;

test('M5.4 serves all 28 date, timer, QR/barcode & randomizer tools HTTP 200 and processes offline', async ({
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

  // 1. All 28 routes return HTTP 200 and render primary output
  for (const slug of M54_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.getByTestId('m54-primary-output')).toBeVisible();
  }

  // 2. Date/time tools: add-days, week-number, working-days, timezone-converter
  await page.goto('/tools/add-days/');
  const startDateInput = page.locator('#m54-start-date');
  await expect(startDateInput).toBeVisible();
  await startDateInput.fill('2026-01-01');
  await page.locator('#m54-add-days').fill('10');
  await expect(page.getByTestId('m54-primary-output')).toContainText('2026-01-11');

  await page.goto('/tools/week-number/');
  const weekDate = page.locator('#m54-week-date');
  await expect(weekDate).toBeVisible();
  await weekDate.fill('2020-12-31');
  await expect(page.getByTestId('m54-primary-output')).toContainText('Week 53');

  await page.goto('/tools/working-days/');
  await expect(page.locator('#m54-range-start')).toBeVisible();
  await page.locator('#m54-range-start').fill('2026-01-01');
  await page.locator('#m54-range-end').fill('2026-01-10');
  await page.locator('#m54-holidays').fill('2026-01-01');
  await expect(page.getByTestId('m54-primary-output')).toContainText('6 working days');

  await page.goto('/tools/timezone-converter/');
  await expect(page.locator('#m54-tz-dt')).toBeVisible();
  await page.locator('#m54-tz-dt').fill('2026-07-01T12:00');
  await page.locator('#m54-from-tz').selectOption('America/New_York');
  await page.locator('#m54-to-tz').selectOption('UTC');
  await expect(page.getByTestId('m54-primary-output')).toContainText('16:00:00');

  // 3. Timers: timer & stopwatch
  await page.goto('/tools/timer/');
  const threeMinBtn = page.getByRole('button', { name: '3 min', exact: true });
  await expect(threeMinBtn).toBeVisible();
  await threeMinBtn.click();
  await expect(page.getByTestId('m54-primary-output')).toContainText('03:00');

  await page.goto('/tools/stopwatch/');
  const startBtn = page.getByRole('button', { name: 'Start', exact: true });
  await expect(startBtn).toBeVisible();
  await startBtn.click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Lap', exact: true }).click();
  await expect(page.getByText('Lap #1')).toBeVisible();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();

  // 4. QR & Barcodes: qr-generator, ean-barcode, upc-barcode, qr-scanner
  await page.goto('/tools/qr-generator/');
  await expect(page.locator('#m54-qr-text')).toBeVisible();
  await page.locator('#m54-qr-text').fill('https://jellykitsite.github.io/m54-test');
  await expect(page.getByTestId('m54-primary-output').locator('img')).toBeVisible();

  await page.goto('/tools/ean-barcode/');
  await expect(page.locator('#m54-ean-input')).toBeVisible();
  await page.locator('#m54-ean-input').fill('590123412345');
  await expect(page.getByTestId('m54-primary-output')).toContainText('5901234123457');
  await expect(page.getByTestId('m54-primary-output')).toContainText('Check Digit: 7');

  await page.goto('/tools/upc-barcode/');
  await expect(page.locator('#m54-upc-input')).toBeVisible();
  await page.locator('#m54-upc-input').fill('03600029145');
  await expect(page.getByTestId('m54-primary-output')).toContainText('036000291452');

  // Generate a real PNG QR code buffer in Node and upload it to qr-scanner
  const qrPngBuffer = await QRCode.toBuffer('JELLYKIT-QR-ROUNDTRIP-OK', {
    type: 'png',
    width: 240,
    margin: 4
  });
  await page.goto('/tools/qr-scanner/');
  const qrInput = page.locator('#m54-qr-upload');
  await qrInput.setInputFiles({
    name: 'test-qr.png',
    mimeType: 'image/png',
    buffer: qrPngBuffer
  });
  await expect(page.getByTestId('m54-primary-output')).toContainText('JELLYKIT-QR-ROUNDTRIP-OK');

  // 5. Randomizers: dice-roller
  await page.goto('/tools/dice-roller/');
  const rollBtn = page.getByRole('button', { name: 'Roll Dice', exact: true });
  await expect(rollBtn).toBeVisible();
  await page.locator('#m54-dice-expr').fill('4d6+2');
  await rollBtn.click();
  await expect(page.getByTestId('m54-primary-output')).toContainText('4d6+2');

  // 6. Offline check after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/unix-timestamp/');
  expect(offlineRes?.status()).toBe(200);
  await expect(page.locator('#m54-unix-input')).toBeVisible();
  await page.locator('#m54-unix-input').fill('1765121400');
  await expect(page.getByTestId('m54-primary-output')).toContainText('2025-12-07T15:30:00.000Z');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
