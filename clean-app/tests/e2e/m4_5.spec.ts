import { expect, test } from '@playwright/test';

const M45_SLUGS = [
  'browser-info',
  'code-to-image',
  'css-playground',
  'html-playground',
  'javascript-playground',
  'keyboard-tester',
  'mock-csv',
  'mock-data-generator',
  'mock-json',
  'user-agent'
] as const;

test('M4.5 serves all 10 developer tool routes HTTP 200 and executes locally offline', async ({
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

  // 1. All 10 routes load HTTP 200 cleanly
  for (const slug of M45_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
  }

  // 2. HTML Playground sandboxed iframe renders without allow-same-origin
  await page.goto('/tools/html-playground/');
  const htmlFrame = page.locator('iframe[data-testid="m45-playground-iframe"]');
  await expect(htmlFrame).toHaveAttribute('sandbox', 'allow-scripts');
  await page.locator('#m45-playground-editor').fill('<h2 id="probe">Sandboxed HTML OK</h2>');
  await page.getByRole('button', { name: 'Run Preview' }).click();
  await expect(page.frameLocator('iframe[data-testid="m45-playground-iframe"]').locator('#probe')).toHaveText(
    'Sandboxed HTML OK'
  );

  // 3. CSS Playground renders styled output in sandboxed iframe
  await page.goto('/tools/css-playground/');
  const cssFrame = page.locator('iframe[data-testid="m45-playground-iframe"]');
  await expect(cssFrame).toHaveAttribute('sandbox', 'allow-scripts');
  await expect(page.frameLocator('iframe[data-testid="m45-playground-iframe"]').locator('h2').first()).toBeVisible();

  // 4. JavaScript Playground captures console.log + return value in sandbox & parent console
  await page.goto('/tools/javascript-playground/');
  await page.locator('#m45-playground-editor').fill('console.log("m45-log-ok"); return 6 * 7;');
  await page.getByRole('button', { name: 'Run Preview' }).click();
  await expect(page.getByTestId('m45-playground-console')).toContainText('m45-log-ok');
  await expect(page.getByTestId('m45-playground-console')).toContainText('42');
  await expect(
    page.frameLocator('iframe[data-testid="m45-playground-iframe"]').locator('#jk-console-output')
  ).toContainText('m45-log-ok');

  // 5. Code to Image renders non-empty canvas
  await page.goto('/tools/code-to-image/');
  await expect(page.locator('#m45-code-input')).toBeVisible();
  await page.locator('#m45-code-input').fill('export const ok = true;');
  await expect(page.getByTestId('m45-code-canvas')).toBeVisible();
  await expect(async () => {
    const pngSize = await page
      .getByTestId('m45-code-canvas')
      .evaluate((el: HTMLCanvasElement) => (el.width > 0 ? el.toDataURL('image/png').length : 0));
    expect(pngSize).toBeGreaterThan(500);
  }).toPass();

  // 6. Mock Data / JSON / CSV generators
  await page.goto('/tools/mock-json/');
  await expect(page.getByTestId('m45-mock-output')).toContainText('"full_name"');

  await page.goto('/tools/mock-csv/');
  await expect(page.getByTestId('m45-mock-output')).toContainText('id,full_name,email');

  await page.goto('/tools/mock-data-generator/');
  await expect(page.getByLabel('Row count')).toBeVisible();
  await page.getByLabel('Row count').fill('3');
  await expect(page.getByTestId('m45-mock-output')).toContainText('"id": 3');
  await expect(page.getByTestId('m45-mock-output')).not.toContainText('"id": 4');

  // 7. Keyboard tester, Browser Info & User-Agent
  await page.goto('/tools/keyboard-tester/');
  await expect(page.getByTestId('m45-key-inspector')).toBeVisible();
  await expect(page.getByTestId('m45-keyboard-grid')).toBeVisible();
  await page.keyboard.press('KeyK');
  await expect(page.getByTestId('m45-key-inspector')).toContainText('KeyK');

  await page.goto('/tools/browser-info/');
  await expect(page.getByTestId('m45-browser-info')).toContainText('WebAssembly');

  await page.goto('/tools/user-agent/');
  await page.getByRole('button', { name: 'Safari (iPhone)' }).click();
  await expect(page.getByTestId('m45-ua-output')).toContainText('Safari');
  await expect(page.getByTestId('m45-ua-output')).toContainText('iOS');

  // 8. Offline check after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/mock-csv/');
  expect(offlineRes?.status()).toBe(200);
  await expect(page.getByTestId('m45-mock-output')).toContainText('id,full_name,email');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
