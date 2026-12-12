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
  createPixelBuffer,
  extractPalette,
  extractSignature,
  parseHexColor,
  removeBackgroundAuto,
  removeGreenScreen,
  removeWhiteBackground,
  simulateColorBlindness,
  type ColorBlindnessType,
  type FilterPresetId,
  type GrayscaleMode,
  type ImageEffectsParams,
  type PaletteColor,
  type PixelBuffer,
  type ThresholdMode
} from '../../engines/image-filters';

export interface M82Params {
  blurMethod: 'gaussian' | 'box';
  blurRadius: number;
  sharpenStrength: number;
  embossStrength: number;
  embossAngle: number;
  embossColor: boolean;
  edgeThreshold: number;
  edgeInvert: boolean;
  edgeColorize: boolean;
  sketchRadius: number;
  sketchContrast: number;
  sketchWarm: boolean;
  grayscaleMode: GrayscaleMode;
  grayscaleIntensity: number;
  sepiaIntensity: number;
  invertAlpha: boolean;
  invertIntensity: number;
  gamma: number;
  hueShift: number;
  saturationDelta: number;
  lightnessDelta: number;
  colorizeHue: number;
  colorizeSat: number;
  colorizeIntensity: number;
  duotoneShadow: string;
  duotoneHighlight: string;
  duotoneContrast: number;
  solarizeThreshold: number;
  solarizeMode: 'above' | 'below';
  posterizeLevels: number;
  thresholdValue: number;
  thresholdMode: ThresholdMode;
  thresholdDark: string;
  thresholdLight: string;
  grainAmount: number;
  grainSize: number;
  grainMono: boolean;
  vignetteIntensity: number;
  vignetteRadius: number;
  vignetteSoftness: number;
  vignetteColor: string;
  halftoneDotSize: number;
  halftoneAngle: number;
  halftoneMode: 'mono' | 'cmyk';
  pixelateSize: number;
  pixelateShape: 'square' | 'circle';
  pixelArtSize: number;
  pixelArtColors: number;
  pixelArtDither: boolean;
  cvdType: ColorBlindnessType;
  cvdSeverity: number;
  filterPreset: FilterPresetId;
  filterIntensity: number;
  effects: ImageEffectsParams;
  paletteCount: number;
  paletteAlgo: 'kmeans' | 'mediancut';
  greenKeyHex: string;
  greenTolerance: number;
  greenSmoothness: number;
  greenSpill: number;
  whiteThreshold: number;
  whiteSoftness: number;
  whiteContiguous: boolean;
  bgTolerance: number;
  bgFeather: number;
  bgSeed: { x: number; y: number } | null;
  sigThreshold: number;
  sigContrast: number;
  sigInkHex: string;
}

export const DEFAULT_M82_PARAMS: M82Params = {
  blurMethod: 'gaussian',
  blurRadius: 6,
  sharpenStrength: 1.2,
  embossStrength: 1.5,
  embossAngle: 135,
  embossColor: false,
  edgeThreshold: 0,
  edgeInvert: false,
  edgeColorize: false,
  sketchRadius: 8,
  sketchContrast: 1.2,
  sketchWarm: false,
  grayscaleMode: 'luminance',
  grayscaleIntensity: 100,
  sepiaIntensity: 85,
  invertAlpha: false,
  invertIntensity: 100,
  gamma: 1.4,
  hueShift: 45,
  saturationDelta: 0,
  lightnessDelta: 0,
  colorizeHue: 210,
  colorizeSat: 65,
  colorizeIntensity: 90,
  duotoneShadow: '#1E1B4B',
  duotoneHighlight: '#FFD84D',
  duotoneContrast: 1.15,
  solarizeThreshold: 128,
  solarizeMode: 'above',
  posterizeLevels: 4,
  thresholdValue: 128,
  thresholdMode: 'otsu',
  thresholdDark: '#111111',
  thresholdLight: '#FFFFFF',
  grainAmount: 35,
  grainSize: 1,
  grainMono: true,
  vignetteIntensity: 65,
  vignetteRadius: 42,
  vignetteSoftness: 52,
  vignetteColor: '#000000',
  halftoneDotSize: 8,
  halftoneAngle: 45,
  halftoneMode: 'mono',
  pixelateSize: 12,
  pixelateShape: 'square',
  pixelArtSize: 8,
  pixelArtColors: 12,
  pixelArtDither: true,
  cvdType: 'deuteranopia',
  cvdSeverity: 100,
  filterPreset: 'vivid',
  filterIntensity: 100,
  effects: {
    brightness: 8,
    contrast: 16,
    saturation: 18,
    hue: 0,
    blur: 0,
    sharpen: 15,
    sepia: 0,
    vignette: 25,
    grain: 0
  },
  paletteCount: 6,
  paletteAlgo: 'kmeans',
  greenKeyHex: '#00E640',
  greenTolerance: 55,
  greenSmoothness: 25,
  greenSpill: 75,
  whiteThreshold: 228,
  whiteSoftness: 22,
  whiteContiguous: true,
  bgTolerance: 42,
  bgFeather: 14,
  bgSeed: null,
  sigThreshold: 175,
  sigContrast: 1.7,
  sigInkHex: '#111111'
};

