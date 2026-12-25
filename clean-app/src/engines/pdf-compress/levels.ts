export type CompressLevel = 'lossless' | 'recommended' | 'strong';

export interface LevelSettings {
  dpi: number;
  quality: number;
  paletteFloor: number;
  targetPsnr?: number;
  qualityRange?: [number, number];
  maskPsnr?: number;
  cmyk?: { dpi: number; quality: number; subsample: '420' | '444' };
}

export const LEVEL_SETTINGS: Record<CompressLevel, LevelSettings> = {
  lossless: { dpi: 0, quality: 100, paletteFloor: 99 },
  recommended: {
    dpi: 300, quality: 70, paletteFloor: 40,
    targetPsnr: 34, qualityRange: [18, 78], maskPsnr: 40,
    cmyk: { dpi: 300, quality: 60, subsample: '420' }
  },
  strong: {
    dpi: 100, quality: 50, paletteFloor: 36,
    targetPsnr: 30.5, qualityRange: [15, 50], maskPsnr: 38,
    cmyk: { dpi: 100, quality: 33, subsample: '420' }
  }
};
