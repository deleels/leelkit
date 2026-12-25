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

/** The middle of the buffalo's head */
const headAt = (page: Page) => page.evaluate(() => {
  const valley = window.__valley;
  valley.hold(true);
  valley.draw();
  const spots: [number, number][] = [];
  for (let y = 40; y < innerHeight; y += 4) for (let x = 4; x < innerWidth; x += 4) if (valley.piece(x, y) === 'head') spots.push([x, y]);
  return [0, 1].map((k) => spots.reduce((n, s) => n + s[k], 0) / spots.length) as [number, number];
});

for (const size of [{ width: 1600, height: 1000 }, { width: 412, height: 860 }]) test(`every object can be pulled, and only that object is held, ${size.width} wide`, async ({ page }) => {
  await page.setViewportSize(size);
  const errors = await open(page);
  // Its head hides some plants while it grazes.
  await page.evaluate(() => { window.__valley.meal.next = window.__valley.heading.next = Infinity; });
  await page.waitForFunction(() => !window.__valley.eating() && !window.__valley.neck().eats);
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
    const [x, y] = await (await page.waitForFunction(([own, near]) => {
      // A pull at the buffalo or the egret makes the bird flutter, and then it can cover the thing before the press.
      const { clock, played, heading, jelly } = window.__valley;
      const bird = jelly.things.get('egret');
      if (clock() - played.flap < 2.5 || Math.abs(heading.v) > 1 || Math.hypot(bird.x.v, bird.z.v, bird.long.v) > 0.02) return;
      const spots: [number, number][] = [];
      // Clouds drift, so the place found at the start may be beside them now.
      for (let j = -12; j <= 12; j += 4) for (let i = -48; i <= 48; i += 4) if (document.elementFromPoint(near[0] + i, near[1] + j)?.closest('button, a') === null && window.__valley.at(near[0] + i, near[1] + j) === own) spots.push([near[0] + i, near[1] + j]);
      if (!spots.length) return;
      const middle = [0, 1].map((k) => spots.reduce((n, s) => n + s[k], 0) / spots.length);
      return spots.sort((a, b) => Math.hypot(a[0] - middle[0], a[1] - middle[1]) - Math.hypot(b[0] - middle[0], b[1] - middle[1]))[0];
    }, [name, spots[name]] as const, { timeout: 20_000 })).jsonValue() as [number, number];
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
    .filter((o: any) => o.tall > 0 && !o.cloth && !/^(sun|egret|smoke)$/.test(o.name))
    .map((o: any) => ({ name: o.name, gap: o.foot[1] - window.__valley.heightAt(o.foot[0], o.foot[2]) })));
  expect(standing.length).toBeGreaterThan(100);
  // The net of heights on the page is coarser than the ground. The studio checks every foot against the ground itself.
  expect(standing.filter(({ gap }) => gap > 0.08 || gap < -0.4)).toEqual([]);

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

test('the grass is eaten and grows back @alone', async ({ page }) => {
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

for (const size of [{ width: 1600, height: 1000 }, { width: 412, height: 860 }]) test(`the bush under the pointer is the bush that moves, and its foot stays, ${size.width} wide`, async ({ page }) => {
  await page.setViewportSize(size);
  await open(page);
  const spots = await places(page);
  const bushes = Object.entries(spots).filter(([name]) => name.startsWith('grove'));
  expect(bushes.length).toBeGreaterThan(size.width > 1000 ? 15 : 7);
  const seen = await page.evaluate((list) => {
    const valley = window.__valley;
    valley.stop();
    const canvas = document.querySelector('canvas')!;
    const box = canvas.getBoundingClientRect();
    const [w, h] = [Math.round(box.width), Math.round(box.height)];
    const pad = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true })!;
    const shoot = () => {
      valley.draw();
      pad.drawImage(canvas, 0, 0, w, h);
    };
    const around = (x: number, y: number) => {
      shoot();
      return pad.getImageData(Math.round(x - box.left) - 5, Math.round(y - box.top) - 5, 11, 11).data;
    };
    const apart = (a: Uint8ClampedArray, b: Uint8ClampedArray) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length;
    /**
     * How far the lower edge has gone, in pixels: to the side, and up or down. `was` is two rows of it at rest and `now` those
     * rows with six more on each side. It is where the old rows fit best. Their light may change.
     */
    const [WIDE, SIDE, UP] = [53, 12, 6];
    const slid = (was: Uint8ClampedArray, now: Uint8ClampedArray) => {
      const off = (by: number, down: number) => {
        let sum = 0;
        for (let row = 0; row < 2; row++) for (let c = 0; c < 3; c++) {
          const gaps = Array.from({ length: WIDE - SIDE * 2 }, (_, x) => now[((row + UP + down) * WIDE + x + SIDE + by) * 4 + c] - was[(row * WIDE + x + SIDE) * 4 + c]);
          const mean = gaps.reduce((n, v) => n + v, 0) / gaps.length;
          sum += gaps.reduce((n, v) => n + Math.abs(v - mean), 0) / gaps.length;
        }
        return sum;
      };
      let [least, side, up] = [off(0, 0) * 0.85, 0, 0];
      for (let down = -UP; down <= UP; down++) for (let by = -SIDE; by <= SIDE; by++) {
        const own = off(by, down);
        if (own < least) [least, side, up] = [own, Math.abs(by), Math.abs(down)];
      }
      return Math.max(side, up);
    };
    return list.map(([name, [x, y]]) => {
      const one = valley.jelly.things.get(name);
      const still = around(x, y);
      const calm = apart(still, around(x, y));
      one.x.x = one.tall * 0.5;
      const moved = apart(still, around(x, y));
      // The line where it comes out of the ground is the lowest place that is still this bush.
      let low = y;
      while (valley.at(x, low + 1) === name) low++;
      const rooted = /^(foothills|ground)$/.test(valley.at(x, low + 1)); // and not hidden by a nearer bush or tree
      const line = (more = 0) => pad.getImageData(Math.round(x - box.left) - 26, Math.round(low - box.top) - 2 - more, WIDE, 2 + more * 2).data;
      const pulled = line(UP);
      one.x.x = one.x.v = 0;
      shoot();
      return { name, calm, moved, rooted, foot: slid(line(), pulled) };
    });
  }, bushes);
  expect(seen.filter(({ calm, moved }) => moved < calm + 0.5)).toEqual([]);
  expect(seen.filter(({ rooted }) => rooted).length).toBeGreaterThan(size.width > 1000 ? 8 : 3);
  expect(seen.filter(({ rooted, foot }) => rooted && foot > 1)).toEqual([]);
  const feet = await page.evaluate(() => [...window.__valley.jelly.things.values()].filter((o: any) => o.name.startsWith('grove')).map((o: any) => [o.stiff, o.give, o.turns, o.speed].join()));
  expect(new Set(feet).size).toBe(1);
});

test('pressing the egret again and again does not start its flight over', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await open(page);
  const { egret } = await places(page);
  const flights: number[] = [];
  for (let i = 0; i < 12; i++) {
    await page.mouse.move(...egret);
    await page.mouse.down();
    await page.mouse.up();
    flights.push(await page.evaluate(() => window.__valley.played.flap));
    await page.waitForTimeout(60);
  }
  expect(new Set(flights).size).toBe(1);
  const lean = await page.evaluate(() => { const o = window.__valley.jelly.things.get('egret'); return Math.hypot(o.x.x, o.z.x) / o.tall; });
  expect(lean).toBeLessThan(0.6);
});

