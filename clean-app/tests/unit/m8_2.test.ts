import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import m82Tools from '../../src/tools/images/batch-m8-2';
import m82I18n from '../../src/i18n/tools/m8_2.json';
import {
  applyBoxBlur,
  applyColorize,
  applyDuotone,
  applyEdgeDetection,
  applyEmboss,
  applyFilmGrain,
  applyGammaCorrection,
  applyGaussianBlur,
  applyGrayscale,
  applyHalftone,
  applyHueShift,
  applyImageEffectsPipeline,
  applyImageFilterPreset,
  applyInvert,
  applyPhotoToSketch,
  applyPixelArt,
  applyPixelate,
  applyPosterize,
  applySepia,
  applySharpen,
  applySolarize,
  applyThreshold,
  applyVignette,
  computeOtsuThreshold,
  createPixelBuffer,
  extractPalette,
  extractSignature,
  formatPaletteCss,
  formatPaletteJson,
  removeBackgroundAuto,
  removeGreenScreen,
  removeWhiteBackground,
  simulateColorBlindness,
  type PixelBuffer
} from '../../src/engines/image-filters';

const mockSetStatusText = vi.fn();
vi.mock('../../src/components/shell/ToolShell', () => ({
  useToolShell: () => ({
    setStatusText: mockSetStatusText,
    setHeaderActions: vi.fn()
  })
}));

import BatchM82Ui from '../../src/tools/images/batch-m8-2-ui';
import { createSamplePixelBuffer } from '../../src/tools/images/m8-2-samples';
import { runM82Filter, DEFAULT_M82_PARAMS } from '../../src/tools/images/m8-2-shared';

const EXPECTED_M82_SLUGS = [
  'blur-image',
  'color-extractor',
  'colorize-image',
  'duotone-generator',
  'edge-detection',
  'emboss-image',
  'film-grain',
  'gamma-correction',
  'grayscale-image',
  'green-screen-remover',
  'halftone-generator',
  'hue-shift',
  'image-color-blindness',
  'image-effects',
  'image-filters',
  'image-palette',
  'image-pixelate',
  'invert-image',
  'photo-to-sketch',
  'pixel-art-maker',
  'posterize-image',
  'remove-background',
  'remove-white-background',
  'sepia-filter',
  'sharpen-image',
  'signature-extractor',
  'solarize-image',
  'threshold-image',
  'vignette-effect'
] as const;

function makeSolidBuffer(w: number, h: number, r: number, g: number, b: number, a = 255): PixelBuffer {
  const buf = createPixelBuffer(w, h);
  for (let i = 0; i < buf.data.length; i += 4) {
    buf.data[i] = r;
    buf.data[i + 1] = g;
    buf.data[i + 2] = b;
    buf.data[i + 3] = a;
  }
  return buf;
}

