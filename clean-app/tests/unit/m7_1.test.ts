import { describe, expect, it } from 'vitest';
import { zlibSync } from 'fflate';
import batchM71 from '../../src/tools/design/batch-m7-1';
import m71Locale from '../../src/i18n/tools/m7_1.json';
import {
  LOCAL_FONT_PAIRINGS,
  PHI,
  SAMPLE_SVG,
  calculateClamp,
  calculateGoldenRatio,
  calculateGridLayout,
  calculateResponsiveFontScale,
  calculateSpacingScale,
  calculateTypeScale,
  calculateViewportUnits,
  cmykToRgb,
  contrastRatio,
  convertCssPxValuesToRem,
  convertPxRem,
  createSampleSfntFont,
  evaluateWcagContrast,
  formatCmyk,
  formatHex,
  formatHsl,
  formatHsv,
  formatOklch,
  formatRgb,
  generateBlobSvg,
  generateBorderRadiusCss,
  generateBoxShadowCss,
  generateCssButtonCode,
  generateCssNoise,
  generateCssPattern,
  generateGlassmorphismCss,
  generateGradientCss,
  generateHarmonyPalette,
  generateLayeredBackgroundCss,
  generateMeshGradient,
  generateNeoBrutalismCss,
  generateNeumorphismCss,
  generateNoiseBitmap,
  generateSvgPattern,
  generateTextShadowCss,
  hslToRgb,
  hsvToRgb,
  inspectSvg,
  mixColors,
  oklchToRgb,
  optimizeSvg,
  parseColor,
  parseFontBuffer,
  relativeLuminance,
  rgbToCmyk,
  rgbToHsl,
  rgbToHsv,
  rgbToOklch,
  sanitizeSvg,
  simulateColorBlindness,
  svgToDataUri,
  svgToReactJsx
} from '../../src/engines/color-css-svg';

const EXPECTED_SLUGS = [
  'background-generator',
  'border-radius',
  'clamp-generator',
  'color-blindness-simulator',
  'color-tools',
  'contrast-checker',
  'css-blob-generator',
  'css-button-generator',
  'css-noise-generator',
  'css-pattern-generator',
  'css-shadow',
  'font-inspector',
  'font-pairing',
  'glassmorphism-generator',
  'golden-ratio',
  'gradient-generator',
  'grid-calculator',
  'mesh-gradient-generator',
  'neo-brutalism-generator',
  'neumorphism-generator',
  'noise-texture-generator',
  'palette-generator',
  'pattern-generator',
  'px-to-rem',
  'responsive-font-calculator',
  'spacing-calculator',
  'svg-inspector',
  'svg-optimizer',
  'svg-to-png',
  'svg-tools',
  'text-shadow-generator',
  'type-scale',
  'viewport-calculator'
] as const;

describe('M7.1 Design Batch Registration & Locale Metadata', () => {
  it('registers all 33 design tools under M7.1 with i18n entries', () => {
    const slugs = batchM71.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());
    for (const t of batchM71) {
      expect(t.category).toBe('design');
      expect(t.milestone).toBe('M7.1');
      const entry = (m71Locale as Record<string, { name: string; shortDesc: string }>)[t.slug];
      expect(entry).toBeDefined();
      expect(entry.name.trim().length).toBeGreaterThan(2);
      expect(entry.shortDesc.trim().length).toBeGreaterThan(10);
    }
  });
});

