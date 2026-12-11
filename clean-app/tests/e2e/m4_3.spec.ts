import { expect, test } from '@playwright/test';

const M43_SLUGS = [
  'axios-generator',
  'cidr-splitter',
  'curl-converter',
  'curl-generator',
  'fetch-generator',
  'github-url-parser',
  'http-client',
  'http-headers-reference',
  'http-status',
  'httpie-generator',
  'ip-converter',
  'ip-range-to-cidr',
  'ipv6-calculator',
  'mime-lookup',
  'query-string-builder',
  'query-string-parser',
  'subnet-calculator',
  'url-cleaner',
  'url-parser',
  'utm-builder',
  'utm-cleaner'
] as const;

test('M4.3 serves all 21 developer network/HTTP/URL tools HTTP 200 and processes real input offline', async ({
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

  // 1. Verify all 21 routes return HTTP 200 and render interactive workspace
  for (const slug of M43_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.getByTestId('m43-output')).toBeVisible();
  }

  // 2. Verify http-client displays CORS/offline notice and sends 0 network requests on mount
  await page.goto('/tools/http-client/');
  await expect(page.getByTestId('http-client-cors-notice')).toContainText('CORS');

  // 3. Verify real input -> output transformations across representative M4.3 tools
  await page.goto('/tools/subnet-calculator/');
  await page.locator('#subnet-v4-input').fill('10.20.30.40/26');
  await expect(page.getByTestId('m43-output')).toContainText('10.20.30.0/26');
  await expect(page.getByTestId('m43-output')).toContainText('10.20.30.63');
  await expect(page.getByTestId('m43-output')).toContainText('62');

  await page.goto('/tools/ipv6-calculator/');
  await page.locator('#ipv6-input').fill('2001:0db8:0000:0000::1/48');
  await expect(page.getByTestId('m43-output')).toContainText('2001:db8::1');
  await expect(page.getByTestId('m43-output')).toContainText('2001:db8::/48');

  await page.goto('/tools/cidr-splitter/');
  await page.locator('#cidr-split-input').fill('192.168.0.0/23');
  await page.locator('#cidr-split-prefix').fill('24');
  await expect(page.getByTestId('m43-output')).toContainText('192.168.1.0/24');

  await page.goto('/tools/ip-range-to-cidr/');
  await page.locator('#range-start-ip').fill('192.168.1.0');
  await page.locator('#range-end-ip').fill('192.168.3.255');
  await expect(page.getByTestId('m43-output')).toContainText('192.168.2.0/23');

  await page.goto('/tools/curl-converter/');
  await page.locator('#curl-converter-input').fill("curl -X PUT https://api.test/v1/ok -d '{\"ok\":true}'");
  await expect(page.getByTestId('m43-output')).toContainText('https://api.test/v1/ok');
  await page.getByRole('tab', { name: 'axios' }).click();
  await expect(page.getByTestId('m43-output')).toContainText("import axios from 'axios'");

  await page.goto('/tools/url-cleaner/');
  await page.locator('#url-cleaner-input').fill('https://example.com/item?id=5&fbclid=xyz&utm_source=tw');
  await expect(page.getByTestId('m43-output')).toContainText('https://example.com/item?id=5');

  await page.goto('/tools/github-url-parser/');
  await page.locator('#gh-url-input').fill('https://github.com/vitejs/vite/blob/main/package.json#L5');
  await expect(page.getByTestId('m43-output')).toContainText('https://raw.githubusercontent.com/vitejs/vite/main/package.json');

  await page.goto('/tools/http-status/');
  await page.getByLabel('Search HTTP status codes').fill('429');
  await expect(page.getByTestId('m43-output')).toContainText('Too Many Requests');

  await page.goto('/tools/mime-lookup/');
  await page.getByLabel('Search MIME types or file extensions').fill('.woff2');
  await expect(page.getByTestId('m43-output')).toContainText('font/woff2');

  // 4. Offline check after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/ip-converter/');
  expect(offlineRes?.status()).toBe(200);
  await page.locator('#ip-conv-input').fill('3232235777');
  await expect(page.getByTestId('m43-output')).toContainText('192.168.1.1');
  await expect(page.getByTestId('m43-output')).toContainText('0xC0A80101');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
