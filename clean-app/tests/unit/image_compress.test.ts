// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { nodeKernel, nodeKernelModule } from '../../scripts/bench/node-codecs';
import { compressRgb } from '../../src/engines/image-compress';
import { Kernel } from '../../src/engines/pdf-compress/native/kernel';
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

describe('a picture of many flat rectangles', () => {
  const w = 320, h = 220;
  const rectangles = (seed: number) => {
    let s = seed * 7919;
    const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const px = new Uint8Array(w * h * 3);
    for (let i = 0; i < 3000; i++) {
      const color = [80 + random() * 160, 90 + random() * 165, random() * 170];
      const x0 = Math.floor(random() * w), y0 = Math.floor(random() * h);
      for (let y = y0; y < Math.min(h, y0 + 15); y++) for (let x = x0; x < Math.min(w, x0 + 21); x++) px.set(color, (y * w + x) * 3);
    }
    return px;
  };

  it('compresses as the first job of a new kernel', () => {
    for (const seed of [1, 2, 5, 6, 7]) for (const level of ['recommended', 'strong'] as const) {
      const out = compressRgb(new Kernel(nodeKernelModule()), rectangles(seed), w, h, level, 'auto');
      expect(out.bytes.length, `${seed} ${level}`).toBeGreaterThan(1000);
    }
  });

  it('runs without asking the system for environment variables', () => {
    const calls = WebAssembly.Module.imports(nodeKernelModule()).map((i) => i.name);
    expect(calls.filter((name) => name.startsWith('environ'))).toEqual([]);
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
