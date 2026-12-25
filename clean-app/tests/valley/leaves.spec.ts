import { expect, test } from '@playwright/test';

for (const layout of ['wide', 'tall']) test(`every leaf of the bushes lies on its bush, ${layout}`, async ({ page }) => {
  await page.goto('/privacy/');
  const { nets, bushes, loose } = await page.evaluate(async (name) => {
    const picture = await createImageBitmap(await (await fetch(`/src/assets/valley/${name}.scenery.webp`)).blob());
    // The net of the bushes says where they lie on the sheet.
    const { unpack } = await import(/* @vite-ignore */ '/src/valley/pack.js' as string);
    const { scenery } = await unpack(await (await fetch(`/src/assets/valley/${name}.nets.bin`)).blob());
    const { index: { over }, values: { uv } } = scenery;
    const own: number[] = Array.from({ length: uv.length / 2 }, (_, i) => i);
    const first = (i: number) => { while (own[i] !== i) i = own[i] = own[own[i]]; return i; };
    for (let i = 0; i < over.length; i += 3) for (const k of [1, 2]) own[first(over[i + k])] = first(over[i]);
    const nets: Record<number, { l: number; r: number; t: number; b: number }> = {};
    for (const i of over) {
      const net = (nets[first(i)] ??= { l: 1e9, r: 0, t: 1e9, b: 0 });
      const [x, y] = [uv[i * 2] * picture.width, uv[i * 2 + 1] * picture.height];
      Object.assign(net, { l: Math.min(net.l, x), r: Math.max(net.r, x), t: Math.min(net.t, y), b: Math.max(net.b, y) });
    }
    const boxes = Object.values(nets);
    const top = Math.max(0, Math.floor(Math.min(...boxes.map((q) => q.t))) - 14);
    const [w, h] = [picture.width, picture.height - top];
    const pen = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d')!;
    pen.drawImage(picture, 0, -top);
    const { data } = pen.getImageData(0, 0, w, h);
    const seen = new Uint8Array(w * h);
    const pieces: { l: number; r: number; t: number; b: number; n: number }[] = [];
    for (let k = 0; k < w * h; k++) {
      if (seen[k] || data[k * 4 + 3] <= 90) continue;
      const one = { l: w, r: 0, t: h, b: 0, n: 0 };
      const next = [k];
      seen[k] = 1;
      while (next.length) {
        const at = next.pop()!;
        const [x, y] = [at % w, Math.floor(at / w)];
        Object.assign(one, { l: Math.min(one.l, x), r: Math.max(one.r, x), t: Math.min(one.t, y), b: Math.max(one.b, y), n: one.n + 1 });
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          const [a, b] = [x + i, y + j];
          if (a < 0 || b < 0 || a >= w || b >= h || seen[b * w + a] || data[(b * w + a) * 4 + 3] <= 90) continue;
          seen[b * w + a] = 1;
          next.push(b * w + a);
        }
      }
      pieces.push(one);
    }
    const full = boxes.filter((q) => {
      let [cloth, all] = [0, 0];
      for (let y = Math.floor(q.t) - top; y < q.b - top; y++) for (let x = Math.floor(q.l); x < q.r; x++) [cloth, all] = [cloth + Number(data[(y * w + x) * 4 + 3] > 90), all + 1];
      return cloth > all * 0.25;
    });
    const large = pieces.filter((p) => p.n > 1500 && boxes.some((q) => (p.l + p.r) / 2 > q.l && (p.l + p.r) / 2 < q.r && (p.t + p.b) / 2 + top > q.t && (p.t + p.b) / 2 + top < q.b));
    // Whip stitches below a bush are sewn to the ground, so only what is beside or above it counts.
    const small = pieces.filter((p) => p.n >= 6 && p.n <= 1500).filter((p) => large.some((q) => {
      const [x, y] = [(p.l + p.r) / 2, (p.t + p.b) / 2];
      return x >= q.l - 12 && x <= q.r + 12 && y >= q.t - 14 && y <= q.t + (q.b - q.t) * 0.85;
    }));
    return { nets: boxes.length, bushes: full.length, loose: small.map((p) => [p.l, p.t + top, p.n]) };
  }, layout);
  expect(nets).toBe(layout === 'tall' ? 14 : 26);
  expect(bushes, 'every net has its bush').toBe(nets);
  expect(loose).toEqual([]);
});

for (const layout of ['wide', 'tall']) test(`every leaf is rooted in the cloth of its bush, and some stand out, ${layout}`, async ({ page }) => {
  await page.goto('/studio/valley/index.html');
  await page.waitForFunction(() => (window as any).studio);
  const leaves: { foot: number; tip: number }[] = await page.evaluate((name) => (window as any).studio.leaves(name), layout);
  const standing = leaves.filter(({ tip }) => tip > 0.25);
  expect(standing.length / leaves.length).toBeGreaterThan(0.05);
  // Below 0 is inside the bush. One that is above it by more than a twentieth of its length has come loose.
  expect(leaves.filter(({ foot }) => foot > 0.05)).toEqual([]);
});