export function isTransparentOutputTool(toolId: string): boolean {
  return (
    toolId === 'green-screen-remover' ||
    toolId === 'remove-white-background' ||
    toolId === 'remove-background' ||
    toolId === 'signature-extractor'
  );
}

export function isPaletteTool(toolId: string): boolean {
  return toolId === 'color-extractor' || toolId === 'image-palette';
}

export function runM82Filter(
  toolId: string,
  src: PixelBuffer,
  params: M82Params
): { output: PixelBuffer; palette: PaletteColor[]; usedThreshold?: number } {
  switch (toolId) {
    case 'blur-image':
      return {
        output:
          params.blurMethod === 'box'
            ? applyBoxBlur(src, params.blurRadius, 2)
            : applyGaussianBlur(src, params.blurRadius),
        palette: []
      };
    case 'sharpen-image':
      return { output: applySharpen(src, params.sharpenStrength), palette: [] };
    case 'emboss-image':
      return {
        output: applyEmboss(src, params.embossStrength, params.embossAngle, 128, params.embossColor),
        palette: []
      };
    case 'edge-detection':
      return {
        output: applyEdgeDetection(src, params.edgeThreshold, params.edgeInvert, params.edgeColorize),
        palette: []
      };
    case 'photo-to-sketch':
      return {
        output: applyPhotoToSketch(src, params.sketchRadius, params.sketchContrast, params.sketchWarm),
        palette: []
      };
    case 'grayscale-image':
      return { output: applyGrayscale(src, params.grayscaleMode, params.grayscaleIntensity), palette: [] };
    case 'sepia-filter':
      return { output: applySepia(src, params.sepiaIntensity), palette: [] };
    case 'invert-image':
      return { output: applyInvert(src, params.invertAlpha, params.invertIntensity), palette: [] };
    case 'gamma-correction':
      return { output: applyGammaCorrection(src, params.gamma), palette: [] };
    case 'hue-shift':
      return {
        output: applyHueShift(src, params.hueShift, params.saturationDelta, params.lightnessDelta),
        palette: []
      };
    case 'colorize-image':
      return {
        output: applyColorize(src, params.colorizeHue, params.colorizeSat, params.colorizeIntensity),
        palette: []
      };
    case 'duotone-generator':
      return {
        output: applyDuotone(src, params.duotoneShadow, params.duotoneHighlight, params.duotoneContrast),
        palette: []
      };
    case 'solarize-image':
      return { output: applySolarize(src, params.solarizeThreshold, params.solarizeMode), palette: [] };
    case 'posterize-image':
      return { output: applyPosterize(src, params.posterizeLevels), palette: [] };
    case 'threshold-image': {
      const res = applyThreshold(
        src,
        params.thresholdValue,
        params.thresholdMode,
        params.thresholdDark,
        params.thresholdLight
      );
      return { output: res.buffer, palette: [], usedThreshold: res.usedThreshold };
    }
    case 'film-grain':
      return { output: applyFilmGrain(src, params.grainAmount, params.grainSize, params.grainMono), palette: [] };
    case 'vignette-effect':
      return {
        output: applyVignette(
          src,
          params.vignetteIntensity,
          params.vignetteRadius,
          params.vignetteSoftness,
          params.vignetteColor
        ),
        palette: []
      };
    case 'halftone-generator':
      return { output: applyHalftone(src, params.halftoneDotSize, params.halftoneAngle, params.halftoneMode), palette: [] };
    case 'image-pixelate':
      return { output: applyPixelate(src, params.pixelateSize, params.pixelateShape), palette: [] };
    case 'pixel-art-maker': {
      const res = applyPixelArt(src, params.pixelArtSize, params.pixelArtColors, params.pixelArtDither);
      return { output: res.buffer, palette: res.palette };
    }
    case 'image-color-blindness':
      return { output: simulateColorBlindness(src, params.cvdType, params.cvdSeverity), palette: [] };
    case 'image-filters':
      return { output: applyImageFilterPreset(src, params.filterPreset, params.filterIntensity), palette: [] };
    case 'image-effects':
      return { output: applyImageEffectsPipeline(src, params.effects), palette: [] };
    case 'color-extractor':
    case 'image-palette':
      return { output: src, palette: extractPalette(src, params.paletteCount, params.paletteAlgo) };
    case 'green-screen-remover':
      return {
        output: removeGreenScreen(
          src,
          params.greenKeyHex,
          params.greenTolerance,
          params.greenSmoothness,
          params.greenSpill
        ),
        palette: []
      };
    case 'remove-white-background':
      return {
        output: removeWhiteBackground(src, params.whiteThreshold, params.whiteSoftness, params.whiteContiguous),
        palette: []
      };
    case 'remove-background':
      return { output: removeBackgroundAuto(src, params.bgTolerance, params.bgFeather, params.bgSeed), palette: [] };
    case 'signature-extractor':
      return { output: extractSignature(src, params.sigThreshold, params.sigContrast, params.sigInkHex), palette: [] };
    default:
      return { output: src, palette: [] };
  }
}

