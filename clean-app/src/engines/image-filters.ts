/**
 * Pure TypeScript pixel-buffer image filter, convolution, color extraction,
 * and background removal engine for Jellykit Site (M8.2).
 * Operates directly on RGBA Uint8ClampedArray buffers with zero external dependencies.
 */

export interface PixelBuffer {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface PaletteColor {
  hex: string;
  rgb: [number, number, number];
  hsl: [number, number, number];
  count: number;
  percentage: number;
}

export type GrayscaleMode = 'luminance' | 'average' | 'lightness' | 'red' | 'green' | 'blue';
export type ThresholdMode = 'binary' | 'otsu' | 'adaptive';
export type ColorBlindnessType =
  | 'protanopia'
  | 'deuteranopia'
  | 'tritanopia'
  | 'achromatopsia'
  | 'protanomaly'
  | 'deuteranomaly'
  | 'tritanomaly';

export type FilterPresetId =
  | 'vivid'
  | 'noir'
  | 'vintage'
  | 'warm-film'
  | 'cool-crisp'
  | 'fade'
  | 'drama'
  | 'sunset'
  | 'cyberpunk'
  | 'blueprint';

export interface ImageEffectsParams {
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  hue: number; // -180..180
  blur: number; // 0..20
  sharpen: number; // 0..100
  sepia: number; // 0..100
  vignette: number; // 0..100
  grain: number; // 0..100
}

export function createPixelBuffer(
  width: number,
  height: number,
  fill?: Uint8ClampedArray
): PixelBuffer {
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(height));
  const expectedLen = w * h * 4;
  if (fill) {
    const out = new Uint8ClampedArray(expectedLen);
    out.set(fill.subarray(0, expectedLen));
    return { width: w, height: h, data: out };
  }
  return { width: w, height: h, data: new Uint8ClampedArray(expectedLen) };
}

export function clonePixelBuffer(buf: PixelBuffer): PixelBuffer {
  return {
    width: buf.width,
    height: buf.height,
    data: new Uint8ClampedArray(buf.data)
  };
}

export function clampByte(v: number): number {
  if (v <= 0) return 0;
  if (v >= 255) return 255;
  return v | 0;
}

function clampRoundByte(v: number): number {
  if (v <= 0) return 0;
  if (v >= 255) return 255;
  return Math.round(v);
}

export function parseHexColor(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  return [0, 0, 0];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clampRoundByte(n).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) {
    return [0, 0, l];
  }
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }
  h /= 6;
  return [h * 360, s, l];
}

export function hslToRgb(hDeg: number, s: number, l: number): [number, number, number] {
  const h = (((hDeg % 360) + 360) % 360) / 360;
  const sc = Math.max(0, Math.min(1, s));
  const lc = Math.max(0, Math.min(1, l));
  if (sc === 0) {
    const v = clampRoundByte(lc * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, tIn: number) => {
    let t = tIn;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = lc < 0.5 ? lc * (1 + sc) : lc + sc - lc * sc;
  const p = 2 * lc - q;
  return [
    clampRoundByte(hue2rgb(p, q, h + 1 / 3) * 255),
    clampRoundByte(hue2rgb(p, q, h) * 255),
    clampRoundByte(hue2rgb(p, q, h - 1 / 3) * 255)
  ];
}

function luma(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Separable box blur (multi-pass capable) preserving RGBA channels cleanly.
 */
export function applyBoxBlur(buf: PixelBuffer, radius: number, passes = 1): PixelBuffer {
  const r = Math.max(0, Math.min(60, Math.round(radius)));
  if (r === 0) return clonePixelBuffer(buf);

  const { width, height } = buf;
  let curr = new Uint8ClampedArray(buf.data);
  const temp = new Uint8ClampedArray(curr.length);
  const passCount = Math.max(1, Math.min(4, Math.round(passes)));
  const windowSize = r * 2 + 1;

  for (let p = 0; p < passCount; p++) {
    // Horizontal pass
    for (let y = 0; y < height; y++) {
      const rowOffset = y * width * 4;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumA = 0;

      for (let k = -r; k <= r; k++) {
        const cx = Math.max(0, Math.min(width - 1, k));
        const idx = rowOffset + cx * 4;
        sumR += curr[idx];
        sumG += curr[idx + 1];
        sumB += curr[idx + 2];
        sumA += curr[idx + 3];
      }

      for (let x = 0; x < width; x++) {
        const outIdx = rowOffset + x * 4;
        temp[outIdx] = Math.round(sumR / windowSize);
        temp[outIdx + 1] = Math.round(sumG / windowSize);
        temp[outIdx + 2] = Math.round(sumB / windowSize);
        temp[outIdx + 3] = Math.round(sumA / windowSize);

        const removeX = Math.max(0, Math.min(width - 1, x - r));
        const addX = Math.max(0, Math.min(width - 1, x + r + 1));
        const remIdx = rowOffset + removeX * 4;
        const addIdx = rowOffset + addX * 4;
        sumR += curr[addIdx] - curr[remIdx];
        sumG += curr[addIdx + 1] - curr[remIdx + 1];
        sumB += curr[addIdx + 2] - curr[remIdx + 2];
        sumA += curr[addIdx + 3] - curr[remIdx + 3];
      }
    }

    // Vertical pass
    for (let x = 0; x < width; x++) {
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumA = 0;

      for (let k = -r; k <= r; k++) {
        const cy = Math.max(0, Math.min(height - 1, k));
        const idx = (cy * width + x) * 4;
        sumR += temp[idx];
        sumG += temp[idx + 1];
        sumB += temp[idx + 2];
        sumA += temp[idx + 3];
      }

      for (let y = 0; y < height; y++) {
        const outIdx = (y * width + x) * 4;
        curr[outIdx] = Math.round(sumR / windowSize);
        curr[outIdx + 1] = Math.round(sumG / windowSize);
        curr[outIdx + 2] = Math.round(sumB / windowSize);
        curr[outIdx + 3] = Math.round(sumA / windowSize);

        const removeY = Math.max(0, Math.min(height - 1, y - r));
        const addY = Math.max(0, Math.min(height - 1, y + r + 1));
        const remIdx = (removeY * width + x) * 4;
        const addIdx = (addY * width + x) * 4;
        sumR += temp[addIdx] - temp[remIdx];
        sumG += temp[addIdx + 1] - temp[remIdx + 1];
        sumB += temp[addIdx + 2] - temp[remIdx + 2];
        sumA += temp[addIdx + 3] - temp[remIdx + 3];
      }
    }
  }

  return { width, height, data: curr };
}

/**
 * Separable 1D Gaussian convolution blur.
 */
export function applyGaussianBlur(buf: PixelBuffer, radius: number, sigma?: number): PixelBuffer {
  const r = Math.max(0, Math.min(40, Math.round(radius)));
  if (r === 0) return clonePixelBuffer(buf);

  const s = sigma && sigma > 0 ? sigma : Math.max(0.5, r / 2);
  const kernelSize = r * 2 + 1;
  const kernel = new Float32Array(kernelSize);
  let kSum = 0;
  const denom = 2 * s * s;
  for (let i = -r; i <= r; i++) {
    const w = Math.exp(-(i * i) / denom);
    kernel[i + r] = w;
    kSum += w;
  }
  for (let i = 0; i < kernelSize; i++) kernel[i] /= kSum;

  const { width, height, data } = buf;
  const temp = new Float32Array(data.length);
  const out = new Uint8ClampedArray(data.length);

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const rowBase = y * width * 4;
    for (let x = 0; x < width; x++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;
      for (let k = -r; k <= r; k++) {
        const cx = Math.max(0, Math.min(width - 1, x + k));
        const idx = rowBase + cx * 4;
        const w = kernel[k + r];
        sr += data[idx] * w;
        sg += data[idx + 1] * w;
        sb += data[idx + 2] * w;
        sa += data[idx + 3] * w;
      }
      const oIdx = rowBase + x * 4;
      temp[oIdx] = sr;
      temp[oIdx + 1] = sg;
      temp[oIdx + 2] = sb;
      temp[oIdx + 3] = sa;
    }
  }

  // Vertical pass
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;
      for (let k = -r; k <= r; k++) {
        const cy = Math.max(0, Math.min(height - 1, y + k));
        const idx = (cy * width + x) * 4;
        const w = kernel[k + r];
        sr += temp[idx] * w;
        sg += temp[idx + 1] * w;
        sb += temp[idx + 2] * w;
        sa += temp[idx + 3] * w;
      }
      const oIdx = (y * width + x) * 4;
      out[oIdx] = clampRoundByte(sr);
      out[oIdx + 1] = clampRoundByte(sg);
      out[oIdx + 2] = clampRoundByte(sb);
      out[oIdx + 3] = clampRoundByte(sa);
    }
  }

  return { width, height, data: out };
}

