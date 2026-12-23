// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { nodeKernel } from '../../scripts/bench/node-codecs';
import { compressRgb } from '../../src/engines/image-compress';
import { decodePngWithUpng } from '../../src/engines/image-convert';
import { nextModes } from '../../src/components/shell/ContinueBar';
import { getModeDefinition } from '../../src/tools/registry';

const W = 160, H = 120;
const make = (f: (x: number, y: number, c: number) => number) =>
  new Uint8Array(W * H * 3).map((_, i) => f(Math.floor(i / 3) % W, Math.floor(i / 3 / W), i % 3));
const photo = make((x, y, c) => 128 + 60 * Math.sin(x / 9 + c) + 50 * Math.cos(y / 7 - c) + ((x * 31 + y * 17) % 9));
const chart = make((x, y, c) => ((x >> 4) + (y >> 4)) % 3 === 0 ? 255 : c * 90);

const rgbOf = (png: Uint8Array) => {
  const { rgba } = decodePngWithUpng(png);
  return Uint8Array.from({ length: W * H * 3 }, (_, i) => rgba[Math.floor(i / 3) * 4 + (i % 3)]);
};
const psnr = (a: Uint8Array, b: Uint8Array) => {
  let e = 0;
  for (let i = 0; i < a.length; i++) e += (a[i] - b[i]) ** 2;
  return e === 0 ? 99 : 10 * Math.log10((255 * 255 * a.length) / e);
};

describe('image compression', () => {
  const k = nodeKernel();

  it('writes a PNG with the exact pixels when lossless', () => {
    for (const src of [photo, chart]) {
      const out = compressRgb(k, src, W, H, 'lossless', 'auto');
      expect(out.format).toBe('png');
      expect(Buffer.compare(rgbOf(out.bytes), src)).toBe(0);
    }
  });

  it('picks JPEG for a photo and PNG for a chart', () => {
    const p = compressRgb(k, photo, W, H, 'recommended', 'auto');
    expect(p.format).toBe('jpg');
    expect([...p.bytes.subarray(0, 2)]).toEqual([0xff, 0xd8]);
    expect(compressRgb(k, chart, W, H, 'recommended', 'auto').format).toBe('png');
  });

  it('makes Strong no larger than Recommended, and keeps the format the user picked', () => {
    const size = (level: 'recommended' | 'strong') => compressRgb(k, photo, W, H, level, 'jpg').bytes.length;
    expect(size('strong')).toBeLessThanOrEqual(size('recommended'));
    const png = compressRgb(k, photo, W, H, 'recommended', 'png');
    expect(png.format).toBe('png');
    expect(psnr(rgbOf(png.bytes), photo)).toBeGreaterThanOrEqual(39.9);
    expect(compressRgb(k, chart, W, H, 'lossless', 'jpg').format).toBe('jpg');
  });
});

describe('continue with this file', () => {
  it('offers registered tools that accept the file, without the open one', () => {
    for (const mime of ['application/pdf', 'image/png']) {
      const modes = nextModes(mime, 'home');
      expect(modes.length).toBeGreaterThan(2);
      for (const slug of modes) expect(getModeDefinition(slug), slug).toBeDefined();
      expect(nextModes(mime, modes[0])).not.toContain(modes[0]);
    }
    expect(nextModes('image/jpeg', 'image-resize')).not.toContain('image-transform');
    expect(nextModes('application/zip', 'pdf-split')).toEqual([]);
  });
});
