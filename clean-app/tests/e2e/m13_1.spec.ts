import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium, expect, test, type BrowserContext } from '@playwright/test';

const DIST_EXT_DIR = path.resolve(process.cwd(), 'dist-ext');

test('M13.1 MV3 Chrome extension loads unpacked, and runs core tools offline', async () => {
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

    // 1. Home page renders
    await page.goto(`${extOrigin}/index.html`);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.getByText(/LeelKit/).first()).toBeVisible();

    // 2. Go offline before any tool has loaded
    await context.setOffline(true);

    // 3. Core tools process sample inputs cleanly offline inside MV3 extension
    // 3a. PDF Merge
    await page.goto(`${extOrigin}/index.html#/tools/pdf-merge/`);
    await page.getByRole('button', { name: 'Load Sample PDFs', exact: true }).click();
    await expect(page.getByTestId('pdf-merge-queue')).toBeVisible();
    await page.getByRole('button', { name: 'Merge 2 PDFs', exact: true }).click();
    await expect(page.getByTestId('pdf-result-summary')).toContainText('6 pages');

    // 3b. Image convert
    await page.goto(`${extOrigin}/index.html#/tools/image-convert/`);
    await page.getByRole('button', { name: 'Load Sample Image' }).click();
    await expect(page.getByTestId('convert-result')).toContainText('sample.webp');

    // 3c. Image compress runs in a worker, which must not load from a blob: URL
    await page.goto(`${extOrigin}/index.html#/tools/image-compress/`);
    await page.getByRole('button', { name: 'Load Sample Image' }).click();
    await expect(page.getByTestId('size-chart')).toBeVisible();
    const workerUrls = await page.evaluate(
      () => (window as unknown as { __jkWorkerUrls?: string[] }).__jkWorkerUrls ?? []
    );
    expect(workerUrls.length).toBeGreaterThan(0);
    expect(workerUrls.every((u) => !u.startsWith('blob:'))).toBe(true);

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