/**
 * Generic 3x3 convolution kernel over RGB channels, preserving alpha.
 */
export function applyConvolution3x3(
  buf: PixelBuffer,
  kernel: readonly number[],
  bias = 0,
  preserveAlpha = true
): PixelBuffer {
  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(data.length);

  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - 1);
    const y1 = y;
    const y2 = Math.min(height - 1, y + 1);

    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - 1);
      const x1 = x;
      const x2 = Math.min(width - 1, x + 1);

      const idxs = [
        (y0 * width + x0) * 4,
        (y0 * width + x1) * 4,
        (y0 * width + x2) * 4,
        (y1 * width + x0) * 4,
        (y1 * width + x1) * 4,
        (y1 * width + x2) * 4,
        (y2 * width + x0) * 4,
        (y2 * width + x1) * 4,
        (y2 * width + x2) * 4
      ];

      let r = bias;
      let g = bias;
      let b = bias;
      for (let k = 0; k < 9; k++) {
        const w = kernel[k];
        const idx = idxs[k];
        r += data[idx] * w;
        g += data[idx + 1] * w;
        b += data[idx + 2] * w;
      }

      const oIdx = (y * width + x) * 4;
      out[oIdx] = clampRoundByte(r);
      out[oIdx + 1] = clampRoundByte(g);
      out[oIdx + 2] = clampRoundByte(b);
      out[oIdx + 3] = preserveAlpha ? data[oIdx + 3] : 255;
    }
  }
  return { width, height, data: out };
}

/**
 * Sharpen using 3x3 high-pass convolution kernel.
 * strength: 0..3 (default 1.0)
 */
export function applySharpen(buf: PixelBuffer, strength = 1): PixelBuffer {
  const s = Math.max(0, Math.min(5, strength));
  if (s === 0) return clonePixelBuffer(buf);
  const k = [0, -s, 0, -s, 1 + 4 * s, -s, 0, -s, 0];
  return applyConvolution3x3(buf, k, 0, true);
}

/**
 * Directional 3x3 emboss convolution filter.
 */
export function applyEmboss(
  buf: PixelBuffer,
  strength = 1,
  angleDeg = 135,
  bias = 128,
  preserveColor = false
): PixelBuffer {
  const s = Math.max(0.1, Math.min(4, strength));
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  // 3x3 directional gradient offsets
  const dirs = [
    [-1, -1],
    [0, -1],
    [1, -1],
    [-1, 0],
    [0, 0],
    [1, 0],
    [-1, 1],
    [0, 1],
    [1, 1]
  ];
  const k = dirs.map(([ox, oy]) => (ox * dx + oy * dy) * s);
  k[4] = preserveColor ? 1 : 0;

  const convolved = applyConvolution3x3(buf, k, preserveColor ? 0 : bias, true);
  if (preserveColor) return convolved;

  // Convert embossed channels to neutral relief grayscale
  const out = convolved.data;
  for (let i = 0; i < out.length; i += 4) {
    const v = clampRoundByte(luma(out[i], out[i + 1], out[i + 2]));
    out[i] = v;
    out[i + 1] = v;
    out[i + 2] = v;
  }
  return convolved;
}

/**
 * Sobel 3x3 edge detection.
 */
export function applyEdgeDetection(
  buf: PixelBuffer,
  threshold = 0,
  invert = false,
  colorize = false
): PixelBuffer {
  const { width, height, data } = buf;
  const gray = new Float32Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    gray[p] = luma(data[i], data[i + 1], data[i + 2]);
  }

  const out = new Uint8ClampedArray(data.length);
  const thresh = Math.max(0, Math.min(255, threshold));

  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - 1);
    const y1 = y;
    const y2 = Math.min(height - 1, y + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - 1);
      const x1 = x;
      const x2 = Math.min(width - 1, x + 1);

      const p00 = gray[y0 * width + x0];
      const p01 = gray[y0 * width + x1];
      const p02 = gray[y0 * width + x2];
      const p10 = gray[y1 * width + x0];
      const p12 = gray[y1 * width + x2];
      const p20 = gray[y2 * width + x0];
      const p21 = gray[y2 * width + x1];
      const p22 = gray[y2 * width + x2];

      const gx = -p00 + p02 - 2 * p10 + 2 * p12 - p20 + p22;
      const gy = -p00 - 2 * p01 - p02 + p20 + 2 * p21 + p22;
      let mag = Math.sqrt(gx * gx + gy * gy);
      if (thresh > 0) {
        mag = mag >= thresh ? 255 : 0;
      } else {
        mag = Math.min(255, mag);
      }

      const oIdx = (y * width + x) * 4;
      if (colorize && !invert) {
        const angle = (Math.atan2(gy, gx) * 180) / Math.PI + 180;
        const [cr, cg, cb] = hslToRgb(angle, 0.9, Math.min(0.6, (mag / 255) * 0.6));
        out[oIdx] = mag < 8 ? 0 : cr;
        out[oIdx + 1] = mag < 8 ? 0 : cg;
        out[oIdx + 2] = mag < 8 ? 0 : cb;
      } else {
        const v = clampRoundByte(invert ? 255 - mag : mag);
        out[oIdx] = v;
        out[oIdx + 1] = v;
        out[oIdx + 2] = v;
      }
      out[oIdx + 3] = data[oIdx + 3];
    }
  }
  return { width, height, data: out };
}

/**
 * Photo to Pencil Sketch: grayscale -> invert -> Gaussian blur -> Color Dodge blend + contrast.
 */
