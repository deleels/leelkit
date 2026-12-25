import { expect, test } from '@playwright/test';

const SIZES = [[360, 730], [320, 568], [430, 932], [1440, 860], [1000, 1100]];

for (const [width, height] of SIZES) test(`no gap shows when the phone is tilted as far as it goes, ${width} wide`, async ({ browser }) => {
  const phone = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true });
  const page = await phone.newPage();
  await page.addInitScript(() => { delete (window.DeviceOrientationEvent as any).requestPermission; });
  await page.goto('/');
  await page.waitForFunction(() => window.__valley && !document.getElementById('jk-loader') && !window.__valley.arriving(), null, { timeout: 40_000 });
  await page.evaluate(() => {
    const valley = window.__valley;
    valley.stop();
    let now = performance.now();
    performance.now = () => now;
    valley.renderer.setClearColor(0x00ff00, 1);
    const canvas = document.querySelector<HTMLCanvasElement>('.jk-valley canvas')!;
    const pad = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height }).getContext('2d', { willReadFrequently: true })!;
    // Tilts, waits until the view has followed, and counts the pixels in the window where no picture is.
    (window as any).tilt = (side: number, up: number, frames = 70) => {
      for (let i = 0; i < frames; i++) {
        now += 1000 / 60;
        window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: 45 + up, gamma: side }));
        valley.draw();
      }
      const sharp = canvas.width / canvas.getBoundingClientRect().width;
      const box = document.querySelector('.jk-valley')!.getBoundingClientRect();
      const [wide, high] = [Math.floor(box.width * sharp), Math.floor((Math.min(innerHeight, box.bottom) - Math.max(0, box.top)) * sharp)];
      pad.drawImage(canvas, 0, 0);
      const { data } = pad.getImageData(0, 0, wide, high);
      let gaps = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i + 1] > 150 && data[i + 1] - Math.max(data[i], data[i + 2]) > 90) gaps++;
      return { gaps, x: valley.eye.x, y: valley.eye.y };
    };
    (window as any).tilt(0, 0, 5);
  });
  const ways = [[0, 0], [-19, 0], [19, 0], [0, -19], [0, 19], [-19, -19], [19, 19], [-19, 19], [19, -19]];
  for (const full of [false, true]) {
    if (full) {
      await page.evaluate(() => document.querySelector<HTMLButtonElement>('.jk-play')!.click());
      await page.evaluate(() => (window as any).tilt(0, 0, 130));
    }
    for (const [side, up] of ways) {
      const { gaps, x } = await page.evaluate(([a, b]) => (window as any).tilt(a, b), [side, up]);
      expect(gaps, `${side} to the side and ${up} up, ${full ? 'whole window' : 'on the page'}`).toBeLessThan(12);
      if (width < 700 && side) expect(Math.abs(x)).toBeGreaterThan(1.4);
    }
  }
  // The mountain turns as far as it goes while the phone is tilted.
  for (const side of [-19, 19]) {
    await page.evaluate((a) => (window as any).tilt(a, 0), side);
    const [x, y] = await page.evaluate(() => {
      const all: number[][] = [];
      for (let y = 4; y < innerHeight; y += 4) for (let x = 2; x < innerWidth; x += 4) if (window.__valley.at(x, y) === 'volcano') all.push([x, y]);
      const middle = [0, 1].map((k) => all.reduce((sum, at) => sum + at[k], 0) / all.length);
      const far = (at: number[]) => Math.hypot(at[0] - middle[0], at[1] - middle[1]);
      return all.reduce((best, at) => (far(at) < far(best) ? at : best));
    });
    for (const to of [2, width - 2]) {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(to, y, { steps: 8 });
      const { gaps } = await page.evaluate((a) => (window as any).tilt(a, 0, 60), side);
      const turned = await page.evaluate(() => Math.abs(window.__valley.jelly.things.get('volcano').twist.x));
      await page.mouse.up();
      expect(gaps, `${side} to the side, mountain pulled to ${to}`).toBeLessThan(12);
      expect(turned).toBeGreaterThan(0.1);
      await page.evaluate((a) => (window as any).tilt(a, 0, 260), side);
    }
  }
  await phone.close();
});
