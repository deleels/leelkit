import DOMPurify from 'dompurify';
import { zipSync, zlibSync } from 'fflate';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { resolveAssetUrl } from '../utils/assets';

// ---------------------------------------------------------------------------
// 1. PDF.js Offline Configuration & Shared Helpers
// ---------------------------------------------------------------------------

export function configurePdfJsWorker(): void {
  pdfjsLib.GlobalWorkerOptions.workerSrc = resolveAssetUrl('/pdfjs/pdf.worker.min.mjs');
}

export function buildPdfJsLoadParams(data: Uint8Array, password?: string) {
  configurePdfJsWorker();
  return {
    data: data.slice(0),
    password,
    cMapUrl: resolveAssetUrl('/pdfjs/cmaps/'),
    cMapPacked: true,
    standardFontDataUrl: resolveAssetUrl('/pdfjs/standard_fonts/'),
    wasmUrl: resolveAssetUrl('/pdfjs/wasm/')
  } as Parameters<typeof pdfjsLib.getDocument>[0] & { wasmUrl: string };
}

export function formatFileBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function createZipFromEntries(entries: Array<{ name: string; bytes: Uint8Array }>): Uint8Array {
  const map: Record<string, Uint8Array> = {};
  const seen = new Map<string, number>();
  for (const item of entries) {
    const cleanName = item.name.replace(/^\/+/, '') || 'file.bin';
    const count = seen.get(cleanName) ?? 0;
    seen.set(cleanName, count + 1);
    const finalName =
      count === 0
        ? cleanName
        : cleanName.replace(/(\.[^.]+)?$/, (ext) => `-${count + 1}${ext}`);
    map[finalName] = item.bytes;
  }
  return zipSync(map, { level: 6 });
}

export function parsePageRangeSpec(spec: string, totalPages: number): number[] {
  const trimmed = spec.trim();
  if (!trimmed) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const picked = new Set<number>();
  for (const part of trimmed.split(',')) {
    const token = part.trim();
    if (!token) continue;
    const rangeMatch = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const a = Math.max(1, Math.min(totalPages, Number(rangeMatch[1])));
      const b = Math.max(1, Math.min(totalPages, Number(rangeMatch[2])));
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      for (let p = lo; p <= hi; p++) picked.add(p);
    } else if (/^\d+$/.test(token)) {
      const p = Number(token);
      if (p >= 1 && p <= totalPages) picked.add(p);
    }
  }
  if (picked.size === 0) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  return Array.from(picked).sort((a, b) => a - b);
}

// ---------------------------------------------------------------------------
// 2. WinAnsi Normalization & Text Wrapping for pdf-lib StandardFonts
// ---------------------------------------------------------------------------

const WIN_ANSI_EXTENDED = new Set<number>([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160,
  0x2039, 0x0152, 0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014,
  0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x017e, 0x0178
]);

export function normalizeWinAnsiText(input: string): string {
  const mapped = input
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '    ')
    .replace(/[\u200B-\u200D\uFEFF\u2060]/g, '')
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/\u2013|\u2212/g, '-')
    .replace(/\u2014/g, '--')
    .replace(/\u2026/g, '...')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u2194/g, '<->')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u2260/g, '!=')
    .replace(/\u2248/g, '~=')
    .replace(/\u00D7/g, 'x')
    .replace(/\u00F7/g, '/')
    .replace(/[\u2713\u2714]/g, '[x]')
    .replace(/\u2022/g, '*');

  let out = '';
  for (let i = 0; i < mapped.length; i++) {
    const code = mapped.charCodeAt(i);
    if (
      code === 0x0a ||
      (code >= 0x20 && code <= 0x7e) ||
      (code >= 0xa0 && code <= 0xff) ||
      WIN_ANSI_EXTENDED.has(code)
    ) {
      out += mapped[i];
    } else if (code >= 0xd800 && code <= 0xdbff) {
      // Surrogate pair (emoji/supplemental plane) -> replace once & skip low surrogate
      i++;
      out += '?';
    } else {
      out += '?';
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 3. PDF -> Images / PNG / JPG / WebP / Screenshot
// ---------------------------------------------------------------------------

export type RenderImageFormat = 'png' | 'jpg' | 'webp';

export interface RenderPdfOptions {
  format: RenderImageFormat;
  scale?: number; // 1, 2, 3
  quality?: number; // 0.1..1.0
  pageRange?: string;
  background?: 'white' | 'transparent';
  borderFrame?: boolean;
  onProgress?: (done: number, total: number) => void;
}

export interface RenderedPdfPageImage {
  pageNumber: number;
  fileName: string;
  mime: string;
  width: number;
  height: number;
  bytes: Uint8Array;
  previewUrl: string;
}

function formatToMime(format: RenderImageFormat): string {
  if (format === 'jpg') return 'image/jpeg';
  if (format === 'webp') return 'image/webp';
  return 'image/png';
}

async function canvasToBytesAndUrl(
  canvas: HTMLCanvasElement,
  mime: string,
  quality: number
): Promise<{ bytes: Uint8Array; previewUrl: string }> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error(`Browser failed to encode ${mime}`));
      },
      mime,
      quality
    );
  });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const previewUrl = URL.createObjectURL(blob);
  return { bytes, previewUrl };
}