export function applyPhotoToSketch(
  buf: PixelBuffer,
  radius = 8,
  contrast = 1.15,
  tintWarm = false
): PixelBuffer {
  const { width, height, data } = buf;
  const grayBuf = applyGrayscale(buf, 'luminance', 100);
  const invBuf = applyInvert(grayBuf, false, 100);
  const blurInv = applyGaussianBlur(invBuf, Math.max(1, radius));

  const out = new Uint8ClampedArray(data.length);
  const gData = grayBuf.data;
  const bData = blurInv.data;
  const cFactor = Math.max(0.5, Math.min(2.5, contrast));

  for (let i = 0; i < data.length; i += 4) {
    const base = gData[i];
    const blend = bData[i];
    const dodged = blend >= 255 ? 255 : Math.min(255, Math.round((base * 256) / (256 - blend)));
    // Contrast curve around 220 to keep paper crisp white and lines dark
    const contrasted = clampRoundByte(255 - (255 - dodged) * cFactor);
    if (tintWarm) {
      out[i] = contrasted;
      out[i + 1] = clampRoundByte(contrasted * 0.98);
      out[i + 2] = clampRoundByte(contrasted * 0.92);
    } else {
      out[i] = contrasted;
      out[i + 1] = contrasted;
      out[i + 2] = contrasted;
    }
    out[i + 3] = data[i + 3];
  }
  return { width, height, data: out };
}

/**
 * Grayscale conversion with selectable channel/luma mode and mix intensity (0..100).
 */
export function applyGrayscale(
  buf: PixelBuffer,
  mode: GrayscaleMode = 'luminance',
  intensity = 100
): PixelBuffer {
  const mix = Math.max(0, Math.min(100, intensity)) / 100;
  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(data.length);

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    let gray = 0;
    switch (mode) {
      case 'average':
        gray = (r + g + b) / 3;
        break;
      case 'lightness':
        gray = (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
        break;
      case 'red':
        gray = r;
        break;
      case 'green':
        gray = g;
        break;
      case 'blue':
        gray = b;
        break;
      case 'luminance':
      default:
        gray = luma(r, g, b);
        break;
    }
    out[i] = clampRoundByte(r + (gray - r) * mix);
    out[i + 1] = clampRoundByte(g + (gray - g) * mix);
    out[i + 2] = clampRoundByte(b + (gray - b) * mix);
    out[i + 3] = data[i + 3];
  }
  return { width, height, data: out };
}

/**
 * Sepia tone matrix filter with intensity (0..100).
 */
export function applySepia(buf: PixelBuffer, intensity = 100): PixelBuffer {
  const mix = Math.max(0, Math.min(100, intensity)) / 100;
  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(data.length);

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const sr = Math.min(255, r * 0.393 + g * 0.769 + b * 0.189);
    const sg = Math.min(255, r * 0.349 + g * 0.686 + b * 0.168);
    const sb = Math.min(255, r * 0.272 + g * 0.534 + b * 0.131);

    out[i] = clampRoundByte(r + (sr - r) * mix);
    out[i + 1] = clampRoundByte(g + (sg - g) * mix);
    out[i + 2] = clampRoundByte(b + (sb - b) * mix);
    out[i + 3] = data[i + 3];
  }
  return { width, height, data: out };
}

/**
 * Color inversion with optional alpha inversion and mix intensity (0..100).
 */
export function applyInvert(
  buf: PixelBuffer,
  invertAlpha = false,
  intensity = 100
): PixelBuffer {
  const mix = Math.max(0, Math.min(100, intensity)) / 100;
  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(data.length);

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    out[i] = clampRoundByte(r + (255 - r - r) * mix);
    out[i + 1] = clampRoundByte(g + (255 - g - g) * mix);
    out[i + 2] = clampRoundByte(b + (255 - b - b) * mix);
    out[i + 3] = invertAlpha ? clampRoundByte(a + (255 - a - a) * mix) : a;
  }
  return { width, height, data: out };
}

/**
 * 256-entry Gamma LUT correction.
 * gamma > 1 brightens midtones (pow(v, 1/gamma)); gamma < 1 darkens midtones.
 */
export function applyGammaCorrection(buf: PixelBuffer, gamma = 1.0): PixelBuffer {
  const g = Math.max(0.1, Math.min(5.0, gamma));
  const lut = new Uint8ClampedArray(256);
  const invG = 1 / g;
  for (let i = 0; i < 256; i++) {
    lut[i] = clampRoundByte(255 * Math.pow(i / 255, invG));
  }

  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    out[i] = lut[data[i]];
    out[i + 1] = lut[data[i + 1]];
    out[i + 2] = lut[data[i + 2]];
    out[i + 3] = data[i + 3];
  }
  return { width, height, data: out };
}

/**
 * HSL Hue Shift (-180..180), Saturation (-100..100), and Lightness (-100..100).
 */
export function applyHueShift(
  buf: PixelBuffer,
  hueDeg = 0,
  saturationDelta = 0,
  lightnessDelta = 0
): PixelBuffer {
  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(data.length);
  const sMult = 1 + saturationDelta / 100;
  const lShift = lightnessDelta / 100;

  for (let i = 0; i < data.length; i += 4) {
    const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
    const nh = (h + hueDeg + 360) % 360;
    const ns = Math.max(0, Math.min(1, s * sMult));
    const nl = Math.max(0, Math.min(1, l + lShift));
    const [nr, ng, nb] = hslToRgb(nh, ns, nl);
    out[i] = nr;
    out[i + 1] = ng;
    out[i + 2] = nb;
    out[i + 3] = data[i + 3];
  }
  return { width, height, data: out };
}

/**
 * Monochrome Colorize onto target HSL hue (0..360) and saturation (0..100), blended by intensity.
 */
export function applyColorize(
  buf: PixelBuffer,
  hueDeg = 210,
  saturationPct = 65,
  intensity = 100
): PixelBuffer {
  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(data.length);
  const sat = Math.max(0, Math.min(100, saturationPct)) / 100;
  const mix = Math.max(0, Math.min(100, intensity)) / 100;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = luma(r, g, b) / 255;
    const [cr, cg, cb] = hslToRgb(hueDeg, sat, lum);
    out[i] = clampRoundByte(r + (cr - r) * mix);
    out[i + 1] = clampRoundByte(g + (cg - g) * mix);
    out[i + 2] = clampRoundByte(b + (cb - b) * mix);
    out[i + 3] = data[i + 3];
  }
  return { width, height, data: out };
}

/**
 * Duotone shadow -> highlight luminance ramp.
 */
export function applyDuotone(
  buf: PixelBuffer,
  shadowHex = '#111827',
  highlightHex = '#FFD84D',
  contrast = 1.0
): PixelBuffer {
  const [sr, sg, sb] = parseHexColor(shadowHex);
  const [hr, hg, hb] = parseHexColor(highlightHex);
  const c = Math.max(0.5, Math.min(2.5, contrast));
  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(data.length);

  for (let i = 0; i < data.length; i += 4) {
    let t = luma(data[i], data[i + 1], data[i + 2]) / 255;
    t = Math.max(0, Math.min(1, (t - 0.5) * c + 0.5));
    out[i] = clampRoundByte(sr + (hr - sr) * t);
    out[i + 1] = clampRoundByte(sg + (hg - sg) * t);
    out[i + 2] = clampRoundByte(sb + (hb - sb) * t);
    out[i + 3] = data[i + 3];
  }
  return { width, height, data: out };
}

/**
 * Sabattier solarization: inverts channels above (or below) threshold.
 */
export function applySolarize(
  buf: PixelBuffer,
  threshold = 128,
  mode: 'above' | 'below' = 'above'
): PixelBuffer {
  const th = Math.max(0, Math.min(255, threshold));
  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(data.length);

  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const v = data[i + c];
      const shouldInvert = mode === 'above' ? v >= th : v <= th;
      out[i + c] = shouldInvert ? 255 - v : v;
    }
    out[i + 3] = data[i + 3];
  }
  return { width, height, data: out };
}

