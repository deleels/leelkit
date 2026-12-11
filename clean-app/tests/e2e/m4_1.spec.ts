import { expect, test } from '@playwright/test';

const M41_SLUGS = [
  'ascii-converter',
  'ascii-table',
  'base32-encoder',
  'base64',
  'base64-decode',
  'binary-converter',
  'code-point-converter',
  'hex-decoder',
  'hex-encoder',
  'html-decode',
  'html-entities',
  'morse-code',
  'octal-converter',
  'rot13',
  'unicode-converter',
  'unicode-inspector',
  'url-decoder',
  'url-encoder'
] as const;

test('M4.1 serves all 18 developer tool routes HTTP 200 and processes real input-to-output offline', async ({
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

  // 1. Verify all 18 M4.1 tool routes return HTTP 200 and render interactive UI
  for (const slug of M41_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    if (slug === 'ascii-table') {
      await expect(page.getByLabel('Filter ASCII table')).toBeVisible();
    } else if (slug === 'unicode-inspector') {
      await expect(page.locator('#unicode-inspect-input')).toBeVisible();
    } else {
      await expect(page.locator('#m41-input')).toBeVisible();
      await expect(page.locator('#m41-output')).toBeVisible();
    }
  }

  // 2. Verify real input -> output transformations across representative M4.1 tools
  await page.goto('/tools/base64/');
  await page.locator('#m41-input').fill('Hello 🌍');
  await expect(page.locator('#m41-output')).toHaveValue('SGVsbG8g8J+MjQ==');
  await page.getByLabel('URL-safe (-_)').check();
  await page.getByLabel('No padding (=)').check();
  await expect(page.locator('#m41-output')).toHaveValue('SGVsbG8g8J-MjQ');

  await page.goto('/tools/base64-decode/');
  await page.locator('#m41-input').fill('SGVsbG8g8J+MjQ==');
  await expect(page.locator('#m41-output')).toHaveValue('Hello 🌍');
  await page.locator('#m41-input').fill('!!!');
  await expect(page.getByRole('alert')).toContainText('Invalid Base64 characters');

  await page.goto('/tools/url-encoder/');
  await page.locator('#m41-input').fill('hello world & café=🌍');
  await expect(page.locator('#m41-output')).toHaveValue('hello%20world%20%26%20caf%C3%A9%3D%F0%9F%8C%8D');
  await page.getByLabel('Space as +').check();
  await expect(page.locator('#m41-output')).toHaveValue('hello+world+%26+caf%C3%A9%3D%F0%9F%8C%8D');

  await page.goto('/tools/ascii-table/');
  await expect(page.locator('tbody tr')).toHaveCount(128);
  await page.getByLabel('Filter ASCII table').fill('Latin Capital Letter A');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody')).toContainText('0x41');
  await expect(page.locator('tbody')).toContainText('65');
  await page.getByLabel('Filter ASCII table').fill('');
  await page.getByRole('button', { name: 'Digit', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(10);

  await page.goto('/tools/unicode-inspector/');
  await page.locator('#unicode-inspect-input').fill('A🌍');
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await expect(page.locator('tbody')).toContainText('U+0041');
  await expect(page.locator('tbody')).toContainText('Basic Latin');
  await expect(page.locator('tbody')).toContainText('U+1F30D');
  await expect(page.locator('tbody')).toContainText('F0 9F 8C 8D');
  await expect(page.locator('tbody')).toContainText('Emoji & Pictographs');
  await page.getByLabel('Search Unicode symbol reference').fill('Euro');
  await expect(page.getByRole('button', { name: /Euro Sign/ })).toBeVisible();

  await page.goto('/tools/morse-code/');
  await page.locator('#m41-input').fill('SOS JELLYKIT');
  await expect(page.locator('#m41-output')).toHaveValue('... --- ... / .--- . .-.. .-.. -.-- -.- .. -');
  await page.getByRole('button', { name: 'Swap' }).click();
  await expect(page.locator('#m41-output')).toHaveValue('SOS JELLYKIT');

  await page.goto('/tools/rot13/');
  await page.locator('#m41-input').fill('Hello, Secret World 123!');
  await expect(page.locator('#m41-output')).toHaveValue('Uryyb, Frperg Jbeyq 123!');
  await page.getByRole('button', { name: 'Swap' }).click();
  await expect(page.locator('#m41-output')).toHaveValue('Hello, Secret World 123!');

  await page.goto('/tools/hex-encoder/');
  await page.locator('#m41-input').fill('Aj');
  await expect(page.locator('#m41-output')).toHaveValue('41 6a');
  await page.getByLabel('Hex separator').selectOption('prefix');
  await page.getByLabel('Uppercase').check();
  await expect(page.locator('#m41-output')).toHaveValue('0x41 0x6A');

  // 3. Offline check after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/base64/');
  expect(offlineRes?.status()).toBe(200);
  await page.locator('#m41-input').fill('Offline M4.1');
  await expect(page.locator('#m41-output')).toHaveValue('T2ZmbGluZSBNNC4x');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
