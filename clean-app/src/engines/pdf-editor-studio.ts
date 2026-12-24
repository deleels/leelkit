import {
  PDFDocument,
  StandardFonts,
  degrees,
  rgb,
  type PDFFont,
  type PDFPage
} from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { resolveAssetUrl } from '../utils/assets';
import { setToolResult } from '../state/tool-result';

// ---------------------------------------------------------------------------
// 1. PDF.js Offline Configuration & Document Loader
// ---------------------------------------------------------------------------

export interface PdfJsDocumentConfig {
  workerSrc: string;
  cMapUrl: string;
  cMapPacked: true;
  standardFontDataUrl: string;
  wasmUrl: string;
}

export function getPdfJsConfig(): PdfJsDocumentConfig {
  return {
    workerSrc: resolveAssetUrl('/pdfjs/pdf.worker.min.mjs'),
    cMapUrl: resolveAssetUrl('/pdfjs/cmaps/'),
    cMapPacked: true,
    standardFontDataUrl: resolveAssetUrl('/pdfjs/standard_fonts/'),
    wasmUrl: resolveAssetUrl('/pdfjs/wasm/')
  };
}

export function configurePdfJsWorker(): void {
  const cfg = getPdfJsConfig();
  if (pdfjsLib.GlobalWorkerOptions.workerSrc !== cfg.workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = cfg.workerSrc;
  }
}

export async function loadPdfJsDocument(pdfBytes: Uint8Array): Promise<PDFDocumentProxy> {
  configurePdfJsWorker();
  const cfg = getPdfJsConfig();
  const params = {
    data: pdfBytes.slice(0),
    cMapUrl: cfg.cMapUrl,
    cMapPacked: cfg.cMapPacked,
    standardFontDataUrl: cfg.standardFontDataUrl,
    wasmUrl: cfg.wasmUrl
  } as Parameters<typeof pdfjsLib.getDocument>[0] & { wasmUrl: string };
  return await pdfjsLib.getDocument(params).promise;
}

// ---------------------------------------------------------------------------
// 2. Shared Helpers, Colors, Page Ranges & Sample PDF Generation
// ---------------------------------------------------------------------------

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function hexToRgb01(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = Number.parseInt(full, 16);
  if (!Number.isFinite(n)) return { r: 0.07, g: 0.07, b: 0.07 };
  return {
    r: ((n >> 16) & 255) / 255,
    g: ((n >> 8) & 255) / 255,
    b: (n & 255) / 255
  };
}

export function safeWinAnsiText(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2013/g, '-')
    .replace(/\u2014/g, '--')
    .replace(/\u2022/g, '*')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\xFF]/g, '?');
}