/**
 * Posterize RGB channels to `levels` discrete steps (2..32).
 */
export function applyPosterize(buf: PixelBuffer, levels = 4): PixelBuffer {
  const lv = Math.max(2, Math.min(32, Math.round(levels)));
  const step = 255 / (lv - 1);
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) {
    lut[i] = clampRoundByte(Math.round((i / 255) * (lv - 1)) * step);
  }

  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    out[i] = lut[data[i]];
    out[i + 1] = lut[data[i + 1]];
    out[i + 2] = lut[data[i + 2]];
    out[i + 3] = data[i + 3];
  }
  return { width, height, data: out };
}

/**
 * Compute optimal binary threshold via Otsu's inter-class variance maximization.
 */
export function computeOtsuThreshold(buf: PixelBuffer): number {
  const hist = new Int32Array(256);
  const { data } = buf;
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const g = clampRoundByte(luma(data[i], data[i + 1], data[i + 2]));
    hist[g]++;
    total++;
  }
  if (total === 0) return 128;

  let sumAll = 0;
  for (let t = 0; t < 256; t++) sumAll += t * hist[t];

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let bestT = 128;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const betweenVar = wB * wF * (mB - mF) * (mB - mF);
    if (betweenVar > maxVar) {
      maxVar = betweenVar;
      bestT = t;
    }
  }
  return bestT;
}

/**
 * Binary, Otsu, or local-adaptive thresholding with custom dark/light colors.
 */
export function applyThreshold(
  buf: PixelBuffer,
  threshold = 128,
  mode: ThresholdMode = 'binary',
  darkHex = '#000000',
  lightHex = '#FFFFFF'
): { buffer: PixelBuffer; usedThreshold: number } {
  const [dr, dg, db] = parseHexColor(darkHex);
  const [lr, lg, lb] = parseHexColor(lightHex);
  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(data.length);

  if (mode === 'adaptive') {
    const blurred = applyBoxBlur(buf, 6, 1);
    const bData = blurred.data;
    const bias = Math.round((threshold - 128) * 0.4);
    for (let i = 0; i < data.length; i += 4) {
      const g = luma(data[i], data[i + 1], data[i + 2]);
      const localMean = luma(bData[i], bData[i + 1], bData[i + 2]);
      const isLight = g >= localMean + bias;
      out[i] = isLight ? lr : dr;
      out[i + 1] = isLight ? lg : dg;
      out[i + 2] = isLight ? lb : db;
      out[i + 3] = data[i + 3];
    }
    return { buffer: { width, height, data: out }, usedThreshold: threshold };
  }

  const th = mode === 'otsu' ? computeOtsuThreshold(buf) : Math.max(0, Math.min(255, threshold));
  for (let i = 0; i < data.length; i += 4) {
    const g = luma(data[i], data[i + 1], data[i + 2]);
    const isLight = g >= th;
    out[i] = isLight ? lr : dr;
    out[i + 1] = isLight ? lg : dg;
    out[i + 2] = isLight ? lb : db;
    out[i + 3] = data[i + 3];
  }
  return { buffer: { width, height, data: out }, usedThreshold: th };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Analog film grain overlay with deterministic seed, grain size, and monochrome toggle.
 */
export function applyFilmGrain(
  buf: PixelBuffer,
  amount = 35,
  size = 1,
  monochrome = true,
  seed = 4242
): PixelBuffer {
  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(data.length);
  const strength = Math.max(0, Math.min(100, amount)) * 1.1;
  const grainSize = Math.max(1, Math.min(6, Math.round(size)));
  const rng = mulberry32(seed);

  const gw = Math.ceil(width / grainSize);
  const gh = Math.ceil(height / grainSize);
  const grid = new Float32Array(gw * gh * (monochrome ? 1 : 3));
  for (let i = 0; i < grid.length; i++) {
    // Sum of two uniforms -> triangular distribution centered at 0
    grid[i] = (rng() + rng() - 1) * strength;
  }

  for (let y = 0; y < height; y++) {
    const gy = Math.floor(y / grainSize);
    for (let x = 0; x < width; x++) {
      const gx = Math.floor(x / grainSize);
      const oIdx = (y * width + x) * 4;
      const gCell = gy * gw + gx;
      if (monochrome) {
        const n = grid[gCell];
        out[oIdx] = clampRoundByte(data[oIdx] + n);
        out[oIdx + 1] = clampRoundByte(data[oIdx + 1] + n);
        out[oIdx + 2] = clampRoundByte(data[oIdx + 2] + n);
      } else {
        const base = gCell * 3;
        out[oIdx] = clampRoundByte(data[oIdx] + grid[base]);
        out[oIdx + 1] = clampRoundByte(data[oIdx + 1] + grid[base + 1]);
        out[oIdx + 2] = clampRoundByte(data[oIdx + 2] + grid[base + 2]);
      }
      out[oIdx + 3] = data[oIdx + 3];
    }
  }
  return { width, height, data: out };
}

/**
 * Radial vignette effect with intensity (0..100), inner radius (0..100), softness (1..100), and tint color.
 */
export function applyVignette(
  buf: PixelBuffer,
  intensity = 60,
  radiusPct = 45,
  softnessPct = 50,
  colorHex = '#000000'
): PixelBuffer {
  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(data.length);
  const [vr, vg, vb] = parseHexColor(colorHex);
  const strength = Math.max(0, Math.min(100, intensity)) / 100;
  const rInner = Math.max(0, Math.min(1.2, radiusPct / 100));
  const soft = Math.max(0.05, Math.min(1.0, softnessPct / 100));

  const cx = (width - 1) / 2 || 0.5;
  const cy = (height - 1) / 2 || 0.5;
  const maxDist = Math.sqrt(cx * cx + cy * cy) || 1;

  for (let y = 0; y < height; y++) {
    const dy = y - cy;
    for (let x = 0; x < width; x++) {
      const dx = x - cx;
      const normDist = Math.sqrt(dx * dx + dy * dy) / maxDist;
      const tRaw = (normDist - rInner) / soft;
      const t = Math.max(0, Math.min(1, tRaw));
      const smooth = t * t * (3 - 2 * t) * strength;

      const idx = (y * width + x) * 4;
      out[idx] = clampRoundByte(data[idx] + (vr - data[idx]) * smooth);
      out[idx + 1] = clampRoundByte(data[idx + 1] + (vg - data[idx + 1]) * smooth);
      out[idx + 2] = clampRoundByte(data[idx + 2] + (vb - data[idx + 2]) * smooth);
      out[idx + 3] = data[idx + 3];
    }
  }
  return { width, height, data: out };
}

/**
 * Halftone dot screen generator (mono or CMYK) with rotated screen angle.
 */
export function applyHalftone(
  buf: PixelBuffer,
  dotSize = 8,
  angleDeg = 45,
  mode: 'mono' | 'cmyk' = 'mono',
  bgHex = '#FFFFFF',
  inkHex = '#111111'
): PixelBuffer {
  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(data.length);
  const step = Math.max(3, Math.min(36, Math.round(dotSize)));
  const [bgr, bgg, bgb] = parseHexColor(bgHex);
  const [ikr, ikg, ikb] = parseHexColor(inkHex);

  const samplePlate = (
    x: number,
    y: number,
    plateAngleDeg: number,
    channelFn: (r: number, g: number, b: number) => number
  ): number => {
    const rad = (plateAngleDeg * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);
    const rx = x * cosA + y * sinA;
    const ry = -x * sinA + y * cosA;
    const gx = Math.floor(rx / step) * step + step * 0.5;
    const gy = Math.floor(ry / step) * step + step * 0.5;

    // Back to image coordinates for sampling center
    const sx = Math.max(0, Math.min(width - 1, Math.round(gx * cosA - gy * sinA)));
    const sy = Math.max(0, Math.min(height - 1, Math.round(gx * sinA + gy * cosA)));
    const sIdx = (sy * width + sx) * 4;
    const darkness = channelFn(data[sIdx], data[sIdx + 1], data[sIdx + 2]);
    const maxRadius = step * 0.52;
    const dotRadius = Math.sqrt(Math.max(0, Math.min(1, darkness))) * maxRadius;
    const dist = Math.hypot(rx - gx, ry - gy);
    // Smooth 1px anti-aliasing edge
    return Math.max(0, Math.min(1, dotRadius + 0.5 - dist));
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (mode === 'mono') {
        const cov = samplePlate(x, y, angleDeg, (r, g, b) => 1 - luma(r, g, b) / 255);
        out[idx] = clampRoundByte(bgr + (ikr - bgr) * cov);
        out[idx + 1] = clampRoundByte(bgg + (ikg - bgg) * cov);
        out[idx + 2] = clampRoundByte(bgb + (ikb - bgb) * cov);
      } else {
        const cCov = samplePlate(x, y, angleDeg + 15, (r) => 1 - r / 255);
        const mCov = samplePlate(x, y, angleDeg + 75, (_r, g) => 1 - g / 255);
        const yCov = samplePlate(x, y, angleDeg, (_r, _g, b) => 1 - b / 255);
        out[idx] = clampRoundByte(255 * (1 - cCov * 0.92));
        out[idx + 1] = clampRoundByte(255 * (1 - mCov * 0.92));
        out[idx + 2] = clampRoundByte(255 * (1 - yCov * 0.92));
      }
      out[idx + 3] = data[idx + 3];
    }
  }
  return { width, height, data: out };
}