test('the egret turns round by itself @alone', async ({ page }) => {
  await open(page, false);
  const seen = await page.evaluate(async () => {
    const heads = new Set<number>();
    const from = performance.now();
    while (performance.now() - from < 16_000) {
      heads.add(Math.round(window.__valley.heading.x / 20));
      await new Promise((r) => requestAnimationFrame(r));
    }
    return { heads: heads.size };
  });
  expect(seen.heads).toBeGreaterThan(4);
});

test('the egret is solid from every side', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await open(page);
  const seen = await page.evaluate(() => {
    const valley = window.__valley;
    valley.hold(true);
    valley.stop();
    valley.heading.next = 1e9;
    const canvas = document.querySelector('canvas')!;
    const box = canvas.getBoundingClientRect();
    const pad = Object.assign(document.createElement('canvas'), { width: box.width, height: box.height }).getContext('2d', { willReadFrequently: true })!;
    return Array.from({ length: 24 }, (_, i) => {
      Object.assign(valley.heading, { x: i * 15, to: i * 15, v: 0 });
      valley.draw();
      const { g } = valley.joints.egret;
      const middle = g.position.clone().set(4, 0, 34).applyMatrix4(g.matrixWorld);
      const { view, eye } = valley;
      const x = ((middle.x - eye.x) / -middle.z / view.side + 1) * box.width / 2;
      const y = (view.top - (middle.y - 4.5 - eye.y) / -middle.z) / (view.top + view.bottom) * box.height;
      pad.drawImage(canvas, 0, 0, box.width, box.height);
      const { data } = pad.getImageData(x - 3, y - 3, 7, 7);
      // The fields behind it are green and yellow. Its own wool always has a lot of blue in it.
      return Math.min(...Array.from({ length: 49 }, (_, k) => data[k * 4 + 2]));
    });
  });
  expect(Math.min(...seen)).toBeGreaterThan(55);
});

