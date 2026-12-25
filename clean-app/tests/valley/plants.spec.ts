import { expect, test, type Page } from '@playwright/test';
// @ts-expect-error upng-js has no types
import UPNG from 'upng-js';

const SIZES = { wide: { width: 1440, height: 860 }, tall: { width: 390, height: 800 } };
/** The least room between the roots of a flower and of anything else that stands there. One unit is 100 mm. */
const ROOM = 0.3;
/** How much darker the ground behind a plant may be than the same cloth beside it, from 0 to 255 */
const DARKER = 24;

async function open(page: Page, layout: keyof typeof SIZES) {
  await page.setViewportSize(SIZES[layout]);
  await page.goto('/');
  await page.waitForFunction(() => window.__valley && !document.getElementById('jk-loader') && !window.__valley.arriving(), null, { timeout: 40_000 });
  await page.evaluate(() => {
    const valley = window.__valley;
    valley.hold(true);
    valley.stop();
    valley.meal.next = valley.heading.next = Infinity;
    valley.sharpness(1);
    let now = performance.now();
    performance.now = () => now;
    window.go = (frames) => { for (let i = 0; i < frames; i++) { now += 1000 / 60; valley.draw(); } };
    window.go(30);
  });
  await page.click('.jk-play');
  await page.evaluate(() => window.go(200));
  await page.addStyleTag({ content: '.jk-play-bar, .jk-explore-close { display: none !important }' });
}

for (const layout of ['wide', 'tall'] as const) {
  test(`no flower grows into another plant, ${layout}`, async ({ page }) => {
    await open(page, layout);
    const { flowers, close } = await page.evaluate((room) => {
      const all = [...window.__valley.jelly.things.values()].filter(({ name }: any) => /^(flower|plant|tree|hut|buffalo)/.test(name));
      const flowers = all.filter(({ name }: any) => name.startsWith('flower'));
      const far = (a: any, b: any) => Math.hypot(a.foot[0] - b.foot[0], a.foot[2] - b.foot[2]);
      return { flowers: flowers.length, close: flowers.flatMap((a: any) => all.filter((b: any) => a !== b && far(a, b) < room).map((b: any) => `${a.name} and ${b.name}: ${far(a, b).toFixed(2)}`)) };
    }, ROOM);
    expect(flowers).toBeGreaterThan(5);
    expect(close).toEqual([]);
  });

  test(`the ground behind a plant looks like the ground beside it, ${layout}`, async ({ page }) => {
    await open(page, layout);
    const spots = await page.evaluate(() => {
      const found: Record<string, { l: number; r: number; t: number; b: number }> = {};
      for (let y = 2; y < innerHeight; y += 3) for (let x = 2; x < innerWidth; x += 3) {
        const name = window.__valley.at(x, y);
        if (!/^(flower|tree)/.test(name)) continue;
        const o = (found[name] ??= { l: x, r: x, t: y, b: y });
        Object.assign(o, { l: Math.min(o.l, x), r: Math.max(o.r, x), b: Math.max(o.b, y) });
      }
      for (const one of window.__valley.jelly.things.values()) if (/^(flower|tree|plant)/.test(one.name)) Object.assign(one.long, { x: -1, to: -1, v: 0 });
      window.go(3);
      return found;
    });
    const shot = await page.screenshot();
    const image = UPNG.decode(shot.buffer.slice(shot.byteOffset, shot.byteOffset + shot.byteLength) as ArrayBuffer);
    const data = new Uint8Array(UPNG.toRGBA8(image)[0]);
    const { width, height } = image;
    const dark: string[] = [];
    const all: number[] = [];
    for (const [name, { l, r, t, b }] of Object.entries(spots)) {
      const wide = Math.max(12, r - l);
      // Grass, water and rice are compared with their own kind.
      const sums = { in: {} as Record<string, number[]>, out: {} as Record<string, number[]> };
      for (let y = Math.max(0, Math.round((t + b) / 2)); y < Math.min(height, b + 4); y++) for (let x = Math.max(0, l - wide * 2); x < Math.min(width, r + wide * 2); x++) {
        const [red, green, blue] = data.subarray((y * width + x) * 4, (y * width + x) * 4 + 3);
        const sum = (sums[x >= l && x <= r ? 'in' : 'out'][green >= red ? 'grass' : blue > green ? 'water' : 'rice'] ??= [0, 0]);
        sum[0] += red * 0.3 + green * 0.59 + blue * 0.11;
        sum[1]++;
      }
      let [darker, count] = [0, 0];
      for (const [kind, [light, n]] of Object.entries(sums.in)) {
        const beside = sums.out[kind];
        if (n < 30 || !beside || beside[1] < 60) continue;
        darker += beside[0] / beside[1] * n - light;
        count += n;
      }
      if (!count) continue;
      all.push(darker / count);
      if (darker / count > DARKER) dark.push(`${name}: ${(darker / count).toFixed(1)}`);
    }
    console.log(`${layout}: ${all.length} places, darkest ${Math.max(...all).toFixed(1)}, middle ${all.sort((a, b) => a - b)[all.length >> 1].toFixed(1)}`);
    expect(dark).toEqual([]);
  });
}
