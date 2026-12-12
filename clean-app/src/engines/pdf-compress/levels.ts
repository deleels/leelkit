// Per-level settings. Kept apart from the engine so the page can read them without
// loading the engine itself.

export type CompressLevel = 'lossless' | 'recommended' | 'strong';

export interface LevelSettings {
  dpi: number;
  quality: number;
  paletteFloor: number;
  zopfliLimit: number;
  zopfliIterations: number;
  /** Per-image quality search target in dB at 100 DPI, and the quality range it searches. */
  targetPsnr?: number;
  qualityRange?: [number, number];
  /** Soft masks may be stored as JPEG when they keep at least this PSNR. */
  maskPsnr?: number;
  /** CMYK images: resolution cap, JPEG quality and chroma sampling. */
  cmyk?: { dpi: number; quality: number; subsample: '420' | '444' };
}

export const LEVEL_SETTINGS: Record<CompressLevel, LevelSettings> = {
  lossless: { dpi: 0, quality: 100, paletteFloor: 99, zopfliLimit: 2 << 20, zopfliIterations: 10 },
  recommended: {
    dpi: 300, quality: 70, paletteFloor: 40, zopfliLimit: 1 << 20, zopfliIterations: 5,
    targetPsnr: 34, qualityRange: [18, 90], maskPsnr: 40,
    cmyk: { dpi: 300, quality: 60, subsample: '420' }
  },
  strong: {
    dpi: 100, quality: 50, paletteFloor: 36, zopfliLimit: 2 << 20, zopfliIterations: 10,
    targetPsnr: 30.5, qualityRange: [15, 50], maskPsnr: 38,
    cmyk: { dpi: 100, quality: 33, subsample: '420' }
  }
};