test('the volcano is calm until it is shaken for a long while, and gets worse step by step', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await open(page);
  await page.evaluate(() => window.__valley.stills.balls.settleHouse(null));
  const { volcano: [x, y] } = await places(page);
  const now = () => page.evaluate(() => {
    const { balls } = window.__valley.stills;
    const [splashes, streams] = balls.lies();
    return { heat: balls.heat(), since: balls.since(), drops: balls.lava.length, splashes, streams };
  });
  await page.waitForTimeout(1500);
  expect(await now()).toMatchObject({ heat: 0, drops: 0, splashes: 0, streams: 0 });
  await page.mouse.move(x, y);
  await page.mouse.down();
  let turns = 0;
  const shake = async (count: number) => { for (let i = 0; i < count; i++) await page.mouse.move(x + (turns++ % 2 ? 90 : -90), y, { steps: 3 }); };
  await shake(5);
  expect(await now()).toMatchObject({ drops: 0, streams: 0 });
  await shake(9);
  const some = await now();
  expect(some.streams).toBeGreaterThan(0);
  expect(some.splashes).toBe(0);
  expect(some.since).toBeGreaterThan(50);
  while (turns < 60 && (await now()).since > 50) await shake(1);
  expect(turns).toBeGreaterThan(20);
  expect(turns).toBeLessThan(45);
  await page.waitForTimeout(3000);
  await page.mouse.up();
  const after = await now();
  expect(after.splashes).toBeGreaterThan(20);
  expect(after.streams).toBeGreaterThan(some.streams);
  await page.waitForTimeout(17_000);
  expect(await now()).toMatchObject({ heat: 0, drops: 0, splashes: 0, streams: 0 });
});

test('lava lies on the fields, and is stone where it met water', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await open(page);
  await page.evaluate(() => { const { balls } = window.__valley.stills; balls.settleHouse(null); balls.erupt(); });
  await page.waitForTimeout(3500);
  const seen = await page.evaluate(() => {
    const { stills, heightAt, isWater } = window.__valley;
    const mesh = stills.cards.children.find((m: any) => m.geometry?.attributes.mid);
    const { mid, kind, position } = mesh.geometry.attributes;
    const out = [];
    for (let i = 0; i < mid.count; i += 121) {
      if (mid.getW(i) < 0) continue;
      const [x, y, z] = [mid.getX(i), mid.getY(i), mid.getZ(i)];
      const edges = Array.from({ length: 121 }, (_, k) => i + k).map((k) => position.getY(k) - heightAt(position.getX(k), position.getZ(k)));
      out.push({ gap: y - heightAt(x, z), loose: edges.map(Math.abs).sort((a, b) => a - b)[108], water: isWater(x, z), stone: kind.getW(i) >= 1, shape: kind.getY(i) });
    }
    return out;
  });
  expect(seen.length).toBeGreaterThan(20);
  expect(seen.filter(({ gap }: any) => Math.abs(gap) > 0.15)).toEqual([]);
  expect(seen.filter(({ loose }: any) => loose > 0.25)).toEqual([]);
  expect(seen.filter(({ water, stone }: any) => water !== stone)).toEqual([]);
  expect(new Set(seen.map(({ shape }: any) => shape)).size).toBeGreaterThan(10);
});

