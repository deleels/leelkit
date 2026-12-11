import { expect, test } from '@playwright/test';

const M62_SLUGS = [
  'decrypt-file',
  'decrypt-text',
  'encrypt-file',
  'encrypt-text',
  'exif-remover',
  'exif-viewer',
  'file-hash',
  'jwt-inspect',
  'key-pair-generator',
  'passphrase-generator',
  'password-generator',
  'pin-generator',
  'random-base64',
  'random-hex',
  'random-string',
  'rsa-key-generator',
  'secret-generator',
  'ssh-key-generator',
  'text-redactor',
  'totp-generator'
] as const;

test('M6.2 serves all 20 security tool routes HTTP 200 and processes crypto/privacy operations offline', async ({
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

  for (const slug of M62_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
  }

  // Encrypt text -> Decrypt text roundtrip
  await page.goto('/tools/encrypt-text/');
  await page.getByRole('textbox', { name: 'Plaintext to encrypt', exact: true }).fill('Local Vault 2026');
  await page.locator('#encrypt-text-password').fill('strong-passphrase-99');
  await page.getByRole('button', { name: 'Encrypt Text', exact: true }).click();
  await expect(page.getByTestId('encrypt-text-output')).not.toHaveValue('');
  const encryptedEnvelope = await page.getByTestId('encrypt-text-output').inputValue();

  await page.goto('/tools/decrypt-text/');
  await page.getByRole('textbox', { name: 'Encrypted ciphertext to decrypt', exact: true }).fill(encryptedEnvelope);
  await page.locator('#decrypt-text-password').fill('strong-passphrase-99');
  await page.getByRole('button', { name: 'Decrypt Text', exact: true }).click();
  await expect(page.getByTestId('decrypt-text-output')).toHaveValue('Local Vault 2026');

  // RSA Key Generator
  await page.goto('/tools/rsa-key-generator/');
  await page.getByRole('button', { name: 'Generate RSA Keys', exact: true }).click();
  await expect(page.getByTestId('public-pem-output')).toContainText('BEGIN PUBLIC KEY');
  await expect(page.getByTestId('ssh-fingerprint')).toContainText('SHA256:');

  // TOTP Generator
  await page.goto('/tools/totp-generator/');
  await expect(page.getByTestId('totp-code-output')).toHaveText(/^\d{6}$/);
  await expect(page.getByTestId('totp-qr-img')).toBeVisible();

  // Text Redactor + ReDoS guard
  await page.goto('/tools/text-redactor/');
  await expect(page.getByTestId('redacted-output')).toContainText('[REDACTED:EMAIL]');
  await page.getByRole('textbox', { name: 'Custom redaction regex', exact: true }).fill('(a+)+');
  await expect(page.getByRole('alert')).toContainText('nested quantifier');

  // Password Generator
  await page.goto('/tools/password-generator/');
  await expect(page.getByTestId('entropy-meter')).toContainText('bits');

  // Offline verification
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/random-hex/');
  expect(offlineRes?.status()).toBe(200);
  await expect(page.getByTestId('random-hex-output')).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
