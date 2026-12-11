import { describe, expect, it } from 'vitest';
import { unzipSync } from 'fflate';
import TOOLS from '../../src/tools/images/batch-m8-3';
import m83Locale from '../../src/i18n/tools/m8_3.json';
import {
  applyPixelAdjustments,
  applyRedactionsToPixels,
  buildCssFilterString,
  buildFaviconHtmlSnippets,
  buildIcoFromPngs,
  buildWebManifestJson,
  bundleZipWithFflate,
  computeStitchLayout,
  detectImageDimensionsFromBytes,
  parseImageMetadata,
  renderPlaceholderSvg,
  renderTextFaviconSvg,
  rgbaToAscii,
  stripBinaryMetadata
} from '../../src/engines/image-studio';

const EXPECTED_SLUGS = [
  'add-caption',
  'add-text-to-image',
  'app-icon-generator',
  'browser-mockup',
  'contact-sheet',
  'favicon-generator',
  'image-border',
  'image-combine',
  'image-compare',
  'image-metadata',
  'image-redact',
  'image-to-ascii',
  'image-watermark',
  'laptop-mockup',
  'macos-window-frame',
  'meme-generator',
  'phone-mockup',
  'photo-editor',
  'placeholder-image',
  'remove-metadata',
  'screenshot-stitch-horizontal',
  'screenshot-stitch-vertical',
  'screenshot-studio',
  'text-favicon',
  'windows-window-frame'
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
  const textData = new TextEncoder().encode('Author\0Jellykit');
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
  it('registers all 25 exact M8.3 images slugs with locale metadata', () => {
    expect(TOOLS).toHaveLength(25);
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
  it('builds CSS filter strings and applies pixel-level adjustments', () => {
    expect(buildCssFilterString({ brightness: 100, contrast: 100, saturation: 100, blur: 0 })).toBe('none');
    expect(buildCssFilterString({ brightness: 120, contrast: 110, saturation: 80, blur: 2 })).toBe(
      'brightness(120%) contrast(110%) saturate(80%) blur(2px)'
    );

    const rgba = new Uint8ClampedArray([100, 100, 100, 255, 200, 50, 50, 255]);
    const bright = applyPixelAdjustments(rgba, 2, 1, {
      brightness: 150,
      contrast: 100,
      saturation: 100,
      blur: 0
    });
    expect(bright[0]).toBe(150);
    expect(bright[4]).toBe(255);
    expect(bright[3]).toBe(255);
  });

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

  it('builds valid ICO binary, manifest.webmanifest, HTML snippets, and ZIP archive via fflate', () => {
    const fakePng16 = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);
    const fakePng32 = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 5, 6, 7, 8, 9, 10]);
    const ico = buildIcoFromPngs([
      { size: 16, pngBytes: fakePng16 },
      { size: 32, pngBytes: fakePng32 }
    ]);
    const dv = new DataView(ico.buffer);
    expect(dv.getUint16(0, true)).toBe(0);
    expect(dv.getUint16(2, true)).toBe(1);
    expect(dv.getUint16(4, true)).toBe(2);
    expect(ico[6]).toBe(16);
    expect(ico[22]).toBe(32);

    const manifest = JSON.parse(buildWebManifestJson('Demo', 'Demo', '#ffd84d', '#ffffff', [192, 512]));
    expect(manifest.name).toBe('Demo');
    expect(manifest.icons).toHaveLength(2);

    const html = buildFaviconHtmlSnippets('#ffd84d');
    expect(html).toContain('favicon.ico');
    expect(html).toContain('manifest.webmanifest');

    const zipBytes = bundleZipWithFflate({
      'favicon.ico': ico,
      'manifest.webmanifest': JSON.stringify(manifest),
      'head-tags.html': html
    });
    const unzipped = unzipSync(zipBytes);
    expect(Object.keys(unzipped).sort()).toEqual(['favicon.ico', 'head-tags.html', 'manifest.webmanifest']);
    expect(unzipped['favicon.ico']).toEqual(ico);
  });

  it('renders SVG text favicons and placeholder graphics cleanly', () => {
    const favSvg = renderTextFaviconSvg({
      text: 'JK&',
      bgColor: '#ffd84d',
      textColor: '#111111',
      shape: 'rounded',
      fontSizeRatio: 0.55
    });
    expect(favSvg).toContain('<svg');
    expect(favSvg).toContain('JK&amp;');

    const placeholder = renderPlaceholderSvg({
      width: 640,
      height: 360,
      bgColor: '#ffffff',
      textColor: '#111111',
      pattern: 'grid'
    });
    expect(placeholder).toContain('width="640" height="360"');
    expect(placeholder).toContain('640 × 360');
    expect(placeholder).toContain('p-grid');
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

  it('converts RGBA pixels to ASCII art and computes stitch layouts', () => {
    const w = 8;
    const h = 4;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const dark = i % w < 4;
      rgba[i * 4] = dark ? 10 : 245;
      rgba[i * 4 + 1] = dark ? 10 : 245;
      rgba[i * 4 + 2] = dark ? 10 : 245;
      rgba[i * 4 + 3] = 255;
    }
    const ascii = rgbaToAscii(rgba, w, h, { cols: 16, invert: false });
    expect(ascii.cols).toBe(16);
    expect(ascii.lines.length).toBeGreaterThanOrEqual(2);
    expect(ascii.lines[0].slice(0, 4)).toBe('@@@@');
    expect(ascii.lines[0].slice(-4)).toBe('    ');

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
