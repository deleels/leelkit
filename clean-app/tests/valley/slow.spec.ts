import { expect, test } from '@playwright/test';

test('a slow device draws the animals with less work, and keeps a sharp page if blurring does not help', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__valley && !document.getElementById('jk-loader') && !window.__valley.arriving(), null, { timeout: 40_000 });
  const seen = await page.evaluate(() => {
    const valley = window.__valley;
    valley.stop();
    let now = performance.now();
    performance.now = () => now;
    const canvas = document.querySelector<HTMLCanvasElement>('.jk-valley canvas')!;
    const hairs = () => valley.herd.meshes.find((m: any) => m.geometry.attributes.hP).geometry.instanceCount;
    const all = [{ wide: canvas.width, hairs: hairs() }];
    for (let i = 0; i < 400; i++) {
      now += 1000 / 25;
      valley.draw();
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
    const shapes = window.__valley.herd.meshes.map((m: any) => m.geometry);
    return {
      hairs: shapes.find((g: any) => g.attributes.hP).instanceCount / shapes.find((g: any) => g.attributes.hP).attributes.hP.count,
      corners: Math.max(...shapes.filter((g: any) => g.attributes.sP).map((g: any) => g.index.count))
    };
  });
  expect(hairs).toBeCloseTo(0.5, 2);
  expect(corners).toBeLessThan(40);
  await phone.close();
});
