import DOMPurify from 'dompurify';
import { XMLParser } from 'fast-xml-parser';
import { strFromU8, strToU8, unzipSync, zipSync, zlibSync } from 'fflate';
import type mammothModule from 'mammoth';
import { marked, type Token, type Tokens } from 'marked';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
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

export function wrapWinAnsiLine(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const clean = normalizeWinAnsiText(text).replace(/\n+/g, ' ');
  if (!clean.trim()) return [''];
  const words = clean.split(/(\s+)/).filter((w) => w.length > 0);
  const lines: string[] = [];
  let current = '';

  for (const token of words) {
    if (!current && /^\s+$/.test(token)) continue;
    const candidate = current + token;
    if (font.widthOfTextAtSize(candidate.trimEnd(), fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current.trimEnd().length > 0) {
        lines.push(current.trimEnd());
        current = token.trimStart();
      } else {
        // Hard-break a single long word
        let chunk = '';
        for (const ch of token.trim()) {
          if (font.widthOfTextAtSize(chunk + ch, fontSize) <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      }
    }
  }
  if (current.trimEnd().length > 0) {
    lines.push(current.trimEnd());
  }
  return lines.length > 0 ? lines : [''];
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
// 7. Styled Document Typesetter (Text, Markdown, HTML, DOCX -> PDF)
// ---------------------------------------------------------------------------

export interface TextSpan {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
}

export type DocBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4; text: string }
  | { type: 'paragraph'; spans: TextSpan[] }
  | { type: 'list-item'; ordered: boolean; index: number; depth: number; spans: TextSpan[] }
  | { type: 'blockquote'; spans: TextSpan[] }
  | { type: 'code'; text: string; lang?: string }
  | { type: 'hr' };

export interface DocumentPdfOptions {
  pageSize?: 'a4' | 'letter';
  fontFamily?: 'helvetica' | 'times' | 'courier';
  fontSize?: number;
  marginPt?: number;
  lineHeight?: number;
  title?: string;
  showPageNumbers?: boolean;
}

export function parsePlainTextToBlocks(text: string): DocBlock[] {
  const normalized = text.replace(/\r\n?/g, '\n');
  const paragraphs = normalized.split(/\n{2,}/);
  const blocks: DocBlock[] = [];
  for (const para of paragraphs) {
    const lines = para.split('\n').map((l) => l.trimEnd());
    const joined = lines.join('\n').trim();
    if (!joined) continue;
    for (const line of lines) {
      if (line.trim()) {
        blocks.push({ type: 'paragraph', spans: [{ text: line }] });
      }
    }
  }
  if (blocks.length === 0) {
    blocks.push({ type: 'paragraph', spans: [{ text: normalized.trim() || ' ' }] });
  }
  return blocks;
}

function tokensToSpans(tokens: Token[] | undefined, style: { bold?: boolean; italic?: boolean } = {}): TextSpan[] {
  if (!tokens || tokens.length === 0) return [];
  const spans: TextSpan[] = [];
  for (const tok of tokens) {
    if (tok.type === 'strong') {
      spans.push(...tokensToSpans((tok as Tokens.Strong).tokens, { ...style, bold: true }));
    } else if (tok.type === 'em') {
      spans.push(...tokensToSpans((tok as Tokens.Em).tokens, { ...style, italic: true }));
    } else if (tok.type === 'codespan') {
      spans.push({ text: (tok as Tokens.Codespan).text, code: true, bold: style.bold });
    } else if (tok.type === 'link') {
      const linkTok = tok as Tokens.Link;
      const inner = tokensToSpans(linkTok.tokens, style);
      if (inner.length > 0) spans.push(...inner);
      else spans.push({ text: linkTok.text || linkTok.href, ...style });
    } else if (tok.type === 'br') {
      spans.push({ text: ' ', ...style });
    } else if ('tokens' in tok && Array.isArray((tok as { tokens?: Token[] }).tokens)) {
      spans.push(...tokensToSpans((tok as { tokens?: Token[] }).tokens, style));
    } else if ('text' in tok && typeof (tok as { text?: string }).text === 'string') {
      spans.push({ text: (tok as { text: string }).text, ...style });
    } else if ('raw' in tok) {
      spans.push({ text: tok.raw, ...style });
    }
  }
  return spans;
}

export function parseMarkdownToBlocks(markdown: string): DocBlock[] {
  const tokens = marked.lexer(markdown);
  const blocks: DocBlock[] = [];

  const walk = (list: Token[], depth = 0) => {
    for (const tok of list) {
      if (tok.type === 'space') continue;
      if (tok.type === 'heading') {
        const h = tok as Tokens.Heading;
        const level = Math.max(1, Math.min(4, h.depth)) as 1 | 2 | 3 | 4;
        const text = tokensToSpans(h.tokens).map((s) => s.text).join('') || h.text;
        blocks.push({ type: 'heading', level, text });
      } else if (tok.type === 'paragraph') {
        const p = tok as Tokens.Paragraph;
        const spans = tokensToSpans(p.tokens);
        if (spans.length > 0) blocks.push({ type: 'paragraph', spans });
      } else if (tok.type === 'text') {
        const t = tok as Tokens.Text;
        const spans = t.tokens ? tokensToSpans(t.tokens) : [{ text: t.text }];
        if (spans.length > 0) blocks.push({ type: 'paragraph', spans });
      } else if (tok.type === 'code') {
        const c = tok as Tokens.Code;
        blocks.push({ type: 'code', text: c.text, lang: c.lang || undefined });
      } else if (tok.type === 'blockquote') {
        const bq = tok as Tokens.Blockquote;
        const innerSpans: TextSpan[] = [];
        for (const child of bq.tokens) {
          if ('tokens' in child && Array.isArray((child as { tokens?: Token[] }).tokens)) {
            innerSpans.push(...tokensToSpans((child as { tokens?: Token[] }).tokens));
            innerSpans.push({ text: ' ' });
          } else if ('text' in child) {
            innerSpans.push({ text: String((child as { text: string }).text) + ' ' });
          }
        }
        if (innerSpans.length > 0) blocks.push({ type: 'blockquote', spans: innerSpans });
      } else if (tok.type === 'list') {
        const listTok = tok as Tokens.List;
        listTok.items.forEach((item, idx) => {
          const itemSpans: TextSpan[] = [];
          const nestedLists: Token[] = [];
          for (const child of item.tokens) {
            if (child.type === 'list') {
              nestedLists.push(child);
            } else if ('tokens' in child && Array.isArray((child as { tokens?: Token[] }).tokens)) {
              itemSpans.push(...tokensToSpans((child as { tokens?: Token[] }).tokens));
            } else if ('text' in child) {
              itemSpans.push({ text: String((child as { text: string }).text) });
            }
          }
          if (itemSpans.length > 0) {
            blocks.push({
              type: 'list-item',
              ordered: Boolean(listTok.ordered),
              index: Number(listTok.start || 1) + idx,
              depth,
              spans: itemSpans
            });
          }
          if (nestedLists.length > 0) walk(nestedLists, depth + 1);
        });
      } else if (tok.type === 'table') {
        const tbl = tok as Tokens.Table;
        const headerText = tbl.header.map((h) => tokensToSpans(h.tokens).map((s) => s.text).join('')).join('  |  ');
        blocks.push({ type: 'paragraph', spans: [{ text: headerText, bold: true }] });
        for (const row of tbl.rows) {
          const rowText = row.map((cell) => tokensToSpans(cell.tokens).map((s) => s.text).join('')).join('  |  ');
          blocks.push({ type: 'paragraph', spans: [{ text: rowText }] });
        }
      } else if (tok.type === 'hr') {
        blocks.push({ type: 'hr' });
      }
    }
  };

  walk(tokens);
  return blocks;
}

export function sanitizeHtmlForPdf(dirtyHtml: string): string {
  return DOMPurify.sanitize(dirtyHtml, {
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'textarea', 'button'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur'],
    ALLOW_UNKNOWN_PROTOCOLS: false
  });
}

function collectDomInlineSpans(node: Node, style: { bold?: boolean; italic?: boolean; code?: boolean } = {}): TextSpan[] {
  if (node.nodeType === 3) {
    const raw = (node.textContent ?? '').replace(/\s+/g, ' ');
    return raw ? [{ text: raw, ...style }] : [];
  }
  if (node.nodeType !== 1) return [];
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  if (tag === 'br') return [{ text: ' ', ...style }];
  const nextStyle = {
    bold: style.bold || tag === 'strong' || tag === 'b',
    italic: style.italic || tag === 'em' || tag === 'i',
    code: style.code || tag === 'code' || tag === 'kbd'
  };
  const out: TextSpan[] = [];
  for (const child of Array.from(el.childNodes)) {
    out.push(...collectDomInlineSpans(child, nextStyle));
  }
  return out;
}

export function parseHtmlToBlocks(dirtyHtml: string): DocBlock[] {
  const cleanHtml = sanitizeHtmlForPdf(dirtyHtml);
  const blocks: DocBlock[] = [];

  if (typeof DOMParser === 'undefined') {
    const stripped = cleanHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return parsePlainTextToBlocks(stripped);
  }

  const doc = new DOMParser().parseFromString(cleanHtml, 'text/html');

  const walkEl = (el: Element, depth = 0) => {
    for (const child of Array.from(el.children)) {
      const tag = child.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) {
        const lvl = Math.max(1, Math.min(4, Number(tag[1]))) as 1 | 2 | 3 | 4;
        const txt = (child.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (txt) blocks.push({ type: 'heading', level: lvl, text: txt });
      } else if (tag === 'pre') {
        const txt = (child.textContent ?? '').replace(/\r\n?/g, '\n').trimEnd();
        if (txt) blocks.push({ type: 'code', text: txt });
      } else if (tag === 'blockquote') {
        const spans = collectDomInlineSpans(child);
        if (spans.length > 0) blocks.push({ type: 'blockquote', spans });
      } else if (tag === 'ul' || tag === 'ol') {
        const ordered = tag === 'ol';
        let idx = 1;
        for (const li of Array.from(child.children)) {
          if (li.tagName.toLowerCase() !== 'li') continue;
          const inlineChildren: TextSpan[] = [];
          const nestedLists: Element[] = [];
          for (const liNode of Array.from(li.childNodes)) {
            if (
              liNode.nodeType === 1 &&
              ['ul', 'ol'].includes((liNode as Element).tagName.toLowerCase())
            ) {
              nestedLists.push(liNode as Element);
            } else {
              inlineChildren.push(...collectDomInlineSpans(liNode));
            }
          }
          const hasText = inlineChildren.some((s) => s.text.trim().length > 0);
          if (hasText) {
            blocks.push({
              type: 'list-item',
              ordered,
              index: idx++,
              depth,
              spans: inlineChildren
            });
          }
          for (const nl of nestedLists) {
            walkEl(nl.parentElement ?? nl, depth + 1);
          }
        }
      } else if (tag === 'hr') {
        blocks.push({ type: 'hr' });
      } else if (tag === 'table') {
        for (const tr of Array.from(child.querySelectorAll('tr'))) {
          const cells = Array.from(tr.children).map((c) => (c.textContent ?? '').trim());
          const isHeader = tr.children[0]?.tagName.toLowerCase() === 'th';
          if (cells.some(Boolean)) {
            blocks.push({
              type: 'paragraph',
              spans: [{ text: cells.join('  |  '), bold: isHeader }]
            });
          }
        }
      } else if (tag === 'p') {
        const spans = collectDomInlineSpans(child);
        if (spans.some((s) => s.text.trim().length > 0)) {
          blocks.push({ type: 'paragraph', spans });
        }
      } else if (child.children.length > 0) {
        walkEl(child, depth);
      } else {
        const spans = collectDomInlineSpans(child);
        if (spans.some((s) => s.text.trim().length > 0)) {
          blocks.push({ type: 'paragraph', spans });
        }
      }
    }
  };

  walkEl(doc.body);
  if (blocks.length === 0) {
    const txt = (doc.body.textContent ?? '').trim();
    return parsePlainTextToBlocks(txt);
  }
  return blocks;
}

interface PositionedSpanSegment {
  text: string;
  font: PDFFont;
  isCode: boolean;
}

function wrapStyledSpans(
  spans: TextSpan[],
  pickFont: (s: TextSpan) => PDFFont,
  fontSize: number,
  maxWidth: number
): PositionedSpanSegment[][] {
  const words: Array<{ text: string; font: PDFFont; isCode: boolean }> = [];
  for (const span of spans) {
    const clean = normalizeWinAnsiText(span.text).replace(/\n+/g, ' ');
    if (!clean) continue;
    const font = pickFont(span);
    const parts = clean.split(/(\s+)/).filter((p) => p.length > 0);
    for (const part of parts) {
      words.push({ text: part, font, isCode: Boolean(span.code) });
    }
  }

  const lines: PositionedSpanSegment[][] = [];
  let currLine: PositionedSpanSegment[] = [];
  let currWidth = 0;

  for (const w of words) {
    const isSpace = /^\s+$/.test(w.text);
    if (currLine.length === 0 && isSpace) continue;
    const wWidth = w.font.widthOfTextAtSize(w.text, fontSize);
    if (currWidth + wWidth <= maxWidth || currLine.length === 0) {
      currLine.push(w);
      currWidth += wWidth;
    } else {
      lines.push(currLine);
      currLine = isSpace ? [] : [w];
      currWidth = isSpace ? 0 : wWidth;
    }
  }
  if (currLine.length > 0) lines.push(currLine);
  return lines.length > 0 ? lines : [[{ text: '', font: pickFont({ text: '' }), isCode: false }]];
}

export async function renderBlocksToPdfBytes(
  blocks: DocBlock[],
  opts: DocumentPdfOptions = {}
): Promise<{ pdfBytes: Uint8Array; pageCount: number }> {
  const pdfDoc = await PDFDocument.create();
  if (opts.title) pdfDoc.setTitle(normalizeWinAnsiText(opts.title));

  const family = opts.fontFamily ?? 'helvetica';
  const fontReg = await pdfDoc.embedFont(
    family === 'times'
      ? StandardFonts.TimesRoman
      : family === 'courier'
        ? StandardFonts.Courier
        : StandardFonts.Helvetica
  );
  const fontBold = await pdfDoc.embedFont(
    family === 'times'
      ? StandardFonts.TimesRomanBold
      : family === 'courier'
        ? StandardFonts.CourierBold
        : StandardFonts.HelveticaBold
  );
  const fontItalic = await pdfDoc.embedFont(
    family === 'times'
      ? StandardFonts.TimesRomanItalic
      : family === 'courier'
        ? StandardFonts.CourierOblique
        : StandardFonts.HelveticaOblique
  );
  const fontCode = await pdfDoc.embedFont(StandardFonts.Courier);

  const pickFont = (s: TextSpan): PDFFont => {
    if (s.code) return fontCode;
    if (s.bold) return fontBold;
    if (s.italic) return fontItalic;
    return fontReg;
  };

  const pageW = opts.pageSize === 'letter' ? 612 : 595.28;
  const pageH = opts.pageSize === 'letter' ? 792 : 841.89;
  const margin = Math.max(24, Math.min(108, opts.marginPt ?? 54));
  const baseSize = Math.max(8, Math.min(20, opts.fontSize ?? 11));
  const lineHeightMul = Math.max(1.1, Math.min(2.2, opts.lineHeight ?? 1.45));
  const contentW = pageW - margin * 2;
  const ink = rgb(0.07, 0.07, 0.07);
  const muted = rgb(0.32, 0.3, 0.27);
  const accentBg = rgb(0.96, 0.94, 0.9);
  const ruleCol = rgb(0.8, 0.78, 0.73);

  let page: PDFPage = pdfDoc.addPage([pageW, pageH]);
  let y = pageH - margin;

  const ensureSpace = (neededHeight: number) => {
    if (y - neededHeight < margin + 16) {
      page = pdfDoc.addPage([pageW, pageH]);
      y = pageH - margin;
    }
  };

  for (const block of blocks) {
    if (block.type === 'hr') {
      ensureSpace(16);
      y -= 6;
      page.drawLine({
        start: { x: margin, y },
        end: { x: pageW - margin, y },
        thickness: 1,
        color: ruleCol
      });
      y -= 10;
      continue;
    }

    if (block.type === 'heading') {
      const sizes: Record<1 | 2 | 3 | 4, number> = {
        1: baseSize + 9,
        2: baseSize + 5,
        3: baseSize + 2.5,
        4: baseSize + 1
      };
      const hSize = sizes[block.level];
      const hLines = wrapWinAnsiLine(block.text, fontBold, hSize, contentW);
      const step = hSize * 1.3;
      ensureSpace(hLines.length * step + 14);
      y -= block.level === 1 ? 6 : 10;
      for (const line of hLines) {
        page.drawText(line, { x: margin, y: y - hSize, size: hSize, font: fontBold, color: ink });
        y -= step;
      }
      if (block.level === 1) {
        page.drawLine({
          start: { x: margin, y: y + 2 },
          end: { x: pageW - margin, y: y + 2 },
          thickness: 1.5,
          color: ink
        });
        y -= 6;
      }
      y -= 4;
      continue;
    }

    if (block.type === 'code') {
      const codeSize = Math.max(8, baseSize - 1.5);
      const step = codeSize * 1.35;
      const rawLines = normalizeWinAnsiText(block.text).split('\n');
      const wrapped: string[] = [];
      for (const rl of rawLines) {
        wrapped.push(...wrapWinAnsiLine(rl, fontCode, codeSize, contentW - 20));
      }
      const boxH = wrapped.length * step + 14;
      ensureSpace(Math.min(boxH, 140));
      if (y - boxH < margin + 16) {
        // Multi-line code block split cleanly line-by-line
        y -= 4;
        for (const cl of wrapped) {
          ensureSpace(step + 6);
          page.drawRectangle({
            x: margin,
            y: y - step,
            width: contentW,
            height: step + 2,
            color: accentBg
          });
          page.drawText(cl, {
            x: margin + 10,
            y: y - codeSize - 1,
            size: codeSize,
            font: fontCode,
            color: ink
          });
          y -= step;
        }
        y -= 8;
      } else {
        page.drawRectangle({
          x: margin,
          y: y - boxH,
          width: contentW,
          height: boxH,
          color: accentBg,
          borderColor: ruleCol,
          borderWidth: 1
        });
        let cy = y - 8;
        for (const cl of wrapped) {
          page.drawText(cl, {
            x: margin + 10,
            y: cy - codeSize,
            size: codeSize,
            font: fontCode,
            color: ink
          });
          cy -= step;
        }
        y -= boxH + 8;
      }
      continue;
    }

    if (block.type === 'blockquote') {
      const step = baseSize * lineHeightMul;
      const lines = wrapStyledSpans(block.spans, pickFont, baseSize, contentW - 20);
      for (const lineSegs of lines) {
        ensureSpace(step + 4);
        page.drawRectangle({
          x: margin,
          y: y - step + 2,
          width: 3,
          height: step - 2,
          color: rgb(0.95, 0.72, 0.1)
        });
        let cx = margin + 12;
        for (const seg of lineSegs) {
          page.drawText(seg.text, {
            x: cx,
            y: y - baseSize,
            size: baseSize,
            font: seg.font,
            color: muted
          });
          cx += seg.font.widthOfTextAtSize(seg.text, baseSize);
        }
        y -= step;
      }
      y -= 6;
      continue;
    }

    if (block.type === 'list-item') {
      const indent = 16 + block.depth * 14;
      const step = baseSize * lineHeightMul;
      const marker = block.ordered ? `${block.index}.` : '*';
      const lines = wrapStyledSpans(block.spans, pickFont, baseSize, contentW - indent - 14);
      lines.forEach((lineSegs, idx) => {
        ensureSpace(step + 4);
        if (idx === 0) {
          page.drawText(marker, {
            x: margin + indent - 12,
            y: y - baseSize,
            size: baseSize,
            font: fontBold,
            color: ink
          });
        }
        let cx = margin + indent + 4;
        for (const seg of lineSegs) {
          if (seg.isCode) {
            const segW = seg.font.widthOfTextAtSize(seg.text, baseSize);
            page.drawRectangle({
              x: cx - 1,
              y: y - baseSize - 2,
              width: segW + 2,
              height: baseSize + 3,
              color: accentBg
            });
          }
          page.drawText(seg.text, {
            x: cx,
            y: y - baseSize,
            size: baseSize,
            font: seg.font,
            color: ink
          });
          cx += seg.font.widthOfTextAtSize(seg.text, baseSize);
        }
        y -= step;
      });
      y -= 2;
      continue;
    }

    // Paragraph
    const step = baseSize * lineHeightMul;
    const lines = wrapStyledSpans(block.spans, pickFont, baseSize, contentW);
    for (const lineSegs of lines) {
      ensureSpace(step + 4);
      let cx = margin;
      for (const seg of lineSegs) {
        if (seg.isCode) {
          const segW = seg.font.widthOfTextAtSize(seg.text, baseSize);
          page.drawRectangle({
            x: cx - 1,
            y: y - baseSize - 2,
            width: segW + 2,
            height: baseSize + 3,
            color: accentBg
          });
        }
        page.drawText(seg.text, {
          x: cx,
          y: y - baseSize,
          size: baseSize,
          font: seg.font,
          color: ink
        });
        cx += seg.font.widthOfTextAtSize(seg.text, baseSize);
      }
      y -= step;
    }
    y -= 6;
  }

  if (opts.showPageNumbers !== false) {
    const pages = pdfDoc.getPages();
    pages.forEach((p, idx) => {
      const label = `Page ${idx + 1} of ${pages.length}`;
      const w = fontReg.widthOfTextAtSize(label, 8.5);
      p.drawText(label, {
        x: (pageW - w) / 2,
        y: Math.max(14, margin * 0.42),
        size: 8.5,
        font: fontReg,
        color: muted
      });
    });
  }

  const pdfBytes = await pdfDoc.save();
  return { pdfBytes, pageCount: pdfDoc.getPageCount() };
}

export async function convertTextToPdf(text: string, opts: DocumentPdfOptions = {}) {
  const blocks = parsePlainTextToBlocks(text);
  return await renderBlocksToPdfBytes(blocks, opts);
}

export async function convertMarkdownToPdf(markdown: string, opts: DocumentPdfOptions = {}) {
  const blocks = parseMarkdownToBlocks(markdown);
  const html = sanitizeHtmlForPdf(marked.parse(markdown, { async: false, gfm: true }) as string);
  const pdf = await renderBlocksToPdfBytes(blocks, opts);
  return { ...pdf, html, blockCount: blocks.length };
}

export async function convertHtmlToPdf(html: string, opts: DocumentPdfOptions = {}) {
  const cleanHtml = sanitizeHtmlForPdf(html);
  const blocks = parseHtmlToBlocks(cleanHtml);
  const pdf = await renderBlocksToPdfBytes(blocks, opts);
  return { ...pdf, cleanHtml, blockCount: blocks.length };
}

// ---------------------------------------------------------------------------
// 8. DOCX -> PDF (mammoth + pdf-lib) & Sample DOCX Generator
// ---------------------------------------------------------------------------

export async function convertDocxToPdf(
  docxBytes: Uint8Array,
  opts: DocumentPdfOptions = {}
): Promise<{ pdfBytes: Uint8Array; html: string; warnings: string[]; pageCount: number; blockCount: number }> {
  const copy = new Uint8Array(docxBytes.byteLength);
  copy.set(docxBytes);
  // mammoth and its XML and ZIP dependencies load only for DOCX input.
  const mammothImport = (await import('mammoth')) as { default?: typeof mammothModule };
  const mammoth = mammothImport.default ?? (mammothImport as unknown as typeof mammothModule);
  const input: Parameters<typeof mammothModule.convertToHtml>[0] =
    typeof Buffer !== 'undefined'
      ? { buffer: Buffer.from(copy) }
      : { arrayBuffer: copy.buffer };

  const res = await mammoth.convertToHtml(input);

  let html = sanitizeHtmlForPdf(res.value || '');
  if (!html.trim()) {
    const raw = await mammoth.extractRawText(input);
    html = `<p>${escapeHtml(raw.value || '')}</p>`;
  }

  const blocks = parseHtmlToBlocks(html);
  const pdf = await renderBlocksToPdfBytes(blocks, opts);
  return {
    pdfBytes: pdf.pdfBytes,
    html,
    warnings: (res.messages ?? []).map((m) => m.message),
    pageCount: pdf.pageCount,
    blockCount: blocks.length
  };
}

export function createSampleDocxBytes(): Uint8Array {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p>
      <w:pPr><w:pStyle w:val="Heading1"/></w:pPr>
      <w:r><w:t>LeelKit Quarterly Architecture Brief</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:t>This Word (.docx) document was parsed and typeset into a multi-page PDF </w:t></w:r>
      <w:r><w:rPr><w:b/></w:rPr><w:t>100% locally inside your browser</w:t></w:r>
      <w:r><w:t> without uploading any file to external servers.</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:pStyle w:val="Heading2"/></w:pPr>
      <w:r><w:t>Key Highlights</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:pStyle w:val="ListParagraph"/></w:pPr>
      <w:r><w:t>Local OOXML extraction powered by Mammoth and DOMPurify sanitization.</w:t></w:r>
    </w:p>
    <w:p>
      <w:pPr><w:pStyle w:val="ListParagraph"/></w:pPr>
      <w:r><w:t>Crisp vector typography via pdf-lib with automatic pagination.</w:t></w:r>
    </w:p>
    <w:p>
      <w:r><w:rPr><w:i/></w:rPr><w:t>Generated offline by LeelKit.</w:t></w:r>
    </w:p>
  </w:body>
</w:document>`;

  return zipSync({
    '[Content_Types].xml': strToU8(contentTypes),
    '_rels/.rels': strToU8(rels),
    'word/document.xml': strToU8(documentXml)
  });
}

// ---------------------------------------------------------------------------
// 9. PPTX -> PDF (fflate + fast-xml-parser + pdf-lib) & Sample PPTX Generator
// ---------------------------------------------------------------------------

export interface PptxParagraph {
  text: string;
  level: number;
  isBullet: boolean;
}

export interface PptxSlideData {
  slideNumber: number;
  title: string;
  bodyParagraphs: PptxParagraph[];
  notes: string;
}

export interface PptxToPdfOptions {
  includeNotes?: boolean;
  accentHex?: string;
  slideTheme?: 'light' | 'dark';
}

function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

function extractTextFromPNode(pNode: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const r of asArray(pNode.r as Record<string, unknown> | Record<string, unknown>[])) {
    const t = r?.t;
    if (typeof t === 'string' || typeof t === 'number') {
      parts.push(String(t));
    } else if (t && typeof t === 'object' && '#text' in t) {
      parts.push(String((t as Record<string, unknown>)['#text'] ?? ''));
    }
  }
  for (const fld of asArray(pNode.fld as Record<string, unknown> | Record<string, unknown>[])) {
    const t = fld?.t;
    if (typeof t === 'string' || typeof t === 'number') parts.push(String(t));
  }
  return parts.join('').replace(/\s+/g, ' ').trim();
}

function parseHexRgb(hex: string) {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return rgb(1, 0.85, 0.3);
  return rgb(
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255
  );
}

export function parsePptxSlides(pptxBytes: Uint8Array): PptxSlideData[] {
  const archive = unzipSync(pptxBytes);
  const xmlParser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    removeNSPrefix: true,
    trimValues: false
  });

  const slideEntries = Object.keys(archive)
    .map((path) => {
      const m = path.match(/^ppt\/slides\/slide(\d+)\.xml$/i);
      return m ? { path, num: Number(m[1]) } : null;
    })
    .filter((item): item is { path: string; num: number } => item !== null)
    .sort((a, b) => a.num - b.num);

  if (slideEntries.length === 0) {
    throw new Error('No slides found inside PPTX archive (expected ppt/slides/slide*.xml).');
  }

  const slides: PptxSlideData[] = [];

  for (const entry of slideEntries) {
    const xmlStr = strFromU8(archive[entry.path]);
    const parsed = xmlParser.parse(xmlStr) as Record<string, unknown>;
    const sld = (parsed.sld ?? parsed) as Record<string, unknown>;
    const cSld = (sld.cSld ?? {}) as Record<string, unknown>;
    const spTree = (cSld.spTree ?? {}) as Record<string, unknown>;

    let title = '';
    const bodyParagraphs: PptxParagraph[] = [];

    for (const sp of asArray(spTree.sp as Record<string, unknown> | Record<string, unknown>[])) {
      const nvSpPr = (sp.nvSpPr ?? {}) as Record<string, unknown>;
      const nvPr = (nvSpPr.nvPr ?? {}) as Record<string, unknown>;
      const ph = (nvPr.ph ?? {}) as Record<string, unknown>;
      const phType = String(ph['@_type'] ?? '');
      if (phType === 'sldNum' || phType === 'ftr' || phType === 'dt') continue;

      const txBody = sp.txBody as Record<string, unknown> | undefined;
      if (!txBody) continue;
      const pList = asArray(txBody.p as Record<string, unknown> | Record<string, unknown>[]);
      const isTitleShape = phType === 'title' || phType === 'ctrTitle';

      for (const pNode of pList) {
        const text = extractTextFromPNode(pNode);
        if (!text) continue;
        if (isTitleShape && !title) {
          title = text;
        } else {
          const pPr = (pNode.pPr ?? {}) as Record<string, unknown>;
          const lvl = Number(pPr['@_lvl'] ?? 0) || 0;
          const isBullet = !('buNone' in pPr) && phType !== 'subTitle';
          bodyParagraphs.push({ text, level: lvl, isBullet });
        }
      }
    }

    // Also inspect tables inside graphicFrame if present
    for (const gf of asArray(spTree.graphicFrame as Record<string, unknown> | Record<string, unknown>[])) {
      const graphic = (gf.graphic ?? {}) as Record<string, unknown>;
      const graphicData = (graphic.graphicData ?? {}) as Record<string, unknown>;
      const tbl = graphicData.tbl as Record<string, unknown> | undefined;
      if (!tbl) continue;
      for (const tr of asArray(tbl.tr as Record<string, unknown> | Record<string, unknown>[])) {
        const rowCells: string[] = [];
        for (const tc of asArray(tr.tc as Record<string, unknown> | Record<string, unknown>[])) {
          const txBody = tc.txBody as Record<string, unknown> | undefined;
          if (!txBody) continue;
          const cellText = asArray(txBody.p as Record<string, unknown>[])
            .map(extractTextFromPNode)
            .filter(Boolean)
            .join(' ');
          if (cellText) rowCells.push(cellText);
        }
        if (rowCells.length > 0) {
          bodyParagraphs.push({ text: rowCells.join('  |  '), level: 0, isBullet: false });
        }
      }
    }

    // Resolve speaker notes via slide relationships or notesSlideN.xml fallback
    let notes = '';
    const relsPath = `ppt/slides/_rels/slide${entry.num}.xml.rels`;
    let notesPath = `ppt/notesSlides/notesSlide${entry.num}.xml`;
    if (archive[relsPath]) {
      const relsParsed = xmlParser.parse(strFromU8(archive[relsPath])) as Record<string, unknown>;
      const relRoot = (relsParsed.Relationships ?? {}) as Record<string, unknown>;
      for (const rel of asArray(relRoot.Relationship as Record<string, unknown>[])) {
        const typeStr = String(rel['@_Type'] ?? '');
        const targetStr = String(rel['@_Target'] ?? '');
        if (typeStr.includes('notesSlide') && targetStr) {
          const resolved = targetStr.replace(/^\.\.\//, 'ppt/');
          if (archive[resolved]) notesPath = resolved;
        }
      }
    }

    if (archive[notesPath]) {
      const notesParsed = xmlParser.parse(strFromU8(archive[notesPath])) as Record<string, unknown>;
      const nSld = (notesParsed.notes ?? notesParsed) as Record<string, unknown>;
      const ncSld = (nSld.cSld ?? {}) as Record<string, unknown>;
      const nSpTree = (ncSld.spTree ?? {}) as Record<string, unknown>;
      const noteLines: string[] = [];
      for (const sp of asArray(nSpTree.sp as Record<string, unknown>[])) {
        const nvSpPr = (sp.nvSpPr ?? {}) as Record<string, unknown>;
        const nvPr = (nvSpPr.nvPr ?? {}) as Record<string, unknown>;
        const ph = (nvPr.ph ?? {}) as Record<string, unknown>;
        const phType = String(ph['@_type'] ?? '');
        if (phType === 'sldNum' || phType === 'sldImg') continue;
        const txBody = sp.txBody as Record<string, unknown> | undefined;
        if (!txBody) continue;
        for (const pNode of asArray(txBody.p as Record<string, unknown>[])) {
          const txt = extractTextFromPNode(pNode);
          if (txt && txt !== String(entry.num)) noteLines.push(txt);
        }
      }
      notes = noteLines.join(' ').trim();
    }

    slides.push({
      slideNumber: entry.num,
      title: title || `Slide ${entry.num}`,
      bodyParagraphs,
      notes
    });
  }

  return slides;
}

export async function convertPptxToPdf(
  pptxBytes: Uint8Array,
  opts: PptxToPdfOptions = {}
): Promise<{ pdfBytes: Uint8Array; slides: PptxSlideData[]; pageCount: number }> {
  const slides = parsePptxSlides(pptxBytes);
  const pdfDoc = await PDFDocument.create();
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const slideW = 960;
  const slideH = 540;
  const isDark = opts.slideTheme === 'dark';
  const bg = isDark ? rgb(0.08, 0.08, 0.08) : rgb(0.99, 0.99, 0.98);
  const ink = isDark ? rgb(0.96, 0.94, 0.91) : rgb(0.07, 0.07, 0.07);
  const muted = isDark ? rgb(0.71, 0.69, 0.64) : rgb(0.35, 0.33, 0.3);
  const accent = parseHexRgb(opts.accentHex || '#ffd84d');
  const includeNotes = opts.includeNotes !== false;

  for (let i = 0; i < slides.length; i++) {
    const slide = slides[i];
    const page = pdfDoc.addPage([slideW, slideH]);

    page.drawRectangle({ x: 0, y: 0, width: slideW, height: slideH, color: bg });
    // Top neo-brutalist accent stripe
    page.drawRectangle({ x: 0, y: slideH - 14, width: slideW, height: 14, color: accent });
    page.drawLine({
      start: { x: 0, y: slideH - 14 },
      end: { x: slideW, y: slideH - 14 },
      thickness: 2,
      color: ink
    });

    const marginX = 56;
    let y = slideH - 58;

    // Slide title
    const titleLines = wrapWinAnsiLine(slide.title, fontBold, 28, slideW - marginX * 2 - 90);
    for (const tl of titleLines) {
      page.drawText(tl, { x: marginX, y, size: 28, font: fontBold, color: ink });
      y -= 34;
    }

    // Header divider
    page.drawLine({
      start: { x: marginX, y: y + 14 },
      end: { x: slideW - marginX, y: y + 14 },
      thickness: 2,
      color: accent
    });
    y -= 16;

    const minBodyY = includeNotes && slide.notes ? 118 : 54;
    for (const para of slide.bodyParagraphs) {
      if (y < minBodyY) break;
      const indent = para.level * 22;
      const prefix = para.isBullet ? '* ' : '';
      const lines = wrapWinAnsiLine(
        prefix + para.text,
        fontReg,
        17,
        slideW - marginX * 2 - indent
      );
      for (const line of lines) {
        if (y < minBodyY) break;
        page.drawText(line, {
          x: marginX + indent,
          y,
          size: 17,
          font: fontReg,
          color: ink
        });
        y -= 24;
      }
      y -= 6;
    }

    // Speaker notes strip
    if (includeNotes && slide.notes) {
      page.drawRectangle({
        x: marginX,
        y: 26,
        width: slideW - marginX * 2,
        height: 68,
        color: isDark ? rgb(0.14, 0.14, 0.13) : rgb(0.96, 0.94, 0.9),
        borderColor: ink,
        borderWidth: 1.5
      });
      page.drawText('SPEAKER NOTES', {
        x: marginX + 12,
        y: 77,
        size: 8.5,
        font: fontBold,
        color: muted
      });
      const noteLines = wrapWinAnsiLine(slide.notes, fontReg, 11, slideW - marginX * 2 - 24).slice(0, 3);
      noteLines.forEach((nl, nIdx) => {
        page.drawText(nl, {
          x: marginX + 12,
          y: 61 - nIdx * 14,
          size: 11,
          font: fontReg,
          color: ink
        });
      });
    }

    // Slide counter badge
    const badge = `Slide ${i + 1} / ${slides.length}`;
    const badgeW = fontBold.widthOfTextAtSize(badge, 10);
    page.drawText(badge, {
      x: slideW - marginX - badgeW,
      y: slideH - 46,
      size: 10,
      font: fontBold,
      color: muted
    });
  }

  const pdfBytes = await pdfDoc.save();
  return { pdfBytes, slides, pageCount: pdfDoc.getPageCount() };
}

export function createSamplePptxBytes(): Uint8Array {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>
  <Override PartName="/ppt/slides/slide2.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>
  <Override PartName="/ppt/slides/slide3.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>
  <Override PartName="/ppt/notesSlides/notesSlide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>
  <Override PartName="/ppt/notesSlides/notesSlide2.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`;

  const presentationXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <p:sldIdLst>
    <p:sldId id="256" r:id="rId1"/>
    <p:sldId id="257" r:id="rId2"/>
    <p:sldId id="258" r:id="rId3"/>
  </p:sldIdLst>
</p:presentation>`;

  const makeSlide = (title: string, bullets: string[]) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${escapeHtml(title)}</a:t></a:r></a:p></p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="3" name="Content"/><p:cNvSpPr/><p:nvPr><p:ph idx="1"/></p:nvPr></p:nvSpPr>
        <p:txBody><a:bodyPr/><a:lstStyle/>
          ${bullets.map((b) => `<a:p><a:pPr lvl="0"/><a:r><a:t>${escapeHtml(b)}</a:t></a:r></a:p>`).join('')}
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:sld>`;

  const makeNotes = (text: string) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr/><p:nvPr><p:ph type="body"/></p:nvPr></p:nvSpPr>
        <p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>${escapeHtml(text)}</a:t></a:r></a:p></p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:notes>`;

  const makeSlideRels = (num: number) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide${num}.xml"/>
</Relationships>`;

  return zipSync({
    '[Content_Types].xml': strToU8(contentTypes),
    '_rels/.rels': strToU8(rootRels),
    'ppt/presentation.xml': strToU8(presentationXml),
    'ppt/slides/slide1.xml': strToU8(
      makeSlide('Local Browser Deck Conversion', [
        'Unzips PPTX packages entirely client-side with fflate.',
        'Parses XML slide shapes and speaker notes via fast-xml-parser.',
        'Exports crisp 16:9 widescreen PDF slides with pdf-lib.'
      ])
    ),
    'ppt/slides/slide2.xml': strToU8(
      makeSlide('Privacy & Offline Guarantees', [
        'Zero network requests or cloud rendering services.',
        'Works offline inside web PWA and Chrome MV3 Extension.',
        'Preserves slide hierarchy, bullets, and speaker notes.'
      ])
    ),
    'ppt/slides/slide3.xml': strToU8(
      makeSlide('Next Steps', [
        'Drop any .pptx file to convert immediately.',
        'Toggle dark or light slide theme and speaker notes footer.'
      ])
    ),
    'ppt/slides/_rels/slide1.xml.rels': strToU8(makeSlideRels(1)),
    'ppt/slides/_rels/slide2.xml.rels': strToU8(makeSlideRels(2)),
    'ppt/notesSlides/notesSlide1.xml': strToU8(
      makeNotes('Welcome! This sample deck demonstrates offline PPTX-to-PDF conversion inside LeelKit.')
    ),
    'ppt/notesSlides/notesSlide2.xml': strToU8(
      makeNotes('Emphasize that files stay on the user device at all times.')
    )
  });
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

export const M92_DEFAULT_SAMPLES = {
  text: `LeelKit Local Text-to-PDF Sample

Every line in this document is wrapped and paginated locally inside your browser using pdf-lib.

Key Features:
- Instant A4 or US Letter layout
- Selectable Helvetica, Times, or Courier typography
- Automatic WinAnsi character normalization and page numbering`,
  markdown: `# LeelKit Markdown to PDF

Convert **Markdown** documents into cleanly typeset multi-page PDFs *entirely offline*.

## Supported Elements

- Headings (H1-H4) with clear visual hierarchy
- **Bold**, *italic*, and \`inline code\` spans
- Bullet lists, numbered steps, and blockquotes

> Zero server uploads: your documents stay inside this browser.

\`\`\`ts
export function convertLocally(input: string): string {
  return input.trim();
}
\`\`\``,
  html: `<article>
  <h1>HTML to PDF Local Typesetter</h1>
  <p>Render <strong>DOMPurify-sanitized HTML</strong> into crisp multi-page PDFs with <em>zero network calls</em>.</p>
  <h2>Included Formatting</h2>
  <ul>
    <li>Semantic headings, paragraphs, and <code>inline code</code></li>
    <li>Ordered and unordered lists</li>
    <li>Styled blockquotes and preformatted code blocks</li>
  </ul>
  <blockquote>All document parsing runs inside your browser tab.</blockquote>
</article>`
};
