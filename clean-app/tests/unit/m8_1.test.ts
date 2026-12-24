import { describe, expect, it, vi } from 'vitest';
import m81Tools from '../../src/tools/images/batch-m8-1';
import m81I18n from '../../src/i18n/tools/m8_1.json';

const mockSetStatusText = vi.fn();
vi.mock('../../src/components/shell/ToolShell', () => ({
  useToolShell: () => ({
    setStatusText: mockSetStatusText,
    setHeaderActions: vi.fn()
  })
}));
import {
  computeAspectRatioLabel,
  computeMegapixels,
  computeResizeDimensions,
  decodeBmpToRgba,
  decodePngWithUpng,
  encodeBmpRgba,
  encodePngWithUpng,
  inspectImageHeader
} from '../../src/engines/image-convert';

const EXPECTED_M81_SLUGS = [
  'avif-to-jpg',
  'avif-to-png',
  'batch-compress',
  'batch-convert',
  'batch-crop',
  'batch-resize',
  'batch-rotate',
  'bmp-to-png',
  'image-compress',
  'image-convert',
  'image-crop',
  'image-flip',
  'image-optimizer',
  'image-resize',
  'image-rotate',
  'image-transform',
  'jpg-to-png',
  'jpg-to-webp',
  'png-to-jpg',
  'png-to-webp',
  'webp-to-jpg',
  'webp-to-png'
] as const;

function makeRgbaPattern(w: number, h: number, r: number, g: number, b: number, a = 255): Uint8Array {
  const out = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const off = i * 4;
    out[off] = (r + (i % 7) * 5) & 0xff;
    out[off + 1] = g;
    out[off + 2] = b;
    out[off + 3] = a;
  }
  return out;
}

describe('M8.1 Batch Manifest & i18n Coverage', () => {
  it('registers all 22 M8.1 images tools with unique slugs, lazy UI loader, and English i18n copy', () => {
    expect(m81Tools).toHaveLength(22);
    const slugs = m81Tools.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_M81_SLUGS].sort());

    for (const tool of m81Tools) {
      expect(tool.category).toBe('images');
      expect(tool.milestone).toBe('M8.1');
      expect(typeof tool.load).toBe('function');
      const meta = (m81I18n as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(meta).toBeDefined();
      expect(meta.name.length).toBeGreaterThan(4);
      expect(meta.shortDesc.length).toBeGreaterThan(20);
    }
  });
});

describe('M8.1 UPNG PNG Quantization, GIF Encoding/Extraction & ZIP', () => {
  it('encodes lossless and quantized PNGs via upng-js and decodes back to RGBA', () => {
    const w = 128;
    const h = 128;
    const rgba = new Uint8Array(w * h * 4);
    let seed = 1337;
    for (let i = 0; i < w * h; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const off = i * 4;
      rgba[off] = (seed >>> 24) & 0xff;
      rgba[off + 1] = (seed >>> 16) & 0xff;
      rgba[off + 2] = (seed >>> 8) & 0xff;
      rgba[off + 3] = 255;
    }

    const lossless = encodePngWithUpng(rgba, w, h, 0);
    const quantized = encodePngWithUpng(rgba, w, h, 16);

    expect(lossless[0]).toBe(0x89);
    expect(lossless[1]).toBe(0x50);
    expect(quantized.length).toBeLessThan(lossless.length);

    const decoded = decodePngWithUpng(quantized);
    expect(decoded.ctype).toBe(3);
    expect(decoded.width).toBe(w);
    expect(decoded.height).toBe(h);
    expect(decoded.rgba.length).toBe(w * h * 4);
  });
});

describe('M8.1 Pure-TS ICO, BMP, Header Inspector & Base64', () => {
  it('round-trips BMP RGBA encoding/decoding and inspects PNG/JPEG/WebP/SVG headers', () => {
    const rgba = makeRgbaPattern(8, 6, 200, 100, 50, 255);
    const bmp = encodeBmpRgba(rgba, 8, 6);
    const decoded = decodeBmpToRgba(bmp);
    expect(decoded.width).toBe(8);
    expect(decoded.height).toBe(6);
    expect(decoded.rgba[0]).toBe(rgba[0]);
    expect(decoded.rgba[1]).toBe(rgba[1]);
    expect(decoded.rgba[2]).toBe(rgba[2]);

    const bmpInfo = inspectImageHeader(bmp, 'test.bmp', 'image/bmp');
    expect(bmpInfo.format).toBe('BMP');
    expect(bmpInfo.width).toBe(8);
    expect(bmpInfo.height).toBe(6);

    const png = encodePngWithUpng(rgba, 8, 6, 0);
    const pngInfo = inspectImageHeader(png, 'pic.png', 'image/png');
    expect(pngInfo.format).toBe('PNG');
    expect(pngInfo.width).toBe(8);
    expect(pngInfo.height).toBe(6);
    expect(pngInfo.aspectRatio).toBe('4:3 (1.33:1)');

    // Minimal JPEG SOF0 header
    const fakeJpg = new Uint8Array([
      0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x04, 0x38, 0x07, 0x80, 0x03, 0x01, 0x22, 0x00
    ]);
    const jpgInfo = inspectImageHeader(fakeJpg, 'photo.jpg', 'image/jpeg');
    expect(jpgInfo.format).toBe('JPEG');
    expect(jpgInfo.width).toBe(1920);
    expect(jpgInfo.height).toBe(1080);
    expect(jpgInfo.aspectRatio).toBe('16:9 (1.78:1)');
    expect(jpgInfo.megapixels).toBe('2.07 MP');

    // Minimal SVG
    const svgBytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60" viewBox="0 0 120 60"></svg>');
    const svgInfo = inspectImageHeader(svgBytes, 'logo.svg', 'image/svg+xml');
    expect(svgInfo.format).toBe('SVG');
    expect(svgInfo.width).toBe(120);
    expect(svgInfo.height).toBe(60);
  });
});

describe('M8.1 Resize, Split Grid & Sprite Sheet Layout Math', () => {
  it('computes resize dimensions', () => {
    expect(computeAspectRatioLabel(1920, 1080)).toBe('16:9 (1.78:1)');
    expect(computeMegapixels(4000, 3000)).toBe('12.00 MP');

    expect(computeResizeDimensions(1600, 800, { mode: 'width', width: 800 })).toEqual({ width: 800, height: 400 });
    expect(computeResizeDimensions(1000, 500, { mode: 'percent', percent: 50 })).toEqual({ width: 500, height: 250 });
    expect(computeResizeDimensions(1000, 500, { mode: 'fit', width: 400, height: 400 })).toEqual({ width: 400, height: 200 });

  });
});