export function parsePageRanges(expr: string, totalPages: number): number[] {
  const clean = expr.trim().toLowerCase();
  if (!clean || clean === 'all' || clean === '*') {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const set = new Set<number>();
  for (const part of clean.split(',')) {
    const seg = part.trim();
    if (!seg) continue;
    const rangeMatch = seg.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = Math.max(1, Number(rangeMatch[1]));
      const end = Math.min(totalPages, Number(rangeMatch[2]));
      const lo = Math.min(start, end);
      const hi = Math.max(start, end);
      for (let p = lo; p <= hi; p++) set.add(p);
    } else if (/^\d+$/.test(seg)) {
      const p = Number(seg);
      if (p >= 1 && p <= totalPages) set.add(p);
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

export function toRoman(num: number, upper = true): string {
  if (num <= 0 || num >= 4000) return String(num);
  const table: Array<[number, string]> = [
    [1000, 'M'],
    [900, 'CM'],
    [500, 'D'],
    [400, 'CD'],
    [100, 'C'],
    [90, 'XC'],
    [50, 'L'],
    [40, 'XL'],
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I']
  ];
  let rem = Math.floor(num);
  let out = '';
  for (const [val, sym] of table) {
    while (rem >= val) {
      out += sym;
      rem -= val;
    }
  }
  return upper ? out : out.toLowerCase();
}

export function downloadPdfBytes(bytes: Uint8Array, filename: string): void {
  const safeName = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;
  const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  setToolResult({ name: safeName, bytes, mime: 'application/pdf' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function generateSamplePdfBytes(
  variant: 'general' | 'redact' | 'contract' = 'general'
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(
    variant === 'redact'
      ? 'Confidential Personnel Brief'
      : variant === 'contract'
        ? 'Master Services Agreement'
        : 'LeelKit Sample Document'
  );
  doc.setAuthor('LeelKit Local Studio');
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);
  const fontMono = await doc.embedFont(StandardFonts.Courier);

  const p1 = doc.addPage([612, 792]);
  p1.drawRectangle({ x: 36, y: 720, width: 540, height: 42, color: rgb(1, 0.847, 0.302) });
  p1.drawText(
    variant === 'redact'
      ? 'CONFIDENTIAL INTERNAL MEMORANDUM'
      : variant === 'contract'
        ? 'SERVICE AGREEMENT & SIGN-OFF'
        : 'LEELKIT LOCAL PDF WORKBENCH',
    { x: 52, y: 736, size: 15, font: fontBold, color: rgb(0.067, 0.067, 0.067) }
  );

  const lines1 =
    variant === 'redact'
      ? [
          'Document ID: DOC-2026-0419',
          'Subject: Security Audit & Redaction Verification',
          'Primary Contact: Alice Vance (alice.vance@example.com)',
          'Taxpayer Reference: SSN 123-45-6789',
          'Internal Authorization Code: SECRET-TOKEN-9942',
          'Account Routing: ACCT-8841-2209-77',
          '',
          'Summary: Sensitive fields above should be permanently removed via',
          'high-DPI bitmap rasterization before external distribution.'
        ]
      : variant === 'contract'
        ? [
            'Agreement Number: MSA-2026-108',
            'Effective Date: 2026-12-07',
            'Client Organization: Acme Digital Labs',
            'Provider: LeelKit Browser Tools',
            '',
            'Scope of Delivery:',
            '1. All document processing runs locally inside the user browser.',
            '2. Zero files or signatures are transmitted to external servers.',
            '',
            'Authorized Signature Block:',
            'Signed By: ___________________________   Date: ____________'
          ]
        : [
            'Sample Multi-Page PDF Document',
            'Generated 100% locally in your browser using pdf-lib.',
            '',
            'Section 1: Overview',
            'Use this sample document to preview annotations, signatures,',
            'watermarks, Bates numbering, headers, footers, and date stamps.',
            '',
            'Reference Code: JELLY-1001',
            'Status: Ready for Local Editing'
          ];

  let y = 682;
  for (const line of lines1) {
    if (line) {
      const isMono = line.includes('SSN') || line.includes('SECRET') || line.includes('ACCT');
      p1.drawText(line, {
        x: 52,
        y,
        size: 11.5,
        font: isMono ? fontMono : fontReg,
        color: rgb(0.1, 0.1, 0.1)
      });
    }
    y -= 24;
  }

  if (variant === 'contract') {
    p1.drawRectangle({
      x: 52,
      y: 260,
      width: 240,
      height: 76,
      borderColor: rgb(0.1, 0.1, 0.1),
      borderWidth: 1.5
    });
    p1.drawText('Place Signature Here', {
      x: 64,
      y: 318,
      size: 9,
      font: fontBold,
      color: rgb(0.4, 0.4, 0.4)
    });
  }

  const p2 = doc.addPage([612, 792]);
  p2.drawText('PAGE 2 - APPENDIX & EXHIBIT DATA', {
    x: 52,
    y: 736,
    size: 14,
    font: fontBold,
    color: rgb(0.067, 0.067, 0.067)
  });
  const lines2 =
    variant === 'redact'
      ? [
          'Appendix A - Secondary Records',
          'Backup Code: SECRET-TOKEN-9942',
          'Escalation Contact: security-desk@example.com',
          'Notes: Page 2 confirms multi-page redaction and rasterization.'
        ]
      : [
          'Appendix A - Verification Checklist',
          '- Multi-page stamping, numbering, and Bates sequences apply across pages.',
          '- Page rotation, reordering, and deletion preserve crisp output.',
          '- All PDF bytes remain exclusively on this device.'
        ];
  y = 696;
  for (const line of lines2) {
    p2.drawText(line, {
      x: 52,
      y,
      size: 11.5,
      font: fontReg,
      color: rgb(0.12, 0.12, 0.12)
    });
    y -= 24;
  }

  return await doc.save();
}

// ---------------------------------------------------------------------------
// 3. True Secure Redaction Engine (pdf-redact)
// ---------------------------------------------------------------------------

export interface RedactionRect {
  id: string;
  pageIndex: number; // 0-based
  x: number; // normalized 0..1 from left
  y: number; // normalized 0..1 from top
  width: number; // normalized 0..1
  height: number; // normalized 0..1
  color: 'black' | 'white';
  label?: string;
}

export async function findTextRedactionMatches(
  pdfBytes: Uint8Array,
  query: string,
  opts: { caseSensitive?: boolean; color?: 'black' | 'white' } = {}
): Promise<RedactionRect[]> {
  const needleRaw = query.trim();
  if (!needleRaw) return [];
  const needle = opts.caseSensitive ? needleRaw : needleRaw.toLowerCase();
  const color = opts.color ?? 'black';

  const pdfDoc = await loadPdfJsDocument(pdfBytes);
  const rects: RedactionRect[] = [];

  try {
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();

      for (let i = 0; i < textContent.items.length; i++) {
        const item = textContent.items[i] as {
          str?: string;
          transform?: number[];
          width?: number;
          height?: number;
        };
        if (!item?.str || !item.transform) continue;
        const hay = opts.caseSensitive ? item.str : item.str.toLowerCase();
        let searchFrom = 0;
        while (searchFrom < hay.length) {
          const matchIdx = hay.indexOf(needle, searchFrom);
          if (matchIdx === -1) break;

          const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
          const itemX = tx[4];
          const baselineY = tx[5];
          const fontH = Math.max(item.height || Math.hypot(tx[2], tx[3]) || 11, 8);
          const itemW = Math.max(item.width || needle.length * fontH * 0.55, 6);

          const totalChars = Math.max(1, item.str.length);
          const startFrac = matchIdx / totalChars;
          const lenFrac = needleRaw.length / totalChars;

          const padX = 2.5;
          const padY = 2;
          const boxX = itemX + startFrac * itemW - padX;
          const boxW = itemW * lenFrac + padX * 2;
          const boxY = baselineY - fontH * 0.9 - padY;
          const boxH = fontH * 1.2 + padY * 2;

          const normX = clamp(boxX / Math.max(1, viewport.width), 0, 1);
          const normY = clamp(boxY / Math.max(1, viewport.height), 0, 1);
          const normW = clamp(boxW / Math.max(1, viewport.width), 0.008, 1 - normX);
          const normH = clamp(boxH / Math.max(1, viewport.height), 0.01, 1 - normY);

          rects.push({
            id: `match-${pageNum - 1}-${i}-${matchIdx}-${Math.random().toString(36).slice(2, 6)}`,
            pageIndex: pageNum - 1,
            x: normX,
            y: normY,
            width: normW,
            height: normH,
            color,
            label: item.str.slice(matchIdx, matchIdx + needleRaw.length)
          });

          searchFrom = matchIdx + Math.max(1, needle.length);
        }
      }
    }
  } finally {
    await pdfDoc.destroy();
  }

  return rects;
}

export function drawRedactionRectsOnCanvasContext(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  pageRects: RedactionRect[]
): void {
  for (const r of pageRects) {
    const px = Math.floor(r.x * canvasWidth);
    const py = Math.floor(r.y * canvasHeight);
    const pw = Math.max(2, Math.ceil(r.width * canvasWidth));
    const ph = Math.max(2, Math.ceil(r.height * canvasHeight));
    ctx.save();
    ctx.fillStyle = r.color === 'white' ? '#ffffff' : '#000000';
    ctx.fillRect(px, py, pw, ph);
    ctx.restore();
  }
}

export type PageRasterizer = (
  pageIndex: number,
  scale: number,
  pageRects: RedactionRect[]
) => Promise<{
  imageBytes: Uint8Array;
  format: 'png' | 'jpeg';
  widthPt: number;
  heightPt: number;
}>;

export interface SecureRedactOptions {
  dpi?: number; // Enforced >= 200 DPI per SPEC 5.2
  format?: 'png' | 'jpeg';
  jpegQuality?: number;
  rasterizeAllPages?: boolean;
  stripMetadata?: boolean;
  onProgress?: (pageNumber: number, totalPages: number) => void;
  customRasterizer?: PageRasterizer;
}

export async function exportSecureRedactedPdf(
  pdfBytes: Uint8Array,
  rects: RedactionRect[],
  opts: SecureRedactOptions = {}
): Promise<Uint8Array> {
  const effectiveDpi = Math.max(200, Math.round(opts.dpi ?? 220));
  const scale = effectiveDpi / 72; // >= 200/72 ~= 2.7778
  const format = opts.format ?? 'png';
  const jpegQuality = clamp(opts.jpegQuality ?? 0.92, 0.5, 1);

  const rectsByPage = new Map<number, RedactionRect[]>();
  for (const r of rects) {
    const arr = rectsByPage.get(r.pageIndex) ?? [];
    arr.push(r);
    rectsByPage.set(r.pageIndex, arr);
  }

  const srcDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const totalPages = srcDoc.getPageCount();
  const outDoc = await PDFDocument.create();

  if (opts.stripMetadata !== false) {
    outDoc.setTitle('');
    outDoc.setAuthor('');
    outDoc.setSubject('');
    outDoc.setKeywords([]);
    outDoc.setCreator('LeelKit Secure Redactor');
    outDoc.setProducer('LeelKit');
  }

  let pdfJsDoc: PDFDocumentProxy | null = null;
  const needsPdfJs =
    !opts.customRasterizer &&
    (opts.rasterizeAllPages || rectsByPage.size > 0);

  if (needsPdfJs) {
    pdfJsDoc = await loadPdfJsDocument(pdfBytes);
  }

  try {
    for (let pageIndex = 0; pageIndex < totalPages; pageIndex++) {
      opts.onProgress?.(pageIndex + 1, totalPages);
      const pageRects = rectsByPage.get(pageIndex) ?? [];
      const shouldRasterize = Boolean(opts.rasterizeAllPages || pageRects.length > 0);

      if (!shouldRasterize) {
        const [copied] = await outDoc.copyPages(srcDoc, [pageIndex]);
        outDoc.addPage(copied);
        continue;
      }

      let rasterized: {
        imageBytes: Uint8Array;
        format: 'png' | 'jpeg';
        widthPt: number;
        heightPt: number;
      };

      if (opts.customRasterizer) {
        rasterized = await opts.customRasterizer(pageIndex, scale, pageRects);
      } else {
        const jsPage = await pdfJsDoc!.getPage(pageIndex + 1);
        const unscaledVp = jsPage.getViewport({ scale: 1 });
        const hiResVp = jsPage.getViewport({ scale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(hiResVp.width));
        canvas.height = Math.max(1, Math.round(hiResVp.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable for PDF rasterization.');

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await jsPage.render({ canvasContext: ctx, viewport: hiResVp }).promise;
        drawRedactionRectsOnCanvasContext(ctx, canvas.width, canvas.height, pageRects);

        const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('Failed to encode redacted page bitmap.'))),
            mime,
            format === 'jpeg' ? jpegQuality : undefined
          );
        });
        const imageBytes = new Uint8Array(await blob.arrayBuffer());
        rasterized = {
          imageBytes,
          format,
          widthPt: unscaledVp.width,
          heightPt: unscaledVp.height
        };
      }

      const embeddedImg =
        rasterized.format === 'jpeg'
          ? await outDoc.embedJpg(rasterized.imageBytes)
          : await outDoc.embedPng(rasterized.imageBytes);

      const newPage = outDoc.addPage([rasterized.widthPt, rasterized.heightPt]);
      newPage.drawImage(embeddedImg, {
        x: 0,
        y: 0,
        width: rasterized.widthPt,
        height: rasterized.heightPt
      });
    }
  } finally {
    if (pdfJsDoc) {
      await pdfJsDoc.destroy();
    }
  }

  return await outDoc.save();
}

// ---------------------------------------------------------------------------
// 4. Interactive PDF Overlay Editor, Annotator & Signer
// ---------------------------------------------------------------------------

export type PdfAnnotationItem =
  | {
      id: string;
      type: 'text';
      pageIndex: number;
      x: number;
      y: number;
      text: string;
      fontSize: number;
      color: string;
      bgColor?: string;
      fontFamily?: 'sans' | 'serif' | 'mono';
      bold?: boolean;
    }
  | {
      id: string;
      type: 'ink';
      pageIndex: number;
      points: Array<{ x: number; y: number }>;
      color: string;
      strokeWidth: number;
    }
  | {
      id: string;
      type: 'rect';
      pageIndex: number;
      x: number;
      y: number;
      width: number;
      height: number;
      color: string;
      fillColor?: string;
      fillOpacity?: number;
      strokeWidth: number;
    }
  | {
      id: string;
      type: 'highlight';
      pageIndex: number;
      x: number;
      y: number;
      width: number;
      height: number;
      color: string;
      opacity: number;
    }
  | {
      id: string;
      type: 'circle';
      pageIndex: number;
      x: number;
      y: number;
      width: number;
      height: number;
      color: string;
      strokeWidth: number;
    }
  | {
      id: string;
      type: 'arrow';
      pageIndex: number;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color: string;
      strokeWidth: number;
    }
  | {
      id: string;
      type: 'signature' | 'image';
      pageIndex: number;
      x: number;
      y: number;
      width: number;
      height: number;
      pngBytes: Uint8Array;
      dataUrl: string;
      label?: string;
    };

export interface PdfStudioPageState {
  sourcePageIndex: number;
  rotationDelta: number; // multiple of 90
}

export async function renderTypedSignatureToPngBytes(
  text: string,
  style: 'script' | 'serif' | 'mono',
  color: string
): Promise<{ pngBytes: Uint8Array; dataUrl: string }> {
  const clean = text.trim() || 'Signature';
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 180;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const fontSpec =
    style === 'script'
      ? 'italic 64px Georgia, "Times New Roman", cursive, serif'
      : style === 'serif'
        ? 'bold 54px Georgia, "Times New Roman", serif'
        : 'bold 46px "JetBrains Mono", ui-monospace, monospace';

  ctx.font = fontSpec;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clean, canvas.width / 2, canvas.height / 2);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode signature PNG.'))),
      'image/png'
    );
  });
  const pngBytes = new Uint8Array(await blob.arrayBuffer());
  const dataUrl = canvas.toDataURL('image/png');
  return { pngBytes, dataUrl };
}

