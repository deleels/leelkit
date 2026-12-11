import { expect, test } from '@playwright/test';

const M53_SLUGS = [
  'amount-in-words',
  'cagr-calculator',
  'compound-interest',
  'discount-calculator',
  'electricity-cost-calculator',
  'emi-calculator',
  'fuel-cost-calculator',
  'inflation-calculator',
  'loan-calculator',
  'mortgage-calculator',
  'rule-of-72',
  'savings-goal',
  'simple-interest',
  'sip-calculator',
  'split-bill',
  'tip-calculator',
  'unit-price',
  'vat-calculator'
] as const;

test('M5.3 serves all 18 finance & money calculator routes HTTP 200 and processes real calculations offline', async ({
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

  // 1. Verify all 18 routes return HTTP 200 and render primary output
  for (const slug of M53_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.getByTestId('m53-primary-output')).toBeVisible();
  }

  // 2. Amount in words: INR lakh/crore + paise and USD
  await page.goto('/tools/amount-in-words/');
  await page.locator('#m53-words-currency').selectOption('INR');
  await page.locator('#m53-words-amount').fill('125000.75');
  await expect(page.getByTestId('m53-primary-output')).toContainText(
    'One Lakh Twenty-Five Thousand Rupees And Seventy-Five Paise Only'
  );

  // 3. Loan calculator: compute + amortization schedule + CSV download
  await page.goto('/tools/loan-calculator/');
  await page.locator('#m53-loan-principal').fill('100000');
  await page.locator('#m53-loan-rate').fill('6');
  await page.locator('#m53-loan-term').fill('10');
  await expect(page.getByTestId('m53-primary-output')).toContainText('$1,110.21');
  await expect(page.getByTestId('m53-schedule-card')).toBeVisible();
  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('m53-export-csv').click()
  ]);
  expect(csvDownload.suggestedFilename()).toContain('loan-calculator');

  // 4. VAT calculator: add & remove VAT
  await page.goto('/tools/vat-calculator/');
  await page.locator('#m53-vat-amount').fill('200');
  await page.locator('#m53-vat-rate').fill('20');
  await expect(page.getByTestId('m53-primary-output')).toContainText('$240.00');
  await page.getByRole('button', { name: 'Remove VAT (Gross → Net)' }).click();
  await page.locator('#m53-vat-amount').fill('240');
  await expect(page.getByTestId('m53-primary-output')).toContainText('$200.00');

  // 5. Offline check after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/compound-interest/');
  expect(offlineRes?.status()).toBe(200);
  await page.locator('#m53-ci-principal').fill('10000');
  await page.locator('#m53-ci-contrib').fill('0');
  await page.locator('#m53-ci-rate').fill('10');
  await page.locator('#m53-ci-years').fill('2');
  await page.locator('#m53-ci-freq').selectOption('annually');
  await expect(page.getByTestId('m53-primary-output')).toContainText('$12,100.00');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