test('lava burns the hut to the ground, and it is made again', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await open(page);
  const now = () => page.evaluate(() => ({ gone: window.__valley.stills.balls.burning().gone, long: window.__valley.jelly.things.get('hut').long.x }));
  expect((await now()).gone).toBe(0);
  await page.evaluate(() => window.__valley.stills.balls.hitHouse());
  await page.waitForTimeout(6500);
  const half = (await now()).gone;
  expect(half).toBeGreaterThan(0.3);
  expect(half).toBeLessThan(0.7);
  await page.waitForTimeout(7000);
  expect((await now()).gone).toBe(1);
  await page.waitForTimeout(15_000);
  const { gone, long } = await now();
  expect(gone).toBe(0);
  expect(Math.abs(long)).toBeLessThan(0.05);
});

test('the sun is heavy: it takes several drags to get going, and runs down slowly', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await open(page);
  const { sun: [x, y] } = await places(page);
  const speed = () => page.evaluate(() => window.__valley.spin.speed);
  const drag = async (way: number) => {
    await page.mouse.move(x - 60 * way, y - 60);
    await page.mouse.down();
    await page.mouse.move(x + 60 * way, y - 60, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(500);
  };
  const season = await page.evaluate(() => document.documentElement.outerHTML.slice(0, 200));
  await drag(1);
  const first = await speed();
  expect(first).toBeGreaterThan(4);
  expect(first).toBeLessThan(25);
  for (let i = 0; i < 5; i++) await drag(1);
  const fast = await speed();
  expect(fast).toBeGreaterThan(first * 2);
  expect(fast).toBeLessThan(111);
  await page.waitForTimeout(2500);
  const later = await speed();
  expect(later).toBeLessThan(fast);
  expect(later).toBeGreaterThan(fast * 0.4);
  for (let i = 0; i < 12; i++) await drag(-1);
  expect(await speed()).toBeLessThan(0);
  expect(await page.evaluate(() => document.documentElement.outerHTML.slice(0, 200))).toBe(season);
});

test('the sun goes on turning the way it was turned', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await open(page);
  const { sun: [x, y] } = await places(page);
  const speed = () => page.evaluate(() => window.__valley.spin.speed);
  expect(await speed()).toBeGreaterThan(0);
  for (const way of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      await page.mouse.move(x - way * 100, y - 60);
      await page.mouse.down();
      await page.mouse.move(x + way * 100, y - 60, { steps: 8 });
      await page.mouse.up();
    }
    await page.waitForTimeout(500);
    expect((await speed()) * way).toBeGreaterThan(5);
    await page.evaluate((w) => { window.__valley.spin.speed = 4 * w; }, way);
    await page.waitForTimeout(6000);
    expect((await speed()) * way).toBeGreaterThan(2.5);
  }
});

test('the neck grows with the pull and its stitches keep their size @alone', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await open(page);
  const [x, y] = await headAt(page);
  const neck = () => page.evaluate(() => window.__valley.neck());
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 70, y - 30, { steps: 6 });
  await page.waitForTimeout(500);
  expect((await neck()).shown).toBe(false);
  await page.mouse.move(x + 170, y - 70, { steps: 6 });
  await page.waitForTimeout(500);
  const short = await neck();
  await page.mouse.move(x + 420, y - 200, { steps: 6 });
  await page.waitForTimeout(700);
  const long = await neck();
  await page.mouse.up();
  expect(short.shown).toBe(true);
  expect(long.long).toBeGreaterThan(short.long * 1.5);
  expect(long.long / long.cloth).toBeLessThan(1.4);
  await page.waitForTimeout(4000);
  expect((await neck()).shown).toBe(false);
  for (let i = 0; i < 9; i++) {
    expect((await neck()).shown).toBe(false);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(300);
  expect((await neck()).shown).toBe(true);
  await page.waitForTimeout(5000);
  expect((await neck()).shown).toBe(false);
});

