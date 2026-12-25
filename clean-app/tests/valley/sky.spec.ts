import { expect, test } from '@playwright/test';

const SIZES = { wide: { width: 1440, height: 860 }, tall: { width: 412, height: 860 } };
const SUN = { wide: [0, 0.022], tall: [0.035, 0.04] };

for (const layout of ['wide', 'tall'] as const) for (const graphics of ['WebGPU', 'WebGL']) test(`the sky moves and stays a dawn, ${layout}, ${graphics}`, async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (graphics === 'WebGL') await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined }); });
  await page.setViewportSize(SIZES[layout]);
  await page.goto('/');
  await page.waitForFunction(() => window.__valley && !document.getElementById('jk-loader') && !window.__valley.arriving(), null, { timeout: 60_000 });
  expect(await page.evaluate(() => !!window.__valley.renderer.backend.isWebGLBackend)).toBe(graphics === 'WebGL');
  await page.evaluate(() => {
    const valley = window.__valley;
    valley.stop();
    let now = performance.now();
    performance.now = () => now;
    document.querySelector<HTMLButtonElement>('.jk-play')!.click();
    (window as any).pass = (seconds: number) => { for (let i = 0; i < seconds * 30; i++) { now += 1000 / 30; valley.draw(); } };
  });
  // The page gives the canvas its new size on its own time, and the picture then moves with the clock of the test.
  await expect.poll(async () => {
    await page.evaluate(() => (window as any).pass(0.5));
    return page.evaluate(() => { const box = document.querySelector('.jk-valley canvas')!.getBoundingClientRect(); return !window.__valley.lies().moving && box.top <= 0 && box.left <= 0 && box.right >= innerWidth && box.bottom >= innerHeight; });
  }, { timeout: 20_000 }).toBe(true);
  const times = await page.evaluate((sun) => {
    const valley = window.__valley;
    const canvas = document.querySelector<HTMLCanvasElement>('.jk-valley canvas')!;
    const box = canvas.getBoundingClientRect();
    const pad = Object.assign(document.createElement('canvas'), { width: innerWidth, height: innerHeight }).getContext('2d', { willReadFrequently: true })!;
    return Array.from({ length: 7 }, () => {
      (window as any).pass(3);
      pad.drawImage(canvas, box.left, box.top, box.width, box.height);
      const own = valley.lies();
      const [x, y] = [box.left + own.x + sun[0] * own.zoom, box.top + own.y - sun[1] * own.zoom];
      const found: { far: number; colour: number[] }[] = [];
      for (let py = 6; py < y; py += 12) for (let px = 6; px < innerWidth; px += 12) {
        if (valley.at(px, py) !== 'sky') continue;
        const { data } = pad.getImageData(px - 4, py - 4, 8, 8);
        found.push({ far: Math.hypot(px - x, py - y), colour: [0, 1, 2].map((k) => data.filter((_, i) => i % 4 === k).reduce((a, b) => a + b, 0) / (data.length / 4)) });
      }
      found.sort((a, b) => a.far - b.far);
      const mean = (part: typeof found) => [0, 1, 2].map((k) => part.reduce((sum, { colour }) => sum + colour[k], 0) / part.length);
      const share = Math.floor(found.length / 5);
      return { near: mean(found.slice(0, share)), middle: mean(found.slice(share * 2, share * 3)), far: mean(found.slice(-share)) };
    });
  }, SUN[layout]);
  for (const [i, { near, middle, far }] of times.entries()) {
    const said = `after ${(i + 1) * 3} seconds: ${[near, middle, far].map((c) => c.map(Math.round).join(' ')).join(', ')}`;
    expect(near[0] - near[2], `warm at the sun ${said}`).toBeGreaterThan(40);
    expect(near[1] - near[2] - (far[1] - far[2]), `more golden at the sun than far from it ${said}`).toBeGreaterThan(20);
    for (const [r, g, b] of [near, middle, far]) {
      expect(r, `no green or blue sky ${said}`).toBeGreaterThan(g + 8);
      expect(b - r, `no blue sky ${said}`).toBeLessThan(25);
      expect(r, `no night ${said}`).toBeGreaterThan(150);
    }
  }
  const swing = Math.max(...(['near', 'middle', 'far'] as const).flatMap((where) => [0, 1, 2].map((k) => Math.max(...times.map((t) => t[where][k])) - Math.min(...times.map((t) => t[where][k])))));
  expect(swing, 'the light goes through the sky').toBeGreaterThan(6);
  expect(errors).toEqual([]);
});