export function normToPdfPoint(
  normX: number,
  normY: number,
  pageW: number,
  pageH: number,
  rotationDeg: number
): { x: number; y: number } {
  const rot = ((rotationDeg % 360) + 360) % 360;
  if (rot === 90) {
    return { x: normY * pageW, y: normX * pageH };
  }
  if (rot === 180) {
    return { x: (1 - normX) * pageW, y: normY * pageH };
  }
  if (rot === 270) {
    return { x: (1 - normY) * pageW, y: (1 - normX) * pageH };
  }
  return { x: normX * pageW, y: (1 - normY) * pageH };
}

export async function bakePdfAnnotations(
  pdfBytes: Uint8Array,
  items: PdfAnnotationItem[],
  pagePlan?: PdfStudioPageState[]
): Promise<Uint8Array> {
  const srcDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const srcCount = srcDoc.getPageCount();

  const effectivePlan: PdfStudioPageState[] =
    pagePlan && pagePlan.length > 0
      ? pagePlan.filter((p) => p.sourcePageIndex >= 0 && p.sourcePageIndex < srcCount)
      : Array.from({ length: srcCount }, (_, idx) => ({
          sourcePageIndex: idx,
          rotationDelta: 0
        }));

  const outDoc = await PDFDocument.create();
  const copiedPages = await outDoc.copyPages(
    srcDoc,
    effectivePlan.map((p) => p.sourcePageIndex)
  );

  const fonts: Record<string, PDFFont> = {
    sans: await outDoc.embedFont(StandardFonts.Helvetica),
    'sans-bold': await outDoc.embedFont(StandardFonts.HelveticaBold),
    serif: await outDoc.embedFont(StandardFonts.TimesRoman),
    'serif-bold': await outDoc.embedFont(StandardFonts.TimesRomanBold),
    mono: await outDoc.embedFont(StandardFonts.Courier),
    'mono-bold': await outDoc.embedFont(StandardFonts.CourierBold)
  };

  for (let i = 0; i < copiedPages.length; i++) {
    const page = copiedPages[i];
    const delta = effectivePlan[i].rotationDelta || 0;
    if (delta !== 0) {
      const current = page.getRotation().angle;
      page.setRotation(degrees(((current + delta) % 360 + 360) % 360));
    }
    outDoc.addPage(page);
  }

  for (const item of items) {
    if (item.pageIndex < 0 || item.pageIndex >= outDoc.getPageCount()) continue;
    const page = outDoc.getPage(item.pageIndex);
    const { width: pageW, height: pageH } = page.getSize();
    const rot = page.getRotation().angle;
    const isSwapped = ((rot % 180) + 180) % 180 === 90;
    const visualW = isSwapped ? pageH : pageW;
    const visualH = isSwapped ? pageW : pageH;

    if (item.type === 'text') {
      const fontKey = `${item.fontFamily ?? 'sans'}${item.bold ? '-bold' : ''}`;
      const font = fonts[fontKey] ?? fonts.sans;
      const text = safeWinAnsiText(item.text);
      if (!text.trim()) continue;
      const size = clamp(item.fontSize, 6, 96);
      const c = hexToRgb01(item.color);
      const pt = normToPdfPoint(item.x, item.y, pageW, pageH, rot);

      if (item.bgColor) {
        const bg = hexToRgb01(item.bgColor);
        const textW = font.widthOfTextAtSize(text, size);
        const pad = 4;
        page.drawRectangle({
          x: pt.x - pad,
          y: pt.y - size * 0.85 - pad,
          width: textW + pad * 2,
          height: size * 1.15 + pad * 2,
          color: rgb(bg.r, bg.g, bg.b),
          rotate: degrees(-rot)
        });
      }

      page.drawText(text, {
        x: pt.x,
        y: pt.y - size * 0.85,
        size,
        font,
        color: rgb(c.r, c.g, c.b),
        rotate: degrees(-rot)
      });
    } else if (item.type === 'ink') {
      if (item.points.length < 2) continue;
      const c = hexToRgb01(item.color);
      const thickness = clamp(item.strokeWidth, 0.5, 24);
      for (let i = 1; i < item.points.length; i++) {
        const a = normToPdfPoint(item.points[i - 1].x, item.points[i - 1].y, pageW, pageH, rot);
        const b = normToPdfPoint(item.points[i].x, item.points[i].y, pageW, pageH, rot);
        page.drawLine({
          start: a,
          end: b,
          thickness,
          color: rgb(c.r, c.g, c.b)
        });
      }
    } else if (item.type === 'highlight' || item.type === 'rect') {
      const topLeft = normToPdfPoint(item.x, item.y, pageW, pageH, rot);
      const botRight = normToPdfPoint(item.x + item.width, item.y + item.height, pageW, pageH, rot);
      const minX = Math.min(topLeft.x, botRight.x);
      const minY = Math.min(topLeft.y, botRight.y);
      const boxW = Math.max(2, Math.abs(botRight.x - topLeft.x));
      const boxH = Math.max(2, Math.abs(botRight.y - topLeft.y));
      const c = hexToRgb01(item.color);

      if (item.type === 'highlight') {
        page.drawRectangle({
          x: minX,
          y: minY,
          width: boxW,
          height: boxH,
          color: rgb(c.r, c.g, c.b),
          opacity: clamp(item.opacity, 0.08, 0.85)
        });
      } else {
        const fill = item.fillColor ? hexToRgb01(item.fillColor) : undefined;
        page.drawRectangle({
          x: minX,
          y: minY,
          width: boxW,
          height: boxH,
          borderColor: rgb(c.r, c.g, c.b),
          borderWidth: clamp(item.strokeWidth, 0.5, 20),
          ...(fill
            ? {
                color: rgb(fill.r, fill.g, fill.b),
                opacity: clamp(item.fillOpacity ?? 0.2, 0, 1)
              }
            : {})
        });
      }
    } else if (item.type === 'circle') {
      const center = normToPdfPoint(
        item.x + item.width / 2,
        item.y + item.height / 2,
        pageW,
        pageH,
        rot
      );
      const topLeft = normToPdfPoint(item.x, item.y, pageW, pageH, rot);
      const botRight = normToPdfPoint(item.x + item.width, item.y + item.height, pageW, pageH, rot);
      const c = hexToRgb01(item.color);
      page.drawEllipse({
        x: center.x,
        y: center.y,
        xScale: Math.max(2, Math.abs(botRight.x - topLeft.x) / 2),
        yScale: Math.max(2, Math.abs(botRight.y - topLeft.y) / 2),
        borderColor: rgb(c.r, c.g, c.b),
        borderWidth: clamp(item.strokeWidth, 0.5, 20)
      });
    } else if (item.type === 'arrow') {
      const start = normToPdfPoint(item.x1, item.y1, pageW, pageH, rot);
      const end = normToPdfPoint(item.x2, item.y2, pageW, pageH, rot);
      const c = hexToRgb01(item.color);
      const thickness = clamp(item.strokeWidth, 0.5, 20);
      page.drawLine({ start, end, thickness, color: rgb(c.r, c.g, c.b) });

      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const angle = Math.atan2(dy, dx);
      const headLen = Math.max(10, thickness * 4);
      const wing = Math.PI / 6;
      page.drawLine({
        start: end,
        end: {
          x: end.x - headLen * Math.cos(angle - wing),
          y: end.y - headLen * Math.sin(angle - wing)
        },
        thickness,
        color: rgb(c.r, c.g, c.b)
      });
      page.drawLine({
        start: end,
        end: {
          x: end.x - headLen * Math.cos(angle + wing),
          y: end.y - headLen * Math.sin(angle + wing)
        },
        thickness,
        color: rgb(c.r, c.g, c.b)
      });
    } else if (item.type === 'signature' || item.type === 'image') {
      const embedded = await outDoc.embedPng(item.pngBytes);
      const wPt = Math.max(16, item.width * visualW);
      const hPt = Math.max(12, item.height * visualH);
      const bottomLeft = normToPdfPoint(item.x, item.y + item.height, pageW, pageH, rot);
      page.drawImage(embedded, {
        x: bottomLeft.x,
        y: bottomLeft.y,
        width: wPt,
        height: hPt,
        rotate: degrees(-rot)
      });
    }
  }

  return await outDoc.save();
}