test('the head goes back in one smooth move @alone', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await open(page);
  const [x, y] = await headAt(page);
  await page.evaluate(() => window.__valley.hold(true));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 300, y - 160, { steps: 8 });
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const seen: any[] = ((window as any).seen = []);
    const note = () => {
      seen.push({ x: window.__valley.pulled.x.x, shown: window.__valley.neck().shown });
      if (seen.length < 150) requestAnimationFrame(note);
    };
    requestAnimationFrame(note);
  });
  await page.mouse.up();
  await page.waitForFunction(() => (window as any).seen.length >= 150);
  const seen: any[] = await page.evaluate(() => (window as any).seen);
  expect(seen[0].x).toBeGreaterThan(90);
  // It swings past its place once, by a little, and changes to its picture once.
  expect(Math.min(...seen.map((s) => s.x))).toBeGreaterThan(seen[0].x * -0.15);
  expect(seen.filter((s, i) => i && s.shown !== seen[i - 1].shown).length).toBe(1);
  expect(seen[seen.length - 1].shown).toBe(false);
});

test('the head looks where it is pulled, and only goes over the body in a round loop', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await open(page);
  const pull = async (dx: number, dy: number) => {
    const [x, y] = await headAt(page);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 6 });
    await page.waitForTimeout(900);
    const seen = await page.evaluate(() => {
      const { joints } = window.__valley;
      return { looks: window.__valley.pulled.look.x, back: joints.head.rest.o[0] - joints.head.g.position.x, up: joints.head.g.position.z - joints.head.rest.o[2], tightest: window.__valley.neck().tightest };
    });
    await page.mouse.up();
    await page.waitForTimeout(2500);
    return seen;
  };
  expect(Math.abs((await pull(220, -60)).looks)).toBeLessThan(5);
  // It can go back over the body, but only in a round loop, and always above it.
  for (const [dx, dy] of [[-200, -200], [-240, 0]]) {
    const over = await pull(dx, dy);
    expect(over.looks).toBeLessThan(-170);
    expect(over.back).toBeGreaterThan(40);
    expect(over.up).toBeGreaterThan(70);
    expect(over.tightest).toBeGreaterThan(20);
  }
});

test('a pull to the feet takes the head down, and it never jumps on the way @alone', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await open(page);
  const [x, y] = await headAt(page);
  await page.evaluate(() => {
    const steps: number[][] = ((window as any).steps = []);
    const { joints, pulled, neck } = window.__valley;
    const tick = () => {
      if (neck().shown) steps.push([joints.head.g.position.x, joints.head.g.position.z, pulled.look.x, neck().roll, performance.now()]);
      requestAnimationFrame(tick);
    };
    tick();
  });
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (const [dx, dy] of [[-200, 0], [-200, 130], [-20, 130], [0, 160], [-40, 100]]) {
    await page.mouse.move(x + dx, y + dy, { steps: 14 });
    await page.waitForTimeout(700);
    if (dx < -100) continue;
    const { up, forward } = await page.evaluate(() => {
      const { rest, g } = window.__valley.joints.head;
      return { up: g.position.z - rest.o[2], forward: g.position.x - rest.o[0] };
    });
    expect(up).toBeLessThan(-10);
    expect(forward).toBeGreaterThan(0);
  }
  await page.mouse.up();
  await page.waitForTimeout(2500);
  const fastest: number[] = await page.evaluate(() => {
    const steps: number[][] = (window as any).steps;
    return [0, 1, 2, 3].map((k) => Math.max(...steps.slice(1).map((s, i) => Math.abs(s[k] - steps[i][k]) / Math.max(1, (s[4] - steps[i][4]) / 16.7))));
  });
  console.log(`largest step in a frame: ${fastest.map((v) => v.toFixed(2)).join(', ')}`);
  expect(fastest[0]).toBeLessThan(15);
  expect(fastest[1]).toBeLessThan(30);
  expect(fastest[2]).toBeLessThan(12);
  expect(fastest[3]).toBeLessThan(0.5);
});

