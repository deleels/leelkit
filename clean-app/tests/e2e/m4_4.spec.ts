import { expect, test } from '@playwright/test';

const M44_SLUGS = [
  'chmod-calculator',
  'conventional-commit',
  'cron-helper',
  'diff-checker',
  'git-branch-name',
  'git-commands',
  'gitignore-generator',
  'hash-generator',
  'jwt-decoder',
  'jwt-generator',
  'nanoid-generator',
  'regex-escape',
  'regex-library',
  'regex-match-extractor',
  'regex-splitter',
  'regex-tester',
  'semver-calculator',
  'semver-parser',
  'timestamp-converter',
  'uuid-generator'
] as const;

test('M4.4 serves all 20 developer tool routes HTTP 200 and processes real input-to-output offline', async ({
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

  for (const slug of M44_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
  }

  // Chmod calculator
  await page.goto('/tools/chmod-calculator/');
  await page.getByRole('textbox', { name: 'Chmod octal or symbolic input', exact: true }).fill('644');
  await expect(page.getByTestId('chmod-output')).toContainText('rw-r--r--');

  // Cron helper
  await page.goto('/tools/cron-helper/');
  await page.getByRole('textbox', { name: 'Cron expression', exact: true }).fill('*/5 * * * *');
  await expect(page.getByTestId('cron-description')).toContainText('Every 5 minutes');
  await expect(page.getByTestId('cron-next-runs').locator('li')).toHaveCount(8);

  // Hash generator (MD5 + SHA-256)
  await page.goto('/tools/hash-generator/');
  await page.getByRole('textbox', { name: 'Text to hash', exact: true }).fill('abc');
  await expect(page.getByTestId('hash-md5')).toContainText('900150983cd24fb0d6963f7d28e17f72');
  await expect(page.getByTestId('hash-sha-256')).toContainText('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

  // JWT generator + decoder roundtrip
  await page.goto('/tools/jwt-generator/');
  await page.getByRole('textbox', { name: 'JWT signing secret', exact: true }).fill('e2e-secret');
  const generatedJwt = await page.getByTestId('jwt-generated-output').inputValue();
  expect(generatedJwt.split('.')).toHaveLength(3);

  await page.goto('/tools/jwt-decoder/');
  await page.locator('#jwt-decoder-input').fill(generatedJwt);
  await page.getByRole('textbox', { name: 'Verification secret', exact: true }).fill('e2e-secret');
  await expect(page.getByTestId('jwt-sig-status')).toContainText('Signature verified');

  // Regex tester + ReDoS guard check
  await page.goto('/tools/regex-tester/');
  await page.getByRole('textbox', { name: 'Regex pattern', exact: true }).fill('(a+)+');
  await expect(page.getByRole('alert')).toContainText('ReDoS');
  await page.getByRole('textbox', { name: 'Regex pattern', exact: true }).fill('\\d+');
  await page.locator('#regex-test-text').fill('Port 4179 and 8080');
  await expect(page.getByTestId('regex-output')).toContainText('4179');

  // SemVer & Timestamp & UUID
  await page.goto('/tools/semver-parser/');
  await page.locator('#semver-a').fill('2.1.0-rc.1+exp');
  await expect(page.getByTestId('semver-parser-output')).toContainText('Normalized: 2.1.0-rc.1+exp');

  await page.goto('/tools/timestamp-converter/');
  await page.getByRole('textbox', { name: 'Timestamp or date string', exact: true }).fill('1700000000');
  await expect(page.getByTestId('timestamp-output')).toContainText('2023-11-14T22:13:20.000Z');

  await page.goto('/tools/uuid-generator/');
  await page.getByRole('combobox', { name: 'UUID version', exact: true }).selectOption('v7');
  const uuidText = await page.getByTestId('uuid-output').inputValue();
  expect(uuidText.split('\n')).toHaveLength(5);

  // Offline check
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/diff-checker/');
  expect(offlineRes?.status()).toBe(200);
  await page.getByRole('textbox', { name: 'Original text', exact: true }).fill('alpha\nbeta');
  await page.getByRole('textbox', { name: 'Modified text', exact: true }).fill('alpha\ngamma');
  await expect(page.getByTestId('diff-output')).toContainText('gamma');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
