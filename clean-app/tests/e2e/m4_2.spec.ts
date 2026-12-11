import { expect, test } from '@playwright/test';

const M42_SLUGS = [
  'css-formatter',
  'css-minifier',
  'csv-to-sql',
  'html-formatter',
  'html-minifier',
  'json-escape',
  'json-flatten',
  'json-minifier',
  'json-path',
  'json-sort-keys',
  'json-to-sql',
  'json-to-typescript',
  'json-unescape',
  'json-unflatten',
  'sql-formatter',
  'sql-in-clause',
  'sql-insert-generator',
  'sql-minifier',
  'xml-formatter',
  'xml-validator',
  'yaml-formatter',
  'yaml-json'
] as const;

test('M4.2 serves all 22 developer tool routes HTTP 200 and processes real input-to-output offline', async ({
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

  // 1. Verify all 22 tool routes return HTTP 200 and render the workbench
  for (const slug of M42_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('#m42-input')).toBeVisible();
  }

  // 2. Verify real input -> output transformations across representative M4.2 tools
  await page.goto('/tools/json-to-typescript/');
  await page.locator('#m42-input').fill('{"id":42,"title":"Clean Room","tags":["offline"]}');
  await expect(page.getByTestId('m42-output')).toContainText('export interface Root');
  await expect(page.getByTestId('m42-output')).toContainText('tags: string[];');

  await page.goto('/tools/json-path/');
  await page.locator('#m42-input').fill('{"items":[{"name":"a","n":5},{"name":"b","n":15}]}');
  await page.locator('#jsonpath-input').fill('$.items[?(@.n > 10)].name');
  await expect(page.getByTestId('m42-output')).toContainText('"b"');

  await page.goto('/tools/sql-formatter/');
  await page.getByLabel('SQL dialect').selectOption('postgresql');
  await page.locator('#m42-input').fill('select id,name from users where active=true;');
  await expect(page.getByTestId('m42-output')).toContainText('SELECT');
  await expect(page.getByTestId('m42-output')).toContainText('FROM');

  await page.goto('/tools/csv-to-sql/');
  await page.locator('#m42-input').fill('id,name\n1,Ada\n2,Linus');
  await expect(page.getByTestId('m42-output')).toContainText('INSERT INTO "records" ("id", "name") VALUES');

  await page.goto('/tools/yaml-json/');
  await page.locator('#m42-input').fill('app: jellykit\noffline: true');
  await expect(page.getByTestId('m42-output')).toContainText('"app": "jellykit"');

  await page.goto('/tools/xml-validator/');
  await page.locator('#m42-input').fill('<root id="1"><item>ok</item></root>');
  await expect(page.getByRole('status')).toContainText('Valid XML');

  await page.goto('/tools/css-minifier/');
  await page.locator('#m42-input').fill('/* note */ .btn { width: calc(100% - 8px); color: #111; }');
  await expect(page.getByTestId('m42-output')).toContainText('.btn{width:calc(100% - 8px);color:#111}');

  await page.goto('/tools/html-formatter/');
  await page.getByRole('button', { name: 'Load Sample' }).click();
  await expect(page.getByTestId('m42-output')).toContainText('<!DOCTYPE html>');

  // 3. Offline check after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/json-minifier/');
  expect(offlineRes?.status()).toBe(200);
  await page.locator('#m42-input').fill('{\n  "offline": true,\n  "count": 22\n}');
  await expect(page.getByTestId('m42-output')).toContainText('{"offline":true,"count":22}');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