test('after tapping, no single picture of the return stands out from the ones beside it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const [x, y] = await headAt(page);
  // The test turns the clock itself, so it sees every picture.
  await page.evaluate(() => {
    const own = window as any;
    window.__valley.hold(true);
    window.__valley.stop();
    let now = performance.now();
    performance.now = () => now;
    own.go = (n: number) => { for (let i = 0; i < n; i++) { now += 1000 / 60; window.__valley.draw(); } };
  });
  for (let i = 0; i < 9; i++) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.evaluate(() => (window as any).go(3));
    await page.mouse.up();
    await page.evaluate(() => (window as any).go(3));
  }
  const { changed, home } = await page.evaluate(([x, y]) => {
    const canvas = document.querySelector<HTMLCanvasElement>('.jk-valley canvas')!;
    const box = canvas.getBoundingClientRect();
    const sharp = canvas.width / box.width;
    const small = Object.assign(document.createElement('canvas'), { width: 300, height: 300 });
    const pen = small.getContext('2d', { willReadFrequently: true })!;
    const changed: number[] = [];
    let was: Uint8ClampedArray | null = null;
    let home = -1;
    (window as any).go(48);
    for (let i = 0; i < 170; i++) {
      (window as any).go(1);
      pen.drawImage(canvas, (x - 170 - box.left) * sharp, (y - 200 - box.top) * sharp, 300 * sharp, 300 * sharp, 0, 0, 300, 300);
      const seen = pen.getImageData(0, 0, 300, 300).data;
      if (was) {
        let n = 0;
        for (let k = 0; k < seen.length; k += 4) if (Math.abs(seen[k] - was[k]) + Math.abs(seen[k + 1] - was[k + 1]) + Math.abs(seen[k + 2] - was[k + 2]) > 90) n++;
        changed.push(n);
      }
      was = seen;
      if (home < 0 && !window.__valley.neck().shown) home = i;
    }
    return { changed, home };
  }, [x, y]);
  expect(Math.max(...changed.slice(0, 40))).toBeGreaterThan(500);
  expect(home).toBeGreaterThan(20);
  const jumps = changed.map((n, i) => n - Math.max(changed[i - 1] ?? n, changed[i + 1] ?? n));
  console.log(`largest jump between pictures: ${Math.max(...jumps)} pixels`);
  expect(Math.max(...jumps.slice(2))).toBeLessThan(120);
});

test('the buffalo stretches its neck to eat, and no picture jumps', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = await open(page, false);
  const { jumps, forwards, seen } = await page.evaluate(() => {
    const valley = window.__valley;
    valley.hold(true);
    valley.stop();
    let now = performance.now();
    performance.now = () => now;
    const go = () => { now += 1000 / 60; valley.draw(); };
    for (let i = 0; i < 1500 && !valley.eating(); i++) go();
    const { head } = valley.joints;
    let [forwards, seen] = [0, 0];
    let was: any = null;
    const jumps: number[] = [];
    let before = 0;
    for (let i = 0; i < 640; i++) {
      go();
      const q = head.g.quaternion;
      const at = [head.g.position.x, head.g.position.z, 2 * Math.asin(q.y) * 57.3];
      forwards = Math.max(forwards, at[0] - head.rest.o[0]);
      if (valley.neck().eats) seen++;
      if (was) {
        const step = Math.hypot(at[0] - was[0], at[1] - was[1], (at[2] - was[2]) * 0.5);
        jumps.push(Math.abs(step - before));
        before = step;
      }
      was = at;
    }
    return { jumps: Math.max(...jumps.slice(1)), forwards, seen };
  });
  console.log(`eating: ${forwards.toFixed(0)} mm forwards, largest change of speed ${jumps.toFixed(2)} mm a picture`);
  expect(forwards).toBeGreaterThan(14);
  expect(seen).toBeGreaterThan(500);
  expect(jumps).toBeLessThan(1);
  expect(errors).toEqual([]);
});