describe('M7.1 Color Science', () => {
  it('parses and converts between Hex, RGB, HSL, HSV, OKLCH, and CMYK', () => {
    const c = parseColor('#5b7cfa');
    expect(c).toEqual({ r: 91, g: 124, b: 250, a: 1 });
    expect(formatHex(c!)).toBe('#5b7cfa');
    expect(formatRgb(c!)).toBe('rgb(91, 124, 250)');

    const hsl = rgbToHsl(c!);
    const backFromHsl = hslToRgb(hsl);
    expect(Math.abs(backFromHsl.r - c!.r)).toBeLessThanOrEqual(2);
    expect(Math.abs(backFromHsl.g - c!.g)).toBeLessThanOrEqual(2);
    expect(Math.abs(backFromHsl.b - c!.b)).toBeLessThanOrEqual(2);

    const hsv = rgbToHsv(c!);
    const backFromHsv = hsvToRgb(hsv);
    expect(Math.abs(backFromHsv.r - c!.r)).toBeLessThanOrEqual(2);

    const lch = rgbToOklch(c!);
    expect(lch.l).toBeGreaterThan(0.5);
    const backFromOklch = oklchToRgb(lch);
    expect(Math.abs(backFromOklch.r - c!.r)).toBeLessThanOrEqual(2);
    expect(Math.abs(backFromOklch.g - c!.g)).toBeLessThanOrEqual(2);
    expect(Math.abs(backFromOklch.b - c!.b)).toBeLessThanOrEqual(2);

    const cmyk = rgbToCmyk(c!);
    const backFromCmyk = cmykToRgb(cmyk);
    expect(Math.abs(backFromCmyk.r - c!.r)).toBeLessThanOrEqual(2);

    expect(parseColor(formatHsl(c!))).not.toBeNull();
    expect(parseColor(formatHsv(c!))).not.toBeNull();
    expect(parseColor(formatOklch(c!))).not.toBeNull();
    expect(parseColor(formatCmyk(c!))).not.toBeNull();

    const mixed = mixColors({ r: 0, g: 0, b: 0, a: 1 }, { r: 255, g: 255, b: 255, a: 1 }, 0.5, 'srgb');
    expect(mixed.r).toBe(128);
  });

  it('computes WCAG 2.1 luminance, contrast ratio, and auto-fix suggestions', () => {
    expect(relativeLuminance({ r: 0, g: 0, b: 0, a: 1 })).toBe(0);
    expect(relativeLuminance({ r: 255, g: 255, b: 255, a: 1 })).toBeCloseTo(1, 5);
    expect(contrastRatio({ r: 0, g: 0, b: 0, a: 1 }, { r: 255, g: 255, b: 255, a: 1 })).toBe(21);

    const failReport = evaluateWcagContrast({ r: 180, g: 180, b: 180, a: 1 }, { r: 255, g: 255, b: 255, a: 1 });
    expect(failReport.aaNormal).toBe(false);
    expect(failReport.grade).toBe('Fail');
    expect(failReport.suggestedFgHex).not.toBeNull();
    const fixedFg = parseColor(failReport.suggestedFgHex!)!;
    expect(contrastRatio(fixedFg, { r: 255, g: 255, b: 255, a: 1 })).toBeGreaterThanOrEqual(4.5);
  });

  it('simulates color blindness models (Brettel/Viénot) and preserves neutral grays', () => {
    const gray = { r: 140, g: 140, b: 140, a: 1 };
    const simGray = simulateColorBlindness(gray, 'tritanopia');
    expect(Math.abs(simGray.r - gray.r)).toBeLessThanOrEqual(2);
    expect(Math.abs(simGray.g - gray.g)).toBeLessThanOrEqual(2);

    const red = { r: 230, g: 40, b: 40, a: 1 };
    const protan = simulateColorBlindness(red, 'protanopia');
    expect(protan.r).toBeLessThan(200);

    const achrom = simulateColorBlindness({ r: 255, g: 90, b: 40, a: 1 }, 'achromatopsia');
    expect(achrom.r).toBe(achrom.g);
    expect(achrom.g).toBe(achrom.b);
  });

  it('generates harmonious color palettes across all modes', () => {
    const triadic = generateHarmonyPalette('#5b7cfa', 'triadic');
    expect(triadic).toHaveLength(5);
    for (const sw of triadic) {
      expect(sw.hex).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(generateHarmonyPalette('#ffd84d', 'shades-tints')).toHaveLength(6);
    expect(generateHarmonyPalette('#ff5c8a', 'square')).toHaveLength(4);
  });
});

describe('M7.1 CSS & Background Generators', () => {
  it('generates border-radius, shadows, glass, neumorphism, neo-brutalism, and button CSS', () => {
    const br = generateBorderRadiusCss({
      mode: 'fancy-8',
      tlx: 30,
      trx: 70,
      brx: 50,
      blx: 50,
      tly: 40,
      try: 60,
      bry: 45,
      bly: 55,
      unit: 'px'
    });
    expect(br.css).toBe('border-radius: 30% 70% 50% 50% / 40% 60% 45% 55%;');

    const bs = generateBoxShadowCss([{ x: 4, y: 4, blur: 0, spread: 0, color: '#111111', opacity: 1, inset: false }]);
    expect(bs.css).toContain('4px 4px 0px 0px rgba(17, 17, 17, 1)');

    const ts = generateTextShadowCss([{ x: 2, y: 2, blur: 4, color: '#ff5c8a', opacity: 0.5 }]);
    expect(ts.css).toContain('text-shadow: 2px 2px 4px rgba(255, 92, 138, 0.5);');

    expect(generateGlassmorphismCss({ tintHex: '#ffffff', opacity: 0.3, blur: 12, saturation: 150, borderOpacity: 0.4, radius: 16 })).toContain('backdrop-filter: blur(12px) saturate(150%);');
    expect(generateNeumorphismCss({ bgHex: '#e0e5ec', distance: 8, blur: 16, intensity: 0.15, radius: 12, shape: 'pressed' }).boxShadow).toContain('inset');
    expect(generateNeoBrutalismCss({ bgHex: '#ffd84d', inkHex: '#111111', borderWidth: 3, offsetX: 6, offsetY: 6, radius: 8, hoverLift: true })).toContain('.nb-card:hover');

    const btn = generateCssButtonCode({
      label: 'Click <Me>',
      bgHex: '#ffd84d',
      bgEndHex: '#ff5c8a',
      useGradient: false,
      textHex: '#111111',
      borderHex: '#111111',
      borderWidth: 2,
      radius: 8,
      paddingX: 16,
      paddingY: 10,
      fontSize: 14,
      fontWeight: 800,
      shadowX: 4,
      shadowY: 4,
      shadowBlur: 0
    });
    expect(btn.html).toContain('Click &lt;Me&gt;');
    expect(btn.css).toContain('.jk-btn');
  });

  it('generates deterministic blobs, gradients, mesh gradients, patterns, noise, and layered backgrounds', () => {
    const blobA = generateBlobSvg({ points: 8, contrast: 0.4, seed: 42, fillHex: '#5b7cfa', endHex: '#ff5c8a', useGradient: true, size: 300 });
    const blobB = generateBlobSvg({ points: 8, contrast: 0.4, seed: 42, fillHex: '#5b7cfa', endHex: '#ff5c8a', useGradient: true, size: 300 });
    expect(blobA.pathData).toBe(blobB.pathData);
    expect(blobA.svg).toContain('<svg');
    expect(blobA.cssClipPath).toContain('clip-path: path(');

    const grad = generateGradientCss({
      type: 'linear',
      angle: 90,
      repeating: false,
      radialShape: 'circle',
      posX: 50,
      posY: 50,
      stops: [
        { id: '1', color: '#ffd84d', position: 0 },
        { id: '2', color: '#5b7cfa', position: 100 }
      ]
    });
    expect(grad.value).toBe('linear-gradient(90deg, #ffd84d 0%, #5b7cfa 100%)');

    const mesh = generateMeshGradient('#ffffff', [{ id: '1', x: 20, y: 20, color: '#ff5c8a', spread: 50 }]);
    expect(mesh.svg).toContain('<feGaussianBlur');
    expect(generateCssPattern({ kind: 'grid', bgHex: '#fff', fgHex: '#111', size: 20, opacity: 0.2 }).css).toContain('background-size: 20px 20px;');
    expect(generateSvgPattern({ kind: 'hexagons', bgHex: '#fff', fgHex: '#111', tileSize: 32, strokeWidth: 2, opacity: 0.8 }).svg).toContain('<polygon');
    expect(generateCssNoise({ bgHex: '#ffd84d', baseFrequency: 0.8, numOctaves: 3, opacity: 0.2, monochrome: true }).svg).toContain('feTurbulence');

    const noiseBytes = generateNoiseBitmap(32, 32, { bgHex: '#f4f0e8', tintHex: '#111111', intensity: 0.3, scale: 2, monochrome: true, seed: 7 });
    expect(noiseBytes.length).toBe(32 * 32 * 4);

    const layered = generateLayeredBackgroundCss({
      baseHex: '#f4f0e8',
      enableGradient: true,
      gradStartHex: '#ffd84d',
      gradEndHex: '#7fd8ff',
      gradAngle: 120,
      enablePattern: true,
      patternKind: 'dots',
      patternHex: '#111111',
      patternSize: 20,
      patternOpacity: 0.2,
      enableNoise: true,
      noiseOpacity: 0.15
    });
    expect(layered.css).toContain('radial-gradient');
    expect(layered.css).toContain('linear-gradient');
  });
});

describe('M7.1 Typography, Layout & Local Font Parsing', () => {
  it('computes clamp(), px/rem, responsive scale, type scale, golden ratio, grid, spacing, and viewport units', () => {
    const cl = calculateClamp({ minSizePx: 16, maxSizePx: 32, minViewportPx: 375, maxViewportPx: 1440, rootFontSizePx: 16, unit: 'rem' });
    expect(cl.error).toBeUndefined();
    expect(cl.expression).toContain('clamp(1rem,');
    expect(cl.samples[0].computedPx).toBe(16);
    expect(cl.samples[cl.samples.length - 1].computedPx).toBe(32);

    const conv = convertPxRem(24, 'px', 16);
    expect(conv.rem).toBe(1.5);
    expect(convertCssPxValuesToRem('padding: 24px 16px; border: 1px solid #111;', 16)).toBe('padding: 1.5rem 1rem; border: 1px solid #111;');

    expect(calculateResponsiveFontScale(16, 20, 1.25).steps).toHaveLength(6);
    expect(calculateTypeScale(16, 1.25, 4, 1).items).toHaveLength(6);

    const gr = calculateGoldenRatio(1000, 'total');
    expect(gr.major / gr.minor).toBeCloseTo(PHI, 2);

    const grid = calculateGridLayout({ containerWidth: 1200, columns: 12, gutter: 24, margin: 32 });
    expect(grid.contentWidth).toBe(1136);
    expect(grid.spans[11].widthPx).toBeCloseTo(1136, 1);

    expect(calculateSpacingScale(4, 'fibonacci', 6).items.map((i) => i.px)).toEqual([4, 4, 8, 12, 20, 32]);
    const vp = calculateViewportUnits(1440, 900, 50, 720);
    expect(vp.vwToPx).toBe(720);
    expect(vp.pxToVw).toBe(50);

    for (const pair of LOCAL_FONT_PAIRINGS) {
      expect(pair.css).not.toMatch(/https?:\/\//);
    }
  });

  it('parses local SFNT TTF sample and compressed WOFF1 font headers without external calls', () => {
    const ttf = createSampleSfntFont();
    const report = parseFontBuffer(ttf, 'specimen.ttf');
    expect(report.error).toBeUndefined();
    expect(report.container).toBe('TTF');
    expect(report.numTables).toBe(5);
    expect(report.unitsPerEm).toBe(1000);
    expect(report.numGlyphs).toBe(256);
    expect(report.weightClass).toBe(700);
    expect(report.names.fontFamily).toBe('Jellykit Sans Specimen');

    // Construct a minimal WOFF1 wrapper with zlib-compressed `head` table
    const headRaw = new Uint8Array(54);
    const hv = new DataView(headRaw.buffer);
    hv.setUint32(0, 0x00010000, false);
    hv.setUint16(18, 2048, false);
    const headZ = zlibSync(headRaw);
    const dirEnd = 44 + 20;
    const woff = new Uint8Array(dirEnd + headZ.length);
    const wv = new DataView(woff.buffer);
    woff.set([0x77, 0x4f, 0x46, 0x46], 0); // wOFF
    wv.setUint32(4, 0x00010000, false);
    wv.setUint32(8, woff.length, false);
    wv.setUint16(12, 1, false);
    woff.set([0x68, 0x65, 0x61, 0x64], 44); // head
    wv.setUint32(48, dirEnd, false);
    wv.setUint32(52, headZ.length, false);
    wv.setUint32(56, headRaw.length, false);
    woff.set(headZ, dirEnd);

    const woffReport = parseFontBuffer(woff, 'specimen.woff');
    expect(woffReport.container).toBe('WOFF');
    expect(woffReport.unitsPerEm).toBe(2048);
  });
});

describe('M7.1 SVG Suite (Sanitization, Inspection, Optimization & Conversion)', () => {
  it('sanitizes dangerous scripts and event handlers via DOMPurify SVG profile', () => {
    const dirty = `<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)" viewBox="0 0 24 24"><script>alert(2)</script><path d="M0 0 L10 10" onclick="evil()"/></svg>`;
    const clean = sanitizeSvg(dirty);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onload');
    expect(clean).not.toContain('onclick');
    expect(clean).toContain('<path');

    const report = inspectSvg(dirty);
    expect(report.valid).toBe(true);
    expect(report.securityWarnings.length).toBeGreaterThanOrEqual(2);
    expect(report.pathCount).toBe(1);
    expect(report.pathCommandCount).toBe(2);
  });

  it('inspects, optimizes, and converts safe SVG to Data URI and React JSX', () => {
    const info = inspectSvg(SAMPLE_SVG);
    expect(info.valid).toBe(true);
    expect(info.viewBox).toBe('0 0 120 120');
    expect(info.colors).toContain('#ffd84d');

    const messy = `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="0 0 100 100" width="100" height="100"><!-- comment --><metadata>junk</metadata><g></g><path d="M 10.12345 20.6789 L 80.5 80.5" fill="#5b7cfa"/></svg>`;
    const opt = optimizeSvg(messy, {
      precision: 1,
      removeComments: true,
      removeMetadata: true,
      removeDimensions: true,
      collapseGroups: true,
      prettify: false
    });
    expect(opt.optimized).not.toContain('comment');
    expect(opt.optimized).not.toContain('<metadata');
    expect(opt.optimized).not.toContain('<g');
    expect(opt.optimized).not.toContain('width=');
    expect(opt.optimized).toContain('10.1');
    expect(opt.savingsBytes).toBeGreaterThan(0);

    expect(svgToDataUri(SAMPLE_SVG, 'utf8')).toContain('data:image/svg+xml,');
    expect(svgToDataUri(SAMPLE_SVG, 'base64')).toContain('data:image/svg+xml;base64,');
    const jsx = svgToReactJsx(SAMPLE_SVG, 'CheckBadge');
    expect(jsx).toContain('export function CheckBadge');
    expect(jsx).toContain('strokeWidth=');
    expect(jsx).toContain('strokeLinecap=');
  });
});