export async function renderPdfPagesToImages(
  pdfBytes: Uint8Array,
  baseName: string,
  opts: RenderPdfOptions
): Promise<{ totalPages: number; pages: RenderedPdfPageImage[] }> {
  const scale = Math.max(0.5, Math.min(4, opts.scale ?? 2));
  const quality = Math.max(0.1, Math.min(1, opts.quality ?? 0.92));
  const mime = formatToMime(opts.format);
  const stem = baseName.replace(/\.pdf$/i, '') || 'document';

  const pdfDoc = await pdfjsLib.getDocument(buildPdfJsLoadParams(pdfBytes)).promise;
  try {
    const selected = parsePageRangeSpec(opts.pageRange ?? '', pdfDoc.numPages);
    const results: RenderedPdfPageImage[] = [];

    for (let idx = 0; idx < selected.length; idx++) {
      const pageNum = selected[idx];
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale });
      const pad = opts.borderFrame ? Math.round(16 * scale) : 0;
      const pageW = Math.max(1, Math.ceil(viewport.width));
      const pageH = Math.max(1, Math.ceil(viewport.height));

      const pageCanvas = document.createElement('canvas');
      pageCanvas.width = pageW;
      pageCanvas.height = pageH;
      const pCtx = pageCanvas.getContext('2d');
      if (!pCtx) throw new Error('Canvas 2D context unavailable');

      const forceOpaque = opts.format === 'jpg' || opts.background !== 'transparent';
      if (forceOpaque) {
        pCtx.fillStyle = '#ffffff';
        pCtx.fillRect(0, 0, pageW, pageH);
      }

      await page.render({ canvasContext: pCtx, viewport }).promise;

      let outCanvas = pageCanvas;
      if (opts.borderFrame && pad > 0) {
        outCanvas = document.createElement('canvas');
        outCanvas.width = pageW + pad * 2;
        outCanvas.height = pageH + pad * 2;
        const oCtx = outCanvas.getContext('2d');
        if (oCtx) {
          oCtx.fillStyle = '#f4f0e8';
          oCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
          const shadowOffset = Math.max(4, Math.round(4 * scale));
          oCtx.fillStyle = '#111111';
          oCtx.fillRect(pad + shadowOffset, pad + shadowOffset, pageW, pageH);
          oCtx.drawImage(pageCanvas, pad, pad);
          oCtx.strokeStyle = '#111111';
          oCtx.lineWidth = Math.max(2, Math.round(2 * scale));
          oCtx.strokeRect(pad, pad, pageW, pageH);
        }
      }

      const { bytes, previewUrl } = await canvasToBytesAndUrl(outCanvas, mime, quality);
      results.push({
        pageNumber: pageNum,
        fileName: `${stem}-page-${String(pageNum).padStart(2, '0')}.${opts.format}`,
        mime,
        width: outCanvas.width,
        height: outCanvas.height,
        bytes,
        previewUrl
      });
      opts.onProgress?.(idx + 1, selected.length);
    }

    return { totalPages: pdfDoc.numPages, pages: results };
  } finally {
    await pdfDoc.destroy();
  }
}

