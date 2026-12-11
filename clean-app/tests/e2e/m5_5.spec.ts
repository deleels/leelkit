import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const M55_SLUGS = [
  'bill-generator',
  'break-even-calculator',
  'commission-calculator',
  'conversion-rate',
  'cpc-calculator',
  'cpm-calculator',
  'credit-note',
  'ctr-calculator',
  'expense-report',
  'freelance-rate-calculator',
  'invoice-generator',
  'invoice-hours',
  'markup-calculator',
  'packing-slip',
  'profit-margin',
  'proforma-invoice',
  'purchase-order',
  'quote-generator',
  'receipt-generator',
  'revenue-calculator',
  'roas-calculator',
  'roi-calculator',
  'salary-calculator'
] as const;

test('M5.5 serves all 23 business tools HTTP 200, calculates accurately, and generates valid PDFs offline', async ({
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

  // 1. Verify all 23 routes return HTTP 200 and render primary output
  for (const slug of M55_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.getByTestId('m55-primary-output')).toBeVisible();
  }

  // 2. Break-Even Calculator: calculation + CSV download
  await page.goto('/tools/break-even-calculator/');
  await expect(page.locator('#m55-be-fixed')).toBeVisible();
  await page.locator('#m55-be-fixed').fill('10000');
  await page.locator('#m55-be-var').fill('30');
  await page.locator('#m55-be-price').fill('50');
  await expect(page.getByTestId('m55-primary-output')).toContainText('500 units');
  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('m55-export-csv').click()
  ]);
  expect(csvDownload.suggestedFilename()).toContain('.csv');

  // 3. ROAS Calculator
  await page.goto('/tools/roas-calculator/');
  await expect(page.locator('#m55-roas-spend')).toBeVisible();
  await page.locator('#m55-roas-spend').fill('2000');
  await page.locator('#m55-roas-rev').fill('10000');
  await expect(page.getByTestId('m55-primary-output')).toContainText('5.00x');

  // 4. Invoice Generator: live A4 preview + add line item + genuine PDF download (%PDF-)
  await page.goto('/tools/invoice-generator/');
  await expect(page.getByTestId('m55-a4-preview')).toBeVisible();
  await expect(page.locator('#m55-doc-number')).toBeVisible();
  await page.locator('#m55-doc-number').fill('INV-E2E-900');
  await expect(page.getByTestId('m55-a4-preview')).toContainText('INV-E2E-900');

  await expect(page.getByTestId('m55-add-item')).toBeVisible();
  await page.getByTestId('m55-add-item').click();
  await expect(page.locator('#m55-item-desc-2')).toBeVisible();
  await page.locator('#m55-item-desc-2').fill('Custom QA Audit');
  await expect(page.getByTestId('m55-a4-preview')).toContainText('Custom QA Audit');

  await expect(page.getByTestId('m55-download-pdf')).toBeVisible();
  const [pdfDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('m55-download-pdf').click()
  ]);
  expect(pdfDownload.suggestedFilename()).toBe('invoice-generator-INV-E2E-900.pdf');
  const pdfPath = await pdfDownload.path();
  expect(pdfPath).toBeTruthy();
  if (pdfPath) {
    const header = readFileSync(pdfPath).subarray(0, 5).toString('ascii');
    expect(header).toBe('%PDF-');
  }

  // 5. Offline navigation & interaction check after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);

  const offlineRes = await page.goto('/tools/profit-margin/');
  expect(offlineRes?.status()).toBe(200);
  await expect(page.locator('#m55-pm-cost')).toBeVisible();
  await page.locator('#m55-pm-cost').fill('60');
  await page.locator('#m55-pm-rev').fill('100');
  await expect(page.getByTestId('m55-primary-output')).toContainText('40.00%');

  const offlineDocRes = await page.goto('/tools/quote-generator/');
  expect(offlineDocRes?.status()).toBe(200);
  await expect(page.getByTestId('m55-a4-preview')).toBeVisible();
  await expect(page.getByTestId('m55-download-pdf')).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