// ---------------------------------------------------------------------------
// 5. PDF Stamping Engines (Watermark, Page Numbers, Header/Footer, Bates, Date)
// ---------------------------------------------------------------------------

export type StampPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

function computeStampCoords(
  position: StampPosition,
  pageW: number,
  pageH: number,
  textW: number,
  fontSize: number,
  marginX: number,
  marginY: number
): { x: number; y: number } {
  const isTop = position.startsWith('top-');
  const y = isTop ? pageH - marginY - fontSize * 0.8 : marginY;
  let x = marginX;
  if (position.endsWith('-center')) {
    x = (pageW - textW) / 2;
  } else if (position.endsWith('-right')) {
    x = pageW - marginX - textW;
  }
  return { x: Math.max(8, x), y: Math.max(8, y) };
}

export interface WatermarkOptions {
  text: string;
  layout?: 'diagonal' | 'center' | 'tiled';
  opacity?: number;
  color?: string;
  fontSize?: number;
  angle?: number;
  tileGap?: number;
  pageRange?: string;
}

export async function applyWatermarkToPdf(
  pdfBytes: Uint8Array,
  opts: WatermarkOptions
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const text = safeWinAnsiText(opts.text.trim() || 'CONFIDENTIAL');
  const layout = opts.layout ?? 'diagonal';
  const opacity = clamp(opts.opacity ?? 0.25, 0.05, 1);
  const c = hexToRgb01(opts.color ?? '#cc2222');
  const fontSize = clamp(opts.fontSize ?? 44, 10, 140);
  const angle = opts.angle ?? (layout === 'diagonal' ? 45 : layout === 'tiled' ? 35 : 0);
  const tileGap = clamp(opts.tileGap ?? 180, 60, 480);

  const total = doc.getPageCount();
  const targetPages = new Set(parsePageRanges(opts.pageRange ?? 'all', total));

  for (let i = 0; i < total; i++) {
    if (!targetPages.has(i + 1)) continue;
    const page = doc.getPage(i);
    const { width, height } = page.getSize();
    const textW = font.widthOfTextAtSize(text, fontSize);

    if (layout === 'tiled') {
      const stepX = Math.max(textW * 0.85 + tileGap * 0.4, tileGap);
      const stepY = Math.max(fontSize * 1.8 + tileGap * 0.4, tileGap * 0.85);
      for (let gx = -width * 0.25; gx < width * 1.25; gx += stepX) {
        for (let gy = -height * 0.1; gy < height * 1.15; gy += stepY) {
          page.drawText(text, {
            x: gx,
            y: gy,
            size: fontSize,
            font,
            color: rgb(c.r, c.g, c.b),
            opacity,
            rotate: degrees(angle)
          });
        }
      }
    } else {
      const rad = (angle * Math.PI) / 180;
      const cx = width / 2 - (textW / 2) * Math.cos(rad) + (fontSize / 3) * Math.sin(rad);
      const cy = height / 2 - (textW / 2) * Math.sin(rad) - (fontSize / 3) * Math.cos(rad);
      page.drawText(text, {
        x: cx,
        y: cy,
        size: fontSize,
        font,
        color: rgb(c.r, c.g, c.b),
        opacity,
        rotate: degrees(angle)
      });
    }
  }

  return await doc.save();
}