/**
 * Mosaic pixelation (square or circular blocks).
 */
export function applyPixelate(
  buf: PixelBuffer,
  blockSize = 10,
  shape: 'square' | 'circle' = 'square'
): PixelBuffer {
  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(data.length);
  const bs = Math.max(2, Math.min(80, Math.round(blockSize)));

  for (let by = 0; by < height; by += bs) {
    const h = Math.min(bs, height - by);
    for (let bx = 0; bx < width; bx += bs) {
      const w = Math.min(bs, width - bx);
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;
      const count = w * h;
      for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
          const idx = ((by + py) * width + (bx + px)) * 4;
          sr += data[idx];
          sg += data[idx + 1];
          sb += data[idx + 2];
          sa += data[idx + 3];
        }
      }
      const ar = Math.round(sr / count);
      const ag = Math.round(sg / count);
      const ab = Math.round(sb / count);
      const aa = Math.round(sa / count);

      const cx = bx + w / 2 - 0.5;
      const cy = by + h / 2 - 0.5;
      const rSq = (bs * 0.48) * (bs * 0.48);

      for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
          const oIdx = ((by + py) * width + (bx + px)) * 4;
          if (shape === 'circle') {
            const dx = bx + px - cx;
            const dy = by + py - cy;
            if (dx * dx + dy * dy > rSq) {
              out[oIdx] = 20;
              out[oIdx + 1] = 20;
              out[oIdx + 2] = 20;
              out[oIdx + 3] = aa;
              continue;
            }
          }
          out[oIdx] = ar;
          out[oIdx + 1] = ag;
          out[oIdx + 2] = ab;
          out[oIdx + 3] = aa;
        }
      }
    }
  }
  return { width, height, data: out };
}

/**
 * Extract color palette via Median-Cut or K-Means++ quantization.
 */
export function extractPalette(
  buf: PixelBuffer,
  colorCount = 6,
  algorithm: 'kmeans' | 'mediancut' = 'kmeans'
): PaletteColor[] {
  const kTarget = Math.max(1, Math.min(24, Math.round(colorCount)));
  const { width, height, data } = buf;
  const totalPixels = width * height;
  const stride = Math.max(1, Math.floor(totalPixels / 4096));

  const samples: Array<[number, number, number]> = [];
  for (let p = 0; p < totalPixels; p += stride) {
    const idx = p * 4;
    if (data[idx + 3] < 16) continue;
    samples.push([data[idx], data[idx + 1], data[idx + 2]]);
  }
  if (samples.length === 0) {
    return [];
  }

  const buildStats = (clusters: Array<{ rgb: [number, number, number]; count: number }>): PaletteColor[] => {
    const total = clusters.reduce((acc, c) => acc + c.count, 0) || 1;
    return clusters
      .filter((c) => c.count > 0)
      .sort((a, b) => b.count - a.count)
      .map((c) => {
        const rgb: [number, number, number] = [
          clampRoundByte(c.rgb[0]),
          clampRoundByte(c.rgb[1]),
          clampRoundByte(c.rgb[2])
        ];
        const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
        return {
          hex: rgbToHex(rgb[0], rgb[1], rgb[2]),
          rgb,
          hsl: [Math.round(h), Math.round(s * 100), Math.round(l * 100)],
          count: c.count,
          percentage: Number(((c.count / total) * 100).toFixed(1))
        };
      });
  };

  if (algorithm === 'mediancut') {
    let buckets: Array<Array<[number, number, number]>> = [samples];
    while (buckets.length < kTarget) {
      let splitIdx = -1;
      let bestRange = -1;
      let splitChannel = 0;
      for (let i = 0; i < buckets.length; i++) {
        const b = buckets[i];
        if (b.length < 2) continue;
        for (let c = 0; c < 3; c++) {
          let minV = 255;
          let maxV = 0;
          for (const px of b) {
            if (px[c] < minV) minV = px[c];
            if (px[c] > maxV) maxV = px[c];
          }
          const range = maxV - minV;
          if (range > bestRange) {
            bestRange = range;
            splitIdx = i;
            splitChannel = c;
          }
        }
      }
      if (splitIdx === -1 || bestRange === 0) break;
      const targetBucket = buckets[splitIdx].slice().sort((a, b) => a[splitChannel] - b[splitChannel]);
      const mid = Math.floor(targetBucket.length / 2);
      buckets.splice(splitIdx, 1, targetBucket.slice(0, mid), targetBucket.slice(mid));
    }

    const clusters = buckets.map((b) => {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      for (const px of b) {
        sr += px[0];
        sg += px[1];
        sb += px[2];
      }
      const n = b.length || 1;
      return { rgb: [sr / n, sg / n, sb / n] as [number, number, number], count: b.length };
    });
    return buildStats(clusters);
  }

  // Deterministic K-Means++ initialization
  const centroids: Array<[number, number, number]> = [samples[0].slice() as [number, number, number]];
  const distSq = new Float64Array(samples.length).fill(Infinity);

  while (centroids.length < kTarget && centroids.length < samples.length) {
    const last = centroids[centroids.length - 1];
    let farthestIdx = 0;
    let farthestDist = -1;
    for (let i = 0; i < samples.length; i++) {
      const dr = samples[i][0] - last[0];
      const dg = samples[i][1] - last[1];
      const db = samples[i][2] - last[2];
      const d = dr * dr + dg * dg + db * db;
      if (d < distSq[i]) distSq[i] = d;
      if (distSq[i] > farthestDist) {
        farthestDist = distSq[i];
        farthestIdx = i;
      }
    }
    if (farthestDist === 0) break;
    centroids.push(samples[farthestIdx].slice() as [number, number, number]);
  }

  const k = centroids.length;
  const assignments = new Int32Array(samples.length);
  const counts = new Int32Array(k);

  for (let iter = 0; iter < 10; iter++) {
    const sumR = new Float64Array(k);
    const sumG = new Float64Array(k);
    const sumB = new Float64Array(k);
    counts.fill(0);

    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const dr = s[0] - centroids[c][0];
        const dg = s[1] - centroids[c][1];
        const db = s[2] - centroids[c][2];
        const d = dr * dr + dg * dg + db * db;
        if (d < bestD) {
          bestD = d;
          bestC = c;
        }
      }
      assignments[i] = bestC;
      counts[bestC]++;
      sumR[bestC] += s[0];
      sumG[bestC] += s[1];
      sumB[bestC] += s[2];
    }

    let moved = 0;
    for (let c = 0; c < k; c++) {
      if (counts[c] === 0) continue;
      const nr = sumR[c] / counts[c];
      const ng = sumG[c] / counts[c];
      const nb = sumB[c] / counts[c];
      moved += Math.abs(nr - centroids[c][0]) + Math.abs(ng - centroids[c][1]) + Math.abs(nb - centroids[c][2]);
      centroids[c] = [nr, ng, nb];
    }
    if (moved < 0.5) break;
  }

  const clusters = centroids.map((rgb, i) => ({ rgb, count: counts[i] }));
  return buildStats(clusters);
}

