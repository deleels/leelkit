import { expect, test } from '@playwright/test';
// @ts-expect-error upng-js has no types
import UPNG from 'upng-js';

const SIZES = { wide: { width: 1440, height: 860 }, tall: { width: 390, height: 800 } };

for (const layout of ['wide', 'tall'] as const) {
  test(`the sky is cream and pink, ${layout}`, async ({ page }) => {
    await page.setViewportSize(SIZES[layout]);
    await page.goto('/');
    await page.waitForFunction(() => window.__valley && !document.getElementById('jk-loader') && !window.__valley.arriving(), null, { timeout: 40_000 });
    await page.click('.jk-play');
    await page.waitForTimeout(2500);
    const places: [number, number][] = await page.evaluate(() => {
      const found: [number, number][] = [];
      const step = innerWidth / 12;
      const clear = (x: number, y: number) => [[0, 0], [-8, 0], [8, 0], [0, -8], [0, 8]].every(([a, b]) => window.__valley.at(x + a, y + b) === 'sky' && document.elementFromPoint(x + a, y + b)?.closest('button') == null);
      for (let y = 20; y < innerHeight / 2; y += step) for (let x = step / 2; x < innerWidth; x += step) if (clear(x, y)) found.push([Math.round(x), Math.round(y)]);
      return found;
    });
    const shot = await page.screenshot();
    const image = UPNG.decode(shot.buffer.slice(shot.byteOffset, shot.byteOffset + shot.byteLength) as ArrayBuffer);
    const data = new Uint8Array(UPNG.toRGBA8(image)[0]);
    const colours = places.map(([x, y]) => {
      const sum = [0, 0, 0];
      for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) for (let k = 0; k < 3; k++) sum[k] += data[((y + j) * image.width + x + i) * 4 + k] / 81;
      return { x, y, colour: sum.map(Math.round) };
    });
    console.log(`${layout}: ${colours.length} places, ${colours.slice(0, 4).map(({ colour }) => colour.join(' ')).join(', ')}`);
    expect(colours.length).toBeGreaterThan(8);
    expect(colours.filter(({ colour: [red, green, blue] }) => red < 200 || red < green || red < blue + 20)).toEqual([]);
  });
}
