import { PDFDocument } from 'pdf-lib';
import { recompressBilevel } from './bilevel';
import { deflate9 } from './codecs';
import { optimizeContentStreams } from './content-pass';
import { applyCleanup, type CleanupOptions } from './cleanup';
import { subsetFonts } from './fonts';
import { recompressImages, type ImageStats, type PageRenderer } from './images';
import { dedupeObjects, recompressStreams, removeUnreachable } from './structure';
import { getTaskRunner } from './task-runner';
import { writePdf } from './writer';
import { LEVEL_SETTINGS, type CompressLevel, type LevelSettings } from './levels';

// The compression pipeline. Order matters:
//   1. merge duplicates first, so a repeated image or font is processed once,
//   2. images (1-bit images losslessly at every level),
//   3. fonts, then content streams,
//   4. merge again, drop unreachable objects, re-deflate, write compactly.

export type { CompressLevel, LevelSettings } from './levels';
export { LEVEL_SETTINGS } from './levels';

export type EngineStage = 'reading' | 'scans' | 'images' | 'fonts' | 'content' | 'writing';

export interface EngineOptions {
  level: CompressLevel;
  dpi?: number;
  quality?: number;
  grayscale?: boolean;
  cleanup?: CleanupOptions;
  /** Overrides the level's quality search target; ignored when quality is given. */
  targetPsnr?: number;
  /** Overrides the level's CMYK settings. */
  cmyk?: LevelSettings['cmyk'];
  pageRenderer?: PageRenderer;
  onProgress?: (stage: EngineStage, done: number, total: number) => void;
}

export interface EngineResult {
  bytes: Uint8Array;
  pageCount: number;
  images: ImageStats | null;
  bilevelImages: number;
  fontsSubset: number;
}

/** Fonts, content streams, dedupe, recompression and the compact writer. */
export async function finishDocument(doc: PDFDocument, onProgress?: EngineOptions['onProgress']): Promise<{ bytes: Uint8Array; fontsSubset: number }> {
  dedupeObjects(doc);
  onProgress?.('fonts', 0, 1);
  const fonts = await subsetFonts(doc);
  onProgress?.('content', 0, 1);
  optimizeContentStreams(doc);
  dedupeObjects(doc);
  removeUnreachable(doc);
  onProgress?.('writing', 0, 1);
  // Deflate level 9 only. Zopfli was about 5% smaller on text streams, but @gfx/zopfli
  // never finishes in a browser worker and takes about 3 s per MB where it does run.
  await recompressStreams(doc, { deflate: deflate9, onProgress: (done, total) => onProgress?.('writing', done, total) });
  return { bytes: await writePdf(doc, { deflate: deflate9 }), fontsSubset: fonts.fontsSubset };
}

export async function loadForCompression(pdfBytes: Uint8Array): Promise<PDFDocument> {
  const doc = await PDFDocument.load(pdfBytes, { updateMetadata: false, ignoreEncryption: true });
  if (doc.isEncrypted) {
    throw new Error('This PDF is password protected. Unlock it first with the Unlock PDF tool, then compress it.');
  }
  return doc;
}

export async function compressDocument(pdfBytes: Uint8Array, options: EngineOptions, loaded?: PDFDocument): Promise<EngineResult> {
  const level = LEVEL_SETTINGS[options.level];
  options.onProgress?.('reading', 0, 1);
  const doc = loaded ?? (await loadForCompression(pdfBytes));
  applyCleanup(doc, options.cleanup);
  dedupeObjects(doc);
  removeUnreachable(doc);
  const { tasks, concurrency } = getTaskRunner();
  const bilevel = await recompressBilevel(doc, { tasks, concurrency, onProgress: (d, t) => options.onProgress?.('scans', d, t) });
  const images = await recompressImages(doc, {
    mode: options.level === 'lossless' ? 'lossless' : 'lossy',
    dpi: options.dpi ?? level.dpi,
    quality: options.quality ?? level.quality,
    paletteFloor: level.paletteFloor,
    grayscale: options.grayscale,
    cmyk: options.cmyk ?? level.cmyk,
    targetPsnr: options.quality !== undefined ? undefined : options.targetPsnr ?? level.targetPsnr,
    qualityRange: level.qualityRange,
    maskPsnr: level.maskPsnr,
    pageRenderer: options.pageRenderer,
    tasks,
    concurrency,
    onProgress: (d, t) => options.onProgress?.('images', d, t)
  });
  const { bytes, fontsSubset } = await finishDocument(doc, options.onProgress);
  return { bytes, pageCount: doc.getPageCount(), images, bilevelImages: bilevel.images, fontsSubset };
}