describe('M8.2 Manifest, i18n & Clean-Room Constraints', () => {
  it('registers all 29 M8.2 images tools with valid i18n entries and lazy loaders', () => {
    expect(m82Tools).toHaveLength(29);
    const slugs = m82Tools.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_M82_SLUGS].sort());

    for (const tool of m82Tools) {
      expect(tool.category).toBe('images');
      expect(tool.milestone).toBe('M8.2');
      expect(typeof tool.load).toBe('function');
      const meta = (m82I18n as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(meta).toBeDefined();
      expect(meta.name.length).toBeGreaterThan(3);
      expect(meta.shortDesc.length).toBeGreaterThan(15);
    }
  });

  it('obeys file line limits, zero blob workers, and zero slug literals in .tsx files', () => {
    const engineSrc = readFileSync(join(process.cwd(), 'src/engines/image-filters.ts'), 'utf8');
    expect(engineSrc).not.toContain('URL.createObjectURL');

    const imgDir = join(process.cwd(), 'src/tools/images');
    const files = readdirSync(imgDir).filter((f) => f.includes('m8-2'));
    expect(files.length).toBeGreaterThanOrEqual(4);
    for (const file of files) {
      const content = readFileSync(join(imgDir, file), 'utf8');
      const lines = content.split('\n').length;
      expect(lines).toBeLessThanOrEqual(600);
      if (file.endsWith('.tsx')) {
        expect(content).not.toMatch(/slug\s*:\s*['"]/);
      }
    }
  });
});

describe('M8.2 Convolution, Blur, Edge & Sketch Algorithms', () => {
  it('spreads an impulse via Gaussian and Box blur while preserving alpha', () => {
    const buf = makeSolidBuffer(9, 9, 0, 0, 0, 200);
    const center = (4 * 9 + 4) * 4;
    buf.data[center] = 255;
    buf.data[center + 1] = 255;
    buf.data[center + 2] = 255;

    const gBlur = applyGaussianBlur(buf, 2);
    expect(gBlur.data[center]).toBeLessThan(255);
    expect(gBlur.data[(4 * 9 + 5) * 4]).toBeGreaterThan(0);
    expect(gBlur.data[center + 3]).toBe(200);

    const bBlur = applyBoxBlur(buf, 1, 1);
    expect(bBlur.data[(3 * 9 + 3) * 4]).toBeGreaterThan(0);
    expect(bBlur.data[center]).toBeLessThan(255);
  });

  it('applies 3x3 sharpen, directional emboss, and Sobel edge detection accurately', () => {
    const step = createPixelBuffer(10, 10);
    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < 10; x++) {
        const idx = (y * 10 + x) * 4;
        const v = x < 5 ? 60 : 180;
        step.data[idx] = v;
        step.data[idx + 1] = v;
        step.data[idx + 2] = v;
        step.data[idx + 3] = 255;
      }
    }

    const sharp = applySharpen(step, 1);
    // Right of edge (x=5) increases above 180, left of edge (x=4) dips below 60
    expect(sharp.data[(5 * 10 + 5) * 4]).toBeGreaterThan(180);
    expect(sharp.data[(5 * 10 + 4) * 4]).toBeLessThan(60);

    const emb = applyEmboss(step, 1.5, 0, 128, false);
    // Flat interior pixel stays at 128 bias
    expect(emb.data[(5 * 10 + 1) * 4]).toBe(128);
    // Edge pixel deviates from 128
    expect(emb.data[(5 * 10 + 5) * 4]).not.toBe(128);

    const edges = applyEdgeDetection(step, 0, false, false);
    expect(edges.data[(5 * 10 + 1) * 4]).toBe(0);
    expect(edges.data[(5 * 10 + 5) * 4]).toBeGreaterThan(200);

    const invEdges = applyEdgeDetection(step, 50, true, false);
    expect(invEdges.data[(5 * 10 + 1) * 4]).toBe(255);
    expect(invEdges.data[(5 * 10 + 5) * 4]).toBe(0);
  });

  it('converts a contrast scene into a pencil sketch via Color Dodge', () => {
    const sample = createSamplePixelBuffer('photo-to-sketch', 64, 48);
    const sketch = applyPhotoToSketch(sample, 4, 1.2, false);
    let minV = 255;
    let maxV = 0;
    for (let i = 0; i < sketch.data.length; i += 4) {
      expect(sketch.data[i]).toBe(sketch.data[i + 1]);
      if (sketch.data[i] < minV) minV = sketch.data[i];
      if (sketch.data[i] > maxV) maxV = sketch.data[i];
    }
    expect(maxV).toBeGreaterThan(220);
    expect(minV).toBeLessThan(180);
  });
});