export interface PageNumberOptions {
  format?: 'page-of-total' | 'n-only' | 'n-slash-total' | 'custom';
  customTemplate?: string;
  numberStyle?: 'arabic' | 'roman-upper' | 'roman-lower';
  position?: StampPosition;
  startNumber?: number;
  skipFirstPage?: boolean;
  marginX?: number;
  marginY?: number;
  fontSize?: number;
  color?: string;
}

export async function applyPageNumbersToPdf(
  pdfBytes: Uint8Array,
  opts: PageNumberOptions = {}
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const total = doc.getPageCount();
  const startNumber = Math.max(1, Math.floor(opts.startNumber ?? 1));
  const style = opts.numberStyle ?? 'arabic';
  const format = opts.format ?? 'page-of-total';
  const position = opts.position ?? 'bottom-center';
  const marginX = clamp(opts.marginX ?? 36, 8, 160);
  const marginY = clamp(opts.marginY ?? 24, 8, 160);
  const fontSize = clamp(opts.fontSize ?? 11, 7, 36);
  const c = hexToRgb01(opts.color ?? '#111111');

  const formatNum = (n: number): string => {
    if (style === 'roman-upper') return toRoman(n, true);
    if (style === 'roman-lower') return toRoman(n, false);
    return String(n);
  };

  const totalLabel = formatNum(total + startNumber - 1);

  for (let i = 0; i < total; i++) {
    if (opts.skipFirstPage && i === 0) continue;
    const page = doc.getPage(i);
    const { width, height } = page.getSize();
    const currentLabel = formatNum(startNumber + i);

    let text: string;
    if (format === 'n-only') {
      text = currentLabel;
    } else if (format === 'n-slash-total') {
      text = `${currentLabel} / ${totalLabel}`;
    } else if (format === 'custom') {
      text = (opts.customTemplate || 'Page {n} of {total}')
        .replace(/\{n\}|\{page\}/gi, currentLabel)
        .replace(/\{total\}/gi, totalLabel);
    } else {
      text = `Page ${currentLabel} of ${totalLabel}`;
    }

    const safe = safeWinAnsiText(text);
    const textW = font.widthOfTextAtSize(safe, fontSize);
    const { x, y } = computeStampCoords(position, width, height, textW, fontSize, marginX, marginY);

    page.drawText(safe, {
      x,
      y,
      size: fontSize,
      font,
      color: rgb(c.r, c.g, c.b)
    });
  }

  return await doc.save();
}

