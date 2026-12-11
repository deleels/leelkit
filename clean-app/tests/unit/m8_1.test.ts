import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { unzipSync } from 'fflate';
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

import BatchM81Ui from '../../src/tools/images/batch-m8-1-ui';
import {
  base64ToUint8,
  buildBase64Outputs,
  computeAspectRatioLabel,
  computeMegapixels,
  computeResizeDimensions,
  computeSplitGrid,
  computeSpriteSheetLayout,
  createImagesZip,
  decodeBmpToRgba,
  decodeGifFrames,
  decodePngWithUpng,
  encodeAnimatedGif,
  encodeBmpRgba,
  encodeIcoFromPngEntries,
  encodePngWithUpng,
  inspectImageHeader,
  parseIcoHeader,
  uint8ToBase64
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
  'circle-crop',
  'gif-maker',
  'gif-to-png',
  'image-compress',
  'image-convert',
  'image-crop',
  'image-dimensions',
  'image-flip',
  'image-optimizer',
  'image-resize',
  'image-rotate',
  'image-split',
  'image-to-base64',
  'image-to-ico',
  'image-transform',
  'image-viewer',
  'jpg-to-png',
  'jpg-to-webp',
  'png-to-jpg',
  'png-to-webp',
  'rounded-corners',
  'sprite-sheet-generator',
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
  it('registers all 32 M8.1 images tools with unique slugs, lazy UI loader, and English i18n copy', () => {
    expect(m81Tools).toHaveLength(32);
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

  it('encodes multi-frame animated GIF with gifenc and extracts frames with omggif GifReader', () => {
    const f1 = makeRgbaPattern(12, 10, 250, 200, 40);
    const f2 = makeRgbaPattern(12, 10, 80, 220, 160);
    const f3 = makeRgbaPattern(12, 10, 90, 120, 250);

    const gifBytes = encodeAnimatedGif(
      [
        { rgba: f1, width: 12, height: 10, delayMs: 120 },
        { rgba: f2, width: 12, height: 10, delayMs: 240 },
        { rgba: f3, width: 12, height: 10, delayMs: 360 }
      ],
      { repeat: 0, maxColors: 64 }
    );

    expect(String.fromCharCode(...gifBytes.subarray(0, 6))).toBe('GIF89a');

    const extracted = decodeGifFrames(gifBytes);
    expect(extracted.width).toBe(12);
    expect(extracted.height).toBe(10);
    expect(extracted.frames).toHaveLength(3);
    expect(extracted.frames[0].delayMs).toBe(120);
    expect(extracted.frames[1].delayMs).toBe(240);
    expect(extracted.frames[2].delayMs).toBe(360);
    expect(extracted.frames[0].rgba[0]).toBeGreaterThan(200);
    expect(extracted.frames[2].rgba[2]).toBeGreaterThan(200);

    const pngEntries = extracted.frames.map((frame) => ({
      path: `frame-${frame.index + 1}.png`,
      data: encodePngWithUpng(frame.rgba, frame.width, frame.height, 0)
    }));
    const zipBytes = createImagesZip(pngEntries);
    const unzipped = unzipSync(zipBytes);
    expect(Object.keys(unzipped).sort()).toEqual(['frame-1.png', 'frame-2.png', 'frame-3.png']);
    expect(unzipped['frame-1.png'][0]).toBe(0x89);
  });
});

describe('M8.1 Pure-TS ICO, BMP, Header Inspector & Base64', () => {
  it('encodes multi-size ICO (16, 32, 48, 256 px) with valid ICONDIR and PNG entries', () => {
    const sizes = [16, 32, 48, 256];
    const entries = sizes.map((sz) => {
      const rgba = makeRgbaPattern(sz, sz, 91, 124, 250);
      return {
        width: sz,
        height: sz,
        pngBytes: encodePngWithUpng(rgba, sz, sz, 16)
      };
    });

    const icoBytes = encodeIcoFromPngEntries(entries);
    const parsed = parseIcoHeader(icoBytes);
    expect(parsed).toHaveLength(4);
    expect(parsed.map((e) => e.width)).toEqual([16, 32, 48, 256]);
    expect(parsed.every((e) => e.isPngPayload && e.bpp === 32)).toBe(true);

    const header = inspectImageHeader(icoBytes, 'favicon.ico', 'image/x-icon');
    expect(header.format).toBe('ICO');
    expect(header.width).toBe(256);
    expect(header.height).toBe(256);
    expect(header.frameCount).toBe(4);
  });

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

  it('builds Raw Base64, Data URL, CSS url(), and HTML img snippets accurately', () => {
    const sample = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const res = buildBase64Outputs(sample, 'image/png', 'Icon "Test"');
    expect(res.rawBase64).toBe(uint8ToBase64(sample));
    expect(base64ToUint8(res.rawBase64)).toEqual(sample);
    expect(res.dataUrl).toBe(`data:image/png;base64,${res.rawBase64}`);
    expect(res.cssUrl).toBe(`background-image: url("${res.dataUrl}");`);
    expect(res.htmlImg).toBe(`<img src="${res.dataUrl}" alt="Icon &quot;Test&quot;" />`);
  });
});

describe('M8.1 Resize, Split Grid & Sprite Sheet Layout Math', () => {
  it('computes resize dimensions, split grids, and sprite sheet CSS/JSON maps', () => {
    expect(computeAspectRatioLabel(1920, 1080)).toBe('16:9 (1.78:1)');
    expect(computeMegapixels(4000, 3000)).toBe('12.00 MP');

    expect(computeResizeDimensions(1600, 800, { mode: 'width', width: 800 })).toEqual({ width: 800, height: 400 });
    expect(computeResizeDimensions(1000, 500, { mode: 'percent', percent: 50 })).toEqual({ width: 500, height: 250 });
    expect(computeResizeDimensions(1000, 500, { mode: 'fit', width: 400, height: 400 })).toEqual({ width: 400, height: 200 });

    const grid = computeSplitGrid(100, 80, 2, 2, 'hero', 'png');
    expect(grid).toHaveLength(4);
    expect(grid[0]).toMatchObject({ row: 1, col: 1, x: 0, y: 0, width: 50, height: 40, filename: 'hero_r1_c1.png' });
    expect(grid[3]).toMatchObject({ row: 2, col: 2, x: 50, y: 40, width: 50, height: 40, filename: 'hero_r2_c2.png' });

    const sprites = computeSpriteSheetLayout(
      [
        { name: 'btn.png', width: 32, height: 32 },
        { name: 'icon.png', width: 16, height: 16 }
      ],
      { mode: 'horizontal', padding: 4 }
    );
    expect(sprites.width).toBe(4 + 32 + 4 + 16 + 4);
    expect(sprites.height).toBe(40);
    expect(sprites.cssText).toContain('.sprite-btn');
    expect(sprites.cssText).toContain('background-position: -4px -4px;');
    expect(JSON.parse(sprites.jsonText).frames).toHaveLength(2);
  });
});

describe('M8.1 UI Components & initialFile Handoff', () => {
  it('mounts BatchM81Ui for image-to-base64 and consumes initialFile', async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const base64Tool = m81Tools.find((t) => t.slug === 'image-to-base64')!;
    const pngBytes = encodePngWithUpng(makeRgbaPattern(4, 4, 255, 216, 77), 4, 4, 0);
    const pngCopy = new Uint8Array(pngBytes.byteLength);
    pngCopy.set(pngBytes);
    const file = new File([pngCopy.buffer], 'swatch.png', { type: 'image/png' });
    let cleared = false;

    const origCreateObjUrl = URL.createObjectURL;
    const origRevokeObjUrl = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'data:image/png;base64,iVBORw0KGgo=');
    URL.revokeObjectURL = vi.fn();

    try {
      await act(async () => {
        root.render(
          createElement(BatchM81Ui, {
            tool: base64Tool,
            initialFile: file,
            onClearInitialFile: () => {
              cleared = true;
            }
          })
        );
      });

      await vi.waitFor(async () => {
        await act(async () => {
          await new Promise((r) => setTimeout(r, 20));
        });
        expect(cleared).toBe(true);
        const text = container.querySelector('[data-testid="base64-outputs"]')?.textContent ?? '';
        const textareas = Array.from(container.querySelectorAll('textarea')).map((ta) => ta.value);
        expect(text.length).toBeGreaterThan(0);
        expect(textareas.some((v) => v.startsWith('data:image/png;base64,'))).toBe(true);
        expect(textareas.some((v) => v.includes('background-image: url('))).toBe(true);
        expect(textareas.some((v) => v.includes('<img src="data:image/png;base64,'))).toBe(true);
      });
    } finally {
      URL.createObjectURL = origCreateObjUrl;
      URL.revokeObjectURL = origRevokeObjUrl;
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });
});
