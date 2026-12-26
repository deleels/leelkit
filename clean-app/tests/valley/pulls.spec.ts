import { expect, test, type Page } from '@playwright/test';
import { open as load, play } from './steps';
// @ts-expect-error upng-js has no types
import UPNG from 'upng-js';

const SIZES = { wide: { width: 1280, height: 720 }, tall: { width: 390, height: 800 } };
const WAYS = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1], 'up right': [1, -1], 'up left': [-1, -1], 'down right': [1, 1], 'down left': [-1, 1] };

async function open(page: Page, layout: keyof typeof SIZES) {
  await page.setViewportSize(SIZES[layout]);
  await load(page);
  await page.evaluate(() => {
    const valley = window.__valley;
    valley.hold(true);
    valley.meal.next = valley.heading.next = Infinity;
    valley.sharpness(1);
    window.still = (frames) => { for (let i = 0; i < frames; i++) valley.draw(); };
    window.go(30);
  });
  await play(page);
  await page.addStyleTag({ content: '.jk-play-bar, .jk-explore-close { display: none !important }' });
}

const middles = (page: Page) => page.evaluate(() => {
  const found: Record<string, [number, number][]> = {};
  const sizes: Record<string, number> = (window.sizes = {});
  for (let y = 40; y < innerHeight - 4; y += 6) for (let x = 3; x < innerWidth - 3; x += 6) {
    const name = window.__valley.at(x, y);
    if (/^(grove|volcano|range|foothills)/.test(name)) (found[name] ??= []).push([x, y]);
  }
  return Object.fromEntries(Object.entries(found).map(([name, spots]) => {
    const mean = [0, 1].map((k) => spots.reduce((n, s) => n + s[k], 0) / spots.length);
    sizes[name] = spots.length;
    return [name, spots.reduce((a, b) => (Math.hypot(b[0] - mean[0], b[1] - mean[1]) < Math.hypot(a[0] - mean[0], a[1] - mean[1]) ? b : a))];
  })) as Record<string, [number, number]>;
});

async function pixels(page: Page, clip?: { x: number; y: number; width: number; height: number }) {
  const shot = await page.screenshot({ clip });
  const image = UPNG.decode(shot.buffer.slice(shot.byteOffset, shot.byteOffset + shot.byteLength) as ArrayBuffer);
  return { data: new Uint8Array(UPNG.toRGBA8(image)[0]), width: image.width, height: image.height };
}

const gauge = (page: Page) => page.evaluate(() => {
  const canvas = document.querySelector<HTMLCanvasElement>('.jk-valley canvas')!;
  const { left, top: high, width: wide, height: tall } = canvas.getBoundingClientRect();
  const [width, height] = [innerWidth, innerHeight];
  const pen = (window.pen ??= Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true })!);
  window.still(1);
  pen.drawImage(canvas, left, high, wide, tall);
  const { data } = pen.getImageData(0, 0, width, height);
  const stretch: number[] = [];
  const tops = Array.from({ length: width }, (_, x) => {
    let top = -1;
    for (let y = 0; y < height; y++) {
      const k = (y * width + x) * 4;
      if (data[k + 1] < 250 || data[k + 2] > 5) continue;
      if (top < 0) top = y;
      stretch.push((data[k] / 255) * 4);
    }
    return top;
  });
  stretch.sort((a, b) => a - b);
  const step = (x: number) => (tops[x] < 0 || tops[x + 1] < 0 ? 0 : Math.abs(tops[x] - tops[x + 1]));
  const edges = [0, width - 26].map((from) => Math.max(...Array.from({ length: 25 }, (_, i) => step(from + i))));
  return { most: stretch[Math.floor(stretch.length * 0.97)] ?? 0, edges, touches: [tops[0] >= 0, tops[width - 1] >= 0] };
});

const settle = (page: Page) => page.evaluate(() => {
  const { jelly } = window.__valley;
  jelly.release();
  for (const one of jelly.things.values()) for (const s of [one.x, one.z, one.twist, one.long]) s.x = s.v = s.to = 0;
  window.go(45);
});

async function pullTo(page: Page, layout: keyof typeof SIZES, [x, y]: [number, number], [right, down]: number[]) {
  const { width, height } = SIZES[layout];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(Math.max(2, Math.min(width - 2, x + right * 500)), Math.max(2, Math.min(height - 2, y + down * 500)), { steps: 4 });
  await page.evaluate(() => {
    const { one, slot } = window.__valley.jelly.held()!;
    for (const s of [one!.x, one!.z, one!.twist, one!.long, slot.deep, slot.x, slot.y, slot.z] as Spring[]) Object.assign(s, { x: s.to, v: 0 });
  });
}

async function edgesOf(page: Page, layout: keyof typeof SIZES, name: string, spot: [number, number]) {
  const front = (visible: boolean) => page.evaluate((on) => {
    const cards = window.__valley.stills.cards.children.filter((one) => /^(over|behind|before)$/.test(one.name));
    for (const one of cards) one.visible = on;
    window.still(1);
    return cards.length;
  }, visible);
  expect(await front(false)).toBeGreaterThan(0);
  const rest = await gauge(page);
  const wrong: string[] = [];
  if (name === 'foothills') rest.touches.forEach((on, k) => { if (!on) wrong.push(`${name} at rest: does not reach the ${k ? 'right' : 'left'} edge`); });
  for (const [way, by] of Object.entries(WAYS)) {
    await pullTo(page, layout, spot, by);
    await page.evaluate(() => window.still(2));
    const seen = await gauge(page);
    rest.touches.forEach((on, k) => { if (on && !seen.touches[k]) wrong.push(`${name} pulled ${way}: gone from the ${k ? 'right' : 'left'} edge`); });
    wrong.push(...cuts(name, way, rest, seen));
    await page.evaluate(() => {
      const { jelly } = window.__valley;
      const { one, slot } = jelly.held()!;
      jelly.release();
      for (const s of [one!.x, one!.z, one!.twist, one!.long, slot.deep, slot.x, slot.y, slot.z] as Spring[]) s.x = s.v = s.to = 0;
      window.still(1);
    });
    await page.mouse.up();
  }
  await front(true);
  return wrong;
}

