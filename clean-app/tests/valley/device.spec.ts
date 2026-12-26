import { expect, test, type Page } from '@playwright/test';

async function watch(page: Page, wait = 0) {
  await page.addInitScript((wait) => {
    const seen = (window.devices = { asked: 0, made: 0, off: 0 });
    if (!('gpu' in navigator)) return;
    const { GPUAdapter } = window as unknown as { GPUAdapter: { prototype: { requestDevice(...args: unknown[]): Promise<{ lost: Promise<unknown> }> } } };
    const lit = new Set<object>();
    const ask = GPUAdapter.prototype.requestDevice;
    GPUAdapter.prototype.requestDevice = async function (...args: unknown[]) {
      seen.asked++;
      const device = await ask.apply(this, args);
      seen.made++;
      lit.add(device);
      device.lost.then(() => { seen.off++; lit.delete(device); });
      await new Promise((resolve) => { setTimeout(resolve, wait); });
      return device;
    };
  }, wait);
}
const devices = (page: Page) => page.evaluate(() => ({ ...window.devices })) as Promise<{ asked: number; made: number; off: number }>;
const asked = (page: Page, n: number) => page.waitForFunction((n) => window.devices.asked >= n, n, { timeout: 20_000 });
const shown = (page: Page) => page.waitForFunction(() => document.querySelector('[data-live] .jk-valley canvas') && !document.getElementById('jk-loader'), null, { timeout: 40_000 });
async function go(page: Page, path: string) {
  await page.evaluate((path) => { document.querySelector<HTMLAnchorElement>(`a[href="${path}"]`)!.click(); }, path);
  await page.waitForFunction((home) => !!document.querySelector('.jk-valley') === home, path === '/');
}
const allOff = async (page: Page, n: number) => {
  await expect.poll(() => devices(page), { timeout: 15_000 }).toEqual({ asked: n, made: n, off: n });
};

test('a visit leaves no graphics device behind, whenever the visitor leaves', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await watch(page);
  await page.goto('/');
  await shown(page);
  expect(await devices(page)).toEqual({ asked: 1, made: 1, off: 0 });
  await go(page, '/pdf/');
  await allOff(page, 1);
  let visits = 1;
  for (const later of [0, 60, 200, 500, 900]) {
    await go(page, '/');
    await asked(page, ++visits);
    await page.waitForTimeout(later);
    await go(page, '/pdf/');
  }
  await allOff(page, visits);
  await go(page, '/');
  await shown(page);
  await go(page, '/pdf/');
  await allOff(page, visits + 1);
  expect(errors).toEqual([]);
});

test('a device that arrives after the visitor has left is turned off', async ({ page }) => {
  await watch(page, 3000);
  await page.goto('/');
  await asked(page, 1);
  await go(page, '/pdf/');
  await allOff(page, 1);
});

test('a visitor who leaves while the graphics card is still building does not wait for it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await watch(page);
  await page.addInitScript(() => {
    (window as unknown as { GPUDevice: { prototype: { createRenderPipelineAsync(): Promise<unknown> } } }).GPUDevice.prototype.createRenderPipelineAsync = () => {
      window.building = true;
      return new Promise(() => undefined);
    };
  });
  await page.goto('/');
  await page.waitForFunction(() => window.building, null, { timeout: 40_000 });
  await go(page, '/pdf/');
  await allOff(page, 1);
  expect(errors).toEqual([]);
});

for (const [what, files] of [['scene', /valley\/scene\.js/], ['nets', /\.nets.*\.bin/]] as const) test(`a valley that cannot load its ${what} turns its device off`, async ({ page }) => {
  await watch(page);
  await page.route(files, (route) => (what === 'nets' && route.request().resourceType() !== 'fetch' ? route.continue() : route.abort()));
  await page.goto('/');
  await asked(page, 1);
  await allOff(page, 1);
});

test('without a graphics device the valley is drawn with WebGL, and can be left and opened again', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined }); });
  await page.goto('/');
  for (let visit = 0; visit < 2; visit++) {
    await shown(page);
    expect(await page.evaluate(() => window.__valley.renderer.backend.isWebGLBackend)).toBe(true);
    await go(page, '/pdf/');
    await go(page, '/');
  }
  expect(errors).toEqual([]);
});
