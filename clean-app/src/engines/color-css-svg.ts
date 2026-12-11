import DOMPurify from 'dompurify';
import { unzlibSync } from 'fflate';

// ---------------------------------------------------------------------------
// 1. Color Science (Hex / RGB / HSL / HSV / OKLCH / CMYK, WCAG, Brettel/Viénot)
// ---------------------------------------------------------------------------

export interface RgbaColor {
  r: number; // 0-255
  g: number; // 0-255
  b: number; // 0-255
  a: number; // 0-1
}

export interface HslColor {
  h: number; // 0-360
  s: number; // 0-100
  l: number; // 0-100
  a: number;
}

export interface HsvColor {
  h: number; // 0-360
  s: number; // 0-100
  v: number; // 0-100
  a: number;
}

export interface OklchColor {
  l: number; // 0-1
  c: number; // 0-~0.4
  h: number; // 0-360
  a: number;
}

export interface CmykColor {
  c: number; // 0-100
  m: number; // 0-100
  y: number; // 0-100
  k: number; // 0-100
}

export type ColorBlindnessType =
  | 'normal'
  | 'protanopia'
  | 'deuteranopia'
  | 'tritanopia'
  | 'achromatopsia'
  | 'protanomaly'
  | 'deuteranomaly'
  | 'tritanomaly'
  | 'achromatomaly';

export type HarmonyType =
  | 'analogous'
  | 'complementary'
  | 'split-complementary'
  | 'triadic'
  | 'tetradic'
  | 'square'
  | 'monochromatic'
  | 'shades-tints';

const NAMED_COLORS: Record<string, string> = {
  black: '#000000',
  white: '#ffffff',
  red: '#ff0000',
  green: '#008000',
  blue: '#0000ff',
  yellow: '#ffff00',
  cyan: '#00ffff',
  aqua: '#00ffff',
  magenta: '#ff00ff',
  fuchsia: '#ff00ff',
  silver: '#c0c0c0',
  gray: '#808080',
  grey: '#808080',
  maroon: '#800000',
  olive: '#808000',
  lime: '#00ff00',
  teal: '#008080',
  navy: '#000080',
  purple: '#800080',
  orange: '#ffa500',
  pink: '#ffc0cb',
  coral: '#ff7f50',
  crimson: '#dc143c',
  gold: '#ffd700',
  indigo: '#4b0082',
  ivory: '#fffff0',
  khaki: '#f0e68c',
  lavender: '#e6e6fa',
  mintcream: '#f5fffa',
  rebeccapurple: '#663399',
  salmon: '#fa8072',
  skyblue: '#87ceeb',
  slateblue: '#6a5acd',
  tomato: '#ff6347',
  turquoise: '#40e0d0',
  violet: '#ee82ee',
  transparent: '#00000000'
};

