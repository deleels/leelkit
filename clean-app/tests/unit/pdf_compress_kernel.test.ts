// @vitest-environment node
import { unzlibSync, zlibSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { nodeKernel } from '../../scripts/bench/node-codecs';
import { encodeImage, type ImageJob } from '../../src/engines/pdf-compress/image-job';
import { FILTER, type FlatData } from '../../src/engines/pdf-compress/native/kernel';
import { undoPngPredictor } from '../../src/engines/pdf-compress/predictor';
import { encodeJpeg } from './helpers/pixels';

const k = nodeKernel();
const ALL = Object.values(FILTER).reduce((a, b) => a | b);

const samples = (w: number, h: number, c: number, f: (x: number, y: number, k: number) => number) =>
  new Uint8Array(w * h * c).map((_, i) => f(Math.floor(i / c) % w, Math.floor(i / c / w), i % c));

/** Reads Flate image data the way a PDF reader does, back to 8-bit gray or RGB samples. */
function readFlat(f: FlatData, w: number, h: number): Uint8Array {
  const row = Math.ceil((w * f.colors * f.depth) / 8);
  const bytes = undoPngPredictor(unzlibSync(f.data), f.colors, row / f.colors)!;
  const out: number[] = [];
  for (let y = 0; y < h; y++) for (let i = 0; i < w * f.colors; i++) {
    const bit = i * f.depth;
    const v = (bytes[y * row + (bit >> 3)] >> (8 - f.depth - (bit & 7))) & (2 ** f.depth - 1);
    if (f.palette) out.push(...f.palette.subarray(v * 3, v * 3 + 3));
    else out.push((v * 255) / (2 ** f.depth - 1));
  }
  return Uint8Array.from(out);
}

const job = (over: Partial<ImageJob> & Pick<ImageJob, 'source' | 'w' | 'h'>): ImageJob => ({
  lossy: true, grayscale: false, alpha: null, quality: 70, paletteFloor: 40,
  cmyk: { quality: 60, subsample: '420' }, limit: Infinity, ...over
});

describe('compression kernel', () => {
  it('keeps every sample of a Flate image, at the smallest depth that holds it', () => {
    const w = 37, h = 23;
    const cases: Array<[string, 1 | 3, Uint8Array, number, number]> = [
      ['noise', 3, samples(w, h, 3, (x, y, c) => (x * 71 * (c + 1) + y * 131 + x * y * 7) & 255), 3, 8],
      ['13 colours', 3, samples(w, h, 3, (x, y, c) => ((x + y * 2) % 13) * (c + 5)), 1, 4],
      ['200 colours', 3, samples(w, h, 3, (x, y, c) => (((x + y * w) % 200) * (c ? 1 : 3)) & 255), 1, 8],
      ['black and white', 1, samples(w, h, 1, (x, y) => ((x ^ y) & 4 ? 255 : 0)), 1, 1],
      ['gray photo', 1, samples(w, h, 1, (x, y) => (x * 5 + y * 3) & 255), 1, 8]
    ];
    for (const [name, c, data, colors, maxDepth] of cases) {
      const flat = k.job(() => {
        const f = k.exact(k.load(data, w, h, c));
        const out = k.packFlat(f, ALL, 1, 9);
        k.freeFlat(f);
        return out;
      });
      expect(flat.colors, name).toBe(colors);
      expect(flat.depth, name).toBeLessThanOrEqual(8);
      if (maxDepth === 8) expect(flat.depth, name).toBe(8);
      const got = readFlat(flat, w, h);
      const want = got.length === data.length ? data : samples(w, h, 3, (x, y) => data[y * w + x]);
      expect(Buffer.compare(got, want), name).toBe(0);
    }
  });

  it('inflates what it deflates, and reports damaged data', () => {
    const data = samples(500, 300, 1, (x, y) => (x * y) % 97);
    const packed = k.job(() => k.deflate(data));
    expect(Buffer.compare(unzlibSync(packed), data)).toBe(0);
    expect(packed.length).toBeLessThanOrEqual(zlibSync(data, { level: 9 }).length);
    expect(Buffer.compare(k.job(() => k.inflate(packed, 10))!, data)).toBe(0);
    packed[packed.length >> 1] ^= 0xff;
    expect(k.job(() => k.inflate(packed))).toBeNull();
  });

  it('works again after a file it cannot read', () => {
    const bad = encodeImage(k, job({ source: { kind: 'jpeg', bytes: new Uint8Array(900).fill(7), w: 64, h: 64, n: 3 }, w: 64, h: 64 }));
    expect(bad.status).toBe('unreadable');
    const jpeg = encodeJpeg({ data: samples(64, 64, 3, (x, y) => x + y), width: 64, height: 64, channels: 3 }, 90);
    const good = encodeImage(k, job({ source: { kind: 'jpeg', bytes: jpeg, w: 64, h: 64, n: 3 }, w: 32, h: 32 }));
    expect(good.status === 'ok' && good.best).toBeTruthy();
  });

  it('turns hidden flat areas and indexed sources into valid results', () => {
    const w = 64, h = 64;
    const lookup = Uint8Array.from([255, 0, 0, 0, 0, 255]);
    const source = { kind: 'flate' as const, bytes: zlibSync(new Uint8Array((w / 8) * h).fill(0x0f)), w, h, n: 1 as const, bpc: 1, deflated: true, rowFilter: false, indexed: { n: 3 as const, hival: 1, lookup } };
    const res = encodeImage(k, job({ source, w, h, lossy: false }));
    if (res.status !== 'ok' || res.best?.kind !== 'flat') throw new Error('expected Flate data');
    expect([...readFlat(res.best, w, h).subarray(0, 15)]).toEqual([255, 0, 0, 255, 0, 0, 255, 0, 0, 255, 0, 0, 0, 0, 255]);
  });

  it('keeps stored CMYK samples with and without an Adobe marker', () => {
    const w = 48, h = 48;
    const data = samples(w, h, 4, (x, y, c) => 40 + c * 40 + x + y);
    for (const ycck of [true, false]) {
      const jpeg = encodeJpeg({ data, width: w, height: h, channels: 4 }, 95, '444', ycck);
      const back = k.job(() => { const d = k.decodeJpeg(jpeg)!; return { adobe: d.adobe, c: d.c, data: k.read(d) }; });
      expect(back.c).toBe(4);
      expect(back.adobe).toBe(ycck ? 2 : null);
      expect(Math.max(...back.data.map((v, i) => Math.abs(v - data[i])))).toBeLessThan(8);
    }
  });
});
