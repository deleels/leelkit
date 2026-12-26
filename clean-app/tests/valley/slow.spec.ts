import { expect, test } from '@playwright/test';
import { go, open, painted } from './steps';

test('a slow device draws the animals with less work, and keeps a sharp page if blurring does not help', async ({ page }) => {
  await open(page);
  const seen = await page.evaluate(() => {
    const valley = window.__valley;
    const canvas = document.querySelector<HTMLCanvasElement>('.jk-valley canvas')!;
    const hairs = () => valley.herd.meshes.find((m) => m.geometry.attributes.hP)!.geometry.instanceCount;
    const all = [{ wide: canvas.width, hairs: hairs() }];
    for (let i = 0; i < 400; i++) {
      window.go(1, 1000 / 25);
      const last = all[all.length - 1];
      if (canvas.width !== last.wide || hairs() !== last.hairs) all.push({ wide: canvas.width, hairs: hairs() });
    }
    return all;
  });
  const [first, less, blurred, sharp] = seen;
  expect(less.wide).toBe(first.wide);
  expect(less.hairs).toBeLessThan(first.hairs * 0.51);
  expect(blurred.wide).toBeLessThan(first.wide);
  expect(sharp).toEqual(less);
  expect(seen.length).toBe(4);
});

test('a phone draws the animals with less work from the start', async ({ browser }) => {
  const phone = await browser.newContext({ viewport: { width: 360, height: 730 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const page = await phone.newPage();
  await page.goto('/');
  await page.waitForFunction(() => window.__valley, null, { timeout: 40_000 });
  const { hairs, corners } = await page.evaluate(() => {
    const shapes = window.__valley.herd.meshes.map((m) => m.geometry);
    return {
      hairs: shapes.find((g) => g.attributes.hP)!.instanceCount / shapes.find((g) => g.attributes.hP)!.attributes.hP.count,
      corners: Math.max(...shapes.filter((g) => g.attributes.sP).map((g) => g.index.count))
    };
  });
  expect(hairs).toBeCloseTo(0.5, 2);
  expect(corners).toBeLessThan(40);
  await phone.close();
});

test('lava that lies on the fields is not sent to the graphics card again for every picture', async ({ page }) => {
  await open(page);
  const { splashes, most } = await page.evaluate(() => {
    const valley = window.__valley;
    valley.stills.balls.work(1);
    window.go(420);
    const { queue } = valley.renderer.backend.device;
    const write = queue.writeBuffer.bind(queue);
    let sent = 0;
    queue.writeBuffer = (buffer: unknown, at: number, data: ArrayBufferView, from = 0, size?: number) => {
      const one = (data as { BYTES_PER_ELEMENT?: number }).BYTES_PER_ELEMENT ?? 1;
      sent += size === undefined ? data.byteLength - from * one : size * one;
      return size === undefined ? write(buffer, at, data, from) : write(buffer, at, data, from, size);
    };
    const each = Array.from({ length: 30 }, () => { sent = 0; window.go(1); return sent; });
    return { splashes: valley.stills.balls.lies()[0], most: each.sort((a, b) => a - b)[15] };
  });
  expect(splashes).toBeGreaterThan(10);
  expect(most).toBeLessThan(200_000);
});

test('a phone keeps its canvas while the valley fills the window, also when the window changes on the way', async ({ browser }) => {
  const phone = await browser.newContext({ viewport: { width: 360, height: 708 }, screen: { width: 360, height: 800 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const page = await phone.newPage();
  await open(page);
  await page.evaluate(() => {
    const canvas = document.querySelector('.jk-valley canvas')!;
    window.changes = 0;
    new MutationObserver((all) => { window.changes += all.length; }).observe(canvas, { attributes: true, attributeFilter: ['width', 'height'] });
  });
  await page.evaluate(() => document.querySelector<HTMLButtonElement>('.jk-play')!.click());
  await painted(page);
  await go(page, 0.3);
  await page.setViewportSize({ width: 360, height: 764 });
  await painted(page);
  await go(page, 2.2);
  await page.evaluate(() => document.querySelector<HTMLButtonElement>('.jk-play-bar button')!.click());
  await painted(page);
  await go(page, 0.3);
  await page.setViewportSize({ width: 360, height: 708 });
  await painted(page);
  await go(page, 2.5);
  await expect(page.locator('.jk-scene').first()).not.toHaveAttribute('data-explore', /./);
  expect(await page.evaluate(() => window.changes)).toBe(0);
  await phone.close();
});
