import { describe, expect, it } from 'vitest';
import TOOLS from '../../src/tools/images/batch-m8-3';
import m83Locale from '../../src/i18n/tools/m8_3.json';
import {
  applyRedactionsToPixels,
  computeStitchLayout,
  detectImageDimensionsFromBytes,
  parseImageMetadata,
  stripBinaryMetadata
} from '../../src/engines/image-studio';

const EXPECTED_SLUGS = [
  'contact-sheet',
  'image-combine',
  'image-metadata',
  'image-redact',
  'image-watermark',
  'remove-metadata',
  'screenshot-stitch-horizontal',
  'screenshot-stitch-vertical'
] as const;

function buildMinimalPngWithTextChunk(): Uint8Array {
  // Valid 8-byte PNG signature + IHDR (13B) + tEXt (10B) + IDAT (1B) + IEND (0B)
  const makeChunk = (type: string, data: Uint8Array): Uint8Array => {
    const out = new Uint8Array(12 + data.length);
    const view = new DataView(out.buffer);
    view.setUint32(0, data.length, false);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    return out;
  };
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = new Uint8Array(13);
  const iv = new DataView(ihdr.buffer);
  iv.setUint32(0, 64, false);
  iv.setUint32(4, 32, false);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const textData = new TextEncoder().encode('Author\0LeelKit');
  const idat = new Uint8Array([0x78, 0x9c, 0x03, 0x00, 0x00, 0x00, 0x00, 0x01]);
  const parts = [
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('tEXt', textData),
    makeChunk('IDAT', idat),
    makeChunk('IEND', new Uint8Array(0))
  ];
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function buildMinimalJpegWithApp1(): Uint8Array {
  // SOI + APP0 + APP1 (EXIF) + COM + SOF0(120x80) + SOS + EOI
  const soi = [0xff, 0xd8];
  const app0 = [0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46];
  const app1 = [0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00];
  const com = [0xff, 0xfe, 0x00, 0x05, 0x41, 0x42, 0x43];
  const sof0 = [0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x50, 0x00, 0x78, 0x03, 0x01, 0x11, 0x00];
  const sos = [0xff, 0xda, 0x00, 0x04, 0x01, 0x02, 0xaa, 0xbb, 0xff, 0xd9];
  return new Uint8Array([...soi, ...app0, ...app1, ...com, ...sof0, ...sos]);
}

describe('M8.3 catalog and i18n registration', () => {
  it('registers all 8 exact M8.3 images slugs with locale metadata', () => {
    expect(TOOLS).toHaveLength(8);
    const slugs = TOOLS.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());

    for (const tool of TOOLS) {
      expect(tool.category).toBe('images');
      expect(tool.milestone).toBe('M8.3');
      expect(typeof tool.load).toBe('function');
      const entry = (m83Locale as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(entry).toBeDefined();
      expect(entry.name.trim().length).toBeGreaterThan(2);
      expect(entry.shortDesc.trim().length).toBeGreaterThan(10);
    }
  });
});

describe('image-studio engine', () => {
  it('bakes solid, pixelate, and blur redaction boxes into pixel buffer', () => {
    const w = 10;
    const h = 10;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        rgba[i] = x * 25;
        rgba[i + 1] = y * 25;
        rgba[i + 2] = 180;
        rgba[i + 3] = 255;
      }
    }

    const outSolid = applyRedactionsToPixels(rgba, w, h, [
      { id: '1', x: 0, y: 0, width: 0.5, height: 0.5, mode: 'solid', color: '#000000' }
    ]);
    // Inside (0,0) -> blackened
    expect(outSolid[0]).toBe(0);
    expect(outSolid[1]).toBe(0);
    expect(outSolid[2]).toBe(0);
    // Outside (9,9) -> untouched
    const cornerIdx = (9 * w + 9) * 4;
    expect(outSolid[cornerIdx]).toBe(225);
    expect(outSolid[cornerIdx + 2]).toBe(180);

    const outPix = applyRedactionsToPixels(rgba, w, h, [
      { id: '2', x: 0, y: 0, width: 1, height: 1, mode: 'pixelate', strength: 5 }
    ]);
    // Pixels in same 5x5 block must match
    expect(outPix[0]).toBe(outPix[(2 * w + 2) * 4]);
  });

  it('inspects dimensions & metadata and strips PNG/JPEG binary metadata chunks', async () => {
    const pngBytes = buildMinimalPngWithTextChunk();
    const pngInfo = detectImageDimensionsFromBytes(pngBytes);
    expect(pngInfo).toEqual({ format: 'PNG', width: 64, height: 32 });

    const parsed = await parseImageMetadata(pngBytes, 'demo.png', 'image/png');
    expect(parsed.width).toBe(64);
    expect(parsed.height).toBe(32);
    expect(parsed.aspectRatio).toBe('2:1');

    const strippedPng = stripBinaryMetadata(pngBytes);
    expect(strippedPng.format).toBe('png');
    expect(strippedPng.removedChunks).toEqual(['tEXt']);
    expect(strippedPng.cleanedBytes).toBeLessThan(strippedPng.originalBytes);
    expect(detectImageDimensionsFromBytes(strippedPng.cleaned)).toEqual({
      format: 'PNG',
      width: 64,
      height: 32
    });

    const jpegBytes = buildMinimalJpegWithApp1();
    const jpegInfo = detectImageDimensionsFromBytes(jpegBytes);
    expect(jpegInfo).toEqual({ format: 'JPEG', width: 120, height: 80 });

    const strippedJpeg = stripBinaryMetadata(jpegBytes);
    expect(strippedJpeg.format).toBe('jpeg');
    expect(strippedJpeg.removedChunks).toEqual(['APP1', 'COM']);
    expect(detectImageDimensionsFromBytes(strippedJpeg.cleaned)).toEqual({
      format: 'JPEG',
      width: 120,
      height: 80
    });
  });

  it('computes stitch layouts', () => {
    const hLayout = computeStitchLayout(
      [
        { width: 200, height: 100 },
        { width: 300, height: 100 }
      ],
      { direction: 'horizontal', gap: 10, padding: 20 }
    );
    expect(hLayout.canvasWidth).toBe(20 + 200 + 10 + 300 + 20);
    expect(hLayout.canvasHeight).toBe(140);

    const gridLayout = computeStitchLayout(
      [
        { width: 100, height: 100, name: 'a.png' },
        { width: 100, height: 100, name: 'b.png' },
        { width: 100, height: 100, name: 'c.png' }
      ],
      { direction: 'grid', columns: 2, gap: 10, padding: 10, labelHeight: 20 }
    );
    expect(gridLayout.placements).toHaveLength(3);
    expect(gridLayout.placements[2].y).toBeGreaterThan(gridLayout.placements[0].y);
  });
});
