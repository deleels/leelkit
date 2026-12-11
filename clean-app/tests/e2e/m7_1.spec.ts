import { expect, test } from '@playwright/test';

const M71_SLUGS = [
  'background-generator',
  'border-radius',
  'clamp-generator',
  'color-blindness-simulator',
  'color-tools',
  'contrast-checker',
  'css-blob-generator',
  'css-button-generator',
  'css-noise-generator',
  'css-pattern-generator',
  'css-shadow',
  'font-inspector',
  'font-pairing',
  'glassmorphism-generator',
  'golden-ratio',
  'gradient-generator',
  'grid-calculator',
  'mesh-gradient-generator',
  'neo-brutalism-generator',
  'neumorphism-generator',
  'noise-texture-generator',
  'palette-generator',
  'pattern-generator',
  'px-to-rem',
  'responsive-font-calculator',
  'spacing-calculator',
  'svg-inspector',
  'svg-optimizer',
  'svg-to-png',
  'svg-tools',
  'text-shadow-generator',
  'type-scale',
  'viewport-calculator'
] as const;

test('M7.1 serves all 33 design tool routes HTTP 200 and processes color, CSS, typography, font & SVG workflows offline', async ({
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

  // 1. Verify all 33 routes return HTTP 200 and mount interactive UI
  for (const slug of M71_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
  }

  // 2. Color Science: color-tools & contrast-checker
  await page.goto('/tools/color-tools/');
  await page.getByLabel('Color Input (Hex / RGB / HSL / OKLCH / CMYK)', { exact: true }).fill('#ff5c8a');
  await expect(page.getByTestId('m71-output')).toContainText('rgb(255, 92, 138)');
  await expect(page.getByTestId('m71-output')).toContainText('oklch(');

  await page.goto('/tools/contrast-checker/');
  await page.getByLabel('Foreground (Text)', { exact: true }).fill('#cccccc');
  await page.getByLabel('Background', { exact: true }).fill('#ffffff');
  await expect(page.getByTestId('m71-output')).toContainText('FAIL');
  await page.getByRole('button', { name: /Auto-Fix Text/ }).click();
  await expect(page.getByTestId('m71-output')).toContainText('PASS');

  // 3. CSS Generator: border-radius & css-blob-generator
  await page.goto('/tools/border-radius/');
  await expect(page.getByTestId('m71-output')).toContainText('border-radius:');

  await page.goto('/tools/css-blob-generator/');
  await page.getByRole('button', { name: 'Randomize Shape' }).click();
  await expect(page.getByTestId('m71-output')).toContainText('clip-path: path(');

  // 4. Typography & Local Font Inspector
  await page.goto('/tools/clamp-generator/');
  await expect(page.getByTestId('m71-output')).toContainText('clamp(');

  await page.goto('/tools/font-inspector/');
  await page.getByRole('button', { name: 'Load Sample Font' }).click();
  await expect(page.getByTestId('m71-output')).toContainText('Jellykit Sans Specimen');

  // 5. SVG Suite: sanitize, optimize, and inspect
  await page.goto('/tools/svg-optimizer/');
  await page.locator('#m71-svg-input').fill('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><!-- note --><script>alert(1)</script><circle cx="50.1234" cy="50" r="20" fill="#5b7cfa"/></svg>');
  await expect(page.getByTestId('m71-output')).not.toContainText('<script');
  await expect(page.getByTestId('m71-output')).toContainText('50.12');

  // 6. Offline verification after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/palette-generator/');
  expect(offlineRes?.status()).toBe(200);
  await expect(page.getByTestId('m71-output')).toContainText('--palette-1:');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
