import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium, expect, test, type BrowserContext } from '@playwright/test';

const DIST_EXT_DIR = path.resolve(process.cwd(), 'dist-ext');

test('M13.1 MV3 Chrome extension loads unpacked, runs sandboxed playground, cold-start compiles LaTeX offline, and runs core tools', async () => {
  test.setTimeout(150_000);

  expect(fs.existsSync(path.join(DIST_EXT_DIR, 'manifest.json'))).toBe(true);

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jk-mv3-e2e-'));
  let context: BrowserContext | null = null;

  try {
    context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'chromium',
      headless: true,
      ignoreDefaultArgs: ['--disable-extensions'],
      args: [
        `--disable-extensions-except=${DIST_EXT_DIR}`,
        `--load-extension=${DIST_EXT_DIR}`,
        '--no-proxy-server'
      ]
    });

    await context.addInitScript(() => {
      const OrigWorker = window.Worker;
      const urls: string[] = [];
      (window as unknown as { __jkWorkerUrls?: string[] }).__jkWorkerUrls = urls;
      window.Worker = class extends OrigWorker {
        constructor(scriptURL: string | URL, options?: WorkerOptions) {
          urls.push(String(scriptURL));
          super(scriptURL, options);
        }
      } as typeof Worker;
    });

    let [serviceWorker] = context.serviceWorkers();
    if (!serviceWorker) {
      serviceWorker = await context.waitForEvent('serviceworker', { timeout: 15_000 });
    }
    const extensionId = serviceWorker.url().split('/')[2];
    expect(extensionId).toMatch(/^[a-p]{32}$/);
    const extOrigin = `chrome-extension://${extensionId}`;

    const page = context.pages()[0] ?? (await context.newPage());

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const externalRequests: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith(extOrigin) && !url.startsWith('data:') && !url.startsWith('blob:')) {
        externalRequests.push(url);
      }
    });

    // 1. Home dashboard renders with ToolBox & 548+
    await page.goto(`${extOrigin}/index.html`);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.getByText(/ToolBox/).first()).toBeVisible();
    await expect(page.getByText('548+', { exact: true }).first()).toBeVisible();

    // 2. JavaScript Playground runs inside sandboxed playground.html with no chrome.runtime access
    await page.goto(`${extOrigin}/index.html#/tools/javascript-playground/`);
    const frame = page.locator('iframe[data-testid="m45-playground-iframe"]');
    await expect(frame).toHaveAttribute('src', /playground\.html$/);
    await expect(frame).toHaveAttribute('sandbox', 'allow-scripts');

    await page
      .locator('#m45-playground-editor')
      .fill('console.log("mv3-runtime:" + typeof (globalThis.chrome && globalThis.chrome.runtime && globalThis.chrome.runtime.id)); return 6 * 7;');
    await page.getByRole('button', { name: 'Run Preview', exact: true }).click();
    await expect(page.getByTestId('m45-playground-console')).toContainText('mv3-runtime:undefined');
    await expect(page.getByTestId('m45-playground-console')).toContainText('42');
    await expect(
      page.frameLocator('iframe[data-testid="m45-playground-iframe"]').locator('#jk-console-output')
    ).toContainText('mv3-runtime:undefined');

    // 3. Switch offline before LaTeX cold-start compile and verify zero blob: workers
    await context.setOffline(true);

    await page.goto(`${extOrigin}/index.html#/tools/latex-editor/`);
    await expect(page.getByLabel('LaTeX source editor')).toBeVisible();
    await page.getByRole('button', { name: 'Compile', exact: true }).click();
    const latexCanvas = page.getByTestId('latex-pdf-page-1');
    await expect(latexCanvas).toBeVisible({ timeout: 60_000 });
    const latexBox = await latexCanvas.boundingBox();
    expect(latexBox?.width ?? 0).toBeGreaterThan(100);
    expect(latexBox?.height ?? 0).toBeGreaterThan(100);
    await expect(page.getByText(/0 errors/)).toBeVisible();

    const workerUrls = await page.evaluate(
      () => (window as unknown as { __jkWorkerUrls?: string[] }).__jkWorkerUrls ?? []
    );
    expect(workerUrls.length).toBeGreaterThan(0);
    expect(workerUrls.every((u) => !u.startsWith('blob:'))).toBe(true);

    // 4. Core tools process sample inputs cleanly offline inside MV3 extension
    // 4a. PDF Merge
    await page.goto(`${extOrigin}/index.html#/tools/pdf-merge/`);
    await page.getByRole('button', { name: 'Load Sample PDFs', exact: true }).click();
    await expect(page.getByTestId('pdf-merge-queue')).toBeVisible();
    await page.getByRole('button', { name: 'Merge 2 PDFs', exact: true }).click();
    await expect(page.getByTestId('pdf-result-summary')).toContainText('6 pages');

    // 4b. JSON Formatter
    await page.goto(`${extOrigin}/index.html#/tools/json-formatter/`);
    await page.locator('#m61-input').fill('{"ok":true,"target":"mv3"}');
    await page.getByRole('tab', { name: 'YAML' }).click();
    await expect(page.getByTestId('m61-output')).toContainText('target: mv3');

    // 4c. QR Generator
    await page.goto(`${extOrigin}/index.html#/tools/qr-generator/`);
    await page.locator('#m54-qr-text').fill('https://jellykitsite.github.io/mv3-check');
    const qrImg = page.getByTestId('m54-primary-output').locator('img');
    await expect(qrImg).toBeVisible();
    await expect(qrImg).toHaveAttribute('src', /^data:image\/png;base64,/);

    // 4d. Tone Generator
    await page.goto(`${extOrigin}/index.html#/tools/tone-generator/`);
    await page.getByLabel('Frequency (Hz)', { exact: true }).fill('523');
    await page.getByRole('button', { name: 'Render WAV', exact: true }).click();
    await expect(page.getByTestId('audio-output-result')).toContainText('Download WAV');

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(externalRequests).toEqual([]);
  } finally {
    if (context) {
      await context.close();
    }
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
});
