import { expect, test } from '@playwright/test';

test('M1.1 boots ToolBox offline with zero external requests and sandboxed playground', async ({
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
    if (!url.startsWith('http://127.0.0.1:4179') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  // 1. Initial load & service worker activation
  const res = await page.goto('/');
  expect(res?.status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'ToolBox' })).toBeVisible();
  await expect(page.getByText('548+ Local Tools')).toBeVisible();
  await expect(page.getByText('Vibe Coded By Vishal Arora')).toBeVisible();

  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) {
      await navigator.serviceWorker.ready;
    }
  });

  // 2. Offline reload verification
  await context.setOffline(true);
  const offlineRes = await page.reload();
  expect(offlineRes?.status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'ToolBox' })).toBeVisible();

  // 3. Sandboxed playground.html postMessage check while offline
  await page.evaluate(() => {
    return new Promise<void>((resolve) => {
      const iframe = document.createElement('iframe');
      iframe.id = 'pg';
      iframe.setAttribute('sandbox', 'allow-scripts');
      iframe.src = '/playground.html';
      iframe.style.width = '400px';
      iframe.style.height = '160px';

      const onMsg = (ev: MessageEvent) => {
        if (ev.data?.type === 'jellykit-playground-ready') {
          window.removeEventListener('message', onMsg);
          iframe.contentWindow?.postMessage(
            {
              type: 'jellykit-preview',
              html: '<div id="out"></div><script>document.getElementById("out").textContent = typeof chrome === "undefined" ? "sandbox-ok" : "leak";</script>'
            },
            '*'
          );
          resolve();
        }
      };
      window.addEventListener('message', onMsg);
      document.body.appendChild(iframe);
    });
  });

  const frame = page.frameLocator('#pg');
  await expect(frame.locator('#out')).toHaveText('sandbox-ok');
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(externalRequests).toEqual([]);
});