describe('M8.2 Pixel Shaders, LUTs, Halftone, Pixel Art & CVD Simulation', () => {
  it('handles grayscale, sepia, invert, gamma LUT, hue-shift, colorize, duotone, solarize, posterize, and threshold', () => {
    const red = makeSolidBuffer(2, 2, 255, 0, 0, 180);

    const grayLum = applyGrayscale(red, 'luminance', 100);
    expect(grayLum.data[0]).toBeCloseTo(54, 0);
    expect(grayLum.data[0]).toBe(grayLum.data[1]);
    expect(grayLum.data[3]).toBe(180);

    const grayAvg = applyGrayscale(red, 'average', 100);
    expect(grayAvg.data[0]).toBe(85);

    const sep = applySepia(makeSolidBuffer(2, 2, 100, 100, 100), 100);
    expect(sep.data[0]).toBeGreaterThan(sep.data[2]);

    const inv = applyInvert(makeSolidBuffer(2, 2, 10, 200, 50, 128), false, 100);
    expect(Array.from(inv.data.slice(0, 4))).toEqual([245, 55, 205, 128]);

    const midGray = makeSolidBuffer(2, 2, 128, 128, 128);
    expect(applyGammaCorrection(midGray, 2.0).data[0]).toBeGreaterThan(170);
    expect(applyGammaCorrection(midGray, 0.5).data[0]).toBeLessThan(80);

    const shifted = applyHueShift(red, 120, 0, 0);
    expect(shifted.data[0]).toBeLessThan(10);
    expect(shifted.data[1]).toBeGreaterThan(245);

    const colorized = applyColorize(midGray, 240, 80, 100);
    expect(colorized.data[2]).toBeGreaterThan(colorized.data[0]);

    const duoGrad = createPixelBuffer(2, 1);
    duoGrad.data.set([0, 0, 0, 255, 255, 255, 255, 255]);
    const duo = applyDuotone(duoGrad, '#102030', '#AABBCC', 1.0);
    expect(Array.from(duo.data.slice(0, 3))).toEqual([0x10, 0x20, 0x30]);
    expect(Array.from(duo.data.slice(4, 7))).toEqual([0xaa, 0xbb, 0xcc]);

    const sol = applySolarize(duoGrad, 128, 'above');
    expect(sol.data[0]).toBe(0);
    expect(sol.data[4]).toBe(0); // 255 inverted to 0

    const post = applyPosterize(makeSolidBuffer(1, 1, 140, 20, 240), 2);
    expect(Array.from(post.data.slice(0, 3))).toEqual([255, 0, 255]);

    const bimodal = createPixelBuffer(4, 1);
    bimodal.data.set([20, 20, 20, 255, 30, 30, 30, 255, 220, 220, 220, 255, 230, 230, 230, 255]);
    const otsuT = computeOtsuThreshold(bimodal);
    expect(otsuT).toBeGreaterThanOrEqual(20);
    expect(otsuT).toBeLessThan(220);
    const thRes = applyThreshold(bimodal, 128, 'otsu', '#000000', '#FFFFFF');
    expect(thRes.buffer.data[0]).toBe(0);
    expect(thRes.buffer.data[8]).toBe(255);
  });

  it('applies film grain, vignette, halftone, pixelate, pixel-art quantization, CVD, presets, and effects pipeline', () => {
    const sample = createSamplePixelBuffer('image-filters', 48, 48);

    const grain = applyFilmGrain(makeSolidBuffer(16, 16, 128, 128, 128), 50, 1, true, 99);
    expect(grain.data[0]).toBe(grain.data[1]);
    expect(grain.data[0]).not.toBe(grain.data[4]);

    const vig = applyVignette(makeSolidBuffer(21, 21, 200, 200, 200), 80, 20, 40, '#000000');
    const centerIdx = (10 * 21 + 10) * 4;
    expect(vig.data[centerIdx]).toBeGreaterThan(vig.data[0]);

    const ht = applyHalftone(sample, 6, 45, 'mono');
    expect(ht.data.length).toBe(sample.data.length);

    const pix = applyPixelate(sample, 8, 'square');
    expect(pix.data.slice(0, 4)).toEqual(pix.data.slice(4, 8));

    const pa = applyPixelArt(sample, 6, 4, true);
    expect(pa.palette.length).toBeLessThanOrEqual(4);
    expect(pa.buffer.width).toBe(48);

    const cvd = simulateColorBlindness(makeSolidBuffer(1, 1, 255, 0, 0), 'achromatopsia', 100);
    expect(cvd.data[0]).toBe(cvd.data[1]);
    expect(cvd.data[1]).toBe(cvd.data[2]);

    const noir = applyImageFilterPreset(sample, 'noir', 100);
    expect(noir.data[0]).toBe(noir.data[1]);

    const fx = applyImageEffectsPipeline(sample, {
      brightness: 10,
      contrast: 15,
      saturation: 20,
      hue: 15,
      blur: 1,
      sharpen: 10,
      sepia: 10,
      vignette: 20,
      grain: 10
    });
    expect(fx.width).toBe(48);
  });
});