// ---------------------------------------------------------------------------
// 4. PDF Embedded Image Extractor (pdf-images)
// ---------------------------------------------------------------------------

export interface ExtractedPdfImage {
  id: string;
  pageNumber: number;
  fileName: string;
  width: number;
  height: number;
  source: 'xobject' | 'inline' | 'page-fallback';
  bytes: Uint8Array;
  previewUrl: string;
}

interface RawPdfJsImage {
  width: number;
  height: number;
  data?: Uint8ClampedArray | Uint8Array;
  kind?: number;
  bitmap?: ImageBitmap;
}

function isDrawableBitmap(val: unknown): val is ImageBitmap | HTMLImageElement | HTMLCanvasElement {
  if (!val || typeof val !== 'object') return false;
  return (
    (typeof ImageBitmap !== 'undefined' && val instanceof ImageBitmap) ||
    (typeof HTMLImageElement !== 'undefined' && val instanceof HTMLImageElement) ||
    (typeof HTMLCanvasElement !== 'undefined' && val instanceof HTMLCanvasElement)
  );
}

async function resolvePdfPageObject(
  objs: { has: (id: string) => boolean; get: (id: string, cb?: (v: unknown) => void) => unknown },
  key: string
): Promise<unknown> {
  if (objs.has(key)) {
    return objs.get(key);
  }
  return await new Promise<unknown>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, 1500);
    try {
      objs.get(key, (val: unknown) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(val);
        }
      });
    } catch {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(null);
      }
    }
  });
}

async function rawPdfJsImageToPng(raw: unknown): Promise<{ width: number; height: number; bytes: Uint8Array; previewUrl: string } | null> {
  if (!raw || typeof raw !== 'object') return null;

  if (isDrawableBitmap(raw)) {
    const w = 'width' in raw ? Number(raw.width) : 0;
    const h = 'height' in raw ? Number(raw.height) : 0;
    if (w <= 0 || h <= 0) return null;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(raw, 0, 0);
    const { bytes, previewUrl } = await canvasToBytesAndUrl(canvas, 'image/png', 1);
    return { width: w, height: h, bytes, previewUrl };
  }

  const obj = raw as RawPdfJsImage;
  if (obj.bitmap && isDrawableBitmap(obj.bitmap)) {
    return await rawPdfJsImageToPng(obj.bitmap);
  }

  const width = Number(obj.width ?? 0);
  const height = Number(obj.height ?? 0);
  const srcData = obj.data;
  if (width <= 0 || height <= 0 || !srcData) return null;

  const rgba = new Uint8ClampedArray(width * height * 4);
  const pixelCount = width * height;
  if (srcData.length >= pixelCount * 4) {
    rgba.set(srcData.subarray(0, pixelCount * 4));
  } else if (srcData.length >= pixelCount * 3) {
    for (let p = 0, s = 0, d = 0; p < pixelCount; p++, s += 3, d += 4) {
      rgba[d] = srcData[s];
      rgba[d + 1] = srcData[s + 1];
      rgba[d + 2] = srcData[s + 2];
      rgba[d + 3] = 255;
    }
  } else if (srcData.length >= pixelCount) {
    for (let p = 0, d = 0; p < pixelCount; p++, d += 4) {
      const v = srcData[p];
      rgba[d] = v;
      rgba[d + 1] = v;
      rgba[d + 2] = v;
      rgba[d + 3] = 255;
    }
  } else {
    // 1bpp bit-packed grayscale mask
    const rowBytes = Math.ceil(width / 8);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const byteIdx = y * rowBytes + (x >> 3);
        const bit = (srcData[byteIdx] >> (7 - (x & 7))) & 1;
        const v = bit ? 255 : 0;
        const d = (y * width + x) * 4;
        rgba[d] = v;
        rgba[d + 1] = v;
        rgba[d + 2] = v;
        rgba[d + 3] = 255;
      }
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const imgData = new ImageData(rgba, width, height);
  ctx.putImageData(imgData, 0, 0);
  const { bytes, previewUrl } = await canvasToBytesAndUrl(canvas, 'image/png', 1);
  return { width, height, bytes, previewUrl };
}