test('after three pops by tapping, the buffalo licks the window and goes home @alone', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = await open(page, false);
  const spot = () => headAt(page);
  for (let pop = 0; pop < 3; pop++) {
    await page.waitForFunction(() => !window.__valley.neck().shown);
    await page.evaluate(() => window.__valley.hold(true));
    const [x, y] = await spot();
    for (let i = 0; i < 9; i++) {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForTimeout(60);
    }
    expect(await page.evaluate(() => window.__valley.visit.on)).toBe(pop === 2);
    if (pop < 2) await page.waitForTimeout(2600);
  }
  const stage = page.locator('.jk-scene').first();
  await expect(stage).toHaveAttribute('data-explore', 'open', { timeout: 6000 });
  await page.evaluate(() => {
    const slobber = window.__valley.stills.slobber();
    const tips: number[][] = ((window as any).tips = []);
    const { lick } = slobber;
    slobber.lick = (lap: any) => { tips.push([...lap.lies[2], performance.now()]); lick(lap); };
    const gaps: number[] = ((window as any).gaps = []);
    let last = performance.now();
    const tick = () => { const now = performance.now(); gaps.push(now - last); last = now; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  await page.waitForFunction(() => window.__valley.visit.wet > 0, null, { timeout: 15_000 });
  const near = await page.evaluate(() => -window.__valley.joints.head.g.matrixWorld.elements[14]);
  expect(near).toBeLessThan(2.5);
  await page.waitForFunction(() => !window.__valley.visit.on, null, { timeout: 15_000 });
  await expect(stage).not.toHaveAttribute('data-explore', /./);
  await page.waitForFunction(() => !window.__valley.neck().shown, null, { timeout: 5000 });
  const { gaps, order, wet: still } = await page.evaluate(() => ({ gaps: (window as any).gaps.slice(2), order: window.__valley.stills.live.mesh.renderOrder, wet: window.__valley.stills.slobber().mesh.visible }));
  const mean = gaps.reduce((a: number, b: number) => a + b, 0) / gaps.length;
  console.log(`${(1000 / mean).toFixed(0)} frames a second while it licks, longest gap ${Math.max(...gaps).toFixed(0)} ms`);
  expect(mean).toBeLessThan(20);
  expect(order).toBeLessThan(0);
  expect(still).toBe(true);
  // It licks up, over both diagonals, sideways, and round.
  const ways = await page.evaluate(() => {
    const tips: number[][] = (window as any).tips;
    const found = new Set<number>();
    for (let i = 6; i < tips.length; i++) {
      const [x, y] = [0, 1].map((k) => tips[i][k] - tips[i - 6][k]);
      if (tips[i][2] - tips[i - 6][2] < 200 && Math.hypot(x, y) > 0.08) found.add((Math.round((Math.atan2(y, x) * 4) / Math.PI) + 8) % 8);
    }
    return [...found].sort();
  });
  expect(ways).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  // The saliva stays for more than a minute after the last lick, and then it is dry.
  const stays = await page.evaluate(() => {
    window.__valley.stop();
    const last = window.__valley.visit.from + 17.75;
    let now = performance.now();
    performance.now = () => now;
    while (window.__valley.stills.slobber().mesh.visible && now / 1000 - last < 200) { now += 50; window.__valley.draw(); }
    return now / 1000 - last;
  });
  expect(stays).toBeGreaterThan(60);
  expect(stays).toBeLessThan(120);
  expect(errors).toEqual([]);
});

test('clouds drift to and fro by themselves', async ({ page }) => {
  await open(page, false);
  const where = () => page.evaluate(() => window.__valley.clouds.map((c: any) => c.g.position.x / c.distance));
  const from = await where();
  await page.waitForTimeout(5000);
  const to = await where();
  const gone = to.map((v: number, i: number) => v - from[i]);
  expect(gone.filter((v: number) => Math.abs(v) > 0.004).length).toBeGreaterThan(gone.length / 2);
  expect(new Set(gone.map(Math.sign)).size).toBe(2);
});

test('frames come on time while the ground and a tree are pulled @alone', async ({ page }) => {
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
  await page.evaluate(() => window.__valley.stills.balls.erupt());
  await page.waitForTimeout(2000);
  const gaps: number[] = await page.evaluate(() => (window as any).gaps.slice(2));
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  console.log(`${(1000 / mean).toFixed(0)} frames a second, longest gap ${Math.max(...gaps).toFixed(0)} ms`);
  expect(mean).toBeLessThan(20);
  expect(Math.max(...gaps)).toBeLessThan(90);
});
