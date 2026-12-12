// Per-level settings. Kept apart from the engine so the page can read them without
// loading the engine itself.

export type CompressLevel = 'lossless' | 'recommended' | 'strong';

export interface LevelSettings {
  dpi: number;
  quality: number;
  paletteFloor: number;
  zopfliLimit: number;
  zopfliIterations: number;
  /** CMYK images: resolution cap, JPEG quality and chroma sampling. */
  cmyk?: { dpi: number; quality: number; subsample: '420' | '444' };
}

export const LEVEL_SETTINGS: Record<CompressLevel, LevelSettings> = {
  lossless: { dpi: 0, quality: 100, paletteFloor: 99, zopfliLimit: 2 << 20, zopfliIterations: 10 },
  recommended: { dpi: 150, quality: 70, paletteFloor: 40, zopfliLimit: 1 << 20, zopfliIterations: 5 },
  strong: { dpi: 100, quality: 50, paletteFloor: 36, zopfliLimit: 2 << 20, zopfliIterations: 10 }
};