export async function decodeImageFile(file: File): Promise<PixelBuffer> {
  const hasObjectUrl = typeof URL.createObjectURL === 'function';
  const srcUrl = hasObjectUrl
    ? URL.createObjectURL(file)
    : await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(new Error(`Unable to read "${file.name}"`));
        reader.readAsDataURL(file);
      });

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Unable to decode image "${file.name}"`));
      el.src = srcUrl;
    });
    const w = Math.max(1, img.naturalWidth || img.width || 1);
    const h = Math.max(1, img.naturalHeight || img.height || 1);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.drawImage(img, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    return { width: w, height: h, data: new Uint8ClampedArray(imgData.data) };
  } finally {
    if (hasObjectUrl) URL.revokeObjectURL?.(srcUrl);
  }
}

export function downscalePixelBuffer(src: PixelBuffer, maxDim = 720): PixelBuffer {
  const { width, height } = src;
  const largest = Math.max(width, height);
  if (largest <= maxDim) return src;
  const scale = maxDim / largest;
  const nw = Math.max(1, Math.round(width * scale));
  const nh = Math.max(1, Math.round(height * scale));
  const out = createPixelBuffer(nw, nh);
  for (let y = 0; y < nh; y++) {
    const sy = Math.min(height - 1, Math.floor(y / scale));
    for (let x = 0; x < nw; x++) {
      const sx = Math.min(width - 1, Math.floor(x / scale));
      const sIdx = (sy * width + sx) * 4;
      const dIdx = (y * nw + x) * 4;
      out.data[dIdx] = src.data[sIdx];
      out.data[dIdx + 1] = src.data[sIdx + 1];
      out.data[dIdx + 2] = src.data[sIdx + 2];
      out.data[dIdx + 3] = src.data[sIdx + 3];
    }
  }
  return out;
}

export function encodePixelBufferToBlob(
  buf: PixelBuffer,
  format: 'png' | 'jpeg' | 'webp',
  quality = 0.92
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = buf.width;
    canvas.height = buf.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Canvas 2D context unavailable'));
      return;
    }
    const imgData = ctx.createImageData(buf.width, buf.height);
    imgData.data.set(buf.data);
    ctx.putImageData(imgData, 0, 0);
    const mime =
      format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error(`Failed to encode ${format.toUpperCase()} image`));
      },
      mime,
      format === 'png' ? undefined : quality
    );
  });
}

export function computeAlphaCoverage(buf: PixelBuffer): { transparentPct: number } {
  let transparent = 0;
  const total = buf.width * buf.height || 1;
  for (let i = 3; i < buf.data.length; i += 4) {
    if (buf.data[i] < 16) transparent++;
  }
  return { transparentPct: Number(((transparent / total) * 100).toFixed(1)) };
}

export function SliderField(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  testId?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <div className="flex items-center justify-between text-xs font-bold">
        <span>{props.label}</span>
        <span className="font-mono-jk text-[11px]">
          {props.value}
          {props.suffix ?? ''}
        </span>
      </div>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step ?? 1}
        value={props.value}
        data-testid={props.testId}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="w-full accent-[var(--accent-blue)] cursor-pointer"
      />
    </label>
  );
}

export function ColorField(props: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  const [r, g, b] = parseHexColor(props.value);
  const normalized = `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
  return (
    <label className="flex items-center justify-between gap-2 text-xs font-bold">
      <span>{props.label}</span>
      <span className="flex items-center gap-2">
        <span className="font-mono-jk text-[11px] uppercase">{props.value}</span>
        <input
          type="color"
          value={normalized}
          onChange={(e) => props.onChange(e.target.value.toUpperCase())}
          className="w-8 h-7 p-0 border border-[var(--line-strong)] rounded cursor-pointer bg-transparent"
        />
      </span>
    </label>
  );
}
