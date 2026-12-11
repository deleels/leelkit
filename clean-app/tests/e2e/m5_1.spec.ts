import { expect, test } from '@playwright/test';

const M51_SLUGS = [
  'area-converter',
  'bytes-converter',
  'dpi-calculator',
  'length-converter',
  'number-base-converter',
  'resolution-calculator',
  'speed-converter',
  'temperature-converter',
  'unit-converter',
  'volume-converter',
  'weight-converter'
] as const;

test('M5.1 serves all 11 utility converter routes HTTP 200 and processes real conversions offline', async ({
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

  // 1. Verify all 11 routes return HTTP 200 and render primary output
  for (const slug of M51_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.getByTestId('m51-primary-output')).toBeVisible();
  }

  // 2. Bytes converter: IEC GiB -> B and SI GB comparison
  await page.goto('/tools/bytes-converter/');
  await page.locator('#m51-unit-input').fill('2');
  await page.locator('#m51-from-unit').selectOption('GiB');
  await page.locator('#m51-to-unit').selectOption('MiB');
  await expect(page.getByTestId('m51-primary-output')).toContainText('2048');
  await expect(page.getByTestId('m51-comparison-grid')).toContainText('2.147483648 GB');

  // 3. Unit swap button on length-converter
  await page.goto('/tools/length-converter/');
  await page.locator('#m51-unit-input').fill('100');
  await page.locator('#m51-from-unit').selectOption('ft');
  await page.locator('#m51-to-unit').selectOption('m');
  await expect(page.getByTestId('m51-primary-output')).toContainText('30.48');
  await page.getByRole('button', { name: 'Swap units' }).click();
  await expect(page.getByTestId('m51-primary-output')).toContainText('328.083989501');

  // 4. Number base converter: BigInt base 16 -> base 10
  await page.goto('/tools/number-base-converter/');
  await page.locator('#m51-from-base').selectOption('16');
  await page.locator('#m51-to-base').selectOption('10');
  await page.locator('#m51-base-input').fill('FFFFFFFFFFFFFFFF');
  await expect(page.getByTestId('m51-primary-output')).toContainText('18446744073709551615');

  // 5. DPI calculator & Resolution calculator
  await page.goto('/tools/dpi-calculator/');
  await page.locator('#m51-width-px').fill('1920');
  await page.locator('#m51-height-px').fill('1080');
  await page.locator('#m51-diagonal-in').fill('24');
  await expect(page.getByTestId('m51-primary-output')).toContainText('91.79 PPI');
  await expect(page.getByTestId('m51-primary-output')).toContainText('16:9');

  await page.goto('/tools/resolution-calculator/');
  await page.locator('#m51-width-px').fill('3840');
  await page.locator('#m51-height-px').fill('2160');
  await page.locator('#m51-target-dpi').fill('300');
  await expect(page.getByTestId('m51-primary-output')).toContainText('8.29 MP');
  await expect(page.getByTestId('m51-primary-output')).toContainText('12.80 × 7.20 in');

  // 6. Offline check after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/temperature-converter/');
  expect(offlineRes?.status()).toBe(200);
  await page.locator('#m51-unit-input').fill('100');
  await expect(page.getByTestId('m51-primary-output')).toContainText('212');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