export function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export function roundTo(val: number, decimals = 2): number {
  const factor = 10 ** decimals;
  const rounded = Math.round((val + Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function normalizeHue(h: number): number {
  const mod = h % 360;
  return mod < 0 ? mod + 360 : mod;
}

export function srgbChannelToLinear(c255: number): number {
  const c = clamp(c255 / 255, 0, 1);
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function linearToSrgbChannel(lin: number): number {
  const c = clamp(lin, 0, 1);
  const srgb = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  return Math.round(clamp(srgb * 255, 0, 255));
}

export function rgbToHsl(rgb: RgbaColor): HslColor {
  const r = clamp(rgb.r, 0, 255) / 255;
  const g = clamp(rgb.g, 0, 255) / 255;
  const b = clamp(rgb.b, 0, 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;

  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }

  return {
    h: roundTo(normalizeHue(h), 1),
    s: roundTo(s * 100, 1),
    l: roundTo(l * 100, 1),
    a: roundTo(clamp(rgb.a, 0, 1), 3)
  };
}

export function hslToRgb(hsl: HslColor): RgbaColor {
  const h = normalizeHue(hsl.h) / 360;
  const s = clamp(hsl.s, 0, 100) / 100;
  const l = clamp(hsl.l, 0, 100) / 100;

  if (s === 0) {
    const v = Math.round(l * 255);
    return { r: v, g: v, b: v, a: clamp(hsl.a, 0, 1) };
  }

  const hue2rgb = (p: number, q: number, tInput: number): number => {
    let t = tInput;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, h) * 255),
    b: Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
    a: clamp(hsl.a, 0, 1)
  };
}

export function rgbToHsv(rgb: RgbaColor): HsvColor {
  const r = clamp(rgb.r, 0, 255) / 255;
  const g = clamp(rgb.g, 0, 255) / 255;
  const b = clamp(rgb.b, 0, 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const v = max;
  const s = max === 0 ? 0 : d / max;

  let h = 0;
  if (d !== 0) {
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }

  return {
    h: roundTo(normalizeHue(h), 1),
    s: roundTo(s * 100, 1),
    v: roundTo(v * 100, 1),
    a: roundTo(clamp(rgb.a, 0, 1), 3)
  };
}

export function hsvToRgb(hsv: HsvColor): RgbaColor {
  const h = normalizeHue(hsv.h);
  const s = clamp(hsv.s, 0, 100) / 100;
  const v = clamp(hsv.v, 0, 100) / 100;
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (h < 60) [r1, g1, b1] = [c, x, 0];
  else if (h < 120) [r1, g1, b1] = [x, c, 0];
  else if (h < 180) [r1, g1, b1] = [0, c, x];
  else if (h < 240) [r1, g1, b1] = [0, x, c];
  else if (h < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
    a: clamp(hsv.a, 0, 1)
  };
}

export function rgbToOklch(rgb: RgbaColor): OklchColor {
  const lr = srgbChannelToLinear(rgb.r);
  const lg = srgbChannelToLinear(rgb.g);
  const lb = srgbChannelToLinear(rgb.b);

  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const b = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;

  const C = Math.hypot(a, b);
  const h = C < 1e-6 ? 0 : normalizeHue((Math.atan2(b, a) * 180) / Math.PI);

  return {
    l: roundTo(clamp(L, 0, 1), 4),
    c: roundTo(C, 4),
    h: roundTo(h, 1),
    a: roundTo(clamp(rgb.a, 0, 1), 3)
  };
}

function oklchToLinearSrgbRaw(lch: OklchColor): [number, number, number] {
  const hRad = (lch.h * Math.PI) / 180;
  const a = lch.c * Math.cos(hRad);
  const b = lch.c * Math.sin(hRad);

  const l_ = lch.l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = lch.l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = lch.l - 0.0894841775 * a - 1.291485548 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const lr = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  return [lr, lg, lb];
}

export function oklchToRgb(lch: OklchColor): RgbaColor {
  const targetL = clamp(lch.l, 0, 1);
  const targetH = normalizeHue(lch.h);
  let lo = 0;
  let hi = Math.max(0, lch.c);

  const inGamut = (cTest: number): boolean => {
    const [r, g, b] = oklchToLinearSrgbRaw({ l: targetL, c: cTest, h: targetH, a: lch.a });
    return r >= -1e-4 && r <= 1 + 1e-4 && g >= -1e-4 && g <= 1 + 1e-4 && b >= -1e-4 && b <= 1 + 1e-4;
  };

  let bestC = hi;
  if (!inGamut(hi)) {
    for (let i = 0; i < 18; i += 1) {
      const mid = (lo + hi) / 2;
      if (inGamut(mid)) lo = mid;
      else hi = mid;
    }
    bestC = lo;
  }

  const [lr, lg, lb] = oklchToLinearSrgbRaw({ l: targetL, c: bestC, h: targetH, a: lch.a });
  return {
    r: linearToSrgbChannel(lr),
    g: linearToSrgbChannel(lg),
    b: linearToSrgbChannel(lb),
    a: clamp(lch.a, 0, 1)
  };
}

export function rgbToCmyk(rgb: RgbaColor): CmykColor {
  const r = clamp(rgb.r, 0, 255) / 255;
  const g = clamp(rgb.g, 0, 255) / 255;
  const b = clamp(rgb.b, 0, 255) / 255;
  const k = 1 - Math.max(r, g, b);
  if (k >= 0.9999) {
    return { c: 0, m: 0, y: 0, k: 100 };
  }
  const c = ((1 - r - k) / (1 - k)) * 100;
  const m = ((1 - g - k) / (1 - k)) * 100;
  const y = ((1 - b - k) / (1 - k)) * 100;
  return {
    c: roundTo(c, 1),
    m: roundTo(m, 1),
    y: roundTo(y, 1),
    k: roundTo(k * 100, 1)
  };
}

export function cmykToRgb(cmyk: CmykColor, a = 1): RgbaColor {
  const c = clamp(cmyk.c, 0, 100) / 100;
  const m = clamp(cmyk.m, 0, 100) / 100;
  const y = clamp(cmyk.y, 0, 100) / 100;
  const k = clamp(cmyk.k, 0, 100) / 100;
  return {
    r: Math.round(255 * (1 - c) * (1 - k)),
    g: Math.round(255 * (1 - m) * (1 - k)),
    b: Math.round(255 * (1 - y) * (1 - k)),
    a: clamp(a, 0, 1)
  };
}

export function parseColor(input: string): RgbaColor | null {
  const raw = input.trim().toLowerCase();
  if (!raw) return null;

  if (NAMED_COLORS[raw]) {
    return parseColor(NAMED_COLORS[raw]);
  }

  // Hex: #RGB, #RGBA, #RRGGBB, #RRGGBBAA (with or without leading #)
  const hexCandidate = raw.startsWith('#') ? raw.slice(1) : /^[0-9a-f]{3,8}$/i.test(raw) ? raw : '';
  if (hexCandidate && /^[0-9a-f]+$/i.test(hexCandidate)) {
    if (hexCandidate.length === 3 || hexCandidate.length === 4) {
      const r = parseInt(hexCandidate[0] + hexCandidate[0], 16);
      const g = parseInt(hexCandidate[1] + hexCandidate[1], 16);
      const b = parseInt(hexCandidate[2] + hexCandidate[2], 16);
      const a = hexCandidate.length === 4 ? parseInt(hexCandidate[3] + hexCandidate[3], 16) / 255 : 1;
      return { r, g, b, a: roundTo(a, 3) };
    }
    if (hexCandidate.length === 6 || hexCandidate.length === 8) {
      const r = parseInt(hexCandidate.slice(0, 2), 16);
      const g = parseInt(hexCandidate.slice(2, 4), 16);
      const b = parseInt(hexCandidate.slice(4, 6), 16);
      const a = hexCandidate.length === 8 ? parseInt(hexCandidate.slice(6, 8), 16) / 255 : 1;
      return { r, g, b, a: roundTo(a, 3) };
    }
  }

  const fnMatch = raw.match(/^([a-z]+)\((.+)\)$/);
  if (!fnMatch) return null;
  const fn = fnMatch[1];
  const body = fnMatch[2].replace(/\//g, ' ').replace(/,/g, ' ').trim();
  const parts = body.split(/\s+/).filter(Boolean);

  const parseAlpha = (tok?: string): number => {
    if (!tok) return 1;
    if (tok.endsWith('%')) return clamp(parseFloat(tok) / 100, 0, 1);
    return clamp(parseFloat(tok), 0, 1);
  };

  if ((fn === 'rgb' || fn === 'rgba') && parts.length >= 3) {
    const parseCh = (tok: string): number =>
      tok.endsWith('%') ? Math.round((clamp(parseFloat(tok), 0, 100) / 100) * 255) : Math.round(clamp(parseFloat(tok), 0, 255));
    const r = parseCh(parts[0]);
    const g = parseCh(parts[1]);
    const b = parseCh(parts[2]);
    if ([r, g, b].some(Number.isNaN)) return null;
    return { r, g, b, a: parseAlpha(parts[3]) };
  }

  if ((fn === 'hsl' || fn === 'hsla') && parts.length >= 3) {
    const h = parseFloat(parts[0]);
    const s = parseFloat(parts[1]);
    const l = parseFloat(parts[2]);
    if ([h, s, l].some(Number.isNaN)) return null;
    return hslToRgb({ h, s, l, a: parseAlpha(parts[3]) });
  }

  if (fn === 'hsv' && parts.length >= 3) {
    const h = parseFloat(parts[0]);
    const s = parseFloat(parts[1]);
    const v = parseFloat(parts[2]);
    if ([h, s, v].some(Number.isNaN)) return null;
    return hsvToRgb({ h, s, v, a: parseAlpha(parts[3]) });
  }

  if (fn === 'oklch' && parts.length >= 3) {
    const l = parts[0].endsWith('%') ? parseFloat(parts[0]) / 100 : parseFloat(parts[0]);
    const c = parseFloat(parts[1]);
    const h = parseFloat(parts[2]);
    if ([l, c, h].some(Number.isNaN)) return null;
    return oklchToRgb({ l, c, h, a: parseAlpha(parts[3]) });
  }

  if (fn === 'cmyk' && parts.length >= 4) {
    const c = parseFloat(parts[0]);
    const m = parseFloat(parts[1]);
    const y = parseFloat(parts[2]);
    const k = parseFloat(parts[3]);
    if ([c, m, y, k].some(Number.isNaN)) return null;
    return cmykToRgb({ c, m, y, k }, parseAlpha(parts[4]));
  }

  return null;
}

export function formatHex(rgb: RgbaColor, includeAlpha = false): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  const base = `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
  if (!includeAlpha && rgb.a >= 0.999) return base;
  return `${base}${toHex(rgb.a * 255)}`;
}

export function formatRgb(rgb: RgbaColor): string {
  const r = Math.round(clamp(rgb.r, 0, 255));
  const g = Math.round(clamp(rgb.g, 0, 255));
  const b = Math.round(clamp(rgb.b, 0, 255));
  return rgb.a < 0.999 ? `rgba(${r}, ${g}, ${b}, ${roundTo(rgb.a, 2)})` : `rgb(${r}, ${g}, ${b})`;
}

export function formatHsl(rgb: RgbaColor): string {
  const hsl = rgbToHsl(rgb);
  return hsl.a < 0.999
    ? `hsla(${hsl.h}, ${hsl.s}%, ${hsl.l}%, ${roundTo(hsl.a, 2)})`
    : `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`;
}

export function formatHsv(rgb: RgbaColor): string {
  const hsv = rgbToHsv(rgb);
  return `hsv(${hsv.h}, ${hsv.s}%, ${hsv.v}%)`;
}

export function formatOklch(rgb: RgbaColor): string {
  const lch = rgbToOklch(rgb);
  const pct = roundTo(lch.l * 100, 1);
  return lch.a < 0.999
    ? `oklch(${pct}% ${roundTo(lch.c, 3)} ${lch.h} / ${roundTo(lch.a, 2)})`
    : `oklch(${pct}% ${roundTo(lch.c, 3)} ${lch.h})`;
}

export function formatCmyk(rgb: RgbaColor): string {
  const cmyk = rgbToCmyk(rgb);
  return `cmyk(${cmyk.c}%, ${cmyk.m}%, ${cmyk.y}%, ${cmyk.k}%)`;
}

export function mixColors(c1: RgbaColor, c2: RgbaColor, ratio = 0.5, space: 'srgb' | 'oklch' = 'oklch'): RgbaColor {
  const t = clamp(ratio, 0, 1);
  if (space === 'srgb') {
    return {
      r: Math.round(c1.r + (c2.r - c1.r) * t),
      g: Math.round(c1.g + (c2.g - c1.g) * t),
      b: Math.round(c1.b + (c2.b - c1.b) * t),
      a: roundTo(c1.a + (c2.a - c1.a) * t, 3)
    };
  }
  const a = rgbToOklch(c1);
  const b = rgbToOklch(c2);
  let dh = b.h - a.h;
  if (dh > 180) dh -= 360;
  if (dh < -180) dh += 360;
  const h = a.c < 1e-4 ? b.h : b.c < 1e-4 ? a.h : normalizeHue(a.h + dh * t);
  return oklchToRgb({
    l: a.l + (b.l - a.l) * t,
    c: a.c + (b.c - a.c) * t,
    h,
    a: a.a + (b.a - a.a) * t
  });
}

// WCAG 2.1 Relative Luminance & Contrast
export function relativeLuminance(rgb: RgbaColor): number {
  const r = srgbChannelToLinear(rgb.r);
  const g = srgbChannelToLinear(rgb.g);
  const b = srgbChannelToLinear(rgb.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function compositeOver(fg: RgbaColor, bg: RgbaColor): RgbaColor {
  const alpha = clamp(fg.a, 0, 1);
  return {
    r: Math.round(fg.r * alpha + bg.r * (1 - alpha)),
    g: Math.round(fg.g * alpha + bg.g * (1 - alpha)),
    b: Math.round(fg.b * alpha + bg.b * (1 - alpha)),
    a: 1
  };
}

export function contrastRatio(fg: RgbaColor, bg: RgbaColor): number {
  const effectiveFg = fg.a < 1 ? compositeOver(fg, bg) : fg;
  const l1 = relativeLuminance(effectiveFg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return roundTo((lighter + 0.05) / (darker + 0.05), 2);
}

export interface WcagContrastReport {
  ratio: number;
  aaNormal: boolean;
  aaLarge: boolean;
  aaaNormal: boolean;
  aaaLarge: boolean;
  aaUi: boolean;
  grade: 'AAA' | 'AA' | 'AA Large' | 'Fail';
  fgLuminance: number;
  bgLuminance: number;
  suggestedFgHex: string | null;
  suggestedBgHex: string | null;
}

export function suggestContrastFix(
  fg: RgbaColor,
  bg: RgbaColor,
  targetRatio = 4.5
): { fgHex: string | null; bgHex: string | null } {
  if (contrastRatio(fg, bg) >= targetRatio) {
    return { fgHex: formatHex(fg), bgHex: formatHex(bg) };
  }
  const fgLch = rgbToOklch(fg);
  const bgLch = rgbToOklch(bg);
  const bgLum = relativeLuminance(bg);

  const searchFg = (goDarker: boolean): RgbaColor | null => {
    let lo = goDarker ? 0 : fgLch.l;
    let hi = goDarker ? fgLch.l : 1;
    let best: RgbaColor | null = null;
    for (let i = 0; i < 20; i += 1) {
      const mid = (lo + hi) / 2;
      const cand = oklchToRgb({ ...fgLch, l: mid, a: 1 });
      if (contrastRatio(cand, bg) >= targetRatio) {
        best = cand;
        if (goDarker) lo = mid;
        else hi = mid;
      } else {
        if (goDarker) hi = mid;
        else lo = mid;
      }
    }
    return best;
  };

  const darkerCand = searchFg(true);
  const lighterCand = searchFg(false);
  let chosenFg: RgbaColor | null = null;
  if (darkerCand && lighterCand) {
    chosenFg = bgLum > 0.35 ? darkerCand : lighterCand;
  } else {
    chosenFg = darkerCand ?? lighterCand;
  }

  const searchBg = (goDarker: boolean): RgbaColor | null => {
    let lo = goDarker ? 0 : bgLch.l;
    let hi = goDarker ? bgLch.l : 1;
    let best: RgbaColor | null = null;
    for (let i = 0; i < 20; i += 1) {
      const mid = (lo + hi) / 2;
      const cand = oklchToRgb({ ...bgLch, l: mid, a: 1 });
      if (contrastRatio(fg, cand) >= targetRatio) {
        best = cand;
        if (goDarker) lo = mid;
        else hi = mid;
      } else {
        if (goDarker) hi = mid;
        else lo = mid;
      }
    }
    return best;
  };

  const bgDark = searchBg(true);
  const bgLight = searchBg(false);
  const chosenBg = bgDark && bgLight ? (bgLum > 0.5 ? bgLight : bgDark) : bgDark ?? bgLight;

  return {
    fgHex: chosenFg ? formatHex(chosenFg) : null,
    bgHex: chosenBg ? formatHex(chosenBg) : null
  };
}

export function evaluateWcagContrast(fg: RgbaColor, bg: RgbaColor, fixTarget = 4.5): WcagContrastReport {
  const ratio = contrastRatio(fg, bg);
  const aaNormal = ratio >= 4.5;
  const aaLarge = ratio >= 3.0;
  const aaaNormal = ratio >= 7.0;
  const aaaLarge = ratio >= 4.5;
  const aaUi = ratio >= 3.0;
  const grade: WcagContrastReport['grade'] = aaaNormal
    ? 'AAA'
    : aaNormal
      ? 'AA'
      : aaLarge
        ? 'AA Large'
        : 'Fail';
  const fixes = suggestContrastFix(fg, bg, fixTarget);
  return {
    ratio,
    aaNormal,
    aaLarge,
    aaaNormal,
    aaaLarge,
    aaUi,
    grade,
    fgLuminance: roundTo(relativeLuminance(fg.a < 1 ? compositeOver(fg, bg) : fg), 4),
    bgLuminance: roundTo(relativeLuminance(bg), 4),
    suggestedFgHex: fixes.fgHex,
    suggestedBgHex: fixes.bgHex
  };
}

// Viénot (1999) & Brettel (1997) Color Vision Deficiency Simulation in Linear sRGB / LMS
type Mat3 = readonly [
  readonly [number, number, number],
  readonly [number, number, number],
  readonly [number, number, number]
];

function mulMat3(m: Mat3, v: readonly [number, number, number]): [number, number, number] {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]
  ];
}

// Viénot 1999 linearized sRGB matrices for Protanopia & Deuteranopia
const VIENOT_PROTAN: Mat3 = [
  [0.11238, 0.88762, 0.0],
  [0.11238, 0.88762, 0.0],
  [0.00401, -0.00401, 1.0]
];

const VIENOT_DEUTAN: Mat3 = [
  [0.29275, 0.70725, 0.0],
  [0.29275, 0.70725, 0.0],
  [-0.02234, 0.02234, 1.0]
];

// Brettel 1997 two-plane LMS matrices for Tritanopia
const RGB_TO_LMS: Mat3 = [
  [0.31399022, 0.63951294, 0.04649755],
  [0.15537241, 0.75789446, 0.08670142],
  [0.01775239, 0.10944209, 0.87256922]
];

const LMS_TO_RGB: Mat3 = [
  [5.47221206, -4.6419601, 0.16963708],
  [-1.1252419, 2.29317094, -0.1678952],
  [0.02980165, -0.19318073, 1.16364789]
];

// Brettel 1997 two-plane LMS projection calibrated to D65 white E = RGB_TO_LMS * [1,1,1]
const TRITAN_WHITE = mulMat3(RGB_TO_LMS, [1, 1, 1]);

function makeTritanPlane(anchorRgb: readonly [number, number, number]): Mat3 {
  const q = mulMat3(RGB_TO_LMS, anchorRgb);
  const [le, me, se] = TRITAN_WHITE;
  const [lq, mq, sq] = q;
  const denom = le * mq - me * lq;
  const alpha = (se * mq - me * sq) / denom;
  const beta = (le * sq - se * lq) / denom;
  return [
    [1, 0, 0],
    [0, 1, 0],
    [alpha, beta, 0]
  ];
}

const BRETTEL_TRITAN_A: Mat3 = makeTritanPlane([1, 0, 0]);
const BRETTEL_TRITAN_B: Mat3 = makeTritanPlane([0, 1, 1]);

export function simulateColorBlindness(rgb: RgbaColor, type: ColorBlindnessType, severity = 1): RgbaColor {
  if (type === 'normal') return { ...rgb };

  const lr = srgbChannelToLinear(rgb.r);
  const lg = srgbChannelToLinear(rgb.g);
  const lb = srgbChannelToLinear(rgb.b);

  let simLin: [number, number, number];
  let amount = clamp(severity, 0, 1);

  switch (type) {
    case 'protanomaly':
      amount = severity === 1 ? 0.6 : amount;
      simLin = mulMat3(VIENOT_PROTAN, [lr, lg, lb]);
      break;
    case 'protanopia':
      simLin = mulMat3(VIENOT_PROTAN, [lr, lg, lb]);
      break;
    case 'deuteranomaly':
      amount = severity === 1 ? 0.6 : amount;
      simLin = mulMat3(VIENOT_DEUTAN, [lr, lg, lb]);
      break;
    case 'deuteranopia':
      simLin = mulMat3(VIENOT_DEUTAN, [lr, lg, lb]);
      break;
    case 'tritanomaly':
    case 'tritanopia': {
      if (type === 'tritanomaly' && severity === 1) amount = 0.6;
      const lms = mulMat3(RGB_TO_LMS, [lr, lg, lb]);
      // Separating plane through origin, S-primary, and D65 white E
      const sep = lms[0] * TRITAN_WHITE[1] - lms[1] * TRITAN_WHITE[0];
      const simLms = mulMat3(sep >= 0 ? BRETTEL_TRITAN_A : BRETTEL_TRITAN_B, lms);
      simLin = mulMat3(LMS_TO_RGB, simLms);
      break;
    }
    case 'achromatomaly': {
      amount = severity === 1 ? 0.6 : amount;
      const lum = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
      simLin = [lum, lum, lum];
      break;
    }
    case 'achromatopsia': {
      const lum = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
      simLin = [lum, lum, lum];
      break;
    }
  }

  const outR = lr + (simLin[0] - lr) * amount;
  const outG = lg + (simLin[1] - lg) * amount;
  const outB = lb + (simLin[2] - lb) * amount;

  return {
    r: linearToSrgbChannel(outR),
    g: linearToSrgbChannel(outG),
    b: linearToSrgbChannel(outB),
    a: rgb.a
  };
}

export interface PaletteSwatch {
  label: string;
  hex: string;
  rgb: string;
  hsl: string;
  oklch: string;
  textHex: string;
}

export function generateHarmonyPalette(baseHex: string, harmony: HarmonyType): PaletteSwatch[] {
  const base = parseColor(baseHex) ?? { r: 91, g: 124, b: 250, a: 1 };
  const lch = rgbToOklch(base);
  const hsl = rgbToHsl(base);

  const makeSwatch = (label: string, color: RgbaColor): PaletteSwatch => {
    const hex = formatHex(color);
    const whiteRatio = contrastRatio({ r: 255, g: 255, b: 255, a: 1 }, color);
    const blackRatio = contrastRatio({ r: 17, g: 17, b: 17, a: 1 }, color);
    return {
      label,
      hex,
      rgb: formatRgb(color),
      hsl: formatHsl(color),
      oklch: formatOklch(color),
      textHex: whiteRatio >= blackRatio ? '#ffffff' : '#111111'
    };
  };

  const rotateOklch = (deg: number, lOffset = 0, cScale = 1): RgbaColor =>
    oklchToRgb({
      l: clamp(lch.l + lOffset, 0.12, 0.96),
      c: clamp(lch.c * cScale, 0, 0.35),
      h: normalizeHue(lch.h + deg),
      a: 1
    });

  switch (harmony) {
    case 'complementary':
      return [
        makeSwatch('Base', base),
        makeSwatch('Tint', rotateOklch(0, 0.16, 0.75)),
        makeSwatch('Shade', rotateOklch(0, -0.18, 0.95)),
        makeSwatch('Complement', rotateOklch(180)),
        makeSwatch('Comp Tint', rotateOklch(180, 0.16, 0.75))
      ];
    case 'analogous':
      return [
        makeSwatch('-60°', rotateOklch(-60)),
        makeSwatch('-30°', rotateOklch(-30)),
        makeSwatch('Base', base),
        makeSwatch('+30°', rotateOklch(30)),
        makeSwatch('+60°', rotateOklch(60))
      ];
    case 'split-complementary':
      return [
        makeSwatch('Base', base),
        makeSwatch('Base Light', rotateOklch(0, 0.18, 0.7)),
        makeSwatch('Split -150°', rotateOklch(150)),
        makeSwatch('Split +150°', rotateOklch(210)),
        makeSwatch('Deep Accent', rotateOklch(180, -0.2, 0.8))
      ];
    case 'triadic':
      return [
        makeSwatch('Base', base),
        makeSwatch('Triad +120°', rotateOklch(120)),
        makeSwatch('Triad +240°', rotateOklch(240)),
        makeSwatch('Base Tint', rotateOklch(0, 0.18, 0.65)),
        makeSwatch('Base Shade', rotateOklch(0, -0.2, 0.9))
      ];
    case 'tetradic':
      return [
        makeSwatch('Base', base),
        makeSwatch('+60°', rotateOklch(60)),
        makeSwatch('+180°', rotateOklch(180)),
        makeSwatch('+240°', rotateOklch(240)),
        makeSwatch('Neutral', hslToRgb({ h: hsl.h, s: 12, l: 92, a: 1 }))
      ];
    case 'square':
      return [
        makeSwatch('Base', base),
        makeSwatch('+90°', rotateOklch(90)),
        makeSwatch('+180°', rotateOklch(180)),
        makeSwatch('+270°', rotateOklch(270))
      ];
    case 'monochromatic':
      return [
        makeSwatch('100', oklchToRgb({ l: 0.92, c: lch.c * 0.35, h: lch.h, a: 1 })),
        makeSwatch('300', oklchToRgb({ l: 0.78, c: lch.c * 0.7, h: lch.h, a: 1 })),
        makeSwatch('500 (Base)', base),
        makeSwatch('700', oklchToRgb({ l: 0.44, c: lch.c * 0.95, h: lch.h, a: 1 })),
        makeSwatch('900', oklchToRgb({ l: 0.26, c: lch.c * 0.75, h: lch.h, a: 1 }))
      ];
    case 'shades-tints':
      return [0.85, 0.65, 0.4, 0, -0.35, -0.65].map((step, i) => {
        if (step === 0) return makeSwatch('Base', base);
        if (step > 0) {
          return makeSwatch(`Tint ${i + 1}`, mixColors(base, { r: 255, g: 255, b: 255, a: 1 }, step, 'oklch'));
        }
        return makeSwatch(`Shade ${i + 1}`, mixColors(base, { r: 17, g: 17, b: 17, a: 1 }, -step, 'oklch'));
      });
  }
}

// ---------------------------------------------------------------------------
// 2. CSS & Background Generators
// ---------------------------------------------------------------------------

export interface BorderRadiusConfig {
  mode: 'fancy-8' | 'corners-4';
  tlx: number;
  trx: number;
  brx: number;
  blx: number;
  tly: number;
  try: number;
  bry: number;
  bly: number;
  unit: '%' | 'px' | 'rem';
}

export function generateBorderRadiusCss(cfg: BorderRadiusConfig): { value: string; css: string } {
  const u = cfg.unit;
  if (cfg.mode === 'corners-4') {
    const value = `${cfg.tlx}${u} ${cfg.trx}${u} ${cfg.brx}${u} ${cfg.blx}${u}`;
    return { value, css: `border-radius: ${value};` };
  }
  const value = `${cfg.tlx}% ${cfg.trx}% ${cfg.brx}% ${cfg.blx}% / ${cfg.tly}% ${cfg.try}% ${cfg.bry}% ${cfg.bly}%`;
  return { value, css: `border-radius: ${value};` };
}

export interface ShadowLayer {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  opacity: number;
  inset: boolean;
}

export function hexWithAlpha(hex: string, opacity: number): string {
  const c = parseColor(hex) ?? { r: 17, g: 17, b: 17, a: 1 };
  const a = roundTo(clamp(opacity, 0, 1), 2);
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${a})`;
}

export function generateBoxShadowCss(layers: readonly ShadowLayer[]): { value: string; css: string } {
  if (layers.length === 0) return { value: 'none', css: 'box-shadow: none;' };
  const value = layers
    .map(
      (l) =>
        `${l.inset ? 'inset ' : ''}${l.x}px ${l.y}px ${l.blur}px ${l.spread}px ${hexWithAlpha(l.color, l.opacity)}`
    )
    .join(',\n  ');
  return { value: value.replace(/\n\s+/g, ' '), css: `box-shadow:\n  ${value};` };
}

export interface TextShadowLayer {
  x: number;
  y: number;
  blur: number;
  color: string;
  opacity: number;
}

export function generateTextShadowCss(layers: readonly TextShadowLayer[]): { value: string; css: string } {
  if (layers.length === 0) return { value: 'none', css: 'text-shadow: none;' };
  const value = layers
    .map((l) => `${l.x}px ${l.y}px ${l.blur}px ${hexWithAlpha(l.color, l.opacity)}`)
    .join(', ');
  return { value, css: `text-shadow: ${value};` };
}

export interface GlassmorphismConfig {
  tintHex: string;
  opacity: number; // 0-1
  blur: number; // px
  saturation: number; // %
  borderOpacity: number; // 0-1
  radius: number; // px
}

export function generateGlassmorphismCss(cfg: GlassmorphismConfig): string {
  const bg = hexWithAlpha(cfg.tintHex, cfg.opacity);
  const border = hexWithAlpha('#ffffff', cfg.borderOpacity);
  return [
    `background: ${bg};`,
    `backdrop-filter: blur(${cfg.blur}px) saturate(${cfg.saturation}%);`,
    `-webkit-backdrop-filter: blur(${cfg.blur}px) saturate(${cfg.saturation}%);`,
    `border: 1px solid ${border};`,
    `border-radius: ${cfg.radius}px;`,
    `box-shadow: 0 8px 32px rgba(0, 0, 0, 0.16);`
  ].join('\n');
}

export interface NeumorphismConfig {
  bgHex: string;
  distance: number;
  blur: number;
  intensity: number; // 0.05 - 0.5
  radius: number;
  shape: 'flat' | 'concave' | 'convex' | 'pressed';
}

function adjustChannel(c: number, delta: number): number {
  return Math.round(clamp(c * (1 + delta), 0, 255));
}

export function generateNeumorphismCss(cfg: NeumorphismConfig): {
  background: string;
  boxShadow: string;
  css: string;
} {
  const base = parseColor(cfg.bgHex) ?? { r: 224, g: 229, b: 236, a: 1 };
  const lightHex = formatHex({
    r: adjustChannel(base.r, cfg.intensity),
    g: adjustChannel(base.g, cfg.intensity),
    b: adjustChannel(base.b, cfg.intensity),
    a: 1
  });
  const darkHex = formatHex({
    r: adjustChannel(base.r, -cfg.intensity),
    g: adjustChannel(base.g, -cfg.intensity),
    b: adjustChannel(base.b, -cfg.intensity),
    a: 1
  });

  const d = cfg.distance;
  const b = cfg.blur;
  const inset = cfg.shape === 'pressed' ? 'inset ' : '';
  const boxShadow = `${inset}${d}px ${d}px ${b}px ${darkHex}, ${inset}-${d}px -${d}px ${b}px ${lightHex}`;

  let background = formatHex(base);
  if (cfg.shape === 'concave') {
    background = `linear-gradient(145deg, ${darkHex}, ${lightHex})`;
  } else if (cfg.shape === 'convex') {
    background = `linear-gradient(145deg, ${lightHex}, ${darkHex})`;
  }

  const css = [
    `border-radius: ${cfg.radius}px;`,
    `background: ${background};`,
    `box-shadow: ${boxShadow};`
  ].join('\n');

  return { background, boxShadow, css };
}

export interface NeoBrutalismConfig {
  bgHex: string;
  inkHex: string;
  borderWidth: number;
  offsetX: number;
  offsetY: number;
  radius: number;
  hoverLift: boolean;
}

export function generateNeoBrutalismCss(cfg: NeoBrutalismConfig): string {
  const lines = [
    `.nb-card {`,
    `  background-color: ${cfg.bgHex};`,
    `  color: ${cfg.inkHex};`,
    `  border: ${cfg.borderWidth}px solid ${cfg.inkHex};`,
    `  border-radius: ${cfg.radius}px;`,
    `  box-shadow: ${cfg.offsetX}px ${cfg.offsetY}px 0 ${cfg.inkHex};`,
    `  transition: transform 120ms ease, box-shadow 120ms ease;`,
    `}`
  ];
  if (cfg.hoverLift) {
    lines.push(
      `.nb-card:hover {`,
      `  transform: translate(-2px, -2px);`,
      `  box-shadow: ${cfg.offsetX + 2}px ${cfg.offsetY + 2}px 0 ${cfg.inkHex};`,
      `}`,
      `.nb-card:active {`,
      `  transform: translate(${Math.min(2, cfg.offsetX)}px, ${Math.min(2, cfg.offsetY)}px);`,
      `  box-shadow: none;`,
      `}`
    );
  }
  return lines.join('\n');
}

export interface CssButtonConfig {
  label: string;
  bgHex: string;
  bgEndHex: string;
  useGradient: boolean;
  textHex: string;
  borderHex: string;
  borderWidth: number;
  radius: number;
  paddingX: number;
  paddingY: number;
  fontSize: number;
  fontWeight: number;
  shadowX: number;
  shadowY: number;
  shadowBlur: number;
}

export function generateCssButtonCode(cfg: CssButtonConfig): { css: string; html: string } {
  const bg = cfg.useGradient
    ? `linear-gradient(135deg, ${cfg.bgHex}, ${cfg.bgEndHex})`
    : cfg.bgHex;
  const css = [
    `.jk-btn {`,
    `  display: inline-flex;`,
    `  align-items: center;`,
    `  justify-content: center;`,
    `  padding: ${cfg.paddingY}px ${cfg.paddingX}px;`,
    `  font-size: ${cfg.fontSize}px;`,
    `  font-weight: ${cfg.fontWeight};`,
    `  color: ${cfg.textHex};`,
    `  background: ${bg};`,
    `  border: ${cfg.borderWidth}px solid ${cfg.borderHex};`,
    `  border-radius: ${cfg.radius}px;`,
    `  box-shadow: ${cfg.shadowX}px ${cfg.shadowY}px ${cfg.shadowBlur}px ${cfg.borderHex};`,
    `  cursor: pointer;`,
    `  transition: transform 120ms ease, box-shadow 120ms ease;`,
    `}`,
    `.jk-btn:hover {`,
    `  transform: translate(-1px, -1px);`,
    `}`
  ].join('\n');
  const escapedLabel = cfg.label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return { css, html: `<button type="button" class="jk-btn">${escapedLabel}</button>` };
}

export interface BlobConfig {
  points: number;
  contrast: number; // 0-1
  seed: number;
  fillHex: string;
  endHex: string;
  useGradient: boolean;
  size: number;
}

function seededRandom(seed: number): () => number {
  let s = (seed | 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 100000) / 100000;
  };
}

export function generateBlobSvg(cfg: BlobConfig): {
  svg: string;
  pathData: string;
  cssClipPath: string;
} {
  const count = clamp(Math.round(cfg.points), 3, 20);
  const contrast = clamp(cfg.contrast, 0, 0.9);
  const rand = seededRandom(cfg.seed);
  const center = cfg.size / 2;
  const baseRadius = cfg.size * 0.36;

  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2;
    const jitter = 1 + (rand() * 2 - 1) * contrast * 0.55;
    const r = baseRadius * jitter;
    pts.push({
      x: roundTo(center + Math.cos(angle) * r, 2),
      y: roundTo(center + Math.sin(angle) * r, 2)
    });
  }

  // Smooth closed Catmull-Rom to cubic Bézier conversion
  const segments: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = pts[(i - 1 + count) % count];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % count];
    const p3 = pts[(i + 2) % count];
    const cp1x = roundTo(p1.x + (p2.x - p0.x) / 6, 2);
    const cp1y = roundTo(p1.y + (p2.y - p0.y) / 6, 2);
    const cp2x = roundTo(p2.x - (p3.x - p1.x) / 6, 2);
    const cp2y = roundTo(p2.y - (p3.y - p1.y) / 6, 2);
    if (i === 0) segments.push(`M ${p1.x} ${p1.y}`);
    segments.push(`C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`);
  }
  segments.push('Z');
  const pathData = segments.join(' ');

  const fillAttr = cfg.useGradient ? 'url(#blob-grad)' : cfg.fillHex;
  const defs = cfg.useGradient
    ? `<defs><linearGradient id="blob-grad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${cfg.fillHex}"/><stop offset="100%" stop-color="${cfg.endHex}"/></linearGradient></defs>`
    : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cfg.size} ${cfg.size}" width="${cfg.size}" height="${cfg.size}">${defs}<path d="${pathData}" fill="${fillAttr}"/></svg>`;
  const cssClipPath = `clip-path: path('${pathData}');`;
  return { svg, pathData, cssClipPath };
}