export function formatPaletteCss(colors: readonly PaletteColor[]): string {
  const lines = [':root {'];
  colors.forEach((c, idx) => {
    lines.push(`  --palette-${idx + 1}: ${c.hex}; /* ${c.percentage}% */`);
  });
  lines.push('}');
  return lines.join('\n');
}

export function formatPaletteJson(colors: readonly PaletteColor[]): string {
  return JSON.stringify(
    colors.map((c, idx) => ({
      index: idx + 1,
      hex: c.hex,
      rgb: c.rgb,
      hsl: c.hsl,
      percentage: c.percentage
    })),
    null,
    2
  );
}

/**
 * Pixel Art Maker: downsamples into grid blocks, quantizes to N-color palette,
 * optionally applies Floyd-Steinberg dithering, and upscales crisply.
 */
export function applyPixelArt(
  buf: PixelBuffer,
  pixelSize = 8,
  paletteSize = 12,
  dither = false
): { buffer: PixelBuffer; palette: PaletteColor[] } {
  const bs = Math.max(2, Math.min(48, Math.round(pixelSize)));
  const { width, height, data } = buf;
  const gw = Math.max(1, Math.ceil(width / bs));
  const gh = Math.max(1, Math.ceil(height / bs));

  const gridBuf = createPixelBuffer(gw, gh);
  const gData = gridBuf.data;

  for (let gy = 0; gy < gh; gy++) {
    const sy0 = gy * bs;
    const h = Math.min(bs, height - sy0);
    for (let gx = 0; gx < gw; gx++) {
      const sx0 = gx * bs;
      const w = Math.min(bs, width - sx0);
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;
      const n = w * h;
      for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
          const idx = ((sy0 + py) * width + (sx0 + px)) * 4;
          sr += data[idx];
          sg += data[idx + 1];
          sb += data[idx + 2];
          sa += data[idx + 3];
        }
      }
      const gIdx = (gy * gw + gx) * 4;
      gData[gIdx] = Math.round(sr / n);
      gData[gIdx + 1] = Math.round(sg / n);
      gData[gIdx + 2] = Math.round(sb / n);
      gData[gIdx + 3] = Math.round(sa / n);
    }
  }

  const palette = extractPalette(gridBuf, Math.max(2, Math.min(32, paletteSize)), 'mediancut');
  const palRgb = palette.length > 0 ? palette.map((c) => c.rgb) : [[0, 0, 0] as [number, number, number]];

  const nearestColor = (r: number, g: number, b: number): [number, number, number] => {
    let best = palRgb[0];
    let bestD = Infinity;
    for (const c of palRgb) {
      const dr = r - c[0];
      const dg = g - c[1];
      const db = b - c[2];
      const d = dr * dr + dg * dg + db * db;
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  };

  const work = new Float32Array(gData.length);
  for (let i = 0; i < gData.length; i++) work[i] = gData[i];

  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      const idx = (gy * gw + gx) * 4;
      const oldR = work[idx];
      const oldG = work[idx + 1];
      const oldB = work[idx + 2];
      const [nr, ng, nb] = nearestColor(oldR, oldG, oldB);
      gData[idx] = nr;
      gData[idx + 1] = ng;
      gData[idx + 2] = nb;

      if (dither) {
        const er = oldR - nr;
        const eg = oldG - ng;
        const eb = oldB - nb;
        const spread = (ox: number, oy: number, factor: number) => {
          const nx = gx + ox;
          const ny = gy + oy;
          if (nx < 0 || nx >= gw || ny < 0 || ny >= gh) return;
          const nIdx = (ny * gw + nx) * 4;
          work[nIdx] += er * factor;
          work[nIdx + 1] += eg * factor;
          work[nIdx + 2] += eb * factor;
        };
        spread(1, 0, 7 / 16);
        spread(-1, 1, 3 / 16);
        spread(0, 1, 5 / 16);
        spread(1, 1, 1 / 16);
      }
    }
  }

  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < height; y++) {
    const gy = Math.min(gh - 1, Math.floor(y / bs));
    for (let x = 0; x < width; x++) {
      const gx = Math.min(gw - 1, Math.floor(x / bs));
      const gIdx = (gy * gw + gx) * 4;
      const oIdx = (y * width + x) * 4;
      out[oIdx] = gData[gIdx];
      out[oIdx + 1] = gData[gIdx + 1];
      out[oIdx + 2] = gData[gIdx + 2];
      out[oIdx + 3] = gData[gIdx + 3];
    }
  }

  return { buffer: { width, height, data: out }, palette };
}

const COLOR_BLIND_MATRICES: Record<ColorBlindnessType, readonly number[]> = {
  protanopia: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
  protanomaly: [0.817, 0.183, 0, 0.333, 0.667, 0, 0, 0.125, 0.875],
  deuteranopia: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
  deuteranomaly: [0.8, 0.2, 0, 0.258, 0.742, 0, 0, 0.142, 0.858],
  tritanopia: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
  tritanomaly: [0.967, 0.033, 0, 0, 0.733, 0.267, 0, 0.183, 0.817],
  achromatopsia: [0.299, 0.587, 0.114, 0.299, 0.587, 0.114, 0.299, 0.587, 0.114]
};

/**
 * Simulate Color Vision Deficiency (Protanopia, Deuteranopia, Tritanopia, Achromatopsia, anomalies).
 */
