import { expect, test, type Page } from '@playwright/test';

const SUN = { wide: [0, 0.022], tall: [0.035, 0.04] };

/** Notes in every picture where the sun of the loading screen and the sun of the valley are in the window, and how far the view is from the edge of the pictures. */
async function watch(page: Page, [x, y]: number[], widest: number) {
  await page.addInitScript(({ x, y, widest }) => {
    const seen: any[] = ((window as any).seen = []);
    const note = () => {
      const sun = document.querySelector('#jk-loader img')?.getBoundingClientRect();
      const valley = (window as any).__valley;
      const canvas = document.querySelector('.jk-valley canvas')?.getBoundingClientRect();
      const own = valley && canvas ? valley.lies() : null;
      seen.push({
        at: performance.now(),
        arriving: document.documentElement.dataset.arriving !== undefined,
        clear: Number(getComputedStyle(document.querySelector('.jk-loader-mover') ?? document.body).opacity),
        loader: sun ? [sun.left + sun.width / 2, sun.top + sun.height / 2, sun.width] : null,
        valley: own ? [canvas!.left + own.x + x * own.zoom, canvas!.top + own.y - y * own.zoom, own.zoom] : null,
        room: own ? widest - Math.abs(valley.view.mid) - valley.view.side : 0
      });
      requestAnimationFrame(note);
    };
    requestAnimationFrame(note);
  }, { x, y, widest });
}
const ready = (page: Page) => page.waitForFunction(() => window.__valley && !document.getElementById('jk-loader') && !window.__valley.lies().moving, null, { timeout: 40_000 });

for (const [width, height] of [[320, 568], [360, 730], [430, 932], [768, 1024], [1440, 900]]) test(`the sun stays in the middle until the valley takes it over, ${width} wide`, async ({ page }) => {
  const tall = width < 700 && height > width;
  await page.setViewportSize({ width, height });
  await watch(page, SUN[tall ? 'tall' : 'wide'], 0.5 / (tall ? 1.9 : 0.86));
  await page.goto('/');
  await ready(page);
  const seen: any[] = await page.evaluate(() => (window as any).seen);
  const loading = seen.filter((s) => s.loader);
  expect(loading.length).toBeGreaterThan(20);
  for (const { loader } of loading) expect(Math.abs(loader[0] - width / 2)).toBeLessThan(1);
  // Both suns are on the page while one fades into the other. The view moves after that.
  const both = seen.filter((s) => s.loader && s.arriving && s.valley);
  expect(both.length).toBeGreaterThan(3);
  const fading = both.filter((s) => s.clear > 0);
  expect(fading.length).toBeGreaterThan(3);
  for (const { loader, valley } of fading) expect(Math.hypot(loader[0] - valley[0], loader[1] - valley[1])).toBeLessThan(1);
  const after = seen.slice(seen.indexOf(both[0]));
  for (const { room } of after) expect(room).toBeGreaterThan(-1e-6);
  // It moves one way, without a jump, to where the valley is at rest.
  const end = after[after.length - 1].valley;
  after.slice(1).forEach((now, i) => {
    const was = after[i];
    const time = Math.max(1, (now.at - was.at) / 16.7);
    expect(Math.hypot(now.valley[0] - was.valley[0], (now.valley[2] - was.valley[2]) * 0.26) / time).toBeLessThan(4);
    expect(now.valley[0]).toBeGreaterThan(was.valley[0] - 0.3);
  });
  await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  const rest = await page.evaluate(() => window.__valley.lies());
  expect(rest.x).toBeCloseTo(width / 2, 0);
  expect(end[2]).toBeCloseTo(rest.zoom, 0);
});

test('a tap during loading shows the valley at rest', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 730 });
  await page.goto('/');
  await page.waitForTimeout(400);
  await page.mouse.click(180, 300);
  await expect(page.locator('#jk-loader')).toHaveCount(0);
  await page.waitForFunction(() => window.__valley && document.querySelector('[data-live]'), null, { timeout: 40_000 });
  const { x, moving } = await page.evaluate(() => window.__valley.lies());
  expect(moving).toBe(false);
  expect(x).toBeCloseTo(180, 0);
});

test('with less motion there is no loading screen and the picture stands still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 360, height: 730 });
  await page.goto('/');
  await expect(page.locator('.jk-valley img')).toBeVisible();
  await expect(page.locator('#jk-loader')).toBeHidden();
});
