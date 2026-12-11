import { expect, test } from '@playwright/test';

const M94_SLUGS = [
  'pdf-add-date',
  'pdf-annotate',
  'pdf-bates',
  'pdf-editor',
  'pdf-header-footer',
  'pdf-page-numbers',
  'pdf-redact',
  'pdf-sign',
  'pdf-studio',
  'pdf-watermark'
] as const;

test('M9.4 serves all 10 pdf editor/stamp/redact routes HTTP 200 and verifies stamping, redaction, and signing offline', async ({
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

  // 1. All 10 routes return HTTP 200 and render cleanly
  for (const slug of M94_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
  }

  // 2. Watermark Stamp
  await page.goto('/tools/pdf-watermark/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
  await expect(page.getByTestId('pdf-stamp-canvas')).toBeVisible();
  await page.getByRole('button', { name: 'DRAFT', exact: true }).click();
  await page.getByRole('button', { name: 'Download PDF', exact: true }).last().click();
  await expect(page.getByTestId('pdf-stamp-status')).toContainText('Watermark "DRAFT"');

  // 3. Page Numbers
  await page.goto('/tools/pdf-page-numbers/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
  await page.locator('#pn-style').selectOption('roman-upper');
  await page.getByRole('button', { name: 'Download PDF', exact: true }).last().click();
  await expect(page.getByTestId('pdf-stamp-status')).toContainText('roman-upper');

  // 4. Bates Numbering
  await page.goto('/tools/pdf-bates/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
  await expect(page.getByTestId('bates-preview')).toContainText('EXHIBIT-0001');
  await page.getByRole('button', { name: 'Download PDF', exact: true }).last().click();
  await expect(page.getByTestId('pdf-stamp-status')).toContainText('EXHIBIT-0001..EXHIBIT-0002');

  // 5. Add Date Stamp
  await page.goto('/tools/pdf-add-date/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
  await expect(page.getByTestId('date-preview')).toContainText('Signed:');
  await page.getByRole('button', { name: 'Download PDF', exact: true }).last().click();
  await expect(page.getByTestId('pdf-stamp-status')).toContainText('Date stamp');

  // 6. Secure PDF Redact (search-mark -> 220 DPI rasterize -> verify 0 extractable chars)
  await page.goto('/tools/pdf-redact/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
  await expect(page.getByTestId('pdf-redact-stage')).toBeVisible();
  await page.getByRole('button', { name: 'Mark', exact: true }).click();
  await expect(page.getByTestId('pdf-redact-list')).toContainText('123-45-6789');
  await page.getByRole('button', { name: 'Export Secure Redacted PDF', exact: true }).click();
  await expect(page.getByTestId('pdf-redact-status')).toContainText(
    'Redacted page extractable text: 0 chars.'
  );

  // 7. PDF Editor & PDF Sign
  await page.goto('/tools/pdf-editor/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
  await expect(page.getByTestId('pdf-editor-stage')).toBeVisible();
  await page.getByRole('button', { name: 'Add Text Box to Page', exact: true }).click();
  await expect(page.getByTestId('pdf-editor-items')).toContainText('Approved locally');
  await page.getByRole('button', { name: 'Bake & Download PDF', exact: true }).click();
  await expect(page.getByTestId('pdf-editor-status')).toContainText('1 baked item(s)');

  await page.goto('/tools/pdf-sign/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
  await page.getByRole('button', { name: 'Type', exact: true }).click();
  await page.getByRole('button', { name: 'Generate & Use Signature', exact: true }).click();
  await page.getByRole('button', { name: 'Place Signature on Page 1', exact: true }).click();
  await expect(page.getByTestId('pdf-editor-items')).toContainText('signature');
  await page.getByRole('button', { name: 'Bake & Download PDF', exact: true }).click();
  await expect(page.getByTestId('pdf-editor-status')).toContainText('1 baked item(s)');

  // 8. Offline verification after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/pdf-studio/');
  expect(offlineRes?.status()).toBe(200);
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
  await expect(page.getByTestId('pdf-editor-stage')).toBeVisible();
  await page.getByRole('button', { name: 'Add Text Box to Page', exact: true }).click();
  await expect(page.getByTestId('pdf-editor-items')).toContainText('Approved locally');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