export function simulateColorBlindness(
  buf: PixelBuffer,
  type: ColorBlindnessType = 'deuteranopia',
  severity = 100
): PixelBuffer {
  const m = COLOR_BLIND_MATRICES[type];
  const mix = Math.max(0, Math.min(100, severity)) / 100;
  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(data.length);

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const sr = r * m[0] + g * m[1] + b * m[2];
    const sg = r * m[3] + g * m[4] + b * m[5];
    const sb = r * m[6] + g * m[7] + b * m[8];

    out[i] = clampRoundByte(r + (sr - r) * mix);
    out[i + 1] = clampRoundByte(g + (sg - g) * mix);
    out[i + 2] = clampRoundByte(b + (sb - b) * mix);
    out[i + 3] = data[i + 3];
  }
  return { width, height, data: out };
}

/**
 * Multi-stage image effects pipeline (exposure, contrast, saturation, hue, blur, sharpen, sepia, vignette, grain).
 */
export function applyImageEffectsPipeline(
  buf: PixelBuffer,
  params: ImageEffectsParams
): PixelBuffer {
  let curr = clonePixelBuffer(buf);

  // Per-pixel tone + HSL pass
  const brightShift = (params.brightness / 100) * 128;
  const cVal = (params.contrast / 100) * 255;
  const cFactor = (259 * (cVal + 255)) / (255 * (259 - cVal));
  const satMult = 1 + params.saturation / 100;
  const hueShift = params.hue;

  if (
    params.brightness !== 0 ||
    params.contrast !== 0 ||
    params.saturation !== 0 ||
    params.hue !== 0
  ) {
    const d = curr.data;
    for (let i = 0; i < d.length; i += 4) {
      let r = clampRoundByte(cFactor * (d[i] + brightShift - 128) + 128);
      let g = clampRoundByte(cFactor * (d[i + 1] + brightShift - 128) + 128);
      let b = clampRoundByte(cFactor * (d[i + 2] + brightShift - 128) + 128);

      if (params.saturation !== 0 || params.hue !== 0) {
        const [h, s, l] = rgbToHsl(r, g, b);
        [r, g, b] = hslToRgb(h + hueShift, Math.max(0, Math.min(1, s * satMult)), l);
      }
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
    }
  }

  if (params.sepia > 0) curr = applySepia(curr, params.sepia);
  if (params.blur > 0) curr = applyGaussianBlur(curr, params.blur);
  if (params.sharpen > 0) curr = applySharpen(curr, params.sharpen / 50);
  if (params.vignette > 0) curr = applyVignette(curr, params.vignette, 42, 55);
  if (params.grain > 0) curr = applyFilmGrain(curr, params.grain * 0.6, 1, true);

  return curr;
}

/**
 * Curated preset filter studio (`image-filters`), blended by intensity (0..100).
 */
export function applyImageFilterPreset(
  buf: PixelBuffer,
  preset: FilterPresetId,
  intensity = 100
): PixelBuffer {
  const mix = Math.max(0, Math.min(100, intensity)) / 100;
  let styled: PixelBuffer;

  switch (preset) {
    case 'vivid':
      styled = applyImageEffectsPipeline(buf, {
        brightness: 6,
        contrast: 22,
        saturation: 40,
        hue: 0,
        blur: 0,
        sharpen: 25,
        sepia: 0,
        vignette: 0,
        grain: 0
      });
      break;
    case 'noir':
      styled = applyImageEffectsPipeline(applyGrayscale(buf, 'luminance', 100), {
        brightness: -4,
        contrast: 36,
        saturation: 0,
        hue: 0,
        blur: 0,
        sharpen: 15,
        sepia: 0,
        vignette: 45,
        grain: 18
      });
      break;
    case 'vintage':
      styled = applyImageEffectsPipeline(buf, {
        brightness: 8,
        contrast: -10,
        saturation: -25,
        hue: 4,
        blur: 0,
        sharpen: 0,
        sepia: 48,
        vignette: 40,
        grain: 22
      });
      break;
    case 'warm-film':
      styled = applyImageEffectsPipeline(buf, {
        brightness: 5,
        contrast: 12,
        saturation: 12,
        hue: -6,
        blur: 0,
        sharpen: 0,
        sepia: 20,
        vignette: 25,
        grain: 15
      });
      break;
    case 'cool-crisp':
      styled = applyColorize(
        applyImageEffectsPipeline(buf, {
          brightness: 4,
          contrast: 18,
          saturation: 15,
          hue: 12,
          blur: 0,
          sharpen: 30,
          sepia: 0,
          vignette: 0,
          grain: 0
        }),
        205,
        35,
        22
      );
      break;
    case 'fade':
      styled = applyImageEffectsPipeline(buf, {
        brightness: 14,
        contrast: -28,
        saturation: -22,
        hue: 0,
        blur: 0,
        sharpen: 0,
        sepia: 12,
        vignette: 0,
        grain: 10
      });
      break;
    case 'drama':
      styled = applyImageEffectsPipeline(buf, {
        brightness: -8,
        contrast: 42,
        saturation: -18,
        hue: 0,
        blur: 0,
        sharpen: 35,
        sepia: 0,
        vignette: 55,
        grain: 0
      });
      break;
    case 'sunset':
      styled = applyDuotone(buf, '#2E1065', '#FDBA74', 1.15);
      break;
    case 'cyberpunk':
      styled = applyDuotone(buf, '#1E1B4B', '#22D3EE', 1.25);
      break;
    case 'blueprint':
    default:
      styled = applyDuotone(buf, '#0F172A', '#93C5FD', 1.2);
      break;
  }

  if (mix >= 0.999) return styled;
  const out = new Uint8ClampedArray(buf.data.length);
  for (let i = 0; i < out.length; i += 4) {
    out[i] = clampRoundByte(buf.data[i] + (styled.data[i] - buf.data[i]) * mix);
    out[i + 1] = clampRoundByte(buf.data[i + 1] + (styled.data[i + 1] - buf.data[i + 1]) * mix);
    out[i + 2] = clampRoundByte(buf.data[i + 2] + (styled.data[i + 2] - buf.data[i + 2]) * mix);
    out[i + 3] = buf.data[i + 3];
  }
  return { width: buf.width, height: buf.height, data: out };
}

/**
 * Green Screen / Chroma Key removal with tolerance, edge smoothness, and spill suppression.
 */
export function removeGreenScreen(
  buf: PixelBuffer,
  keyHex = '#00FF00',
  tolerance = 60,
  smoothness = 25,
  spillSuppression = 75
): PixelBuffer {
  const [kr, kg, kb] = parseHexColor(keyHex);
  // Compute YCbCr chroma for key color (Cb, Cr)
  const kCb = -0.168736 * kr - 0.331264 * kg + 0.5 * kb;
  const kCr = 0.5 * kr - 0.418688 * kg - 0.081312 * kb;
  const tol = Math.max(1, tolerance) * 1.45;
  const smooth = Math.max(1, smoothness) * 1.3;
  const spill = Math.max(0, Math.min(100, spillSuppression)) / 100;

  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(data);

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const origA = data[i + 3];
    if (origA === 0) continue;

    const cb = -0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 0.5 * r - 0.418688 * g - 0.081312 * b;
    const chromaDist = Math.hypot(cb - kCb, cr - kCr);
    const rgbDist = Math.hypot(r - kr, g - kg, b - kb) * 0.55;
    const dist = chromaDist * 0.72 + rgbDist * 0.28;

    let alphaFactor = 1;
    if (dist < tol) {
      alphaFactor = 0;
    } else if (dist < tol + smooth) {
      alphaFactor = (dist - tol) / smooth;
    }

    out[i + 3] = clampRoundByte(origA * alphaFactor);

    // Despill dominant key channel on surviving edge pixels
    if (spill > 0 && alphaFactor > 0 && alphaFactor < 1) {
      if (kg >= kr && kg >= kb) {
        const avgRB = (r + b) / 2;
        if (g > avgRB) {
          out[i + 1] = clampRoundByte(g - (g - avgRB) * spill);
        }
      } else if (kb >= kr && kb >= kg) {
        const avgRG = (r + g) / 2;
        if (b > avgRG) {
          out[i + 2] = clampRoundByte(b - (b - avgRG) * spill);
        }
      }
    }
  }
  return { width, height, data: out };
}