export async function extractPdfEmbeddedImages(
  pdfBytes: Uint8Array,
  baseName: string,
  opts: { pageRange?: string; fallbackToPageSnapshot?: boolean; snapshotScale?: number } = {}
): Promise<{ totalPages: number; images: ExtractedPdfImage[]; usedFallbackCount: number }> {
  const stem = baseName.replace(/\.pdf$/i, '') || 'document';
  const pdfDoc = await pdfjsLib.getDocument(buildPdfJsLoadParams(pdfBytes)).promise;
  const images: ExtractedPdfImage[] = [];
  let usedFallbackCount = 0;

  try {
    const selected = parsePageRangeSpec(opts.pageRange ?? '', pdfDoc.numPages);
    const ops = pdfjsLib.OPS;

    for (const pageNum of selected) {
      const page = await pdfDoc.getPage(pageNum);
      const opList = await page.getOperatorList();
      const seenKeys = new Set<string>();
      let pageExtracted = 0;

      for (let i = 0; i < opList.fnArray.length; i++) {
        const fn = opList.fnArray[i];
        const args = opList.argsArray[i];

        if (fn === ops.paintImageXObject || fn === ops.paintImageMaskXObject) {
          const arg0 = args?.[0];
          if (typeof arg0 === 'string') {
            if (seenKeys.has(arg0)) continue;
            seenKeys.add(arg0);
            const resolved =
              arg0.startsWith('g_')
                ? await resolvePdfPageObject(page.commonObjs, arg0)
                : await resolvePdfPageObject(page.objs, arg0);
            const png = await rawPdfJsImageToPng(resolved);
            if (png) {
              pageExtracted++;
              images.push({
                id: `p${pageNum}-xobj-${pageExtracted}`,
                pageNumber: pageNum,
                fileName: `${stem}-p${pageNum}-img${pageExtracted}.png`,
                width: png.width,
                height: png.height,
                source: 'xobject',
                bytes: png.bytes,
                previewUrl: png.previewUrl
              });
            }
          } else if (arg0 && typeof arg0 === 'object') {
            const png = await rawPdfJsImageToPng(arg0);
            if (png) {
              pageExtracted++;
              images.push({
                id: `p${pageNum}-mask-${pageExtracted}`,
                pageNumber: pageNum,
                fileName: `${stem}-p${pageNum}-img${pageExtracted}.png`,
                width: png.width,
                height: png.height,
                source: 'inline',
                bytes: png.bytes,
                previewUrl: png.previewUrl
              });
            }
          }
        } else if (fn === ops.paintInlineImageXObject && args?.[0]) {
          const png = await rawPdfJsImageToPng(args[0]);
          if (png) {
            pageExtracted++;
            images.push({
              id: `p${pageNum}-inline-${pageExtracted}`,
              pageNumber: pageNum,
              fileName: `${stem}-p${pageNum}-inline${pageExtracted}.png`,
              width: png.width,
              height: png.height,
              source: 'inline',
              bytes: png.bytes,
              previewUrl: png.previewUrl
            });
          }
        }
      }

      if (pageExtracted === 0 && opts.fallbackToPageSnapshot !== false) {
        const viewport = page.getViewport({ scale: opts.snapshotScale ?? 1.5 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport }).promise;
          const { bytes, previewUrl } = await canvasToBytesAndUrl(canvas, 'image/png', 1);
          usedFallbackCount++;
          images.push({
            id: `p${pageNum}-fallback`,
            pageNumber: pageNum,
            fileName: `${stem}-p${pageNum}-snapshot.png`,
            width: canvas.width,
            height: canvas.height,
            source: 'page-fallback',
            bytes,
            previewUrl
          });
        }
      }
    }

    return { totalPages: pdfDoc.numPages, images, usedFallbackCount };
  } finally {
    await pdfDoc.destroy();
  }
}

// ---------------------------------------------------------------------------
// 5. PDF -> Text & PDF -> HTML Reconstruction
// ---------------------------------------------------------------------------

export interface PdfReconstructedBlock {
  kind: 'h1' | 'h2' | 'h3' | 'p' | 'li';
  text: string;
}

export interface PdfPageTextResult {
  pageNumber: number;
  text: string;
  blocks: PdfReconstructedBlock[];
  wordCount: number;
  charCount: number;
}

