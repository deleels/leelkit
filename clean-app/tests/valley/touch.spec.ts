import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window { __valley: any }
}

async function open(page: Page, full = true) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { Element.prototype.requestFullscreen = undefined as never; });
  await page.goto('/');
  await page.waitForFunction(() => window.__valley && !document.getElementById('jk-loader') && !window.__valley.arriving(), null, { timeout: 40_000 });
  if (full) {
    await page.click('.jk-play');
    await page.waitForTimeout(3000);
  }
  await page.addStyleTag({ content: '.jk-play-bar { pointer-events: none }' });
  return errors;
}

/** One place on the page for every thing, as far from its edge as possible. */
const places = (page: Page) => page.evaluate(() => {
  const valley = window.__valley;
  valley.hold(true);
  valley.draw();
  const step = 4;
  const found: Record<string, [number, number][]> = {};
  for (let y = 40; y < innerHeight - 4; y += step) for (let x = 4; x < innerWidth - 4; x += step) if (!document.elementFromPoint(x, y)?.closest('button, a')) (found[valley.at(x, y)] ??= []).push([x, y]);
  return Object.fromEntries(Object.entries(found).map(([name, spots]) => {
    const mean = [0, 1].map((k) => spots.reduce((n, s) => n + s[k], 0) / spots.length);
    return [name, spots.reduce((a, b) => (Math.hypot(b[0] - mean[0], b[1] - mean[1]) < Math.hypot(a[0] - mean[0], a[1] - mean[1]) ? b : a))];
  })) as Record<string, [number, number]>;
});

for (const size of [{ width: 1600, height: 1000 }, { width: 412, height: 860 }]) test(`every object can be pulled, and only that object is held, ${size.width} wide`, async ({ page }) => {
  await page.setViewportSize(size);
  const errors = await open(page);
  const spots = await places(page);
  const names: string[] = await page.evaluate(() => [...window.__valley.jelly.things.keys()]);
  const hidden = names.filter((name) => !spots[name]);
  const covered = await page.evaluate((list) => {
    const { jelly, stills, eye, at } = window.__valley;
    const view = stills.page && document.querySelector('canvas')!.getBoundingClientRect();
    return list.map((name: string) => {
      const [x, y, z] = jelly.things.get(name).foot;
      const px = view.left + ((x - eye.x) / -z / window.__valley.view.side + 1) * view.width / 2;
      const { top, bottom } = window.__valley.view;
      const py = view.top + (top - (y + 0.1 - 4.5 - eye.y) / -z) / (top + bottom) * view.height;
      const inside = px > 4 && py > 44 && px < innerWidth - 4 && py < innerHeight - 4;
      return { name, over: inside ? at(px, py) : 'outside the view' };
    });
  }, hidden);
  expect(covered.filter(({ over }: { over: string }) => over === 'ground' || over === 'sky')).toEqual([]);

  const wrong: string[] = [];
  for (const name of names.filter((n) => spots[n])) {
    const [x, y] = await page.evaluate(([own, near]) => {
      const spots: [number, number][] = [];
      // Clouds drift, so the place found at the start may be beside them now.
      for (let j = -12; j <= 12; j += 4) for (let i = -48; i <= 48; i += 4) if (!document.elementFromPoint(near[0] + i, near[1] + j)?.closest('button, a') && window.__valley.at(near[0] + i, near[1] + j) === own) spots.push([near[0] + i, near[1] + j]);
      return spots.sort((a, b) => Math.hypot(a[0] - near[0], a[1] - near[1]) - Math.hypot(b[0] - near[0], b[1] - near[1]))[0] ?? near;
    }, [name, spots[name]] as const);
    await page.mouse.move(x, y);
    await page.mouse.down();
    const inward = x > size.width / 2 ? -1 : 1; // leaving the page lets go
    await page.mouse.move(x + 30 * inward, y - 24);
    await page.mouse.move(x + 60 * inward, y - 36);
    await page.waitForTimeout(110);
    const seen = await page.evaluate((own) => {
      const { jelly } = window.__valley;
      const hand = jelly.held();
      const others = [...jelly.things.values()].filter((o: any) => o.name !== own && (o.x.to || o.z.to || o.twist.to || o.long.to)).length;
      const one = jelly.things.get(own);
      const moved = one.cloth ? Math.hypot(hand?.slot.x.x ?? 0, hand?.slot.y.x ?? 0) : Math.hypot(one.x.x, one.long.x, one.twist.x);
      return { held: hand?.one?.name, others, moved, finite: Number.isFinite(moved) };
    }, name);
    await page.mouse.up();
    if (seen.held !== name || seen.others || seen.moved < 0.01 || !seen.finite) wrong.push(`${name}: ${JSON.stringify(seen)}`);
  }
  console.log(`${names.length - hidden.length} objects pulled, ${hidden.length} out of view or behind another`);
  expect(wrong).toEqual([]);
  await page.waitForTimeout(4000);
  const still = await page.evaluate(() => [...window.__valley.jelly.things.values()].filter((o: any) => Math.abs(o.x.x) > Math.abs(o.tall) * 0.1).map((o: any) => o.name));
  expect(still).toEqual([]);
  expect(errors).toEqual([]);
});