describe('M8.2 Palette Extraction & Background / Signature Removal', () => {
  it('extracts dominant colors using K-Means and Median-Cut and exports CSS/JSON', () => {
    const striped = createPixelBuffer(30, 10);
    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < 30; x++) {
        const idx = (y * 30 + x) * 4;
        if (x < 10) striped.data.set([220, 40, 40, 255], idx);
        else if (x < 20) striped.data.set([40, 180, 90, 255], idx);
        else striped.data.set([40, 90, 220, 255], idx);
      }
    }

    const km = extractPalette(striped, 3, 'kmeans');
    expect(km).toHaveLength(3);
    expect(km.some((c) => c.hex === '#DC2828')).toBe(true);

    const mc = extractPalette(striped, 3, 'mediancut');
    expect(mc).toHaveLength(3);

    const css = formatPaletteCss(km);
    expect(css).toContain(':root {');
    expect(css).toContain('--palette-1:');

    const parsedJson = JSON.parse(formatPaletteJson(km));
    expect(parsedJson).toHaveLength(3);
  });

  it('removes green screen, white background, auto background, and extracts signatures cleanly', () => {
    const greenSample = createSamplePixelBuffer('green-screen-remover', 80, 60);
    const keyed = removeGreenScreen(greenSample, '#00E640', 55, 20, 75);
    expect(keyed.data[3]).toBe(0); // corner green made transparent
    const centerIdx = (Math.floor(60 * 0.36) * 80 + 40) * 4;
    expect(keyed.data[centerIdx + 3]).toBe(255); // subject opaque

    // White border around red ring around enclosed white core
    const whiteBuf = makeSolidBuffer(12, 12, 255, 255, 255);
    for (let y = 3; y <= 8; y++) {
      for (let x = 3; x <= 8; x++) {
        const idx = (y * 12 + x) * 4;
        if (x >= 5 && x <= 6 && y >= 5 && y <= 6) {
          whiteBuf.data.set([255, 255, 255, 255], idx);
        } else {
          whiteBuf.data.set([220, 40, 40, 255], idx);
        }
      }
    }
    const contig = removeWhiteBackground(whiteBuf, 230, 15, true);
    expect(contig.data[3]).toBe(0); // outer border removed
    expect(contig.data[(5 * 12 + 5) * 4 + 3]).toBe(255); // enclosed white preserved

    const globalWhite = removeWhiteBackground(whiteBuf, 230, 15, false);
    expect(globalWhite.data[(5 * 12 + 5) * 4 + 3]).toBe(0);

    const bgSample = createSamplePixelBuffer('remove-background', 80, 60);
    const cutout = removeBackgroundAuto(bgSample, 40, 10, null);
    expect(cutout.data[3]).toBe(0);
    expect(cutout.data[(30 * 80 + 40) * 4 + 3]).toBe(255);

    const sigSample = createSamplePixelBuffer('signature-extractor', 120, 80);
    const sigOut = extractSignature(sigSample, 180, 1.8, '#111111');
    expect(sigOut.data[3]).toBe(0); // shaded paper removed
    let opaqueInkPixels = 0;
    for (let i = 3; i < sigOut.data.length; i += 4) {
      if (sigOut.data[i] > 180) opaqueInkPixels++;
    }
    expect(opaqueInkPixels).toBeGreaterThan(80);
  });

  it('dispatches all 29 slugs cleanly via runM82Filter', () => {
    for (const slug of EXPECTED_M82_SLUGS) {
      const sample = createSamplePixelBuffer(slug, 32, 24);
      const res = runM82Filter(slug, sample, DEFAULT_M82_PARAMS);
      expect(res.output.width).toBe(32);
      expect(res.output.height).toBe(24);
      expect(res.output.data.length).toBe(32 * 24 * 4);
    }
  });
});

describe('M8.2 UI Component & initialFile Handoff', () => {
  it('mounts BatchM82Ui, loads sample images, and processes initialFile handoff', async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof origGetContext;

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const extractorTool = m82Tools.find((t) => t.slug === 'color-extractor')!;
    await act(async () => {
      root.render(createElement(BatchM82Ui, { tool: extractorTool }));
    });

    const sampleBtn = container.querySelector('[data-testid="load-sample-btn"]') as HTMLButtonElement;
    expect(sampleBtn).toBeTruthy();

    await act(async () => {
      sampleBtn.click();
    });

    const swatches = container.querySelector('[data-testid="palette-swatches"]');
    expect(swatches?.textContent).toContain('#');

    // Verify initialFile handoff invokes onClearInitialFile after decode attempt
    const blurTool = m82Tools.find((t) => t.slug === 'blur-image')!;
    const origCreateUrl = URL.createObjectURL;
    const origRevokeUrl = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:mock-img');
    URL.revokeObjectURL = vi.fn();
    const origImage = globalThis.Image;
    class MockImage {
      naturalWidth = 16;
      naturalHeight = 16;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_v: string) {
        setTimeout(() => this.onerror?.(), 0);
      }
    }
    (globalThis as unknown as { Image: typeof Image }).Image = MockImage as unknown as typeof Image;

    let cleared = false;
    const fakeFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'photo.png', {
      type: 'image/png'
    });

    await act(async () => {
      root.render(
        createElement(BatchM82Ui, {
          tool: blurTool,
          initialFile: fakeFile,
          onClearInitialFile: () => {
            cleared = true;
          }
        })
      );
    });

    await vi.waitFor(() => {
      expect(cleared).toBe(true);
    });

    (globalThis as unknown as { Image: typeof Image }).Image = origImage;
    URL.createObjectURL = origCreateUrl;
    URL.revokeObjectURL = origRevokeUrl;
    HTMLCanvasElement.prototype.getContext = origGetContext;

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
