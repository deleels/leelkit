import { PDFDocument, PDFName } from 'pdf-lib';
import { recompressBilevel } from './bilevel';
import { optimizeContentStreams } from './content-pass';
import { applyCleanup, type CleanupOptions } from './cleanup';
import { failure } from './failure';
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
  targetPsnr?: number;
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
  hadHiddenNote: boolean;
}

export async function finishDocument(doc: PDFDocument, onProgress?: EngineOptions['onProgress']): Promise<{ bytes: Uint8Array; fontsSubset: number }> {
  dedupeObjects(doc);
  onProgress?.('fonts', 0, 1);
  const fonts = await subsetFonts(doc);
  onProgress?.('content', 0, 1);
  await optimizeContentStreams(doc, getTaskRunner().tasks, (done, total) => onProgress?.('content', done, total));
  dedupeObjects(doc);
  removeUnreachable(doc);
  onProgress?.('writing', 0, 1);
  await recompressStreams(doc, (done, total) => onProgress?.('writing', done, total));
  return { bytes: await writePdf(doc), fontsSubset: fonts.fontsSubset };
}

export async function loadForCompression(pdfBytes: Uint8Array): Promise<PDFDocument> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(pdfBytes, { updateMetadata: false, ignoreEncryption: true });
    doc.getPageCount();
  } catch (err) {
    if (err instanceof RangeError) throw err;
    throw failure('DamagedPdfError', err instanceof Error ? err.message : String(err));
  }
  if (doc.isEncrypted) {
    throw failure('LockedPdfError', 'This PDF is password protected. Unlock it first with the Unlock PDF tool, then compress it.');
  }
  return doc;
}

export async function compressDocument(pdfBytes: Uint8Array, options: EngineOptions, loaded?: PDFDocument): Promise<EngineResult> {
  const level = LEVEL_SETTINGS[options.level];
  options.onProgress?.('reading', 0, 1);
  const doc = loaded ?? (await loadForCompression(pdfBytes));
  const hadHiddenNote = doc.catalog.lookup(PDFName.of('Metadata')) !== undefined;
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
  return { bytes, pageCount: doc.getPageCount(), images, bilevelImages: bilevel.images, fontsSubset, hadHiddenNote };
}
