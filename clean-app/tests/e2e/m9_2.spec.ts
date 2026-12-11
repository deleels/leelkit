import { expect, test } from '@playwright/test';

const M92_SLUGS = [
  'docx-to-pdf',
  'html-to-pdf',
  'images-to-pdf',
  'markdown-to-pdf',
  'pdf-images',
  'pdf-screenshot',
  'pdf-to-html',
  'pdf-to-images',
  'pdf-to-jpg',
  'pdf-to-png',
  'pdf-to-text',
  'pdf-to-webp',
  'pptx-to-pdf',
  'text-to-pdf'
] as const;

test('M9.2 serves all 14 pdf conversion routes HTTP 200 and processes PDF/images/markup/office flows offline', async ({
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

  // 1. All 14 routes return HTTP 200 and render cleanly
  for (const slug of M92_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
  }

  // 2. PDF to Images
  await page.goto('/tools/pdf-to-images/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
  await expect(page.getByTestId('pdf-rendered-grid')).toContainText('Page 1');
  await expect(page.getByTestId('pdf-rendered-grid')).toContainText('Page 2');

  // 3. PDF to Text
  await page.goto('/tools/pdf-to-text/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
  await expect(page.getByTestId('pdf-text-stats')).toContainText('2 page(s)');
  await expect(page.getByLabel('Extracted plain text', { exact: true })).toContainText(
    'Jellykit Local PDF Sample'
  );

  // 4. PDF to HTML
  await page.goto('/tools/pdf-to-html/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
  await expect(page.getByTestId('pdf-html-preview')).toContainText('Jellykit Local PDF Sample');

  // 5. Extract Embedded PDF Images
  await page.goto('/tools/pdf-images/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).first().click();
  await expect(page.getByTestId('extracted-images-summary')).toContainText('Found');

  // 6. Images to PDF
  await page.goto('/tools/images-to-pdf/');
  await page.getByRole('button', { name: 'Load Sample Images', exact: true }).first().click();
  await expect(page.getByTestId('pdf-result-summary')).toContainText('3 pages');

  // 7. Markdown to PDF
  await page.goto('/tools/markdown-to-pdf/');
  await expect(page.getByTestId('markup-html-preview')).toContainText('Jellykit Markdown to PDF');
  await expect(page.getByTestId('pdf-result-summary')).toBeVisible();

  // 8. DOCX to PDF & PPTX to PDF
  await page.goto('/tools/docx-to-pdf/');
  await page.getByRole('button', { name: 'Load Sample DOCX', exact: true }).first().click();
  await expect(page.getByTestId('docx-html-preview')).toContainText(
    'Jellykit Quarterly Architecture Brief'
  );
  await expect(page.getByTestId('pdf-result-summary')).toBeVisible();

  await page.goto('/tools/pptx-to-pdf/');
  await page.getByRole('button', { name: 'Load Sample PPTX', exact: true }).first().click();
  await expect(page.getByTestId('pdf-result-summary')).toContainText('3 pages');

  // 9. Offline verification after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/html-to-pdf/');
  expect(offlineRes?.status()).toBe(200);
  await expect(page.getByTestId('markup-html-preview')).toContainText('HTML to PDF Local Typesetter');
  await expect(page.getByTestId('pdf-result-summary')).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
