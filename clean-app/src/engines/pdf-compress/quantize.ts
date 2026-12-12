// Palette quantization for flat images (screenshots, slides, charts): median cut to
// at most 256 colours, refined with a few k-means passes, then nearest-colour mapping.

export interface Quantized {
  palette: Uint8Array; // r,g,b triples
  indices: Uint8Array;
  colors: number;
}

/** Counts distinct colours, stopping once limit is exceeded. Returns -1 above the limit. */
export function countColors(data: Uint8Array, channels: 1 | 3, limit: number): number {
  const seen = new Set<number>();
  const n = data.length / channels;
  for (let p = 0; p < n; p++) {
    const key = channels === 3 ? (data[p * 3] << 16) | (data[p * 3 + 1] << 8) | data[p * 3 + 2] : data[p];
    seen.add(key);
    if (seen.size > limit) return -1;
  }
  return seen.size;
}

/** Exact palette when the image has at most 256 colours. */
export function exactPalette(data: Uint8Array, channels: 1 | 3): Quantized | null {
  const n = data.length / channels;
  const map = new Map<number, number>();
  const indices = new Uint8Array(n);
  const pal: number[] = [];
  for (let p = 0; p < n; p++) {
    const r = data[p * channels];
    const g = channels === 3 ? data[p * 3 + 1] : r;
    const b = channels === 3 ? data[p * 3 + 2] : r;
    const key = (r << 16) | (g << 8) | b;
    let i = map.get(key);
    if (i === undefined) {
      if (map.size >= 256) return null;
      i = map.size;
      map.set(key, i);
      pal.push(r, g, b);
    }
    indices[p] = i;
  }
  return { palette: Uint8Array.from(pal), indices, colors: map.size };
}

/** Median cut plus k-means refinement on RGB data. */
export function quantize(data: Uint8Array, maxColors = 256): Quantized {
  const n = data.length / 3;
  // Histogram of 5-bit-per-channel buckets with exact averages.
  const hist = new Map<number, { c: number; r: number; g: number; b: number }>();
  for (let p = 0; p < n; p++) {
    const r = data[p * 3], g = data[p * 3 + 1], b = data[p * 3 + 2];
    const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    const e = hist.get(key);
    if (e) { e.c++; e.r += r; e.g += g; e.b += b; } else hist.set(key, { c: 1, r, g, b });
  }
  type Box = { items: Array<{ c: number; r: number; g: number; b: number }>; };
  const all = [...hist.values()].map((e) => ({ c: e.c, r: e.r / e.c, g: e.g / e.c, b: e.b / e.c }));
  const boxes: Box[] = [{ items: all }];
  const score = (box: Box) => {
    let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0, count = 0;
    for (const it of box.items) {
      if (it.r < minR) minR = it.r; if (it.r > maxR) maxR = it.r;
      if (it.g < minG) minG = it.g; if (it.g > maxG) maxG = it.g;
      if (it.b < minB) minB = it.b; if (it.b > maxB) maxB = it.b;
      count += it.c;
    }
    const range = Math.max(maxR - minR, maxG - minG, maxB - minB);
    const axis = maxR - minR === range ? 'r' : maxG - minG === range ? 'g' : 'b';
    return { range, axis: axis as 'r' | 'g' | 'b', weight: range * Math.sqrt(count) };
  };
  while (boxes.length < maxColors) {
    let bi = -1;
    let best = 0;
    let bestAxis: 'r' | 'g' | 'b' = 'r';
    boxes.forEach((b, i) => {
      if (b.items.length < 2) return;
      const s = score(b);
      if (s.weight > best) { best = s.weight; bi = i; bestAxis = s.axis; }
    });
    if (bi < 0) break;
    const box = boxes[bi];
    box.items.sort((x, y) => x[bestAxis] - y[bestAxis]);
    const total = box.items.reduce((s, it) => s + it.c, 0);
    let acc = 0;
    let cut = 1;
    for (let i = 0; i < box.items.length - 1; i++) { acc += box.items[i].c; if (acc >= total / 2) { cut = i + 1; break; } }
    boxes.splice(bi, 1, { items: box.items.slice(0, cut) }, { items: box.items.slice(cut) });
  }
  let centers = boxes.map((b) => {
    let c = 0, r = 0, g = 0, bl = 0;
    for (const it of b.items) { c += it.c; r += it.r * it.c; g += it.g * it.c; bl += it.b * it.c; }
    return [r / c, g / c, bl / c];
  });
  // k-means over histogram entries.
  for (let iter = 0; iter < 4; iter++) {
    const sums = centers.map(() => [0, 0, 0, 0]);
    for (const it of all) {
      const k = nearest(centers, it.r, it.g, it.b);
      const s = sums[k];
      s[0] += it.r * it.c; s[1] += it.g * it.c; s[2] += it.b * it.c; s[3] += it.c;
    }
    centers = centers.map((c, k) => (sums[k][3] ? [sums[k][0] / sums[k][3], sums[k][1] / sums[k][3], sums[k][2] / sums[k][3]] : c));
  }
  const palette = new Uint8Array(centers.length * 3);
  centers.forEach((c, k) => { palette[k * 3] = Math.round(c[0]); palette[k * 3 + 1] = Math.round(c[1]); palette[k * 3 + 2] = Math.round(c[2]); });
  const cache = new Map<number, number>();
  const indices = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    const r = data[p * 3], g = data[p * 3 + 1], b = data[p * 3 + 2];
    const key = (r << 16) | (g << 8) | b;
    let k = cache.get(key);
    if (k === undefined) {
      k = nearestPal(palette, r, g, b);
      cache.set(key, k);
    }
    indices[p] = k;
  }
  return { palette, indices, colors: centers.length };
}

function nearest(centers: number[][], r: number, g: number, b: number): number {
  let best = 0, bd = Infinity;
  for (let k = 0; k < centers.length; k++) {
    const c = centers[k];
    const d = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2;
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}

function nearestPal(p: Uint8Array, r: number, g: number, b: number): number {
  let best = 0, bd = Infinity;
  for (let k = 0; k < p.length / 3; k++) {
    const d = (p[k * 3] - r) ** 2 + (p[k * 3 + 1] - g) ** 2 + (p[k * 3 + 2] - b) ** 2;
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}

/** PSNR in dB between two 8-bit sample arrays of equal length. */
export function psnr(a: Uint8Array, b: Uint8Array): number {
  let se = 0;
  for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; se += d * d; }
  if (se === 0) return 99;
  return Math.min(99, 10 * Math.log10((255 * 255 * a.length) / se));
}