export interface GradientStop {
  id: string;
  color: string;
  position: number; // 0-100
}

export interface GradientConfig {
  type: 'linear' | 'radial' | 'conic';
  angle: number;
  repeating: boolean;
  radialShape: 'circle' | 'ellipse';
  posX: number;
  posY: number;
  stops: GradientStop[];
}

export function generateGradientCss(cfg: GradientConfig): { value: string; css: string } {
  const sorted = [...cfg.stops].sort((a, b) => a.position - b.position);
  const stopStr = sorted.map((s) => `${s.color} ${roundTo(s.position, 1)}%`).join(', ');
  const prefix = cfg.repeating ? 'repeating-' : '';
  let value = '';
  if (cfg.type === 'linear') {
    value = `${prefix}linear-gradient(${cfg.angle}deg, ${stopStr})`;
  } else if (cfg.type === 'radial') {
    value = `${prefix}radial-gradient(${cfg.radialShape} at ${cfg.posX}% ${cfg.posY}%, ${stopStr})`;
  } else {
    value = `${prefix}conic-gradient(from ${cfg.angle}deg at ${cfg.posX}% ${cfg.posY}%, ${stopStr})`;
  }
  return { value, css: `background-image: ${value};` };
}

export interface MeshNode {
  id: string;
  x: number; // 0-100
  y: number; // 0-100
  color: string;
  spread: number; // 20-85
}