export interface PdfTextHtmlExtraction {
  totalPages: number;
  pages: PdfPageTextResult[];
  plainText: string;
  bodyHtml: string;
  fullHtmlDocument: string;
  totalWords: number;
}

interface PositionedTextRun {
  str: string;
  x: number;
  y: number;
  width: number;
  fontSize: number;
}

interface VisualTextLine {
  y: number;
  xStart: number;
  fontSize: number;
  text: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function reconstructLinesFromRuns(runs: PositionedTextRun[]): VisualTextLine[] {
  if (runs.length === 0) return [];
  const sorted = [...runs].sort((a, b) => b.y - a.y || a.x - b.x);
  const buckets: PositionedTextRun[][] = [];

  for (const run of sorted) {
    if (!run.str) continue;
    const lastBucket = buckets[buckets.length - 1];
    if (!lastBucket) {
      buckets.push([run]);
      continue;
    }
    const refY = lastBucket[0].y;
    const tol = Math.max(2.5, Math.max(lastBucket[0].fontSize, run.fontSize) * 0.45);
    if (Math.abs(run.y - refY) <= tol) {
      lastBucket.push(run);
    } else {
      buckets.push([run]);
    }
  }

  const lines: VisualTextLine[] = [];
  for (const bucket of buckets) {
    bucket.sort((a, b) => a.x - b.x);
    let lineText = '';
    let prevEndX = bucket[0].x;
    let sizeWeightedSum = 0;
    let charLenSum = 0;

    for (let i = 0; i < bucket.length; i++) {
      const r = bucket[i];
      const text = r.str;
      if (i > 0) {
        const gap = r.x - prevEndX;
        const spaceThreshold = Math.max(1.5, r.fontSize * 0.22);
        if (gap > spaceThreshold && !lineText.endsWith(' ') && !text.startsWith(' ')) {
          lineText += ' ';
        }
      }
      lineText += text;
      const runWidth = r.width > 0 ? r.width : text.length * r.fontSize * 0.5;
      prevEndX = Math.max(prevEndX, r.x + runWidth);
      const len = text.trim().length;
      if (len > 0) {
        sizeWeightedSum += r.fontSize * len;
        charLenSum += len;
      }
    }

    const cleaned = lineText.replace(/\s+/g, ' ').trim();
    if (cleaned) {
      lines.push({
        y: bucket[0].y,
        xStart: bucket[0].x,
        fontSize: charLenSum > 0 ? sizeWeightedSum / charLenSum : bucket[0].fontSize,
        text: cleaned
      });
    }
  }
  return lines;
}

function classifyLinesToBlocks(lines: VisualTextLine[], medianSize: number): PdfReconstructedBlock[] {
  if (lines.length === 0) return [];

  const yGaps: number[] = [];
  for (let i = 1; i < lines.length; i++) {
    const gap = Math.abs(lines[i - 1].y - lines[i].y);
    if (gap > 1 && gap < medianSize * 4) yGaps.push(gap);
  }
  yGaps.sort((a, b) => a - b);
  const normalLineStep = yGaps.length > 0 ? yGaps[Math.floor(yGaps.length / 2)] : medianSize * 1.35;

  const blocks: PdfReconstructedBlock[] = [];
  let paraBuffer = '';
  let prevLine: VisualTextLine | null = null;

  const flushParagraph = () => {
    if (paraBuffer.trim()) {
      blocks.push({ kind: 'p', text: paraBuffer.trim() });
      paraBuffer = '';
    }
  };

  for (const line of lines) {
    const ratio = medianSize > 0 ? line.fontSize / medianSize : 1;
    const isShort = line.text.length <= 120;
    const bulletMatch = line.text.match(/^(?:[\u2022\u25AA\u25CF\u25E6\-*]|\d+[.)])\s+(.+)$/);

    if (isShort && ratio >= 1.5) {
      flushParagraph();
      blocks.push({ kind: 'h1', text: line.text });
      prevLine = line;
      continue;
    }
    if (isShort && ratio >= 1.24) {
      flushParagraph();
      blocks.push({ kind: 'h2', text: line.text });
      prevLine = line;
      continue;
    }
    if (isShort && ratio >= 1.12 && !bulletMatch && !/[.,;]$/.test(line.text)) {
      flushParagraph();
      blocks.push({ kind: 'h3', text: line.text });
      prevLine = line;
      continue;
    }
    if (bulletMatch) {
      flushParagraph();
      blocks.push({ kind: 'li', text: bulletMatch[1].trim() });
      prevLine = line;
      continue;
    }

    const gapFromPrev = prevLine ? Math.abs(prevLine.y - line.y) : 0;
    const isNewPara =
      prevLine !== null &&
      (gapFromPrev > normalLineStep * 1.48 ||
        Math.abs(line.fontSize - prevLine.fontSize) > 2.2);

    if (isNewPara) {
      flushParagraph();
    }

    if (!paraBuffer) {
      paraBuffer = line.text;
    } else if (paraBuffer.endsWith('-') && !paraBuffer.endsWith(' -')) {
      paraBuffer = paraBuffer.slice(0, -1) + line.text;
    } else {
      paraBuffer += ' ' + line.text;
    }
    prevLine = line;
  }

