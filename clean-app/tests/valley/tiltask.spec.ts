import { expect, test, type Page } from '@playwright/test';
import { go, open as load, painted } from './steps';

type Answer = 'granted' | 'denied' | 'silent' | 'refused' | 'default';

async function open(page: Page, answers: Answer[], free = false) {
  await page.addInitScript(([list, open]) => {
    const w = window;
    Object.assign(w, { asked: 0, allowed: open, ears: 0 });
    (DeviceOrientationEvent as unknown as { requestPermission: () => Promise<Answer> }).requestPermission = () => {
      const answer = list[Math.min(w.asked++, list.length - 1)];
      if (answer === 'silent') return new Promise(() => {});
      if (answer === 'refused') return Promise.reject(new Error('no tap'));
      w.allowed ||= answer === 'granted';
      return Promise.resolve(answer);
    };
    const [add, remove] = [window.addEventListener.bind(window), window.removeEventListener.bind(window)];
    const ears = new Set();
    window.addEventListener = (type: string, ear: EventListenerOrEventListenerObject, how?: boolean | AddEventListenerOptions) => { if (type === 'deviceorientation') { ears.add(ear); w.ears = ears.size; } add(type, ear, how); };
    window.removeEventListener = (type: string, ear: EventListenerOrEventListenerObject, how?: boolean | AddEventListenerOptions) => { if (type === 'deviceorientation') { ears.delete(ear); w.ears = ears.size; } remove(type, ear, how); };
    w.turn = (side: number) => {
      for (let i = 0; i < 60; i++) {
        if (w.allowed) window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: 45, gamma: side * Math.min(1, i / 20) }));
        w.go(1);
      }
      return w.__valley.eye.x;
    };
  }, [answers, free] as const);
  await page.addInitScript(() => {
    window.clicks = 0;
    window.addEventListener('click', () => { window.clicks++; });
  });
  await load(page);
}
const turn = (page: Page, side: number) => page.evaluate((s) => window.turn(s), side) as Promise<number>;
const asked = (page: Page) => page.evaluate(() => window.asked) as Promise<number>;
async function tap(page: Page, press: () => Promise<void>) {
  const before = await page.evaluate(() => window.clicks);
  await press();
  await page.waitForFunction((n) => window.clicks > n, before);
  await painted(page);
}
const tapValley = (page: Page) => tap(page, () => page.touchscreen.tap(180, 400));
const tapPlay = async (page: Page) => {
  await tap(page, () => page.locator('.jk-play').tap());
  await go(page, 1.5);
};

test.use({ viewport: { width: 360, height: 730 }, hasTouch: true, isMobile: true });

test('turns that come without a question move the view at once', async ({ page }) => {
  await open(page, ['silent'], true);
  expect(Math.abs(await turn(page, 18))).toBeGreaterThan(1.2);
  await tapValley(page);
  expect(await asked(page), 'no question is needed').toBe(0);
});

test('a first tap on a button asks', async ({ page }) => {
  await open(page, ['granted']);
  await tapPlay(page);
  expect(await asked(page)).toBe(1);
  expect(Math.abs(await turn(page, 18))).toBeGreaterThan(1.2);
  expect(await page.evaluate(() => window.ears), 'one listener').toBe(1);
  await tapValley(page);
  expect(await asked(page)).toBe(1);
});

for (const nothing of ['silent', 'refused', 'default'] as const) test(`a tap that gets no answer leaves the next one its chance, ${nothing}`, async ({ page }) => {
  await open(page, [nothing, 'granted']);
  await tapPlay(page);
  await tapValley(page);
  expect(await asked(page)).toBe(2);
  expect(Math.abs(await turn(page, 18))).toBeGreaterThan(1.2);
  expect(await page.evaluate(() => window.ears), 'one listener').toBe(1);
});

test('after a no it never asks again, also when the valley is made again', async ({ page }) => {
  await open(page, ['denied']);
  await tapPlay(page);
  await tapValley(page);
  expect(await asked(page)).toBe(1);
  await page.goBack();
  await expect(page.locator('.jk-scene').first()).toHaveAttribute('data-explore', 'closing');
  await go(page, 3);
  await expect(page.locator('.jk-scene').first()).not.toHaveAttribute('data-explore', /./);
  await page.locator('.jk-quick button').first().tap();
  await page.waitForFunction(() => !document.querySelector('.jk-valley'));
  await page.goBack();
  await page.waitForFunction(() => document.querySelector('.jk-scene [data-live], .jk-scene[data-live]') && !window.__valley.arriving(), null, { timeout: 40_000 });
  await tapPlay(page);
  await tapValley(page);
  expect(await asked(page)).toBe(1);
});

test('a phone that is held still stays tilted', async ({ page }) => {
  await open(page, ['silent'], true);
  await turn(page, 0);
  const before = await turn(page, 15);
  expect(Math.abs(before)).toBeGreaterThan(1);
  await go(page, 2.5);
  const still = await page.evaluate(() => window.__valley.eye.x);
  expect(Math.abs(still - before), 'the view stays').toBeLessThan(0.15);
  const after = await page.evaluate(() => {
    for (let i = 0; i < 40; i++) {
      window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: 45, gamma: 15 }));
      window.go(1);
    }
    return window.__valley.eye.x;
  });
  expect(Math.abs(after - before), 'the middle stays').toBeLessThan(0.15);
});