test('everything stands on the ground, and goes with it when the ground is pulled', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await open(page);
  const standing = await page.evaluate(() => [...window.__valley.jelly.things.values()]
    .filter((o: any) => o.tall > 0 && !o.cloth && !/^(sun|egret)$/.test(o.name))
    .map((o: any) => ({ name: o.name, gap: o.foot[1] - window.__valley.heightAt(o.foot[0], o.foot[2]) })));
  expect(standing.length).toBeGreaterThan(100);
  expect(standing.filter(({ gap }) => gap > 0.05 || gap < -0.4)).toEqual([]);

  await page.evaluate(() => { window.__valley.hold(true); window.__valley.draw(); });
  // Away from the edges, where the fields are sewn down
  const [x, y] = await page.evaluate(() => {
    for (let far = 0; far < 200; far += 4) for (const side of [-1, 1]) if (window.__valley.at(800 + side * far, 700) === 'ground') return [800 + side * far, 700];
    return [0, 0];
  });
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 10, y - 120, { steps: 6 });
  await page.waitForTimeout(900);
  const lifted = await page.evaluate(() => {
    const { jelly } = window.__valley;
    const hand = jelly.held();
    return { one: hand.one, up: jelly.rideOf(hand.x, hand.y, hand.z)[1], far: jelly.rideOf(hand.x + 12, hand.y, hand.z)[1] };
  });
  await page.mouse.up();
  expect(lifted.one).toBeNull();
  expect(lifted.up).toBeGreaterThan(0.1);
  expect(Math.abs(lifted.far)).toBeLessThan(0.02);
});

test('the sky is the only thing out of reach', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await open(page);
  const spots = await places(page);
  for (const name of ['sun', 'volcano', 'foothills', 'range', 'smoke', 'hut', 'buffalo', 'egret', 'tuft']) expect(Object.keys(spots)).toContain(name);
  expect(Object.keys(spots).filter((n) => n.startsWith('cloud')).length).toBeGreaterThan(4);
  const [x, y] = spots.sky;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y);
  expect(await page.evaluate(() => window.__valley.jelly.held())).toBeNull();
  await page.mouse.up();
});

test('the grass is eaten and grows back', async ({ page }) => {
  await open(page, false);
  const seen = await page.evaluate(async () => {
    const { stills } = window.__valley;
    const list: number[] = [];
    const from = performance.now();
    while (performance.now() - from < 16_000) {
      list.push(stills.grass.value);
      await new Promise((r) => requestAnimationFrame(r));
    }
    return { low: Math.min(...list), high: Math.max(...list), jump: Math.max(...list.slice(1).map((v, i) => v - list[i])) };
  });
  expect(seen.low).toBeLessThan(0.05);
  expect(seen.high).toBeGreaterThan(0.99);
  expect(seen.jump).toBeLessThan(0.08);
});

test('frames come on time while the ground and a tree are pulled', async ({ page }) => {
  await open(page);
  const spots = await places(page);
  await page.evaluate(() => {
    window.__valley.hold(false);
    const gaps: number[] = ((window as any).gaps = []);
    let last = performance.now();
    const tick = () => { const now = performance.now(); gaps.push(now - last); last = now; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  const tree = Object.keys(spots).find((n) => n.startsWith('tree'))!;
  for (const [x, y] of [spots.ground, spots[tree], spots.volcano]) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 80, y - 60, { steps: 20 });
    await page.waitForTimeout(500);
    await page.mouse.up();
    await page.waitForTimeout(400);
  }
  const gaps: number[] = await page.evaluate(() => (window as any).gaps.slice(2));
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  console.log(`${(1000 / mean).toFixed(0)} frames a second, longest gap ${Math.max(...gaps).toFixed(0)} ms`);
  expect(mean).toBeLessThan(20);
  expect(Math.max(...gaps)).toBeLessThan(90);
});