export function generateMeshGradient(baseHex: string, nodes: readonly MeshNode[]): {
  backgroundColor: string;
  backgroundImage: string;
  css: string;
  svg: string;
} {
  const layers = nodes.map(
    (n) => `radial-gradient(at ${n.x}% ${n.y}%, ${n.color} 0px, transparent ${n.spread}%)`
  );
  const backgroundImage = layers.join(',\n  ');
  const css = `background-color: ${baseHex};\nbackground-image:\n  ${backgroundImage};`;

  const circles = nodes
    .map(
      (n) =>
        `<circle cx="${n.x * 8}" cy="${n.y * 6}" r="${n.spread * 4.2}" fill="${n.color}" fill-opacity="0.88"/>`
    )
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600"><defs><filter id="mesh-blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="85"/></filter></defs><rect width="800" height="600" fill="${baseHex}"/><g filter="url(#mesh-blur)">${circles}</g></svg>`;

  return {
    backgroundColor: baseHex,
    backgroundImage: layers.join(', '),
    css,
    svg
  };
}

export type CssPatternKind = 'dots' | 'grid' | 'diagonal-stripes' | 'checkerboard' | 'isometric';

export interface CssPatternConfig {
  kind: CssPatternKind;
  bgHex: string;
  fgHex: string;
  size: number;
  opacity: number;
}

export function generateCssPattern(cfg: CssPatternConfig): {
  backgroundColor: string;
  backgroundImage: string;
  backgroundSize: string;
  backgroundPosition?: string;
  css: string;
} {
  const fg = hexWithAlpha(cfg.fgHex, cfg.opacity);
  const s = clamp(cfg.size, 6, 120);
  let backgroundImage = '';
  let backgroundSize = `${s}px ${s}px`;
  let backgroundPosition = '0 0';

  switch (cfg.kind) {
    case 'dots':
      backgroundImage = `radial-gradient(${fg} 18%, transparent 19%)`;
      break;
    case 'grid':
      backgroundImage = `linear-gradient(to right, ${fg} 1.5px, transparent 1.5px), linear-gradient(to bottom, ${fg} 1.5px, transparent 1.5px)`;
      break;
    case 'diagonal-stripes':
      backgroundImage = `repeating-linear-gradient(45deg, ${fg}, ${fg} ${Math.max(2, Math.round(s / 4))}px, transparent ${Math.max(2, Math.round(s / 4))}px, transparent ${s}px)`;
      backgroundSize = 'auto';
      break;
    case 'checkerboard':
      backgroundImage = `linear-gradient(45deg, ${fg} 25%, transparent 25%), linear-gradient(-45deg, ${fg} 25%, transparent 25%), linear-gradient(45deg, transparent 75%, ${fg} 75%), linear-gradient(-45deg, transparent 75%, ${fg} 75%)`;
      backgroundPosition = `0 0, 0 ${s / 2}px, ${s / 2}px -${s / 2}px, -${s / 2}px 0`;
      break;
    case 'isometric':
      backgroundImage = `linear-gradient(30deg, ${fg} 12%, transparent 12.5%, transparent 87%, ${fg} 87.5%, ${fg}), linear-gradient(150deg, ${fg} 12%, transparent 12.5%, transparent 87%, ${fg} 87.5%, ${fg}), linear-gradient(60deg, ${hexWithAlpha(cfg.fgHex, cfg.opacity * 0.55)} 25%, transparent 25.5%, transparent 75%, ${hexWithAlpha(cfg.fgHex, cfg.opacity * 0.55)} 75%)`;
      backgroundSize = `${s}px ${Math.round(s * 1.75)}px`;
      break;
  }

  const lines = [
    `background-color: ${cfg.bgHex};`,
    `background-image: ${backgroundImage};`,
    `background-size: ${backgroundSize};`
  ];
  if (backgroundPosition !== '0 0') {
    lines.push(`background-position: ${backgroundPosition};`);
  }

  return {
    backgroundColor: cfg.bgHex,
    backgroundImage,
    backgroundSize,
    backgroundPosition,
    css: lines.join('\n')
  };
}

export type SvgPatternKind = 'polka' | 'stripes' | 'crosshatch' | 'waves' | 'triangles' | 'hexagons';

export interface SvgPatternConfig {
  kind: SvgPatternKind;
  bgHex: string;
  fgHex: string;
  tileSize: number;
  strokeWidth: number;
  opacity: number;
}

export function generateSvgPattern(cfg: SvgPatternConfig): {
  svg: string;
  css: string;
  dataUri: string;
} {
  const s = clamp(cfg.tileSize, 12, 160);
  const h = s / 2;
  const sw = clamp(cfg.strokeWidth, 1, 16);
  let shape = '';
  switch (cfg.kind) {
    case 'polka':
      shape = `<circle cx="${h}" cy="${h}" r="${roundTo(s * 0.18, 2)}" fill="${cfg.fgHex}" fill-opacity="${cfg.opacity}"/>`;
      break;
    case 'stripes':
      shape = `<path d="M 0 ${h} L ${s} ${h}" stroke="${cfg.fgHex}" stroke-width="${sw}" stroke-opacity="${cfg.opacity}"/>`;
      break;
    case 'crosshatch':
      shape = `<path d="M 0 0 L ${s} ${s} M ${s} 0 L 0 ${s}" stroke="${cfg.fgHex}" stroke-width="${sw}" stroke-opacity="${cfg.opacity}"/>`;
      break;
    case 'waves':
      shape = `<path d="M 0 ${h} Q ${s * 0.25} 0 ${h} ${h} T ${s} ${h}" fill="none" stroke="${cfg.fgHex}" stroke-width="${sw}" stroke-opacity="${cfg.opacity}"/>`;
      break;
    case 'triangles':
      shape = `<polygon points="${h},${sw} ${s - sw},${s - sw} ${sw},${s - sw}" fill="none" stroke="${cfg.fgHex}" stroke-width="${sw}" stroke-opacity="${cfg.opacity}"/>`;
      break;
    case 'hexagons':
      shape = `<polygon points="${h},2 ${s - 2},${s * 0.28} ${s - 2},${s * 0.72} ${h},${s - 2} 2,${s * 0.72} 2,${s * 0.28}" fill="none" stroke="${cfg.fgHex}" stroke-width="${sw}" stroke-opacity="${cfg.opacity}"/>`;
      break;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}"><rect width="${s}" height="${s}" fill="${cfg.bgHex}"/>${shape}</svg>`;
  const dataUri = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  const css = `background-color: ${cfg.bgHex};\nbackground-image: url("${dataUri}");\nbackground-repeat: repeat;`;
  return { svg, css, dataUri };
}

