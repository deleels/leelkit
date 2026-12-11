import { expect, test } from '@playwright/test';

const LOCAL_ORIGIN = 'http://127.0.0.1:4179';

test('M3.3 Text, Diff, and Markdown tools operate locally with DOMPurify XSS sanitization', async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const externalRequests: string[] = [];

  page.on('console', (msg) => {
    // The XSS payload below makes DOMPurify parse an onerror attribute. The page CSP refuses to
    // compile that handler and logs it; DOMPurify then strips it. Any other CSP message still fails.
    if (msg.type() !== 'error') return;
    if (/^Executing inline event handler violates the following Content Security Policy/.test(msg.text())) return;
    consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith(LOCAL_ORIGIN) && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  // 1. Find & Replace
  await page.goto('/tools/find-replace/');
  await page.getByLabel('Text input').fill('hello world hello');
  await page.getByLabel('Find query').fill('hello');
  await page.getByLabel('Replacement text').fill('hi');
  await expect(page.getByLabel('Text output')).toHaveValue('hi world hi');

  // 2. Sort Lines (natural sort)
  await page.goto('/tools/sort-lines/');
  await page.getByLabel('Text input').fill('file-10\nfile-2\nfile-1');
  await page.getByLabel('Sort mode').selectOption('natural');
  await expect(page.getByLabel('Text output')).toHaveValue('file-1\nfile-2\nfile-10');

  // 3. Text Diff
  await page.goto('/tools/text-diff/');
  await page.getByLabel('Before text').fill('alpha\nbeta');
  await page.getByLabel('After text').fill('alpha\ngamma');
  await expect(page.getByTestId('diff-output')).toContainText('beta');
  await expect(page.getByTestId('diff-output')).toContainText('gamma');

  // 4. Markdown Editor + XSS Sanitization
  await page.goto('/tools/markdown-editor/');
  await page.getByLabel('Source input').fill('# Clean Heading\n\n<script>window.__xss=1</script><img src=x onerror="window.__xss=2">');
  const preview = page.getByTestId('markdown-preview-pane');
  await expect(preview.locator('h1')).toHaveText('Clean Heading');
  expect(await preview.locator('script').count()).toBe(0);
  expect(await page.evaluate(() => (window as { __xss?: number }).__xss ?? 0)).toBe(0);

  // 5. HTML to Markdown + Link Extractor + TOC
  await page.goto('/tools/html-to-markdown/');
  await page.getByLabel('Source input').fill('<h1>Title</h1><p><strong>Bold</strong></p>');
  await expect(page.getByLabel('Converted output')).toHaveValue('# Title\n\n**Bold**');

  await page.goto('/tools/markdown-toc/');
  await page.getByLabel('Source input').fill('# Intro\n## Details');
  await expect(page.getByLabel('Converted output')).toHaveValue('- [Intro](#intro)\n  - [Details](#details)');

  await page.goto('/tools/markdown-link-extractor/');
  await page.getByLabel('Source input').fill('[Site](https://example.org)');
  await expect(page.getByRole('cell', { name: 'https://example.org' })).toBeVisible();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});

test('M3.3 LaTeX Editor two-phase BusyTeX WASM compile (online localhost-only -> offline reload)', async ({
  page,
  context
}) => {
  test.setTimeout(120_000);

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const blockedExternalRequests: string[] = [];

  page.on('console', (msg) => {
    // The XSS payload below makes DOMPurify parse an onerror attribute. The page CSP refuses to
    // compile that handler and logs it; DOMPurify then strips it. Any other CSP message still fails.
    if (msg.type() !== 'error') return;
    if (/^Executing inline event handler violates the following Content Security Policy/.test(msg.text())) return;
    consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  // Block all non-localhost URLs to prove zero external CTAN/CDN calls occur
  await context.route('**/*', async (route) => {
    const url = route.request().url();
    if (
      url.startsWith(LOCAL_ORIGIN) ||
      url.startsWith('http://localhost:4179') ||
      url.startsWith('data:') ||
      url.startsWith('blob:')
    ) {
      await route.continue();
    } else {
      blockedExternalRequests.push(url);
      await route.abort();
    }
  });

  // Phase A: Load LaTeX Editor against localhost, wait for SW, compile real PDF
  await page.goto('/tools/latex-editor/');
  await expect(page.getByText(/never leave this device/i)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Projects' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export ZIP' })).toBeVisible();
  await expect(page.getByRole('button', { name: /main\.tex/i })).toBeVisible();
  await expect(page.getByRole('button', { name: 'references.bib', exact: true })).toBeVisible();

  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });

  await page.getByRole('button', { name: 'Compile' }).click();
  const canvasA = page.getByTestId('latex-pdf-page-1');
  await expect(canvasA).toBeVisible({ timeout: 60_000 });
  const boxA = await canvasA.boundingBox();
  expect(boxA?.width ?? 0).toBeGreaterThan(100);
  expect(boxA?.height ?? 0).toBeGreaterThan(100);
  await expect(page.getByText(/0 errors/)).toBeVisible();

  // Phase B: Switch context completely offline, reload, edit source, and re-compile offline
  await context.setOffline(true);
  const reloadRes = await page.reload();
  expect(reloadRes?.status()).toBe(200);

  const editor = page.getByLabel('LaTeX source editor');
  await expect(editor).toBeVisible();
  const currentSource = await editor.inputValue();
  await editor.fill(
    currentSource.replace('Offline \\LaTeX\\ Research Note', 'Offline Reloaded \\LaTeX\\ Note')
  );

  await page.getByRole('button', { name: 'Compile' }).click();
  const canvasB = page.getByTestId('latex-pdf-page-1');
  await expect(canvasB).toBeVisible({ timeout: 60_000 });
  const boxB = await canvasB.boundingBox();
  expect(boxB?.width ?? 0).toBeGreaterThan(100);
  expect(boxB?.height ?? 0).toBeGreaterThan(100);
  await expect(page.getByText(/0 errors/)).toBeVisible();

  expect(blockedExternalRequests).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
