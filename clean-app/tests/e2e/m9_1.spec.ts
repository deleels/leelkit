import { expect, test } from '@playwright/test';

const M91_SLUGS = [
  'pdf-booklet',
  'pdf-crop',
  'pdf-delete-blank',
  'pdf-delete-pages',
  'pdf-duplicate',
  'pdf-extract',
  'pdf-extract-odd-even',
  'pdf-flatten',
  'pdf-interleave',
  'pdf-margins',
  'pdf-merge',
  'pdf-n-up',
  'pdf-organizer',
  'pdf-reorder',
  'pdf-resize',
  'pdf-reverse',
  'pdf-rotate',
  'pdf-split'
] as const;

test('M9.1 serves all 18 pdf assembly routes HTTP 200 and processes merge/split/rotate/crop/booklet/blank/flatten offline', async ({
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

  // 1. All 18 routes return HTTP 200 and render cleanly
  for (const slug of M91_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
  }

  // 2. Merge PDFs
  await page.goto('/tools/pdf-merge/');
  await page.getByRole('button', { name: 'Load Sample PDFs', exact: true }).click();
  await expect(page.getByTestId('pdf-merge-queue')).toBeVisible();
  await page.getByRole('button', { name: 'Merge 2 PDFs', exact: true }).click();
  await expect(page.getByTestId('pdf-result-summary')).toContainText('6 pages');

  // 3. Split PDF
  await page.goto('/tools/pdf-split/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).click();
  await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
  await expect(page.getByTestId('pdf-split-results')).toContainText('Generated 2 PDF files');

  // 4. Rotate PDF
  await page.goto('/tools/pdf-rotate/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).click();
  await expect(page.getByTestId('pdf-rotate-grid')).toBeVisible();
  await page.getByRole('button', { name: 'Rotate All +90°', exact: true }).click();
  await page.getByRole('button', { name: 'Save Rotated PDF', exact: true }).click();
  await expect(page.getByTestId('pdf-result-summary')).toContainText('4 pages');

  // 5. Crop PDF
  await page.goto('/tools/pdf-crop/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).click();
  await page.getByRole('button', { name: 'Apply Crop', exact: true }).click();
  await expect(page.getByTestId('pdf-result-summary')).toContainText('540×720 pt');

  // 6. Booklet Imposition
  await page.goto('/tools/pdf-booklet/');
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).click();
  await expect(page.getByTestId('pdf-booklet-plan')).toBeVisible();
  await page.getByRole('button', { name: 'Generate Booklet PDF', exact: true }).click();
  await expect(page.getByTestId('pdf-result-summary')).toContainText('booklet');

  // 7. Delete Blank Pages
  await page.goto('/tools/pdf-delete-blank/');
  await page.getByRole('button', { name: 'Load Sample w/ Blanks', exact: true }).click();
  const removeBlanksBtn = page.getByRole('button', { name: 'Remove 2 Blank Page(s)', exact: true });
  await expect(removeBlanksBtn).toBeEnabled();
  await removeBlanksBtn.click();
  await expect(page.getByTestId('pdf-result-summary')).toContainText('2 pages');

  // 8. Flatten Forms
  await page.goto('/tools/pdf-flatten/');
  await page.getByRole('button', { name: 'Load Sample Form PDF', exact: true }).click();
  await page.getByRole('button', { name: 'Flatten Form Fields', exact: true }).click();
  await expect(page.getByTestId('pdf-result-summary')).toContainText('Flattened 2 AcroForm field(s)');

  // 9. Offline verification after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/pdf-n-up/');
  expect(offlineRes?.status()).toBe(200);
  await page.getByRole('button', { name: 'Load Sample PDF', exact: true }).click();
  await page.getByRole('button', { name: 'Create 4-Up (1 sheets)', exact: true }).click();
  await expect(page.getByTestId('pdf-result-summary')).toContainText('4-up grid');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