export interface HeaderFooterOptions {
  headerLeft?: string;
  headerCenter?: string;
  headerRight?: string;
  footerLeft?: string;
  footerCenter?: string;
  footerRight?: string;
  titleValue?: string;
  dateValue?: string;
  fontSize?: number;
  color?: string;
  marginX?: number;
  marginY?: number;
  skipFirstPage?: boolean;
  dividerLine?: boolean;
}

export async function applyHeaderFooterToPdf(
  pdfBytes: Uint8Array,
  opts: HeaderFooterOptions
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const total = doc.getPageCount();
  const fontSize = clamp(opts.fontSize ?? 10, 7, 28);
  const c = hexToRgb01(opts.color ?? '#222222');
  const marginX = clamp(opts.marginX ?? 36, 10, 160);
  const marginY = clamp(opts.marginY ?? 24, 10, 160);
  const dateStr = opts.dateValue || new Date().toISOString().slice(0, 10);
  const docTitle = opts.titleValue || doc.getTitle() || 'Document';

  const resolveTokens = (tpl: string | undefined, pageNum: number): string => {
    if (!tpl) return '';
    return safeWinAnsiText(
      tpl
        .replace(/\{page\}|\{n\}/gi, String(pageNum))
        .replace(/\{total\}/gi, String(total))
        .replace(/\{date\}/gi, dateStr)
        .replace(/\{title\}/gi, docTitle)
    );
  };

  const drawSlot = (page: PDFPage, pos: StampPosition, text: string, width: number, height: number) => {
    if (!text) return;
    const textW = font.widthOfTextAtSize(text, fontSize);
    const { x, y } = computeStampCoords(pos, width, height, textW, fontSize, marginX, marginY);
    page.drawText(text, { x, y, size: fontSize, font, color: rgb(c.r, c.g, c.b) });
  };

  for (let i = 0; i < total; i++) {
    if (opts.skipFirstPage && i === 0) continue;
    const page = doc.getPage(i);
    const { width, height } = page.getSize();
    const pNum = i + 1;

    const hl = resolveTokens(opts.headerLeft, pNum);
    const hc = resolveTokens(opts.headerCenter, pNum);
    const hr = resolveTokens(opts.headerRight, pNum);
    const fl = resolveTokens(opts.footerLeft, pNum);
    const fc = resolveTokens(opts.footerCenter, pNum);
    const fr = resolveTokens(opts.footerRight, pNum);

    drawSlot(page, 'top-left', hl, width, height);
    drawSlot(page, 'top-center', hc, width, height);
    drawSlot(page, 'top-right', hr, width, height);
    drawSlot(page, 'bottom-left', fl, width, height);
    drawSlot(page, 'bottom-center', fc, width, height);
    drawSlot(page, 'bottom-right', fr, width, height);

    if (opts.dividerLine) {
      if (hl || hc || hr) {
        page.drawLine({
          start: { x: marginX, y: height - marginY - fontSize - 6 },
          end: { x: width - marginX, y: height - marginY - fontSize - 6 },
          thickness: 0.75,
          color: rgb(c.r, c.g, c.b),
          opacity: 0.45
        });
      }
      if (fl || fc || fr) {
        page.drawLine({
          start: { x: marginX, y: marginY + fontSize + 6 },
          end: { x: width - marginX, y: marginY + fontSize + 6 },
          thickness: 0.75,
          color: rgb(c.r, c.g, c.b),
          opacity: 0.45
        });
      }
    }
  }

  return await doc.save();
}