export interface CssNoiseConfig {
  bgHex: string;
  baseFrequency: number; // 0.2 - 1.5
  numOctaves: number; // 1 - 6
  opacity: number; // 0.02 - 0.5
  monochrome: boolean;
}

export function generateCssNoise(cfg: CssNoiseConfig): {
  svg: string;
  dataUri: string;
  css: string;
} {
  const freq = roundTo(clamp(cfg.baseFrequency, 0.05, 2), 2);
  const oct = clamp(Math.round(cfg.numOctaves), 1, 6);
  const desat = cfg.monochrome ? `<feColorMatrix type="saturate" values="0"/>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="${oct}" stitchTiles="stitch"/>${desat}</filter><rect width="100%" height="100%" filter="url(#n)" opacity="${roundTo(cfg.opacity, 2)}"/></svg>`;
  const dataUri = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  const css = [
    `background-color: ${cfg.bgHex};`,
    `background-image: url("${dataUri}");`,
    `background-repeat: repeat;`
  ].join('\n');
  return { svg, dataUri, css };
}

export interface NoiseBitmapConfig {
  bgHex: string;
  tintHex: string;
  intensity: number; // 0-1
  scale: number; // 1-8
  monochrome: boolean;
  seed: number;
}

export function generateNoiseBitmap(width: number, height: number, cfg: NoiseBitmapConfig): Uint8ClampedArray {
  const w = clamp(Math.round(width), 16, 1024);
  const h = clamp(Math.round(height), 16, 1024);
  const out = new Uint8ClampedArray(w * h * 4);
  const bg = parseColor(cfg.bgHex) ?? { r: 244, g: 240, b: 232, a: 1 };
  const tint = parseColor(cfg.tintHex) ?? { r: 17, g: 17, b: 17, a: 1 };
  const rand = seededRandom(cfg.seed);
  const step = clamp(Math.round(cfg.scale), 1, 16);
  const cols = Math.ceil(w / step);
  const rows = Math.ceil(h / step);
  const gridR = new Float32Array(cols * rows);
  const gridG = new Float32Array(cols * rows);
  const gridB = new Float32Array(cols * rows);

  for (let i = 0; i < cols * rows; i += 1) {
    if (cfg.monochrome) {
      const n = rand();
      gridR[i] = n;
      gridG[i] = n;
      gridB[i] = n;
    } else {
      gridR[i] = rand();
      gridG[i] = rand();
      gridB[i] = rand();
    }
  }

  const strength = clamp(cfg.intensity, 0, 1);
  for (let y = 0; y < h; y += 1) {
    const gy = Math.floor(y / step);
    for (let x = 0; x < w; x += 1) {
      const gx = Math.floor(x / step);
      const gi = gy * cols + gx;
      const idx = (y * w + x) * 4;
      const nr = (gridR[gi] - 0.5) * 2 * strength;
      const ng = (gridG[gi] - 0.5) * 2 * strength;
      const nb = (gridB[gi] - 0.5) * 2 * strength;
      out[idx] = Math.round(clamp(bg.r + nr * (tint.r - bg.r + (tint.r === bg.r ? 90 : 0)), 0, 255));
      out[idx + 1] = Math.round(clamp(bg.g + ng * (tint.g - bg.g + (tint.g === bg.g ? 90 : 0)), 0, 255));
      out[idx + 2] = Math.round(clamp(bg.b + nb * (tint.b - bg.b + (tint.b === bg.b ? 90 : 0)), 0, 255));
      out[idx + 3] = 255;
    }
  }
  return out;
}

export interface BackgroundLayerConfig {
  baseHex: string;
  enableGradient: boolean;
  gradStartHex: string;
  gradEndHex: string;
  gradAngle: number;
  enablePattern: boolean;
  patternKind: CssPatternKind;
  patternHex: string;
  patternSize: number;
  patternOpacity: number;
  enableNoise: boolean;
  noiseOpacity: number;
}

export function generateLayeredBackgroundCss(cfg: BackgroundLayerConfig): {
  backgroundColor: string;
  backgroundImage: string;
  backgroundSize: string;
  css: string;
} {
  const images: string[] = [];
  const sizes: string[] = [];

  if (cfg.enableNoise) {
    const noise = generateCssNoise({
      bgHex: cfg.baseHex,
      baseFrequency: 0.75,
      numOctaves: 3,
      opacity: cfg.noiseOpacity,
      monochrome: true
    });
    images.push(`url("${noise.dataUri}")`);
    sizes.push('200px 200px');
  }
  if (cfg.enablePattern) {
    const pat = generateCssPattern({
      kind: cfg.patternKind,
      bgHex: 'transparent',
      fgHex: cfg.patternHex,
      size: cfg.patternSize,
      opacity: cfg.patternOpacity
    });
    images.push(pat.backgroundImage);
    sizes.push(pat.backgroundSize);
  }
  if (cfg.enableGradient) {
    images.push(`linear-gradient(${cfg.gradAngle}deg, ${cfg.gradStartHex}, ${cfg.gradEndHex})`);
    sizes.push('100% 100%');
  }

  const backgroundImage = images.length > 0 ? images.join(', ') : 'none';
  const backgroundSize = sizes.length > 0 ? sizes.join(', ') : 'auto';
  const css = [
    `background-color: ${cfg.baseHex};`,
    `background-image: ${backgroundImage};`,
    `background-size: ${backgroundSize};`
  ].join('\n');

  return { backgroundColor: cfg.baseHex, backgroundImage, backgroundSize, css };
}

// ---------------------------------------------------------------------------
// 3. Typography & Layout Calculators
// ---------------------------------------------------------------------------

export interface ClampConfig {
  minSizePx: number;
  maxSizePx: number;
  minViewportPx: number;
  maxViewportPx: number;
  rootFontSizePx: number;
  unit: 'rem' | 'px';
}

export interface ClampResult {
  expression: string;
  cssProperty: string;
  slopeVw: number;
  interceptRem: number;
  samples: Array<{ viewportPx: number; computedPx: number }>;
  error?: string;
}

export function calculateClamp(cfg: ClampConfig): ClampResult {
  const root = clamp(cfg.rootFontSizePx || 16, 8, 64);
  if (cfg.maxViewportPx <= cfg.minViewportPx) {
    return {
      expression: 'clamp(1rem, 2vw, 2rem)',
      cssProperty: 'font-size: clamp(1rem, 2vw, 2rem);',
      slopeVw: 0,
      interceptRem: 0,
      samples: [],
      error: 'Max viewport width must be greater than min viewport width.'
    };
  }
  const slope = (cfg.maxSizePx - cfg.minSizePx) / (cfg.maxViewportPx - cfg.minViewportPx);
  const slopeVw = roundTo(slope * 100, 4);
  const interceptPx = cfg.minSizePx - slope * cfg.minViewportPx;
  const interceptRem = roundTo(interceptPx / root, 4);

  const minVal = cfg.unit === 'rem' ? `${roundTo(cfg.minSizePx / root, 4)}rem` : `${roundTo(cfg.minSizePx, 2)}px`;
  const maxVal = cfg.unit === 'rem' ? `${roundTo(cfg.maxSizePx / root, 4)}rem` : `${roundTo(cfg.maxSizePx, 2)}px`;
  const midSign = interceptRem >= 0 ? '+' : '-';
  const midAbs = cfg.unit === 'rem' ? `${Math.abs(interceptRem)}rem` : `${roundTo(Math.abs(interceptPx), 2)}px`;
  const preferred = `${midAbs} ${midSign} ${slopeVw}vw`;
  const expression = `clamp(${minVal}, ${preferred}, ${maxVal})`;

  const viewports = [320, 480, 768, 1024, 1280, 1440, 1920];
  const lo = Math.min(cfg.minSizePx, cfg.maxSizePx);
  const hi = Math.max(cfg.minSizePx, cfg.maxSizePx);
  const samples = viewports.map((vp) => ({
    viewportPx: vp,
    computedPx: roundTo(clamp(interceptPx + slope * vp, lo, hi), 2)
  }));

  return {
    expression,
    cssProperty: `font-size: ${expression};`,
    slopeVw,
    interceptRem,
    samples
  };
}

export interface PxRemConversion {
  px: number;
  rem: number;
  em: number;
  pt: number;
  percent: number;
}

export function convertPxRem(value: number, fromUnit: 'px' | 'rem' | 'em' | 'pt' | '%', rootPx = 16): PxRemConversion {
  const root = clamp(rootPx || 16, 4, 128);
  let px = value;
  if (fromUnit === 'rem' || fromUnit === 'em') px = value * root;
  else if (fromUnit === 'pt') px = (value * 96) / 72;
  else if (fromUnit === '%') px = (value / 100) * root;

  return {
    px: roundTo(px, 3),
    rem: roundTo(px / root, 4),
    em: roundTo(px / root, 4),
    pt: roundTo((px * 72) / 96, 3),
    percent: roundTo((px / root) * 100, 2)
  };
}

export function convertCssPxValuesToRem(cssText: string, rootPx = 16): string {
  const root = clamp(rootPx || 16, 4, 128);
  return cssText.replace(/(-?\d*\.?\d+)px\b/g, (_, numStr: string) => {
    const px = parseFloat(numStr);
    if (Math.abs(px) <= 1) return `${px}px`;
    return `${roundTo(px / root, 4)}rem`;
  });
}

export interface ResponsiveFontStep {
  name: string;
  mobilePx: number;
  tabletPx: number;
  desktopPx: number;
  lineHeight: number;
  clampCss: string;
}

export function calculateResponsiveFontScale(
  baseMobilePx: number,
  baseDesktopPx: number,
  scaleRatio: number,
  rootPx = 16
): { steps: ResponsiveFontStep[]; css: string } {
  const names = ['body', 'h5', 'h4', 'h3', 'h2', 'h1'];
  const steps: ResponsiveFontStep[] = names.map((name, idx) => {
    const mobilePx = roundTo(baseMobilePx * scaleRatio ** idx, 1);
    const desktopPx = roundTo(baseDesktopPx * scaleRatio ** idx, 1);
    const tabletPx = roundTo((mobilePx + desktopPx) / 2, 1);
    const lineHeight = idx === 0 ? 1.6 : idx <= 2 ? 1.35 : 1.15;
    const clampRes = calculateClamp({
      minSizePx: mobilePx,
      maxSizePx: desktopPx,
      minViewportPx: 375,
      maxViewportPx: 1440,
      rootFontSizePx: rootPx,
      unit: 'rem'
    });
    return {
      name,
      mobilePx,
      tabletPx,
      desktopPx,
      lineHeight,
      clampCss: clampRes.expression
    };
  });

  const css = [
    ':root {',
    ...steps.map((s) => `  --text-${s.name}: ${s.clampCss};`),
    '}'
  ].join('\n');

  return { steps: steps.reverse(), css };
}