const cuts = (name: string, way: string, rest: { edges: number[] }, seen: { edges: number[] }) => seen.edges.flatMap((step, k) => (step > Math.max(12, rest.edges[k] + 6) ? [`${name} pulled ${way}: a cut of ${step} pixels at the ${k ? 'right' : 'left'} edge`] : []));

for (const layout of ['wide', 'tall'] as const) for (const kind of ['hills', 'bushes']) test(`a pull as far as it goes leaves no gap at the edge and stretches no stitch, ${kind}, ${layout}`, async ({ page }) => {
  await open(page, layout);
  const spots = await middles(page);
  const names = Object.keys(spots);
  expect(names).toContain('volcano');
  expect(names.filter((name) => name.startsWith('grove')).length).toBeGreaterThan(8);
  const across = (name: string) => spots[name][0];
  const bushes = names.filter((name) => name.startsWith('grove')).sort((a, b) => across(a) - across(b));
  const wrong: string[] = [];
  for (const name of kind === 'hills' ? names.filter((one) => !one.startsWith('grove')) : bushes.filter((_, i) => i < 2 || i > bushes.length - 3 || i % 3 === 0)) {
    const [x, y] = spots[name];
    await page.evaluate((own) => { window.__valley.stills.gauge(window.__valley.jelly.things.get(own).id); window.go(2); }, name);
    const rest = await gauge(page);
    for (const [way, [right, down]] of Object.entries(WAYS)) {
      await pullTo(page, layout, [x, y], [right, down]);
      await page.evaluate(() => window.go(3));
      const { held, others } = await page.evaluate((own) => {
        const { jelly } = window.__valley;
        return { held: jelly.held()?.one?.name, others: [...jelly.things.values()].filter((o) => o.name !== own && /^(grove|volcano)/.test(o.name) && Math.abs(o.twist.x) > 0.02).map((o) => o.name) };
      }, name);
      if (others.length) wrong.push(`${name} pulled ${way}: ${others} turned too`);
      const seen = await gauge(page);
      await page.mouse.up();
      await settle(page);
      if (held !== name) wrong.push(`${name} is not held`);
      const limit = /^(range|foothills)/.test(name) ? 2.4 : 1.75;
      if (seen.most > limit) wrong.push(`${name} pulled ${way}: stretched ${seen.most.toFixed(2)} times`);
      if (name.startsWith('grove')) wrong.push(...cuts(name, way, rest, seen));
    }
    if (!name.startsWith('grove')) wrong.push(...await edgesOf(page, layout, name, spots[name]));
  }
  expect(wrong).toEqual([]);
});

for (const layout of ['wide', 'tall'] as const) test(`a slow pull changes the picture evenly, there and back, ${layout}`, async ({ page }) => {
  await open(page, layout);
  const spots = await middles(page);
  const sizes: Record<string, number> = await page.evaluate(() => window.sizes);
  const bush = Object.keys(spots).filter((name) => name.startsWith('grove')).sort((a, b) => sizes[b] - sizes[a])[0];
  for (const name of ['volcano', bush]) for (const way of [1, -1]) {
    const [x, y] = spots[name];
    const room = name === 'volcano' ? [170, 120] : [60, 45];
    const clip = { x: Math.max(0, x - room[0]), y: y - room[1], width: Math.min(x, room[0]) + Math.min(SIZES[layout].width - x, room[0]), height: room[1] * 2 };
    const most = await page.evaluate(([own, turn, px]) => {
      const { jelly } = window.__valley;
      const one = jelly.things.get(own as string);
      jelly.press(one, { x: one.foot[0], y: one.foot[1] + one.tall * 0.6, z: one.foot[2] }, { x: 0, y: 0.2, z: 0.98 }, -one.foot[2]);
      jelly.drag(one.foot[0] + (turn as number) * 99, one.foot[1] + one.tall * 0.6);
      const far = [one.x.to, one.twist.to];
      jelly.release();
      return [...far, px];
    }, [name, way, 0] as const) as number[];
    await settle(page);
    const steps = 24;
    const changes: number[] = [];
    let last: Uint8Array | null = null;
    for (let i = 0; i <= steps * 2; i++) {
      const share = i <= steps ? i / steps : 2 - i / steps;
      await page.evaluate(([own, lean, twist]) => {
        const one = window.__valley.jelly.things.get(own);
        Object.assign(one.x, { x: lean, v: 0, to: lean });
        Object.assign(one.twist, { x: twist, v: 0, to: twist });
        window.go(0);
        window.__valley.draw();
      }, [name, most[0] * share, most[1] * share] as [string, number, number]);
      const { data } = await pixels(page, clip);
      if (last) changes.push(data.reduce((sum, v, k) => sum + Math.abs(v - last![k]), 0) / data.length);
      last = data;
    }
    const usual = [...changes].sort((a, b) => a - b)[steps];
    console.log(`${layout} ${name} ${way > 0 ? 'right' : 'left'}: ${usual.toFixed(2)} a step, at most ${Math.max(...changes).toFixed(2)}`);
    expect(usual).toBeGreaterThan(0.2);
    expect(Math.max(...changes)).toBeLessThan(usual * 1.8);
    await settle(page);
  }
});
