import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window { __valley: any; go: (frames: number) => void }
}

/** Opens the page. The clock of the valley then only moves with `go`, one picture at a time. */
async function open(page: Page) {
  await page.addInitScript(() => { Element.prototype.requestFullscreen = undefined as never; });
  await page.goto('/');
  await page.waitForFunction(() => window.__valley && !document.getElementById('jk-loader') && !window.__valley.arriving(), null, { timeout: 40_000 });
  await page.evaluate(() => {
    const valley = window.__valley;
    valley.hold(true);
    valley.stop();
    let now = performance.now();
    performance.now = () => now;
    window.go = (frames) => { for (let i = 0; i < frames; i++) { now += 1000 / 60; valley.draw(); } };
    window.go(1);
  });
}
/** Where the picture is in the window: the size of one unit of the view, its middle, its horizon and the edges of the saliva */
const place = (page: Page) => page.evaluate(() => {
  const { left, top } = document.querySelector('.jk-valley canvas')!.getBoundingClientRect();
  const { zoom, x, y, glass } = window.__valley.lies();
  return { zoom, x: left + x, y: top + y, glass: [left + glass[0], top + glass[1], glass[2], glass[3]] };
});
/** Draws one picture after the other and gives the longest way a corner of the picture goes, and the largest change of that. `speed` is how fast it went before. */
async function film(page: Page, frames: number, speed = 0) {
  const seen = [await place(page)];
  for (let i = 0; i < frames; i++) {
    await page.evaluate(() => window.go(1));
    seen.push(await place(page));
  }
  const steps = seen.slice(1).map((now, i) => Math.hypot(now.x - seen[i].x, now.y - seen[i].y, (now.zoom - seen[i].zoom) * 0.58));
  return { longest: Math.max(...steps), jerk: Math.max(...steps.map((v, i) => Math.abs(v - (steps[i - 1] ?? speed)))), speed: steps[steps.length - 1], end: seen[seen.length - 1] };
}

for (const size of [{ width: 1440, height: 900 }, { width: 412, height: 860 }]) test(`the valley fills the window and goes back in one soft move, ${size.width} wide`, async ({ page }) => {
  await page.setViewportSize(size);
  await open(page);
  const home = await place(page);
  await page.click('.jk-play');
  const out = await film(page, 110);
  await expect(page.locator('.jk-scene').first()).toHaveAttribute('data-explore', 'open');
  expect(out.end.y).not.toBeCloseTo(home.y, 0);
  // Escape halfway, when it moves the most
  await page.keyboard.press('Escape');
  const some = await film(page, 24, out.speed);
  await page.evaluate(() => document.querySelector<HTMLButtonElement>('.jk-play')!.click());
  const again = await film(page, 24, some.speed);
  await page.keyboard.press('Escape');
  const back = await film(page, 130, again.speed);
  await expect(page.locator('.jk-scene').first()).not.toHaveAttribute('data-explore', /./);
  for (const { longest, jerk } of [out, some, again, back]) {
    expect(longest).toBeLessThan(8);
    expect(jerk).toBeLessThan(1);
  }
  for (const k of ['zoom', 'x', 'y'] as const) expect(back.end[k]).toBeCloseTo(home[k], 0);
});

test('a window that grows on the way does not make the picture jump', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 760 });
  await open(page);
  await page.click('.jk-play');
  const { speed } = await film(page, 14);
  const before = await place(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => new Promise((resolve) => { requestAnimationFrame(() => setTimeout(resolve)); }));
  const after = await place(page);
  expect(Math.abs(after.zoom - before.zoom)).toBeLessThan(6);
  expect(Math.abs(after.x - before.x)).toBeLessThan(2);
  const rest = await film(page, 120, speed);
  expect(rest.longest).toBeLessThan(10);
  expect(rest.jerk).toBeLessThan(1);
});