export const TYPE_SCALE_RATIOS: ReadonlyArray<{ label: string; value: number }> = [
  { label: 'Minor Second (1.067)', value: 1.067 },
  { label: 'Major Second (1.125)', value: 1.125 },
  { label: 'Minor Third (1.200)', value: 1.2 },
  { label: 'Major Third (1.250)', value: 1.25 },
  { label: 'Perfect Fourth (1.333)', value: 1.333 },
  { label: 'Augmented Fourth (1.414)', value: 1.414 },
  { label: 'Perfect Fifth (1.500)', value: 1.5 },
  { label: 'Golden Ratio (1.618)', value: 1.618 }
];

export interface TypeScaleStep {
  token: string;
  step: number;
  px: number;
  rem: number;
}

export function calculateTypeScale(
  basePx: number,
  ratio: number,
  stepsUp = 5,
  stepsDown = 2,
  rootPx = 16
): { items: TypeScaleStep[]; css: string } {
  const items: TypeScaleStep[] = [];
  const up = clamp(Math.round(stepsUp), 1, 10);
  const down = clamp(Math.round(stepsDown), 0, 5);
  for (let i = up; i >= -down; i -= 1) {
    const px = roundTo(basePx * ratio ** i, 2);
    const rem = roundTo(px / rootPx, 4);
    const token =
      i === 0 ? 'base' : i > 0 ? `step-${i}` : `step-n${Math.abs(i)}`;
    items.push({ token, step: i, px, rem });
  }
  const css = [
    ':root {',
    ...items.map((it) => `  --font-${it.token}: ${it.rem}rem; /* ${it.px}px */`),
    '}'
  ].join('\n');
  return { items, css };
}

export const PHI = (1 + Math.sqrt(5)) / 2;

export interface GoldenRatioResult {
  major: number;
  minor: number;
  total: number;
  majorPercent: number;
  minorPercent: number;
  sequenceUp: number[];
  sequenceDown: number[];
}

export function calculateGoldenRatio(input: number, mode: 'total' | 'major' | 'minor' = 'total'): GoldenRatioResult {
  const val = Math.max(0.01, Number.isFinite(input) ? input : 1000);
  let total = val;
  let major = val / PHI;
  let minor = val - major;

  if (mode === 'major') {
    major = val;
    minor = val / PHI;
    total = major + minor;
  } else if (mode === 'minor') {
    minor = val;
    major = val * PHI;
    total = major + minor;
  }

  const sequenceUp = [1, 2, 3, 4].map((k) => roundTo(major * PHI ** k, 2));
  const sequenceDown = [1, 2, 3, 4].map((k) => roundTo(minor / PHI ** k, 2));

  return {
    major: roundTo(major, 2),
    minor: roundTo(minor, 2),
    total: roundTo(total, 2),
    majorPercent: roundTo((major / total) * 100, 2),
    minorPercent: roundTo((minor / total) * 100, 2),
    sequenceUp,
    sequenceDown
  };
}

export interface GridCalculatorConfig {
  containerWidth: number;
  columns: number;
  gutter: number;
  margin: number;
}

export interface GridCalculatorResult {
  contentWidth: number;
  totalGutters: number;
  columnWidth: number;
  spans: Array<{ cols: number; widthPx: number }>;
  css: string;
}

export function calculateGridLayout(cfg: GridCalculatorConfig): GridCalculatorResult {
  const cols = clamp(Math.round(cfg.columns), 1, 24);
  const gutter = Math.max(0, cfg.gutter);
  const margin = Math.max(0, cfg.margin);
  const contentWidth = Math.max(0, cfg.containerWidth - margin * 2);
  const totalGutters = gutter * (cols - 1);
  const columnWidth = Math.max(0, (contentWidth - totalGutters) / cols);

  const spans = Array.from({ length: cols }, (_, i) => {
    const c = i + 1;
    return {
      cols: c,
      widthPx: roundTo(c * columnWidth + (c - 1) * gutter, 2)
    };
  });

  const css = [
    `.grid-layout {`,
    `  display: grid;`,
    `  max-width: ${cfg.containerWidth}px;`,
    `  margin-inline: auto;`,
    `  padding-inline: ${margin}px;`,
    `  grid-template-columns: repeat(${cols}, minmax(0, 1fr));`,
    `  gap: ${gutter}px;`,
    `}`
  ].join('\n');

  return {
    contentWidth: roundTo(contentWidth, 2),
    totalGutters: roundTo(totalGutters, 2),
    columnWidth: roundTo(columnWidth, 2),
    spans,
    css
  };
}

export interface SpacingStep {
  token: string;
  px: number;
  rem: number;
}

export function calculateSpacingScale(
  baseUnitPx: number,
  progression: 'linear' | 'geometric' | 'fibonacci' | 'tailwind',
  steps = 10,
  rootPx = 16
): { items: SpacingStep[]; css: string } {
  const count = clamp(Math.round(steps), 3, 16);
  const base = clamp(baseUnitPx, 1, 32);
  const items: SpacingStep[] = [];

  if (progression === 'tailwind') {
    const mults = [0.5, 1, 1.5, 2, 3, 4, 6, 8, 10, 12, 16, 20];
    for (let i = 0; i < Math.min(count, mults.length); i += 1) {
      const m = mults[i];
      const px = roundTo(base * m, 2);
      items.push({ token: String(m).replace('.', '_'), px, rem: roundTo(px / rootPx, 4) });
    }
  } else if (progression === 'fibonacci') {
    let a = 1;
    let b = 1;
    for (let i = 0; i < count; i += 1) {
      const mult = i === 0 ? 1 : b;
      const px = roundTo(base * mult, 2);
      items.push({ token: String(i + 1), px, rem: roundTo(px / rootPx, 4) });
      if (i > 0) {
        const next = a + b;
        a = b;
        b = next;
      }
    }
  } else if (progression === 'geometric') {
    for (let i = 0; i < count; i += 1) {
      const px = roundTo(base * 2 ** (i * 0.5), 2);
      items.push({ token: String(i + 1), px, rem: roundTo(px / rootPx, 4) });
    }
  } else {
    for (let i = 1; i <= count; i += 1) {
      const px = roundTo(base * i, 2);
      items.push({ token: String(i), px, rem: roundTo(px / rootPx, 4) });
    }
  }

  const css = [
    ':root {',
    ...items.map((it) => `  --space-${it.token}: ${it.rem}rem; /* ${it.px}px */`),
    '}'
  ].join('\n');
  return { items, css };
}

export interface ViewportCalculation {
  pxWidth: number;
  pxHeight: number;
  vwToPx: number;
  vhToPx: number;
  pxToVw: number;
  pxToVh: number;
  vminToPx: number;
  vmaxToPx: number;
}

export function calculateViewportUnits(
  viewportWidth: number,
  viewportHeight: number,
  unitValue: number,
  pxInput: number
): ViewportCalculation {
  const w = Math.max(1, viewportWidth);
  const h = Math.max(1, viewportHeight);
  const vmin = Math.min(w, h);
  const vmax = Math.max(w, h);
  return {
    pxWidth: w,
    pxHeight: h,
    vwToPx: roundTo((unitValue / 100) * w, 2),
    vhToPx: roundTo((unitValue / 100) * h, 2),
    pxToVw: roundTo((pxInput / w) * 100, 4),
    pxToVh: roundTo((pxInput / h) * 100, 4),
    vminToPx: roundTo((unitValue / 100) * vmin, 2),
    vmaxToPx: roundTo((unitValue / 100) * vmax, 2)
  };
}

export interface FontPairingItem {
  id: string;
  name: string;
  mood: 'neo-brutalist' | 'editorial' | 'technical' | 'minimal' | 'classic';
  headingFont: string;
  bodyFont: string;
  monoFont: string;
  headingWeight: number;
  notes: string;
  css: string;
}

export const LOCAL_FONT_PAIRINGS: readonly FontPairingItem[] = [
  {
    id: 'jellykit-brutal',
    name: 'Space Grotesk + Noto Sans',
    mood: 'neo-brutalist',
    headingFont: "'Space Grotesk Variable', system-ui, sans-serif",
    bodyFont: "'Noto Sans Variable', system-ui, sans-serif",
    monoFont: "'JetBrains Mono Variable', ui-monospace, monospace",
    headingWeight: 800,
    notes: 'Self-hosted bundled pairing with tight geometric display headings and crisp UI legibility.',
    css: `--font-heading: 'Space Grotesk Variable', system-ui, sans-serif;\n--font-body: 'Noto Sans Variable', system-ui, sans-serif;\n--font-mono: 'JetBrains Mono Variable', ui-monospace, monospace;`
  },
  {
    id: 'editorial-serif',
    name: 'Georgia + System Sans',
    mood: 'editorial',
    headingFont: "Georgia, 'Times New Roman', serif",
    bodyFont: "system-ui, -apple-system, 'Segoe UI', sans-serif",
    monoFont: "ui-monospace, SFMono-Regular, Menlo, monospace",
    headingWeight: 700,
    notes: 'High-contrast magazine serif headlines anchored by clean native OS sans body copy.',
    css: `--font-heading: Georgia, 'Times New Roman', serif;\n--font-body: system-ui, -apple-system, 'Segoe UI', sans-serif;`
  },
  {
    id: 'dev-docs',
    name: 'JetBrains Mono + Space Grotesk',
    mood: 'technical',
    headingFont: "'JetBrains Mono Variable', ui-monospace, monospace",
    bodyFont: "'Space Grotesk Variable', system-ui, sans-serif",
    monoFont: "'JetBrains Mono Variable', ui-monospace, monospace",
    headingWeight: 700,
    notes: 'Command-line precision for developer documentation, dashboards, and changelogs.',
    css: `--font-heading: 'JetBrains Mono Variable', ui-monospace, monospace;\n--font-body: 'Space Grotesk Variable', system-ui, sans-serif;`
  },
  {
    id: 'swiss-minimal',
    name: 'Helvetica Neue / Arial + System UI',
    mood: 'minimal',
    headingFont: "'Helvetica Neue', Arial, sans-serif",
    bodyFont: "system-ui, -apple-system, BlinkMacSystemFont, sans-serif",
    monoFont: "ui-monospace, Menlo, Consolas, monospace",
    headingWeight: 700,
    notes: 'Neutral Swiss grid typography using zero external font downloads.',
    css: `--font-heading: 'Helvetica Neue', Arial, sans-serif;\n--font-body: system-ui, -apple-system, BlinkMacSystemFont, sans-serif;`
  },
  {
    id: 'book-classic',
    name: 'Palatino + Charter / Georgia',
    mood: 'classic',
    headingFont: "'Palatino Linotype', 'Book Antiqua', Palatino, serif",
    bodyFont: "Charter, Georgia, serif",
    monoFont: "ui-monospace, SFMono-Regular, monospace",
    headingWeight: 700,
    notes: 'Warm literary serif pairing built for long-form essays and print stylesheets.',
    css: `--font-heading: 'Palatino Linotype', 'Book Antiqua', Palatino, serif;\n--font-body: Charter, Georgia, serif;`
  }
];