/**
 * Remove White Background (either global near-white removal or border-connected BFS flood fill).
 */
export function removeWhiteBackground(
  buf: PixelBuffer,
  threshold = 225,
  softness = 20,
  contiguous = true
): PixelBuffer {
  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(data);
  const th = Math.max(80, Math.min(254, threshold));
  const soft = Math.max(0, Math.min(60, softness));

  const whitenessScore = (idx: number): number => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    const chromaPenalty = (maxC - minC) * 1.15;
    return minC - chromaPenalty * 0.5;
  };

  if (!contiguous) {
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      const score = whitenessScore(i);
      if (score >= th) {
        out[i + 3] = 0;
      } else if (soft > 0 && score >= th - soft) {
        const alphaScale = (th - score) / soft;
        out[i + 3] = clampRoundByte(data[i + 3] * alphaScale);
      }
    }
    return { width, height, data: out };
  }

  // Border-seeded BFS flood fill
  const total = width * height;
  const visited = new Uint8Array(total);
  const bgMask = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const trySeed = (p: number) => {
    if (visited[p]) return;
    visited[p] = 1;
    const score = whitenessScore(p * 4);
    if (score >= th - soft) {
      bgMask[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < width; x++) {
    trySeed(x);
    trySeed((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    trySeed(y * width);
    trySeed(y * width + (width - 1));
  }

  while (head < tail) {
    const p = queue[head++];
    const px = p % width;
    const py = (p - px) / width;

    if (px > 0) trySeed(p - 1);
    if (px + 1 < width) trySeed(p + 1);
    if (py > 0) trySeed(p - width);
    if (py + 1 < height) trySeed(p + width);
  }

  for (let p = 0; p < total; p++) {
    if (!bgMask[p]) continue;
    const idx = p * 4;
    const score = whitenessScore(idx);
    if (score >= th) {
      out[idx + 3] = 0;
    } else if (soft > 0) {
      const alphaScale = Math.max(0, Math.min(1, (th - score) / soft));
      out[idx + 3] = clampRoundByte(data[idx + 3] * alphaScale);
    }
  }
  return { width, height, data: out };
}

/**
 * Automatic / Seeded Background Removal via corner-background modeling + BFS flood fill + edge feather.
 */
export function removeBackgroundAuto(
  buf: PixelBuffer,
  tolerance = 42,
  feather = 14,
  seedPoint?: { x: number; y: number } | null
): PixelBuffer {
  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(data);
  const total = width * height;
  const tol = Math.max(4, Math.min(200, tolerance)) * 1.4;
  const soft = Math.max(0, Math.min(80, feather)) * 1.2;

  const getPixel = (x: number, y: number): [number, number, number] => {
    const idx = (Math.max(0, Math.min(height - 1, y)) * width + Math.max(0, Math.min(width - 1, x))) * 4;
    return [data[idx], data[idx + 1], data[idx + 2]];
  };

  // Sample reference background colors from corners (or user seed point)
  const refs: Array<[number, number, number]> = [];
  if (seedPoint && seedPoint.x >= 0 && seedPoint.x < width && seedPoint.y >= 0 && seedPoint.y < height) {
    refs.push(getPixel(seedPoint.x, seedPoint.y));
  } else {
    refs.push(
      getPixel(0, 0),
      getPixel(width - 1, 0),
      getPixel(0, height - 1),
      getPixel(width - 1, height - 1)
    );
  }

  const distToBg = (idx: number): number => {
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    let minD = Infinity;
    for (const ref of refs) {
      const d = Math.hypot(r - ref[0], g - ref[1], b - ref[2]);
      if (d < minD) minD = d;
    }
    return minD;
  };

  const visited = new Uint8Array(total);
  const bgMask = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const trySeed = (p: number) => {
    if (visited[p]) return;
    visited[p] = 1;
    if (distToBg(p * 4) <= tol + soft) {
      bgMask[p] = 1;
      queue[tail++] = p;
    }
  };

  if (seedPoint && seedPoint.x >= 0 && seedPoint.x < width && seedPoint.y >= 0 && seedPoint.y < height) {
    trySeed(Math.floor(seedPoint.y) * width + Math.floor(seedPoint.x));
  } else {
    for (let x = 0; x < width; x++) {
      trySeed(x);
      trySeed((height - 1) * width + x);
    }
    for (let y = 1; y < height - 1; y++) {
      trySeed(y * width);
      trySeed(y * width + (width - 1));
    }
  }

  while (head < tail) {
    const p = queue[head++];
    const px = p % width;
    const py = (p - px) / width;
    if (px > 0) trySeed(p - 1);
    if (px + 1 < width) trySeed(p + 1);
    if (py > 0) trySeed(p - width);
    if (py + 1 < height) trySeed(p + width);
  }

  for (let p = 0; p < total; p++) {
    if (!bgMask[p]) continue;
    const idx = p * 4;
    const d = distToBg(idx);
    if (d <= tol) {
      out[idx + 3] = 0;
    } else if (soft > 0) {
      const a = (d - tol) / soft;
      out[idx + 3] = clampRoundByte(data[idx + 3] * a);
    }
  }

  return { width, height, data: out };
}

/**
 * Extract handwritten signature onto a clean transparent PNG background.
 * Uses local paper brightness estimation + global threshold + ink density alpha + optional ink recoloring.
 */
export function extractSignature(
  buf: PixelBuffer,
  threshold = 175,
  contrast = 1.6,
  inkHex: string | 'original' = '#111111'
): PixelBuffer {
  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(data.length);
  const paper = applyBoxBlur(buf, 12, 1);
  const pData = paper.data;
  const th = Math.max(40, Math.min(250, threshold));
  const cBoost = Math.max(0.5, Math.min(4.0, contrast));
  const recolor = inkHex === 'original' ? null : parseHexColor(inkHex);

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) {
      out[i + 3] = 0;
      continue;
    }
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = luma(r, g, b);
    const localPaperLum = luma(pData[i], pData[i + 1], pData[i + 2]);

    // Combine absolute darkness and relative local paper contrast
    const relDarkness = Math.max(0, localPaperLum - lum);
    const absDarkness = Math.max(0, th - lum);
    const inkStrength = Math.max(relDarkness * 1.4, absDarkness);

    if (inkStrength <= 6) {
      out[i + 3] = 0;
      continue;
    }

    const alphaNorm = Math.min(1, (inkStrength / Math.max(30, th * 0.65)) * cBoost);
    const alpha = clampRoundByte(alphaNorm * data[i + 3]);

    if (recolor) {
      out[i] = recolor[0];
      out[i + 1] = recolor[1];
      out[i + 2] = recolor[2];
    } else {
      out[i] = r;
      out[i + 1] = g;
      out[i + 2] = b;
    }
    out[i + 3] = alpha;
  }

  return { width, height, data: out };
}