  flushParagraph();
  return blocks;
}

export async function extractPdfTextAndHtml(
  pdfBytes: Uint8Array,
  opts: { pageRange?: string; includePageMarkers?: boolean; title?: string } = {}
): Promise<PdfTextHtmlExtraction> {
  const pdfDoc = await pdfjsLib.getDocument(buildPdfJsLoadParams(pdfBytes)).promise;
  try {
    const selected = parsePageRangeSpec(opts.pageRange ?? '', pdfDoc.numPages);
    const rawPageLines: Array<{ pageNumber: number; lines: VisualTextLine[] }> = [];
    const allFontSizes: number[] = [];

    for (const pageNum of selected) {
      const page = await pdfDoc.getPage(pageNum);
      const content = await page.getTextContent();
      const runs: PositionedTextRun[] = [];
      for (const item of content.items) {
        if (!('str' in item) || typeof item.str !== 'string') continue;
        const tr = item.transform;
        const fontSize = Math.max(6, Math.hypot(tr[0], tr[1]) || item.height || 11);
        runs.push({
          str: item.str,
          x: tr[4],
          y: tr[5],
          width: item.width ?? 0,
          fontSize
        });
        if (item.str.trim()) allFontSizes.push(fontSize);
      }
      rawPageLines.push({ pageNumber: pageNum, lines: reconstructLinesFromRuns(runs) });
    }

    allFontSizes.sort((a, b) => a - b);
    const medianSize =
      allFontSizes.length > 0 ? allFontSizes[Math.floor(allFontSizes.length / 2)] : 11;

    const pages: PdfPageTextResult[] = [];
    const bodySections: string[] = [];
    const textChunks: string[] = [];

    for (const entry of rawPageLines) {
      const blocks = classifyLinesToBlocks(entry.lines, medianSize);
      const pageText = blocks
        .map((b) => (b.kind === 'li' ? `- ${b.text}` : b.text))
        .join('\n\n');
      const words = pageText.trim() ? pageText.trim().split(/\s+/).length : 0;
      pages.push({
        pageNumber: entry.pageNumber,
        text: pageText,
        blocks,
        wordCount: words,
        charCount: pageText.length
      });

      if (opts.includePageMarkers !== false && selected.length > 1) {
        textChunks.push(`--- Page ${entry.pageNumber} ---\n\n${pageText}`);
      } else {
        textChunks.push(pageText);
      }

      // Build semantic HTML for page
      const htmlParts: string[] = [];
      let inList = false;
      for (const b of blocks) {
        if (b.kind === 'li') {
          if (!inList) {
            htmlParts.push('<ul>');
            inList = true;
          }
          htmlParts.push(`  <li>${escapeHtml(b.text)}</li>`);
        } else {
          if (inList) {
            htmlParts.push('</ul>');
            inList = false;
          }
          htmlParts.push(`<${b.kind}>${escapeHtml(b.text)}</${b.kind}>`);
        }
      }
      if (inList) htmlParts.push('</ul>');

      bodySections.push(
        `<section data-page="${entry.pageNumber}">\n${htmlParts.join('\n')}\n</section>`
      );
    }

    const bodyHtml = DOMPurify.sanitize(bodySections.join('\n\n'), {
      FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form'],
      ALLOW_UNKNOWN_PROTOCOLS: false
    });

    const docTitle = escapeHtml(opts.title || 'Converted PDF Document');
    const fullHtmlDocument = [
      '<!doctype html>',
      '<html lang="en">',
      '<head>',
      '  <meta charset="utf-8">',
      '  <meta name="viewport" content="width=device-width, initial-scale=1">',
      `  <title>${docTitle}</title>`,
      '  <style>',
      '    body { font-family: system-ui, -apple-system, sans-serif; line-height: 1.6; max-width: 78ch; margin: 2.5rem auto; padding: 0 1.25rem; color: #111; }',
      '    section { margin-bottom: 2.5rem; padding-bottom: 1.5rem; border-bottom: 1px solid #e5e5e5; }',
      '    h1, h2, h3 { line-height: 1.25; margin-top: 1.5rem; }',
      '    ul { padding-left: 1.4rem; }',
      '  </style>',
      '</head>',
      '<body>',
      bodyHtml,
      '</body>',
      '</html>'
    ].join('\n');

    const plainText = textChunks.filter(Boolean).join('\n\n');
    const totalWords = pages.reduce((acc, p) => acc + p.wordCount, 0);

    return {
      totalPages: pdfDoc.numPages,
      pages,
      plainText,
      bodyHtml,
      fullHtmlDocument,
      totalWords
    };
  } finally {
    await pdfDoc.destroy();
  }
}

