import { expect, test } from '@playwright/test';

for (const layout of ['wide', 'tall']) test(`every leaf of the bushes lies on its bush, ${layout}`, async ({ page }) => {
  await page.goto('/privacy/');
  const { bushes, loose } = await page.evaluate(async (name) => {
    const picture = await createImageBitmap(await (await fetch(`/src/assets/valley/${name}.scenery.webp`)).blob());
    // The bushes and some clouds lie at the bottom of the sheet.
    const top = Math.round(picture.height * (name === 'tall' ? 0.88 : 0.87));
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
    const large = pieces.filter((p) => p.n > 1500);
    // Whip stitches below a bush are sewn to the ground, so only what is beside or above it counts.
    const small = pieces.filter((p) => p.n >= 6 && p.n <= 1500).filter((p) => large.some((q) => {
      const [x, y] = [(p.l + p.r) / 2, (p.t + p.b) / 2];
      return x >= q.l - 12 && x <= q.r + 12 && y >= q.t - 14 && y <= q.t + (q.b - q.t) * 0.85;
    }));
    return { bushes: large.length, loose: small.map((p) => [p.l, p.t + top, p.n]) };
  }, layout);
  expect(bushes).toBeGreaterThan(12);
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
