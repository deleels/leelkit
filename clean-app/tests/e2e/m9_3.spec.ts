import { expect, test } from '@playwright/test';

const M93_SLUGS = [
  'pdf-change-password',
  'pdf-compress',
  'pdf-protect',
  'pdf-remove-metadata',
  'pdf-restrict',
  'pdf-unlock'
] as const;

test('M9.3 serves all 6 pdf compress and protect routes HTTP 200 and runs interactive flows offline', async ({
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

  // 1. All 6 routes return HTTP 200 and render cleanly
  for (const slug of M93_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
  }

  // 2. Protect PDF
  await page.goto('/tools/pdf-protect/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
  await page.getByRole('button', { name: 'Encrypt & Protect PDF', exact: true }).click();
  await expect(page.getByText('Encrypted (RC4-128)', { exact: true })).toBeVisible();

  // 3. Unlock PDF
  await page.goto('/tools/pdf-unlock/');
  await page.getByRole('button', { name: 'Load Sample Encrypted PDF', exact: true }).first().click();
  await page.getByRole('button', { name: 'Unlock PDF', exact: true }).click();
  await expect(page.getByText('Decrypted & Unlocked', { exact: true })).toBeVisible();

  // 4. Change Password
  await page.goto('/tools/pdf-change-password/');
  await page.getByRole('button', { name: 'Load Sample Encrypted PDF', exact: true }).first().click();
  await page.getByRole('button', { name: 'Change Password', exact: true }).click();
  await expect(page.getByText('Password Updated', { exact: true })).toBeVisible();

  // 5. Compress PDF (Lossless)
  await page.goto('/tools/pdf-compress/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
  await page.getByRole('button', { name: 'Lossless', exact: true }).click();
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await expect(page.getByText('Size Delta', { exact: true })).toBeVisible();

  // 6. Remove Metadata
  await page.goto('/tools/pdf-remove-metadata/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
  await page.getByRole('button', { name: 'Remove All Metadata', exact: true }).click();
  await expect(page.getByText(/Stripped \d+ field/)).toBeVisible();

  // 7. Offline verification after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/pdf-remove-metadata/');
  expect(offlineRes?.status()).toBe(200);
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
  await page.getByRole('button', { name: 'Remove All Metadata', exact: true }).click();
  await expect(page.getByText(/Stripped \d+ field/)).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
