import { expect, test } from '@playwright/test';

const LOCAL_ORIGIN = 'http://127.0.0.1:4179';

test('M3.3 LaTeX Editor two-phase BusyTeX WASM compile (online localhost-only -> offline reload)', async ({
  page,
  context
}) => {
  test.setTimeout(120_000);

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const blockedExternalRequests: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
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
