import { expect, test } from '@playwright/test';

const M63_SLUGS = [
  'batch-images',
  'batch-rename',
  'duplicate-files',
  'file-compare',
  'file-inspector',
  'file-size-analyzer',
  'file-type-detector',
  'folder-inspector',
  'hex-viewer',
  'zip-browser',
  'zip-create',
  'zip-tool'
] as const;

test('M6.3 serves all 12 files tool routes HTTP 200 and processes binary/ZIP/batch flows offline', async ({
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

  // 1. All 12 routes return HTTP 200 and render cleanly
  for (const slug of M63_SLUGS) {
    const res = await page.goto(`/tools/${slug}/`);
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
  }

  // 2. Hex Viewer: Load Sample -> inspect offset grid & endian inspector
  await page.goto('/tools/hex-viewer/');
  await page.getByRole('button', { name: 'Load Sample' }).click();
  await expect(page.getByTestId('hex-grid')).toContainText('JELLYKIT-BIN');
  await expect(page.getByTestId('endian-inspector')).toContainText('424242');

  // 3. File Type Detector: magic bytes + mismatch warning
  await page.goto('/tools/file-type-detector/');
  await page.getByRole('button', { name: 'Sample: wasm' }).click();
  await expect(page.getByTestId('magic-result')).toContainText('WebAssembly Module');
  await page.getByRole('button', { name: 'Sample: mismatch' }).click();
  await expect(page.getByTestId('magic-result')).toContainText('Extension mismatch');

  // 4. File Inspector
  await page.goto('/tools/file-inspector/');
  await page.getByRole('button', { name: 'Load Sample' }).click();
  await expect(page.getByTestId('file-inspector-report')).toContainText('PDF Document');

  // 5. ZIP Browser & ZIP Create & ZIP Tool
  await page.goto('/tools/zip-browser/');
  await page.getByRole('button', { name: 'Load Sample ZIP' }).click();
  await expect(page.getByTestId('zip-tree')).toContainText('README.md');
  await page.getByTestId('zip-tree').getByText('README.md').click();
  await expect(page.getByTestId('zip-entry-preview')).toContainText('Jellykit Sample Archive');

  await page.goto('/tools/zip-create/');
  await page.getByLabel('Entry text content').fill('hello zip');
  await page.getByRole('button', { name: 'Add Entry to Archive' }).click();
  await expect(page.getByTestId('zip-draft-list')).toHaveCount(1);

  // 6. Batch Rename
  await page.goto('/tools/batch-rename/');
  await page.getByRole('button', { name: 'Load Sample Files' }).click();
  await expect(page.getByTestId('rename-preview')).toContainText('trip-photo 01.jpg');

  // 7. Batch Images
  await page.goto('/tools/batch-images/');
  await page.getByRole('button', { name: 'Load Sample Images' }).click();
  await page.getByRole('button', { name: 'Process Batch' }).click();
  await expect(page.getByTestId('batch-images-results')).toContainText('sample-1.webp');

  // 8. Duplicate Files & File Compare
  await page.goto('/tools/duplicate-files/');
  await page.getByRole('button', { name: 'Load Sample Set' }).click();
  await expect(page.getByTestId('duplicate-groups')).toContainText('3 copies');

  await page.goto('/tools/file-compare/');
  await page.getByRole('button', { name: 'Load Sample Pair' }).click();
  await expect(page.getByTestId('file-compare-diff')).toContainText('"target": "ext"');

  // 9. File Size Analyzer & Folder Inspector
  await page.goto('/tools/file-size-analyzer/');
  await page.getByRole('button', { name: 'Load Sample Dataset' }).click();
  await expect(page.getByTestId('size-analyzer-summary')).toContainText('5');

  await page.goto('/tools/folder-inspector/');
  await page.getByRole('button', { name: 'Load Sample Tree' }).click();
  await expect(page.getByTestId('folder-tree')).toContainText('project');

  // 10. Offline verification after Service Worker activation
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });
  await context.setOffline(true);
  const offlineRes = await page.goto('/tools/file-type-detector/');
  expect(offlineRes?.status()).toBe(200);
  await page.getByRole('button', { name: 'Sample: sqlite' }).click();
  await expect(page.getByTestId('magic-result')).toContainText('SQLite 3 Database');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