// ---------------------------------------------------------------------------
// 6. Images -> PDF (PNG, JPG, WebP, etc.)
// ---------------------------------------------------------------------------

export interface ImagePdfInput {
  name: string;
  bytes: Uint8Array;
  mime: string;
}

export interface ImagesToPdfOptions {
  pageSize: 'fit' | 'a4' | 'letter';
  orientation: 'auto' | 'portrait' | 'landscape';
  marginPt: number;
}

function isPngMagic(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  );
}

function isJpgMagic(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

async function transcodeImageToPngBytes(bytes: Uint8Array, mime: string): Promise<Uint8Array> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mime || 'image/webp' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image for PDF embedding'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, img.naturalWidth || 1);
    canvas.height = Math.max(1, img.naturalHeight || 1);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const outBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed'))), 'image/png', 1);
    });
    return new Uint8Array(await outBlob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function convertImagesToPdf(
  images: ImagePdfInput[],
  opts: ImagesToPdfOptions
): Promise<{ pdfBytes: Uint8Array; pageCount: number }> {
  if (images.length === 0) {
    throw new Error('Add at least one image to convert to PDF.');
  }

  const pdfDoc = await PDFDocument.create();
  const margin = Math.max(0, Math.min(120, Number.isFinite(opts.marginPt) ? opts.marginPt : 24));

  for (const img of images) {
    let embedded;
    if (isJpgMagic(img.bytes) || /jpe?g/i.test(img.mime)) {
      try {
        embedded = await pdfDoc.embedJpg(img.bytes);
      } catch {
        const pngFallback = await transcodeImageToPngBytes(img.bytes, img.mime);
        embedded = await pdfDoc.embedPng(pngFallback);
      }
    } else if (isPngMagic(img.bytes) || /png/i.test(img.mime)) {
      try {
        embedded = await pdfDoc.embedPng(img.bytes);
      } catch {
        const pngFallback = await transcodeImageToPngBytes(img.bytes, img.mime);
        embedded = await pdfDoc.embedPng(pngFallback);
      }
    } else {
      // WebP, GIF, BMP, SVG, AVIF -> convert cleanly via Canvas to PNG
      const pngBytes = await transcodeImageToPngBytes(img.bytes, img.mime);
      embedded = await pdfDoc.embedPng(pngBytes);
    }

    const imgW = embedded.width;
    const imgH = embedded.height;

    let pageW: number;
    let pageH: number;

    if (opts.pageSize === 'fit') {
      pageW = imgW + margin * 2;
      pageH = imgH + margin * 2;
    } else {
      const baseW = opts.pageSize === 'letter' ? 612 : 595.28;
      const baseH = opts.pageSize === 'letter' ? 792 : 841.89;
      const useLandscape =
        opts.orientation === 'landscape' ||
        (opts.orientation === 'auto' && imgW > imgH);
      pageW = useLandscape ? baseH : baseW;
      pageH = useLandscape ? baseW : baseH;
    }

    const page = pdfDoc.addPage([pageW, pageH]);
    const availW = Math.max(10, pageW - margin * 2);
    const availH = Math.max(10, pageH - margin * 2);
    const scale = Math.min(availW / imgW, availH / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    const x = (pageW - drawW) / 2;
    const y = (pageH - drawH) / 2;

    page.drawImage(embedded, { x, y, width: drawW, height: drawH });
  }

  const pdfBytes = await pdfDoc.save();
  return { pdfBytes, pageCount: pdfDoc.getPageCount() };
}

// ---------------------------------------------------------------------------
// 10. Sample PDF Generator (with real embedded PNG XObject + 2 pages)
// ---------------------------------------------------------------------------

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc, false);
  return out;
}