export interface BatesOptions {
  prefix?: string;
  digits?: number;
  startNumber?: number;
  suffix?: string;
  position?: StampPosition;
  fontSize?: number;
  color?: string;
  marginX?: number;
  marginY?: number;
  pageRange?: string;
}

export interface BatesResult {
  bytes: Uint8Array;
  firstCode: string;
  lastCode: string;
  stampedPages: number;
}

export function formatBatesNumber(
  num: number,
  prefix = 'EXHIBIT-',
  digits = 4,
  suffix = ''
): string {
  const width = clamp(Math.floor(digits), 1, 10);
  const padded = String(Math.max(0, Math.floor(num))).padStart(width, '0');
  return `${prefix}${padded}${suffix}`;
}

export async function applyBatesNumberingToPdf(
  pdfBytes: Uint8Array,
  opts: BatesOptions = {}
): Promise<BatesResult> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.CourierBold);
  const prefix = opts.prefix ?? 'EXHIBIT-';
  const digits = clamp(opts.digits ?? 4, 1, 10);
  const startNumber = Math.max(0, Math.floor(opts.startNumber ?? 1));
  const suffix = opts.suffix ?? '';
  const position = opts.position ?? 'bottom-right';
  const fontSize = clamp(opts.fontSize ?? 11, 7, 36);
  const c = hexToRgb01(opts.color ?? '#111111');
  const marginX = clamp(opts.marginX ?? 32, 8, 160);
  const marginY = clamp(opts.marginY ?? 22, 8, 160);

  const total = doc.getPageCount();
  const targetPages = parsePageRanges(opts.pageRange ?? 'all', total);
  let seq = startNumber;
  let firstCode = '';
  let lastCode = '';

  for (const pageNum of targetPages) {
    const page = doc.getPage(pageNum - 1);
    const { width, height } = page.getSize();
    const code = safeWinAnsiText(formatBatesNumber(seq, prefix, digits, suffix));
    if (!firstCode) firstCode = code;
    lastCode = code;
    seq++;

    const textW = font.widthOfTextAtSize(code, fontSize);
    const { x, y } = computeStampCoords(position, width, height, textW, fontSize, marginX, marginY);
    page.drawText(code, {
      x,
      y,
      size: fontSize,
      font,
      color: rgb(c.r, c.g, c.b)
    });
  }

  return {
    bytes: await doc.save(),
    firstCode,
    lastCode,
    stampedPages: targetPages.length
  };
}