// Local SFNT OpenType / TrueType / WOFF1 Binary Parser
export interface FontTableEntry {
  tag: string;
  checksum: number;
  offset: number;
  length: number;
  compLength?: number;
}

export interface FontInspectionReport {
  fileName: string;
  fileSize: number;
  container: 'TTF' | 'OTF' | 'WOFF' | 'TTC' | 'Unknown';
  sfntVersionHex: string;
  numTables: number;
  tables: FontTableEntry[];
  unitsPerEm: number | null;
  numGlyphs: number | null;
  ascender: number | null;
  descender: number | null;
  lineGap: number | null;
  weightClass: number | null;
  widthClass: number | null;
  bbox: { xMin: number; yMin: number; xMax: number; yMax: number } | null;
  names: Record<string, string>;
  error?: string;
}

const NAME_ID_LABELS: Record<number, string> = {
  0: 'copyright',
  1: 'fontFamily',
  2: 'fontSubfamily',
  3: 'uniqueId',
  4: 'fullName',
  5: 'version',
  6: 'postScriptName',
  7: 'trademark',
  8: 'manufacturer',
  9: 'designer',
  10: 'description',
  13: 'license',
  16: 'typographicFamily',
  17: 'typographicSubfamily'
};

function readTag(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3)
  );
}

function decodeUtf16Be(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
  }
  return out;
}

function decodeLatin1(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

export function parseFontBuffer(buffer: Uint8Array, fileName = 'font.ttf'): FontInspectionReport {
  const baseReport: FontInspectionReport = {
    fileName,
    fileSize: buffer.byteLength,
    container: 'Unknown',
    sfntVersionHex: '0x00000000',
    numTables: 0,
    tables: [],
    unitsPerEm: null,
    numGlyphs: null,
    ascender: null,
    descender: null,
    lineGap: null,
    weightClass: null,
    widthClass: null,
    bbox: null,
    names: {}
  };

  if (buffer.byteLength < 12) {
    return { ...baseReport, error: 'File is too small to be a valid SFNT or WOFF font.' };
  }

  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const sig = view.getUint32(0, false);
  const sigTag = readTag(view, 0);

  let sfntOffset = 0;
  let isWoff = false;

  if (sigTag === 'wOFF') {
    isWoff = true;
    baseReport.container = 'WOFF';
    if (buffer.byteLength < 44) {
      return { ...baseReport, error: 'Truncated WOFF header.' };
    }
    const flavor = view.getUint32(4, false);
    baseReport.sfntVersionHex = `0x${flavor.toString(16).padStart(8, '0')}`;
    baseReport.numTables = view.getUint16(12, false);
  } else if (sigTag === 'ttcf') {
    baseReport.container = 'TTC';
    if (buffer.byteLength < 16) return { ...baseReport, error: 'Truncated TTC header.' };
    const numFonts = view.getUint32(8, false);
    if (numFonts === 0 || buffer.byteLength < 16) {
      return { ...baseReport, error: 'Empty TrueType collection.' };
    }
    sfntOffset = view.getUint32(12, false);
  } else if (sig === 0x00010000 || sigTag === 'true') {
    baseReport.container = 'TTF';
  } else if (sigTag === 'OTTO') {
    baseReport.container = 'OTF';
  } else if (sigTag === 'wOF2') {
    return {
      ...baseReport,
      sfntVersionHex: 'wOF2',
      error: 'WOFF2 uses Brotli stream compression; convert to TTF/OTF/WOFF1 for full table inspection.'
    };
  } else {
    return {
      ...baseReport,
      sfntVersionHex: `0x${sig.toString(16).padStart(8, '0')}`,
      error: `Unrecognized font signature (${sigTag}). Expected TTF, OTF, TTC, or WOFF1.`
    };
  }

  const tableMap = new Map<string, Uint8Array>();

  if (isWoff) {
    const numTables = baseReport.numTables;
    const dirEnd = 44 + numTables * 20;
    if (buffer.byteLength < dirEnd) {
      return { ...baseReport, error: 'Truncated WOFF table directory.' };
    }
    for (let i = 0; i < numTables; i += 1) {
      const off = 44 + i * 20;
      const tag = readTag(view, off);
      const offset = view.getUint32(off + 4, false);
      const compLength = view.getUint32(off + 8, false);
      const origLength = view.getUint32(off + 12, false);
      const checksum = view.getUint32(off + 16, false);
      baseReport.tables.push({ tag, offset, length: origLength, compLength, checksum });
      if (offset + compLength <= buffer.byteLength) {
        const slice = buffer.subarray(offset, offset + compLength);
        try {
          const raw = compLength < origLength ? unzlibSync(slice) : slice;
          tableMap.set(tag, raw);
        } catch {
          // Leave table unparsed if corrupt zlib stream
        }
      }
    }
  } else {
    if (sfntOffset + 12 > buffer.byteLength) {
      return { ...baseReport, error: 'Invalid SFNT offset.' };
    }
    const sfntVer = view.getUint32(sfntOffset, false);
    baseReport.sfntVersionHex = `0x${sfntVer.toString(16).padStart(8, '0')}`;
    const numTables = view.getUint16(sfntOffset + 4, false);
    baseReport.numTables = numTables;
    const dirStart = sfntOffset + 12;
    if (dirStart + numTables * 16 > buffer.byteLength) {
      return { ...baseReport, error: 'Truncated SFNT table directory.' };
    }
    for (let i = 0; i < numTables; i += 1) {
      const off = dirStart + i * 16;
      const tag = readTag(view, off);
      const checksum = view.getUint32(off + 4, false);
      const offset = view.getUint32(off + 8, false);
      const length = view.getUint32(off + 12, false);
      baseReport.tables.push({ tag, checksum, offset, length });
      if (offset + length <= buffer.byteLength) {
        tableMap.set(tag, buffer.subarray(offset, offset + length));
      }
    }
  }

  const head = tableMap.get('head');
  if (head && head.byteLength >= 44) {
    const hv = new DataView(head.buffer, head.byteOffset, head.byteLength);
    baseReport.unitsPerEm = hv.getUint16(18, false);
    baseReport.bbox = {
      xMin: hv.getInt16(36, false),
      yMin: hv.getInt16(38, false),
      xMax: hv.getInt16(40, false),
      yMax: hv.getInt16(42, false)
    };
  }

  const hhea = tableMap.get('hhea');
  if (hhea && hhea.byteLength >= 10) {
    const hv = new DataView(hhea.buffer, hhea.byteOffset, hhea.byteLength);
    baseReport.ascender = hv.getInt16(4, false);
    baseReport.descender = hv.getInt16(6, false);
    baseReport.lineGap = hv.getInt16(8, false);
  }

  const maxp = tableMap.get('maxp');
  if (maxp && maxp.byteLength >= 6) {
    const mv = new DataView(maxp.buffer, maxp.byteOffset, maxp.byteLength);
    baseReport.numGlyphs = mv.getUint16(4, false);
  }

  const os2 = tableMap.get('OS/2');
  if (os2 && os2.byteLength >= 8) {
    const ov = new DataView(os2.buffer, os2.byteOffset, os2.byteLength);
    baseReport.weightClass = ov.getUint16(4, false);
    baseReport.widthClass = ov.getUint16(6, false);
  }

  const name = tableMap.get('name');
  if (name && name.byteLength >= 6) {
    const nv = new DataView(name.buffer, name.byteOffset, name.byteLength);
    const count = nv.getUint16(2, false);
    const stringOffset = nv.getUint16(4, false);
    for (let i = 0; i < count; i += 1) {
      const recOff = 6 + i * 12;
      if (recOff + 12 > name.byteLength) break;
      const platformId = nv.getUint16(recOff, false);
      const nameId = nv.getUint16(recOff + 6, false);
      const len = nv.getUint16(recOff + 8, false);
      const off = nv.getUint16(recOff + 10, false);
      const label = NAME_ID_LABELS[nameId];
      if (!label) continue;
      const absStart = stringOffset + off;
      if (absStart + len > name.byteLength) continue;
      const strBytes = name.subarray(absStart, absStart + len);
      const decoded = platformId === 3 || platformId === 0 ? decodeUtf16Be(strBytes) : decodeLatin1(strBytes);
      if (decoded && (!baseReport.names[label] || platformId === 3)) {
        baseReport.names[label] = decoded.replace(/\0/g, '');
      }
    }
  }

  return baseReport;
}

export function createSampleSfntFont(): Uint8Array {
  // Construct a minimal, valid binary SFNT TTF header + head, hhea, maxp, OS/2, name tables
  const encodeUtf16Be = (str: string): Uint8Array => {
    const out = new Uint8Array(str.length * 2);
    for (let i = 0; i < str.length; i += 1) {
      const code = str.charCodeAt(i);
      out[i * 2] = (code >> 8) & 0xff;
      out[i * 2 + 1] = code & 0xff;
    }
    return out;
  };

  const head = new Uint8Array(54);
  const headV = new DataView(head.buffer);
  headV.setUint32(0, 0x00010000, false);
  headV.setUint16(18, 1000, false); // unitsPerEm
  headV.setInt16(36, -120, false);
  headV.setInt16(38, -220, false);
  headV.setInt16(40, 980, false);
  headV.setInt16(42, 860, false);

  const hhea = new Uint8Array(36);
  const hheaV = new DataView(hhea.buffer);
  hheaV.setUint32(0, 0x00010000, false);
  hheaV.setInt16(4, 820, false);
  hheaV.setInt16(6, -200, false);
  hheaV.setInt16(8, 90, false);

  const maxp = new Uint8Array(6);
  const maxpV = new DataView(maxp.buffer);
  maxpV.setUint32(0, 0x00005000, false);
  maxpV.setUint16(4, 256, false);

  const os2 = new Uint8Array(78);
  const os2V = new DataView(os2.buffer);
  os2V.setUint16(4, 700, false); // Bold
  os2V.setUint16(6, 5, false); // Medium width

  const entries: Array<[number, string]> = [
    [1, 'Jellykit Sans Specimen'],
    [2, 'Bold'],
    [4, 'Jellykit Sans Specimen Bold'],
    [5, 'Version 1.000'],
    [6, 'JellykitSansSpecimen-Bold'],
    [13, 'OFL-1.1 Clean-Room Local Specimen']
  ];
  const encodedStrings = entries.map(([, txt]) => encodeUtf16Be(txt));
  const strTotal = encodedStrings.reduce((acc, b) => acc + b.length, 0);
  const nameHeaderLen = 6 + entries.length * 12;
  const nameTable = new Uint8Array(nameHeaderLen + strTotal);
  const nameV = new DataView(nameTable.buffer);
  nameV.setUint16(0, 0, false);
  nameV.setUint16(2, entries.length, false);
  nameV.setUint16(4, nameHeaderLen, false);
  let cursor = 0;
  entries.forEach(([nameId], i) => {
    const rec = 6 + i * 12;
    const bytes = encodedStrings[i];
    nameV.setUint16(rec, 3, false); // Windows
    nameV.setUint16(rec + 2, 1, false); // Unicode BMP
    nameV.setUint16(rec + 4, 0x0409, false); // en-US
    nameV.setUint16(rec + 6, nameId, false);
    nameV.setUint16(rec + 8, bytes.length, false);
    nameV.setUint16(rec + 10, cursor, false);
    nameTable.set(bytes, nameHeaderLen + cursor);
    cursor += bytes.length;
  });

  const tables: Array<{ tag: string; data: Uint8Array }> = [
    { tag: 'OS/2', data: os2 },
    { tag: 'head', data: head },
    { tag: 'hhea', data: hhea },
    { tag: 'maxp', data: maxp },
    { tag: 'name', data: nameTable }
  ];

  const dirSize = 12 + tables.length * 16;
  const totalData = tables.reduce((acc, t) => acc + ((t.data.length + 3) & ~3), 0);
  const font = new Uint8Array(dirSize + totalData);
  const fv = new DataView(font.buffer);
  fv.setUint32(0, 0x00010000, false);
  fv.setUint16(4, tables.length, false);
  fv.setUint16(6, 64, false);
  fv.setUint16(8, 2, false);
  fv.setUint16(10, 16, false);

  let dataOff = dirSize;
  tables.forEach((t, i) => {
    const recOff = 12 + i * 16;
    for (let j = 0; j < 4; j += 1) font[recOff + j] = t.tag.charCodeAt(j);
    fv.setUint32(recOff + 4, 0, false);
    fv.setUint32(recOff + 8, dataOff, false);
    fv.setUint32(recOff + 12, t.data.length, false);
    font.set(t.data, dataOff);
    dataOff += (t.data.length + 3) & ~3;
  });
  return font;
}

// ---------------------------------------------------------------------------
// 4. SVG Suite (Sanitize with DOMPurify, Inspect, Optimize, Data-URI, JSX)
// ---------------------------------------------------------------------------

export function sanitizeSvg(svgText: string): string {
  const cleaned = DOMPurify.sanitize(svgText, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['script', 'foreignObject'],
    FORBID_ATTR: ['onload', 'onerror', 'onclick', 'onmouseover', 'onfocus']
  });
  return typeof cleaned === 'string' ? cleaned.trim() : '';
}