export function createSolidSamplePngBytes(width = 64, height = 64, rgbColor: [number, number, number] = [255, 216, 77]): Uint8Array {
  const stride = 1 + width * 3;
  const raw = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter None
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 3;
      const border = x < 3 || y < 3 || x >= width - 3 || y >= height - 3;
      raw[px] = border ? 17 : rgbColor[0];
      raw[px + 1] = border ? 17 : rgbColor[1];
      raw[px + 2] = border ? 17 : rgbColor[2];
    }
  }
  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const idat = zlibSync(raw);
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const c1 = makePngChunk('IHDR', ihdr);
  const c2 = makePngChunk('IDAT', idat);
  const c3 = makePngChunk('IEND', new Uint8Array(0));
  const out = new Uint8Array(sig.length + c1.length + c2.length + c3.length);
  let off = 0;
  for (const part of [sig, c1, c2, c3]) {
    out.set(part, off);
    off += part.length;
  }
  return out;
}

export async function createSamplePdfBytes(): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const p1 = pdfDoc.addPage([595.28, 841.89]);
  p1.drawRectangle({ x: 48, y: 740, width: 499, height: 52, color: rgb(1, 0.85, 0.3), borderColor: rgb(0.07, 0.07, 0.07), borderWidth: 2 });
  p1.drawText('LeelKit Local PDF Sample', { x: 64, y: 760, size: 22, font: fontBold, color: rgb(0.07, 0.07, 0.07) });

  p1.drawText('Overview', { x: 48, y: 700, size: 15, font: fontBold, color: rgb(0.07, 0.07, 0.07) });
  p1.drawText(
    'This two-page PDF is generated completely offline in your browser for testing conversions.',
    { x: 48, y: 676, size: 11, font: fontReg, color: rgb(0.15, 0.15, 0.15) }
  );
  p1.drawText('- Zero external network requests or server uploads', { x: 56, y: 648, size: 11, font: fontReg, color: rgb(0.15, 0.15, 0.15) });
  p1.drawText('- Crisp rasterization to PNG, JPG, and WebP formats', { x: 56, y: 630, size: 11, font: fontReg, color: rgb(0.15, 0.15, 0.15) });

  const samplePng = createSolidSamplePngBytes(96, 72, [110, 231, 183]);
  const embeddedImg = await pdfDoc.embedPng(samplePng);
  p1.drawImage(embeddedImg, { x: 48, y: 500, width: 128, height: 96 });
  p1.drawText('Embedded Raster Graphic (96x72)', { x: 48, y: 482, size: 10, font: fontReg, color: rgb(0.35, 0.35, 0.35) });

  const p2 = pdfDoc.addPage([595.28, 841.89]);
  p2.drawRectangle({ x: 48, y: 740, width: 499, height: 52, color: rgb(0.43, 0.91, 0.72), borderColor: rgb(0.07, 0.07, 0.07), borderWidth: 2 });
  p2.drawText('Page 2: Structured Extraction', { x: 64, y: 760, size: 20, font: fontBold, color: rgb(0.07, 0.07, 0.07) });
  p2.drawText(
    'Positioned text runs are clustered into headings, paragraphs, and list items cleanly.',
    { x: 48, y: 696, size: 11, font: fontReg, color: rgb(0.15, 0.15, 0.15) }
  );

  return await pdfDoc.save();
}
