import { expect, test } from '@playwright/test';

const M32_SLUGS = [
  'character-counter',
  'duplicate-word-finder',
  'extract-emails',
  'extract-hashtags',
  'extract-mentions',
  'extract-numbers',
  'extract-phone-numbers',
  'extract-urls',
  'line-counter',
  'paragraph-counter',
  'reading-time',
  'repeated-phrase-finder',
  'sentence-counter',
  'text-analyzer',
  'whitespace-visualizer',
  'word-counter'
] as const;

test('M3.2 renders all 16 text analysis & extractor tools offline with real input->output processing', async ({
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

  // 1. Verify all 16 tool routes return HTTP 200 and Sample -> live output works
  for (const slug of M32_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.getByTestId('m32-input')).toBeVisible();
    await page.getByRole('button', { name: 'Sample' }).click();
    await expect(page.getByTestId('m32-input')).not.toHaveValue('');
    await expect(page.getByTestId('m32-output')).toBeVisible();
  }

  // 2. Grapheme-aware character-counter check
  await page.goto('/tools/character-counter/');
  await page.getByTestId('m32-input').fill('👨‍👩‍👧‍👦 café');
  const charOutput = page.getByTestId('m32-output');
  await expect(charOutput).toContainText('6');
  await expect(charOutput).toContainText('5');

  // 3. Whitespace visualizer glyph overlay check
  await page.goto('/tools/whitespace-visualizer/');
  await page.getByTestId('m32-input').fill('hi there\tline2\n');
  await expect(page.getByTestId('whitespace-overlay')).toContainText('hi·there→line2↵');

  // 4. Duplicate word finder & repeated phrase finder checks
  await page.goto('/tools/duplicate-word-finder/');
  await page.getByTestId('m32-input').fill('Alpha beta alpha gamma alpha.');
  await expect(page.getByTestId('m32-output')).toContainText('alpha');
  await expect(page.getByTestId('m32-output')).toContainText('3');

  await page.goto('/tools/repeated-phrase-finder/');
  await page.getByTestId('m32-input').fill('Clean room works. Clean room stays fast.');
  await expect(page.getByTestId('m32-output')).toContainText('clean room');

  // 5. Extractors real input -> output checks
  await page.goto('/tools/extract-emails/');
  await page.getByTestId('m32-input').fill('Contact a@b.io, c@d.org, and a@b.io.');
  await expect(page.getByTestId('m32-output')).toContainText('a@b.io');
  await expect(page.getByTestId('m32-output')).toContainText('×2');

  await page.goto('/tools/extract-numbers/');
  await page.getByTestId('m32-input').fill('Items: 10, 25.5, -5.5');
  await expect(page.getByTestId('m32-output')).toContainText('Sum: 30');

  await page.goto('/tools/extract-urls/');
  await page.getByTestId('m32-input').fill('Check (https://jellykit.example/docs).');
  await expect(page.getByTestId('m32-output')).toContainText('https://jellykit.example/docs');

  // 6. Verify Service Worker offline reload & live execution
  await page.goto('/tools/word-counter/');
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.reload();
  expect(offlineRes?.status()).toBe(200);
  await page.getByTestId('m32-input').fill('Offline browser execution works great');
  await expect(page.getByTestId('m32-output')).toContainText('5');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