export interface SvgInspectionReport {
  valid: boolean;
  width: string;
  height: string;
  viewBox: string;
  byteLength: number;
  sanitizedByteLength: number;
  elementCount: number;
  tagCounts: Record<string, number>;
  colors: string[];
  ids: string[];
  pathCount: number;
  pathCommandCount: number;
  securityWarnings: string[];
  sanitizedSvg: string;
  error?: string;
}

export function inspectSvg(svgText: string): SvgInspectionReport {
  const byteLength = new TextEncoder().encode(svgText).byteLength;
  const securityWarnings: string[] = [];
  if (/<script[\s>]/i.test(svgText)) securityWarnings.push('Removed <script> element(s) via DOMPurify.');
  if (/\son[a-z]+\s*=/i.test(svgText)) securityWarnings.push('Removed inline event handler attribute(s).');
  if (/javascript:/i.test(svgText)) securityWarnings.push('Removed javascript: URI reference.');
  if (/<foreignObject[\s>]/i.test(svgText)) securityWarnings.push('Removed <foreignObject> element.');

  const sanitizedSvg = sanitizeSvg(svgText);
  const sanitizedByteLength = new TextEncoder().encode(sanitizedSvg).byteLength;

  if (!sanitizedSvg || !/<svg[\s>]/i.test(sanitizedSvg)) {
    return {
      valid: false,
      width: '',
      height: '',
      viewBox: '',
      byteLength,
      sanitizedByteLength,
      elementCount: 0,
      tagCounts: {},
      colors: [],
      ids: [],
      pathCount: 0,
      pathCommandCount: 0,
      securityWarnings,
      sanitizedSvg,
      error: 'Input does not contain a valid <svg> root element.'
    };
  }

  let doc: Document | null = null;
  if (typeof DOMParser !== 'undefined') {
    doc = new DOMParser().parseFromString(sanitizedSvg, 'image/svg+xml');
  }
  const svgEl = doc?.querySelector('svg');
  const parseErr = doc?.querySelector('parsererror');
  if (!svgEl || parseErr) {
    return {
      valid: false,
      width: '',
      height: '',
      viewBox: '',
      byteLength,
      sanitizedByteLength,
      elementCount: 0,
      tagCounts: {},
      colors: [],
      ids: [],
      pathCount: 0,
      pathCommandCount: 0,
      securityWarnings,
      sanitizedSvg,
      error: 'XML parser error while inspecting SVG.'
    };
  }

  const all = Array.from(svgEl.querySelectorAll('*'));
  const tagCounts: Record<string, number> = {};
  const colorSet = new Set<string>();
  const idSet = new Set<string>();
  let pathCount = 0;
  let pathCommandCount = 0;

  const inspectEl = (el: Element) => {
    const tag = el.tagName;
    tagCounts[tag] = (tagCounts[tag] ?? 0) + 1;
    if (tag === 'path') {
      pathCount += 1;
      const d = el.getAttribute('d') ?? '';
      const cmds = d.match(/[a-zA-Z]/g);
      if (cmds) pathCommandCount += cmds.length;
    }
    const id = el.getAttribute('id');
    if (id) idSet.add(id);
    for (const attrName of ['fill', 'stroke', 'stop-color']) {
      const val = el.getAttribute(attrName);
      if (val && val !== 'none' && val !== 'currentColor' && !val.startsWith('url(')) {
        colorSet.add(val);
      }
    }
  };

  inspectEl(svgEl);
  all.forEach(inspectEl);

  return {
    valid: true,
    width: svgEl.getAttribute('width') ?? '',
    height: svgEl.getAttribute('height') ?? '',
    viewBox: svgEl.getAttribute('viewBox') ?? '',
    byteLength,
    sanitizedByteLength,
    elementCount: all.length + 1,
    tagCounts,
    colors: Array.from(colorSet),
    ids: Array.from(idSet),
    pathCount,
    pathCommandCount,
    securityWarnings,
    sanitizedSvg
  };
}

export interface SvgOptimizeOptions {
  precision: number;
  removeComments: boolean;
  removeMetadata: boolean;
  removeDimensions: boolean;
  collapseGroups: boolean;
  prettify: boolean;
}

export interface SvgOptimizeResult {
  optimized: string;
  originalBytes: number;
  optimizedBytes: number;
  savingsBytes: number;
  savingsPercent: number;
  error?: string;
}

function roundNumericTokens(val: string, precision: number): string {
  const factor = 10 ** clamp(Math.round(precision), 0, 6);
  return val.replace(/-?\d*\.\d+(?:e[+-]?\d+)?/gi, (match) => {
    const n = parseFloat(match);
    if (!Number.isFinite(n)) return match;
    const rounded = Math.round(n * factor) / factor;
    return String(Object.is(rounded, -0) ? 0 : rounded);
  });
}

export function optimizeSvg(svgText: string, opts: SvgOptimizeOptions): SvgOptimizeResult {
  const originalBytes = new TextEncoder().encode(svgText).byteLength;
  let work = svgText.trim();
  if (!work || !/<svg[\s>]/i.test(work)) {
    return {
      optimized: '',
      originalBytes,
      optimizedBytes: 0,
      savingsBytes: 0,
      savingsPercent: 0,
      error: 'Provide valid SVG markup starting with <svg>.'
    };
  }

  work = work.replace(/<\?xml[\s\S]*?\?>/gi, '');
  work = work.replace(/<!DOCTYPE[\s\S]*?>/gi, '');
  if (opts.removeComments) {
    work = work.replace(/<!--[\s\S]*?-->/g, '');
  }
  if (opts.removeMetadata) {
    work = work.replace(/<metadata[\s\S]*?<\/metadata>/gi, '');
    work = work.replace(/<sodipodi:namedview[\s\S]*?(?:\/>|<\/sodipodi:namedview>)/gi, '');
    work = work.replace(/\s+(?:xmlns:inkscape|xmlns:sodipodi|xmlns:sketch|inkscape:[a-z-]+|sodipodi:[a-z-]+|data-name)="[^"]*"/gi, '');
  }

  work = sanitizeSvg(work);
  if (!work) {
    return {
      optimized: '',
      originalBytes,
      optimizedBytes: 0,
      savingsBytes: 0,
      savingsPercent: 0,
      error: 'SVG markup could not be sanitized.'
    };
  }

  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(work, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (svgEl) {
      if (opts.removeDimensions && svgEl.getAttribute('viewBox')) {
        svgEl.removeAttribute('width');
        svgEl.removeAttribute('height');
      }
      if (opts.collapseGroups) {
        for (let pass = 0; pass < 3; pass += 1) {
          const groups = Array.from(svgEl.querySelectorAll('g'));
          for (const g of groups) {
            if (g.children.length === 0 && !(g.textContent ?? '').trim()) {
              g.remove();
            }
          }
        }
      }
      const roundAttrs = ['d', 'points', 'viewBox', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'transform'];
      for (const el of [svgEl, ...Array.from(svgEl.querySelectorAll('*'))]) {
        for (const attr of roundAttrs) {
          const v = el.getAttribute(attr);
          if (v && /\.\d/.test(v)) {
            el.setAttribute(attr, roundNumericTokens(v, opts.precision));
          }
        }
      }
      work = new XMLSerializer().serializeToString(svgEl);
    }
  }

  work = work.replace(/\s{2,}/g, ' ').replace(/>\s+</g, opts.prettify ? '>\n<' : '><').trim();
  const optimizedBytes = new TextEncoder().encode(work).byteLength;
  const savingsBytes = originalBytes - optimizedBytes;
  const savingsPercent = originalBytes > 0 ? roundTo((savingsBytes / originalBytes) * 100, 1) : 0;

  return {
    optimized: work,
    originalBytes,
    optimizedBytes,
    savingsBytes,
    savingsPercent
  };
}

export function svgToDataUri(svgText: string, encoding: 'utf8' | 'base64' = 'utf8'): string {
  const safe = sanitizeSvg(svgText);
  if (!safe) return '';
  if (encoding === 'base64') {
    const bytes = new TextEncoder().encode(safe);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 1) {
      bin += String.fromCharCode(bytes[i]);
    }
    const b64 = typeof btoa === 'function' ? btoa(bin) : Buffer.from(bytes).toString('base64');
    return `data:image/svg+xml;base64,${b64}`;
  }
  return `data:image/svg+xml,${encodeURIComponent(safe)}`;
}

export function svgToReactJsx(svgText: string, componentName = 'SvgIcon'): string {
  const safe = sanitizeSvg(svgText);
  if (!safe) return '';
  const name = componentName.replace(/[^A-Za-z0-9_$]/g, '') || 'SvgIcon';
  const attrMap: Record<string, string> = {
    class: 'className',
    'fill-rule': 'fillRule',
    'clip-rule': 'clipRule',
    'clip-path': 'clipPath',
    'stroke-width': 'strokeWidth',
    'stroke-linecap': 'strokeLinecap',
    'stroke-linejoin': 'strokeLinejoin',
    'stroke-dasharray': 'strokeDasharray',
    'stroke-dashoffset': 'strokeDashoffset',
    'stroke-opacity': 'strokeOpacity',
    'fill-opacity': 'fillOpacity',
    'stop-color': 'stopColor',
    'stop-opacity': 'stopOpacity',
    'font-family': 'fontFamily',
    'font-size': 'fontSize',
    'font-weight': 'fontWeight',
    'text-anchor': 'textAnchor',
    'xmlns:xlink': 'xmlnsXlink'
  };

  let jsx = safe;
  for (const [k, v] of Object.entries(attrMap)) {
    const re = new RegExp(`\\b${k}=`, 'g');
    jsx = jsx.replace(re, `${v}=`);
  }
  jsx = jsx.replace(/<svg\b([^>]*)>/i, '<svg$1 {...props}>');

  return [
    `import type { SVGProps } from 'react';`,
    ``,
    `export function ${name}(props: SVGProps<SVGSVGElement>) {`,
    `  return (`,
    `    ${jsx}`,
    `  );`,
    `}`
  ].join('\n');
}

export const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
  <!-- Clean-room sample badge -->
  <rect x="8.000" y="8.000" width="104.000" height="104.000" rx="18" fill="#ffd84d" stroke="#111111" stroke-width="5"/>
  <circle cx="60" cy="60" r="28.500" fill="#5b7cfa" stroke="#111111" stroke-width="4"/>
  <path d="M 46.000 60.000 L 56.000 70.000 L 76.000 48.000" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
