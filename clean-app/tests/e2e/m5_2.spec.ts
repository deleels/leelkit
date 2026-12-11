import { expect, test } from '@playwright/test';

const M52_SLUGS = [
  'aspect-ratio',
  'average-calculator',
  'bmi-calculator',
  'calorie-calculator',
  'exponent-calculator',
  'factorial-calculator',
  'fraction-calculator',
  'gcd-lcm',
  'logarithm-calculator',
  'modulo-calculator',
  'number-to-words',
  'pace-calculator',
  'percentage-calculator',
  'percentage-change',
  'prime-checker',
  'proportion-calculator',
  'quadratic-solver',
  'ratio-calculator',
  'roman-numerals',
  'scientific-calculator',
  'scientific-calculator-pro',
  'weighted-average'
] as const;

test('M5.2 serves all 22 calculator routes HTTP 200 and processes math/health tools offline', async ({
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

  // 1. Verify all 22 routes return HTTP 200 and render primary output
  for (const slug of M52_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.getByTestId('m52-primary-output')).toBeVisible();
  }

  // 2. Scientific Calculator Pro: DEG/RAD + tape + memory
  await page.goto('/tools/scientific-calculator-pro/');
  await page.locator('#m52-expr-input').fill('sin(30) + 2^3');
  await expect(page.getByTestId('m52-primary-output')).toContainText('8.5');
  await page.getByRole('button', { name: '=', exact: true }).click();
  await expect(page.getByLabel('History tape')).toContainText('8.5');
  await page.getByRole('button', { name: 'RAD', exact: true }).click();
  await page.locator('#m52-expr-input').fill('sin(pi / 2)');
  await expect(page.getByTestId('m52-primary-output')).toContainText('1');

  // 3. Factorial Calculator: BigInt 100!
  await page.goto('/tools/factorial-calculator/');
  await page.locator('#m52-fact-n').fill('100');
  await expect(page.getByTestId('m52-primary-output')).toContainText('158 digits');
  await expect(page.getByTestId('m52-primary-output')).toContainText('24');

  // 4. Quadratic Solver: complex conjugate roots
  await page.goto('/tools/quadratic-solver/');
  await page.locator('#m52-quad-a').fill('1');
  await page.locator('#m52-quad-b').fill('2');
  await page.locator('#m52-quad-c').fill('5');
  await expect(page.getByTestId('m52-primary-output')).toContainText('-1 + 2i');
  await expect(page.getByTestId('m52-primary-output')).toContainText('-1 - 2i');

  // 5. Prime Checker & Roman Numerals & Number to Words
  await page.goto('/tools/prime-checker/');
  await page.locator('#m52-prime-input').fill('360');
  await expect(page.getByTestId('m52-primary-output')).toContainText('Composite');
  await expect(page.getByTestId('m52-primary-output')).toContainText('2^3 × 3^2 × 5');

  await page.goto('/tools/roman-numerals/');
  await page.locator('#m52-roman-input').fill('1994');
  await expect(page.getByTestId('m52-primary-output')).toContainText('MCMXCIV');

  await page.goto('/tools/number-to-words/');
  await page.locator('#m52-words-input').fill('2026');
  await expect(page.getByTestId('m52-primary-output')).toContainText('two thousand twenty-six');

  // 6. Offline check after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/bmi-calculator/');
  expect(offlineRes?.status()).toBe(200);
  await page.locator('#m52-weight').fill('70');
  await page.locator('#m52-height-cm').fill('175');
  await expect(page.getByTestId('m52-primary-output')).toContainText('22.9');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
