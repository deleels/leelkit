import type { Page } from '@playwright/test';

export async function open(page: Page, timeout = 40_000) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { Element.prototype.requestFullscreen = undefined as never; });
  await page.goto('/');
  await page.waitForFunction(() => {
    const valley = window.__valley;
    if (!valley || !document.querySelector('[data-live] .jk-valley') || document.getElementById('jk-loader') || document.documentElement.dataset.arriving !== undefined) return false;
    valley.stop();
    let now = performance.now();
    performance.now = () => now;
    window.go = (frames, long = 1000 / 60) => {
      for (let i = 0; i < frames; i++) {
        now += long;
        window.__valley.draw();
      }
    };
    window.spot = ({ foot: [x, y, z], tall }) => {
      const { eye, view } = window.__valley;
      const { left, top, width, height } = document.querySelector('.jk-valley canvas')!.getBoundingClientRect();
      const one = height / (view.top + view.bottom) / -z;
      return { x: left + ((x - eye.x) / -z / view.side + 1) * width / 2, y: top + view.top * one * -z - (y + 0.1 - 4.5 - eye.y) * one, high: tall * one };
    };
    while (valley.arriving()) window.go(1);
    return true;
  }, null, { timeout });
  return errors;
}

export const go = (page: Page, seconds: number) => page.evaluate((frames) => window.go(frames), Math.round(seconds * 60));

export const painted = (page: Page) => page.evaluate(() => new Promise<void>((resolve) => { requestAnimationFrame(() => setTimeout(resolve)); }));

export async function play(page: Page) {
  await page.click('.jk-play');
  await painted(page);
  await go(page, 3.4);
}
