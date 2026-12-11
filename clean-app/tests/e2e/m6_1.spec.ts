import { expect, test } from '@playwright/test';

const M61_SLUGS = [
  'csv-analyzer',
  'csv-chart',
  'csv-cleaner',
  'csv-delimiter-converter',
  'csv-duplicates',
  'csv-formatter',
  'csv-merge-columns',
  'csv-missing',
  'csv-sort-filter',
  'csv-split-column',
  'csv-studio',
  'csv-to-json',
  'csv-to-tsv',
  'csv-validator',
  'json-diff',
  'json-formatter',
  'json-schema',
  'json-studio',
  'json-to-csv',
  'json-validator',
  'json-viewer',
  'percentile-calculator',
  'standard-deviation',
  'statistics-calculator',
  'tsv-to-csv'
] as const;

test('M6.1 serves all 25 data tool routes HTTP 200 and processes real input-to-output offline', async ({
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

  // 1. Verify all 25 tool routes return HTTP 200 and mount without error
  for (const slug of M61_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('main')).toBeVisible();
  }

  // 2. Verify 3-column JSON workbench tabs & inspector
  await page.goto('/tools/json-studio/');
  await expect(page.getByLabel('Document Inspector')).toContainText('DOCUMENT');
  await page.locator('#m61-input').fill('{"hello":"world","n":42}');
  await page.getByRole('tab', { name: 'YAML' }).click();
  await expect(page.getByTestId('m61-output')).toContainText('hello: world');
  await page.getByRole('tab', { name: 'Tree' }).click();
  await expect(page.getByTestId('m61-output')).toContainText('"hello"');

  // 3. Verify CSV Studio workbench
  await page.goto('/tools/csv-studio/');
  await page.getByRole('tab', { name: 'JSON' }).click();
  await expect(page.getByTestId('m61-output')).toContainText('"Ada Lovelace"');

  // 4. Verify CSV to JSON & CSV Chart
  await page.goto('/tools/csv-to-json/');
  await page.locator('#m61-input').fill('id,name\n1,Ada\n2,Alan');
  await expect(page.getByTestId('m61-output')).toContainText('"name": "Ada"');

  await page.goto('/tools/csv-chart/');
  await expect(page.locator('svg[role="img"]')).toBeVisible();

  // 5. Verify JSON Diff & JSON Schema
  await page.goto('/tools/json-diff/');
  await page.locator('#m61-input').fill('{"a":1,"b":2}');
  await page.locator('#m61-secondary-input').fill('{"a":1,"b":3}');
  await expect(page.getByTestId('m61-output')).toContainText('$.b');

  await page.goto('/tools/json-schema/');
  await page.getByRole('button', { name: 'Load Sample' }).click();
  await expect(page.getByRole('status')).toContainText('Valid against JSON Schema');

  // 6. Verify Statistics & Standard Deviation
  await page.goto('/tools/standard-deviation/');
  await page.locator('#m61-input').fill('2, 4, 4, 4, 5, 5, 7, 9');
  await expect(page.getByTestId('m61-output')).toContainText('5');

  // 7. Offline navigation check
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/percentile-calculator/');
  expect(offlineRes?.status()).toBe(200);
  await page.locator('#m61-input').fill('10, 20, 30, 40, 50');
  await expect(page.getByTestId('m61-output')).toContainText('P50');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