export type DateStampFormat =
  | 'YYYY-MM-DD'
  | 'MM/DD/YYYY'
  | 'DD/MM/YYYY'
  | 'MMM D, YYYY'
  | 'ISO'
  | 'custom';

export function formatStampDate(
  dateInput: Date | string,
  format: DateStampFormat,
  customText?: string
): string {
  if (format === 'custom' && customText) return customText;
  const d =
    typeof dateInput === 'string'
      ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(dateInput) ? `${dateInput}T12:00:00Z` : dateInput)
      : dateInput;
  if (Number.isNaN(d.getTime())) return customText || String(dateInput);

  const yyyy = String(d.getUTCFullYear());
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  if (format === 'MM/DD/YYYY') return `${mm}/${dd}/${yyyy}`;
  if (format === 'DD/MM/YYYY') return `${dd}/${mm}/${yyyy}`;
  if (format === 'MMM D, YYYY') return `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${yyyy}`;
  if (format === 'ISO') return d.toISOString().slice(0, 19).replace('T', ' ') + ' UTC';
  return `${yyyy}-${mm}-${dd}`;
}

export interface AddDateOptions {
  dateValue?: string;
  format?: DateStampFormat;
  customDateText?: string;
  prefixLabel?: string;
  position?: StampPosition;
  fontSize?: number;
  color?: string;
  marginX?: number;
  marginY?: number;
  pageRange?: string;
  boxBorder?: boolean;
}

export async function applyDateStampToPdf(
  pdfBytes: Uint8Array,
  opts: AddDateOptions = {}
): Promise<{ bytes: Uint8Array; stampText: string; stampedPages: number }> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const dateText = formatStampDate(
    opts.dateValue || new Date().toISOString().slice(0, 10),
    opts.format ?? 'YYYY-MM-DD',
    opts.customDateText
  );
  const stampText = safeWinAnsiText(`${opts.prefixLabel ?? ''}${dateText}`.trim());
  const position = opts.position ?? 'top-right';
  const fontSize = clamp(opts.fontSize ?? 11, 7, 36);
  const c = hexToRgb01(opts.color ?? '#111111');
  const marginX = clamp(opts.marginX ?? 32, 8, 160);
  const marginY = clamp(opts.marginY ?? 24, 8, 160);

  const total = doc.getPageCount();
  const targetPages = parsePageRanges(opts.pageRange ?? 'all', total);

  for (const pageNum of targetPages) {
    const page = doc.getPage(pageNum - 1);
    const { width, height } = page.getSize();
    const textW = font.widthOfTextAtSize(stampText, fontSize);
    const { x, y } = computeStampCoords(
      position,
      width,
      height,
      textW,
      fontSize,
      marginX,
      marginY
    );

    if (opts.boxBorder) {
      page.drawRectangle({
        x: x - 6,
        y: y - 5,
        width: textW + 12,
        height: fontSize + 10,
        borderColor: rgb(c.r, c.g, c.b),
        borderWidth: 1.2
      });
    }

    page.drawText(stampText, {
      x,
      y,
      size: fontSize,
      font,
      color: rgb(c.r, c.g, c.b)
    });
  }

  return {
    bytes: await doc.save(),
    stampText,
    stampedPages: targetPages.length
  };
}