test('the saliva keeps its size and place when the valley goes back into the page', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await page.evaluate(() => {
    const valley = window.__valley;
    valley.pulled.out = true;
    valley.prepareVisit();
    valley.startVisit();
  });
  const scene = page.locator('.jk-scene').first();
  for (let i = 0; i < 38; i++) await page.evaluate(() => window.go(30));
  await expect(scene).toHaveAttribute('data-explore', 'open');
  const { glass } = await place(page);
  expect(glass).toEqual([0, 0, 1440, 900]);
  for (let i = 0; i < 80; i++) {
    await page.evaluate(() => window.go(3));
    const now = await place(page);
    now.glass.forEach((v, k) => expect(v).toBeCloseTo(glass[k], 0));
  }
  await expect(scene).not.toHaveAttribute('data-explore', /./);
  expect(await page.evaluate(() => window.__valley.stills.slobber().mesh.visible)).toBe(true);
});

test('the egret flies in and lands, and no picture jumps', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  const seen = await page.evaluate(() => {
    const valley = window.__valley;
    document.querySelector<HTMLButtonElement>('.jk-palette button')!.click();
    return new Promise<number[][]>((resolve) => { setTimeout(() => {
      const at: number[][] = [];
      for (let i = 0; i < 60 * 7.6; i++) {
        window.go(1);
        const { x, y, z } = valley.joints.egret.g.position.clone().setFromMatrixPosition(valley.joints.egret.g.matrix);
        if (valley.jelly.things.get('egret').long.x > -0.9) at.push([x, y, z]);
      }
      resolve(at);
    }, 300); });
  });
  const rest = seen[seen.length - 1];
  const far = seen.map((v) => Math.hypot(...v.map((q, k) => q - rest[k])));
  expect(far[0]).toBeGreaterThan(150);
  expect(far[far.length - 1]).toBeLessThan(1);
  const steps = seen.slice(1).map((v, i) => Math.hypot(...v.map((q, k) => q - seen[i][k])));
  expect(Math.max(...steps)).toBeLessThan(6);
  expect(Math.max(...steps.map((v, i) => Math.abs(v - (steps[i - 1] ?? v))))).toBeLessThan(2);
});

test('on a phone the valley fills the window only, and the back button closes it', async ({ browser }) => {
  const phone = await browser.newContext({ viewport: { width: 360, height: 708 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await phone.newPage();
  await page.addInitScript(() => {
    (window as any).asked = 0;
    Element.prototype.requestFullscreen = () => { (window as any).asked++; return Promise.resolve(); };
  });
  await page.goto('/privacy/');
  await page.goto('/');
  await page.waitForFunction(() => window.__valley && !document.getElementById('jk-loader') && !window.__valley.arriving(), null, { timeout: 40_000 });
  const scene = page.locator('.jk-scene').first();
  const steps = () => page.evaluate(() => [location.pathname, window.history.state?.valley ?? false]);
  const open = async () => {
    await page.click('.jk-play');
    await expect(scene).toHaveAttribute('data-explore', 'open');
    expect(await steps()).toEqual(['/', true]);
  };
  const closed = async () => {
    await expect(scene).not.toHaveAttribute('data-explore', /./);
    expect(await steps()).toEqual(['/', false]);
  };
  await open();
  await expect(page.locator('.jk-play-bar svg')).toHaveCount(1);
  await page.evaluate(() => window.history.back());
  await closed();
  await open();
  await page.click('.jk-play-bar button');
  await closed();
  await open();
  await page.keyboard.press('Escape');
  await closed();
  expect(await page.evaluate(() => (window as any).asked)).toBe(0);
  // Nothing of it is left in the history, so one more step back leaves the page.
  await page.goBack();
  expect(new URL(page.url()).pathname).toBe('/privacy/');
  await phone.close();
});

test('on a laptop the valley asks for the full screen', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).asked = 0;
    Element.prototype.requestFullscreen = () => { (window as any).asked++; return Promise.resolve(); };
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__valley && !document.getElementById('jk-loader') && !window.__valley.arriving(), null, { timeout: 40_000 });
  await page.click('.jk-play');
  await expect(page.locator('.jk-scene').first()).toHaveAttribute('data-explore', 'open');
  expect(await page.evaluate(() => (window as any).asked)).toBe(1);
  expect(await page.evaluate(() => window.history.state?.valley ?? false)).toBe(false);
});
