import { expect, test } from '@playwright/test';

const M31_CHECKS: ReadonlyArray<{
  slug: string;
  input: string;
  expectedSubstring: string;
}> = [
  { slug: 'camel-case', input: 'hello world test', expectedSubstring: 'helloWorldTest' },
  { slug: 'case-converter', input: 'hello world', expectedSubstring: 'Hello World' },
  { slug: 'constant-case', input: 'api rate limit', expectedSubstring: 'API_RATE_LIMIT' },
  { slug: 'dot-case', input: 'user profile id', expectedSubstring: 'user.profile.id' },
  { slug: 'kebab-case', input: 'Hello World', expectedSubstring: 'hello-world' },
  { slug: 'lowercase', input: 'HELLO WORLD', expectedSubstring: 'hello world' },
  { slug: 'pascal-case', input: 'hello_world', expectedSubstring: 'HelloWorld' },
  { slug: 'path-case', input: 'src.utils.router', expectedSubstring: 'src/utils/router' },
  { slug: 'sentence-case', input: 'HELLO WORLD. TEST!', expectedSubstring: 'Hello world. Test!' },
  { slug: 'slug-generator', input: 'Café Guide 2026!', expectedSubstring: 'cafe-guide-2026' },
  { slug: 'snake-case', input: 'helloWorld', expectedSubstring: 'hello_world' },
  { slug: 'title-case', input: 'a tale of two cities', expectedSubstring: 'A Tale of Two Cities' },
  { slug: 'uppercase', input: 'hello world', expectedSubstring: 'HELLO WORLD' },
  { slug: 'bold-text-generator', input: 'Hello', expectedSubstring: '𝐇𝐞𝐥𝐥𝐨' },
  { slug: 'bubble-text', input: 'Abc', expectedSubstring: 'Ⓐⓑⓒ' },
  { slug: 'cursive-text-generator', input: 'Hello', expectedSubstring: 'ℋℯ𝓁𝓁ℴ' },
  { slug: 'fancy-text-generator', input: 'Hello', expectedSubstring: '𝓗𝓮𝓵𝓵𝓸' },
  { slug: 'fancy-to-plain-text', input: '𝐇𝐞𝐥𝐥𝐨 Ⓑⓤⓑⓑⓛⓔ', expectedSubstring: 'Hello Bubble' },
  { slug: 'italic-text-generator', input: 'hello', expectedSubstring: 'ℎ𝑒𝑙𝑙𝑜' },
  { slug: 'small-caps-text', input: 'Hello', expectedSubstring: 'ʜᴇʟʟᴏ' },
  { slug: 'strikethrough-text', input: 'hi', expectedSubstring: 'h\u0336i\u0336' },
  { slug: 'upside-down-text', input: 'abc!', expectedSubstring: '¡ɔqɐ' }
];

test('M3.1 loads all 22 text tools with HTTP 200, live input->output processing, offline mode, and zero errors', async ({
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

  for (const item of M31_CHECKS) {
    const res = await page.goto(`/tools/${item.slug}/`);
    expect(res?.status()).toBe(200);

    const inputBox = page.getByLabel('Input text');
    const outputBox = page.getByLabel('Output text');
    await expect(inputBox).toBeVisible();
    await expect(outputBox).toBeVisible();

    await inputBox.fill(item.input);
    await expect(outputBox).toHaveValue(item.expectedSubstring);
  }

  // Test interactive mode switching on case-converter & fancy-text-generator
  await page.goto('/tools/case-converter/');
  await page.getByLabel('Input text').fill('my test phrase');
  await page.getByRole('button', { name: 'snake_case', exact: true }).click();
  await expect(page.getByLabel('Output text')).toHaveValue('my_test_phrase');

  await page.goto('/tools/fancy-text-generator/');
  await expect(page.getByLabel('All Unicode styles preview')).toBeVisible();

  // Verify offline execution after service worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.reload();
  expect(offlineRes?.status()).toBe(200);
  await page.getByLabel('Input text').fill('Offline Test');
  await expect(page.getByLabel('Output text')).toHaveValue('𝓞𝓯𝓯𝓵𝓲𝓷𝓮 𝓣𝓮𝓼𝓽');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
