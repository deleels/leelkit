import { PDFDocument, PageSizes, StandardFonts, degrees, rgb, type PDFFont } from 'pdf-lib';
import { zipSync } from 'fflate';
import * as pdfjsLib from 'pdfjs-dist';
import { resolveAssetUrl } from '../utils/assets';
import { markHiddenLayers, saveOnlyThesePages } from './page-copy';
import { embedAsSeen, seenBoxOnPage, viewOf } from './page-view';

export type PdfUnit = 'pt' | 'mm' | 'in';

export interface PdfPageInfo {
  pageNumber: number;
  index: number;
  width: number;
  height: number;
  rotation: number;
}

export interface PdfMetadataInfo {
  pageCount: number;
  title: string;
  author: string;
  formFieldCount: number;
  pages: PdfPageInfo[];
}

export interface PdfSplitOutput {
  name: string;
  bytes: Uint8Array;
  pageCount: number;
  pagesLabel: string;
}

export interface PdfBlankPageReport {
  pageNumber: number;
  index: number;
  textLength: number;
  variance: number;
  nonWhiteRatio: number;
  isBlank: boolean;
  reason: string;
}

export interface BookletSheetPlan {
  sheet: number;
  side: 'Front' | 'Back';
  leftPage: number | null;
  rightPage: number | null;
}

export interface PdfThumbnailItem {
  pageNumber: number;
  index: number;
  width: number;
  height: number;
  dataUrl: string;
}

export function getPdfjsAssetConfig() {
  return {
    workerSrc: resolveAssetUrl('/pdfjs/pdf.worker.min.mjs'),
    cMapUrl: resolveAssetUrl('/pdfjs/cmaps/'),
    cMapPacked: true as const,
    standardFontDataUrl: resolveAssetUrl('/pdfjs/standard_fonts/'),
    wasmUrl: resolveAssetUrl('/pdfjs/wasm/')
  };
}

export async function openPdfJsDocument(pdfBytes: Uint8Array) {
  const cfg = getPdfjsAssetConfig();
  pdfjsLib.GlobalWorkerOptions.workerSrc = cfg.workerSrc;
  const initParams = {
    data: pdfBytes.slice(0),
    cMapUrl: cfg.cMapUrl,
    cMapPacked: cfg.cMapPacked,
    standardFontDataUrl: cfg.standardFontDataUrl,
    wasmUrl: cfg.wasmUrl
  } as Parameters<typeof pdfjsLib.getDocument>[0];
  return pdfjsLib.getDocument(initParams).promise;
}

export function unitToPoints(value: number, unit: PdfUnit = 'pt'): number {
  const safe = Number.isFinite(value) ? value : 0;
  if (unit === 'in') return safe * 72;
  if (unit === 'mm') return (safe * 72) / 25.4;
  return safe;
}

export function parsePageRange(
  expr: string,
  totalPages: number,
  options: { unique?: boolean } = {}
): { indices: number[]; invalidTokens: string[] } {
  const clean = expr.trim();
  if (!clean || totalPages <= 0) {
    return { indices: [], invalidTokens: [] };
  }
  const tokens = clean.split(/[,;\s]+/).filter(Boolean);
  const indices: number[] = [];
  const seen = new Set<number>();
  const invalidTokens: string[] = [];

  const pushIdx = (idx: number) => {
    if (idx < 0 || idx >= totalPages) return;
    if (options.unique) {
      if (seen.has(idx)) return;
      seen.add(idx);
    }
    indices.push(idx);
  };

  for (const token of tokens) {
    if (/^all$/i.test(token)) {
      for (let i = 0; i < totalPages; i++) pushIdx(i);
      continue;
    }
    const rangeMatch = token.match(/^(\d+|first)-(\d+|last|end)$/i);
    if (rangeMatch) {
      const startNum = /^first$/i.test(rangeMatch[1]) ? 1 : Number(rangeMatch[1]);
      const endNum = /^(last|end)$/i.test(rangeMatch[2]) ? totalPages : Number(rangeMatch[2]);
      const outside = startNum > totalPages && endNum > totalPages;
      if (!Number.isInteger(startNum) || !Number.isInteger(endNum) || startNum < 1 || endNum < 1 || outside) {
        invalidTokens.push(token);
        continue;
      }
      const clampedStart = Math.max(1, Math.min(totalPages, startNum));
      const clampedEnd = Math.max(1, Math.min(totalPages, endNum));
      if (clampedStart <= clampedEnd) {
        for (let p = clampedStart; p <= clampedEnd; p++) pushIdx(p - 1);
      } else {
        for (let p = clampedStart; p >= clampedEnd; p--) pushIdx(p - 1);
      }
      continue;
    }

    if (/^\d+$/.test(token)) {
      const p = Number(token);
      if (p >= 1 && p <= totalPages) {
        pushIdx(p - 1);
      } else {
        invalidTokens.push(token);
      }
      continue;
    }

    invalidTokens.push(token);
  }

  return { indices, invalidTokens };
}

export async function inspectPdfMetadata(pdfBytes: Uint8Array): Promise<PdfMetadataInfo> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const pages = doc.getPages().map((page, index) => {
    const { width, height, turned } = viewOf(page);
    return {
      pageNumber: index + 1,
      index,
      width: Math.round(width * 100) / 100,
      height: Math.round(height * 100) / 100,
      rotation: turned
    };
  });

  let formFieldCount = 0;
  try {
    formFieldCount = doc.getForm().getFields().length;
  } catch {
    formFieldCount = 0;
  }

  return {
    pageCount: pages.length,
    title: doc.getTitle() ?? '',
    author: doc.getAuthor() ?? '',
    formFieldCount,
    pages
  };
}

export async function renderPdfThumbnails(
  pdfBytes: Uint8Array,
  options: { maxPages?: number; targetWidth?: number; targetHeight?: number } = {}
): Promise<PdfThumbnailItem[]> {
  const pdfDoc = await openPdfJsDocument(pdfBytes);
  const limit = Math.min(pdfDoc.numPages, options.maxPages ?? 60);
  const targetWidth = options.targetWidth ?? 180;
  const items: PdfThumbnailItem[] = [];

  try {
    for (let pageNum = 1; pageNum <= limit; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const toWidth = targetWidth / Math.max(1, baseViewport.width);
      const scale = options.targetHeight
        ? Math.min(toWidth, options.targetHeight / Math.max(1, baseViewport.height))
        : Math.max(0.2, Math.min(1.5, toWidth));
      const viewport = page.getViewport({ scale });

      let dataUrl = '';
      if (typeof document !== 'undefined') {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport }).promise;
          dataUrl = canvas.toDataURL('image/png');
        }
      }

      items.push({
        pageNumber: pageNum,
        index: pageNum - 1,
        width: Math.round(baseViewport.width),
        height: Math.round(baseViewport.height),
        dataUrl
      });
    }
  } finally {
    await pdfDoc.destroy();
  }

  return items;
}

export type SamplePdfVariant = 'standard' | 'with-blanks' | 'with-form' | 'pair-a' | 'pair-b';

export async function generateSamplePdf(variant: SamplePdfVariant = 'standard'): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`LeelKit Sample PDF (${variant})`);
  doc.setAuthor('LeelKit');
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);

  const drawDecoratedPage = (
    label: string,
    subtitle: string,
    accent: [number, number, number],
    pageNum: number,
    total: number,
    fontB: PDFFont,
    fontR: PDFFont
  ) => {
    const page = doc.addPage(PageSizes.Letter);
    const { width, height } = page.getSize();
    const ink = rgb(0.07, 0.07, 0.07);
    page.drawRectangle({
      x: 42,
      y: height - 132,
      width: width - 84,
      height: 90,
      color: rgb(accent[0], accent[1], accent[2]),
      borderColor: ink,
      borderWidth: 2
    });
    page.drawText(label, { x: 60, y: height - 86, size: 26, font: fontB, color: ink });
    page.drawText(subtitle, { x: 60, y: height - 112, size: 12, font: fontR, color: ink });

    page.drawRectangle({
      x: 42,
      y: 120,
      width: width - 84,
      height: height - 280,
      color: rgb(0.98, 0.97, 0.94),
      borderColor: ink,
      borderWidth: 1.5
    });
    page.drawText(`Sample Document Block · Sheet ${pageNum} of ${total}`, {
      x: 62,
      y: height - 200,
      size: 14,
      font: fontB,
      color: ink
    });
    page.drawText(
      'Processed 100% locally in your browser with pdf-lib and pdfjs-dist. Zero uploads.',
      { x: 62, y: height - 228, size: 11, font: fontR, color: rgb(0.28, 0.26, 0.23) }
    );
    page.drawText(`Page ${pageNum} / ${total}`, {
      x: width - 110,
      y: 44,
      size: 10,
      font: fontB,
      color: ink
    });
    return page;
  };

  if (variant === 'with-blanks') {
    drawDecoratedPage('CONTENT PAGE 1', 'First active page', [1, 0.85, 0.3], 1, 4, fontBold, fontReg);
    doc.addPage(PageSizes.Letter);
    drawDecoratedPage('CONTENT PAGE 3', 'Second active page', [0.43, 0.91, 0.72], 3, 4, fontBold, fontReg);
    doc.addPage(PageSizes.Letter);
    return doc.save();
  }

  if (variant === 'with-form') {
    const p1 = drawDecoratedPage('INTERACTIVE FORM', 'Contains AcroForm fields', [0.5, 0.85, 1], 1, 2, fontBold, fontReg);
    const form = doc.getForm();
    p1.drawText('Applicant Name:', { x: 64, y: 480, size: 11, font: fontBold, color: rgb(0.07, 0.07, 0.07) });
    const nameField = form.createTextField('applicant_name');
    nameField.setText('Ada Lovelace');
    nameField.addToPage(p1, { x: 64, y: 442, width: 280, height: 28 });

    p1.drawText('Confirm Local Processing:', { x: 96, y: 404, size: 11, font: fontReg, color: rgb(0.07, 0.07, 0.07) });
    const agreeBox = form.createCheckBox('local_confirm');
    agreeBox.check();
    agreeBox.addToPage(p1, { x: 64, y: 398, width: 20, height: 20 });

    drawDecoratedPage('SUMMARY PAGE 2', 'Static confirmation page', [1, 0.85, 0.3], 2, 2, fontBold, fontReg);
    return doc.save();
  }

  if (variant === 'pair-a') {
    const accents: Array<[number, number, number]> = [[1, 0.85, 0.3], [0.43, 0.91, 0.72], [0.5, 0.85, 1]];
    for (let i = 0; i < 3; i++) {
      drawDecoratedPage(`DOC A · PAGE ${i + 1}`, 'Front-side scan stream', accents[i], i + 1, 3, fontBold, fontReg);
    }
    return doc.save();
  }

  if (variant === 'pair-b') {
    const accents: Array<[number, number, number]> = [[1, 0.42, 0.37], [0.77, 0.71, 0.99], [1, 0.66, 0.3]];
    for (let i = 3; i >= 1; i--) {
      drawDecoratedPage(`DOC B · PAGE ${i}`, 'Reverse-side scan stream', accents[i - 1], 4 - i, 3, fontBold, fontReg);
    }
    return doc.save();
  }

  const accents: Array<[number, number, number]> = [
    [1, 0.85, 0.3],
    [0.43, 0.91, 0.72],
    [0.5, 0.85, 1],
    [0.77, 0.71, 0.99]
  ];
  for (let i = 0; i < 4; i++) {
    drawDecoratedPage(`LEELKIT SAMPLE · PAGE ${i + 1}`, `Clean test sheet #${i + 1}`, accents[i], i + 1, 4, fontBold, fontReg);
  }
  return doc.save();
}

export async function mergePdfs(
  items: Array<{ bytes: Uint8Array; pageRange?: string }>
): Promise<Uint8Array> {
  if (items.length === 0) {
    throw new Error('Provide at least one PDF document to merge.');
  }
  const merged = await PDFDocument.create();
  const sources: PDFDocument[] = [];
  for (const item of items) {
    const src = await PDFDocument.load(item.bytes, { ignoreEncryption: true });
    markHiddenLayers(src);
    sources.push(src);
    const count = src.getPageCount();
    let indices = Array.from({ length: count }, (_, i) => i);
    if (item.pageRange && item.pageRange.trim() && !/^all$/i.test(item.pageRange.trim())) {
      const parsed = parsePageRange(item.pageRange, count);
      if (parsed.indices.length > 0) {
        indices = parsed.indices;
      }
    }
    const copied = await merged.copyPages(src, indices);
    for (const p of copied) merged.addPage(p);
  }
  if (merged.getPageCount() === 0) {
    throw new Error('No pages remained after applying page ranges.');
  }
  return saveOnlyThesePages(merged, sources);
}

export async function splitPdf(
  bytes: Uint8Array,
  options: {
    mode: 'ranges' | 'every-n' | 'single';
    rangesText?: string;
    everyN?: number;
    baseName?: string;
  }
): Promise<PdfSplitOutput[]> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = src.getPageCount();
  const base = (options.baseName || 'document').replace(/\.pdf$/i, '');
  const groups: Array<{ indices: number[]; label: string }> = [];

  if (options.mode === 'single') {
    for (let i = 0; i < total; i++) {
      groups.push({ indices: [i], label: `page-${i + 1}` });
    }
  } else if (options.mode === 'every-n') {
    const step = Math.max(1, Math.floor(options.everyN ?? 1));
    for (let start = 0; start < total; start += step) {
      const end = Math.min(total, start + step);
      const indices = Array.from({ length: end - start }, (_, k) => start + k);
      const label = start + 1 === end ? `page-${start + 1}` : `pages-${start + 1}-${end}`;
      groups.push({ indices, label });
    }
  } else {
    const rawGroups = (options.rangesText || '')
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (rawGroups.length === 0) {
      throw new Error('Enter at least one page range (e.g. 1-2, 3-4).');
    }
    for (const part of rawGroups) {
      const parsed = parsePageRange(part, total);
      if (parsed.indices.length > 0) {
        groups.push({ indices: parsed.indices, label: part.replace(/\s+/g, '') });
      }
    }
    if (groups.length === 0) {
      throw new Error(`No valid pages found for "${options.rangesText}" (document has ${total} pages).`);
    }
  }

  markHiddenLayers(src);
  const outputs: PdfSplitOutput[] = [];
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    const outDoc = await PDFDocument.create();
    const copied = await outDoc.copyPages(src, g.indices);
    for (const page of copied) outDoc.addPage(page);
    const outBytes = await saveOnlyThesePages(outDoc, [src]);
    outputs.push({
      name: `${base}-${String(i + 1).padStart(2, '0')}-${g.label}.pdf`,
      bytes: outBytes,
      pageCount: g.indices.length,
      pagesLabel: g.label
    });
  }
  return outputs;
}

export function zipSplitOutputs(outputs: PdfSplitOutput[]): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  for (const out of outputs) {
    entries[out.name] = out.bytes;
  }
  return zipSync(entries);
}

export async function rotatePdfPages(
  bytes: Uint8Array,
  perPageDelta: Record<number, number> | number
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  pages.forEach((page, idx) => {
    const delta = typeof perPageDelta === 'number' ? perPageDelta : (perPageDelta[idx] ?? 0);
    if (delta === 0) return;
    const current = page.getRotation().angle;
    const next = (((current + delta) % 360) + 360) % 360;
    page.setRotation(degrees(next));
  });
  return doc.save();
}

export interface OrganizePageItem {
  sourceIndex: number | null;
  rotateDelta?: number;
}

export async function organizePdfPages(
  bytes: Uint8Array,
  items: OrganizePageItem[]
): Promise<Uint8Array> {
  if (items.length === 0) {
    throw new Error('At least one page must remain in the output PDF.');
  }
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = src.getPageCount();
  const firstSize = total > 0 ? viewOf(src.getPage(0)) : { width: PageSizes.Letter[0], height: PageSizes.Letter[1] };

  markHiddenLayers(src);
  const out = await PDFDocument.create();
  for (const item of items) {
    if (item.sourceIndex === null) {
      out.addPage([firstSize.width, firstSize.height]);
      continue;
    }
    if (item.sourceIndex < 0 || item.sourceIndex >= total) continue;
    const [copied] = await out.copyPages(src, [item.sourceIndex]);
    if (item.rotateDelta) {
      const current = copied.getRotation().angle;
      const next = (((current + item.rotateDelta) % 360) + 360) % 360;
      copied.setRotation(degrees(next));
    }
    out.addPage(copied);
  }
  if (out.getPageCount() === 0) {
    throw new Error('No valid pages remained to save.');
  }
  return saveOnlyThesePages(out, [src]);
}

export async function reorderPdfPages(bytes: Uint8Array, order0Based: number[]): Promise<Uint8Array> {
  return organizePdfPages(
    bytes,
    order0Based.map((sourceIndex) => ({ sourceIndex }))
  );
}

export async function deletePdfPages(bytes: Uint8Array, deleteIndices0Based: number[]): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = src.getPageCount();
  const removeSet = new Set(deleteIndices0Based);
  const kept = Array.from({ length: total }, (_, i) => i).filter((i) => !removeSet.has(i));
  if (kept.length === 0) {
    throw new Error('Cannot delete all pages from a PDF. Keep at least 1 page.');
  }
  return reorderPdfPages(bytes, kept);
}

export async function extractPdfPages(bytes: Uint8Array, extractIndices0Based: number[]): Promise<Uint8Array> {
  if (extractIndices0Based.length === 0) {
    throw new Error('Select at least one page to extract.');
  }
  return reorderPdfPages(bytes, extractIndices0Based);
}

export async function extractOddEvenPdf(bytes: Uint8Array, mode: 'odd' | 'even'): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = src.getPageCount();
  const indices: number[] = [];
  for (let i = 0; i < total; i++) {
    const pageNum = i + 1;
    if (mode === 'odd' && pageNum % 2 === 1) indices.push(i);
    if (mode === 'even' && pageNum % 2 === 0) indices.push(i);
  }
  if (indices.length === 0) {
    throw new Error(`Document has no ${mode} pages to extract.`);
  }
  return reorderPdfPages(bytes, indices);
}

export async function reversePdfPages(bytes: Uint8Array): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = src.getPageCount();
  const reversed = Array.from({ length: total }, (_, i) => total - 1 - i);
  return reorderPdfPages(bytes, reversed);
}

export async function duplicatePdfPages(
  bytes: Uint8Array,
  options: {
    mode: 'repeat-doc' | 'per-page-counts';
    repeatCount?: number;
    pageCopies?: number[];
  }
): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = src.getPageCount();
  const indices: number[] = [];

  if (options.mode === 'repeat-doc') {
    const reps = Math.max(1, Math.min(20, Math.floor(options.repeatCount ?? 2)));
    for (let r = 0; r < reps; r++) {
      for (let i = 0; i < total; i++) indices.push(i);
    }
  } else {
    const counts = options.pageCopies ?? [];
    for (let i = 0; i < total; i++) {
      const copies = Math.max(0, Math.min(20, Math.floor(counts[i] ?? 1)));
      for (let c = 0; c < copies; c++) indices.push(i);
    }
  }

  if (indices.length === 0) {
    throw new Error('Total output page count must be at least 1.');
  }
  return reorderPdfPages(bytes, indices);
}

export async function interleavePdfs(
  bytesA: Uint8Array,
  bytesB: Uint8Array,
  options: { reverseB?: boolean } = {}
): Promise<Uint8Array> {
  const docA = await PDFDocument.load(bytesA, { ignoreEncryption: true });
  const docB = await PDFDocument.load(bytesB, { ignoreEncryption: true });
  markHiddenLayers(docA);
  markHiddenLayers(docB);
  const countA = docA.getPageCount();
  const countB = docB.getPageCount();

  const indicesB = Array.from({ length: countB }, (_, i) => i);
  if (options.reverseB) {
    indicesB.reverse();
  }

  const out = await PDFDocument.create();
  const maxLen = Math.max(countA, countB);
  for (let i = 0; i < maxLen; i++) {
    if (i < countA) {
      const [pA] = await out.copyPages(docA, [i]);
      out.addPage(pA);
    }
    if (i < countB) {
      const [pB] = await out.copyPages(docB, [indicesB[i]]);
      out.addPage(pB);
    }
  }
  return saveOnlyThesePages(out, [docA, docB]);
}

export async function cropPdfPages(
  bytes: Uint8Array,
  options: {
    top: number;
    right: number;
    bottom: number;
    left: number;
    unit?: PdfUnit;
    pageIndices?: number[];
    syncMediaBox?: boolean;
  }
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const unit = options.unit ?? 'pt';
  const topPt = Math.max(0, unitToPoints(options.top, unit));
  const rightPt = Math.max(0, unitToPoints(options.right, unit));
  const bottomPt = Math.max(0, unitToPoints(options.bottom, unit));
  const leftPt = Math.max(0, unitToPoints(options.left, unit));

  const pages = doc.getPages();
  const targetSet = options.pageIndices ? new Set(options.pageIndices) : null;

  pages.forEach((page, idx) => {
    if (targetSet && !targetSet.has(idx)) return;
    const view = viewOf(page);
    const box = seenBoxOnPage(view, {
      x: leftPt,
      y: bottomPt,
      width: Math.max(12, view.width - leftPt - rightPt),
      height: Math.max(12, view.height - topPt - bottomPt)
    });
    page.setCropBox(box.x, box.y, box.width, box.height);
    if (options.syncMediaBox !== false) {
      page.setMediaBox(box.x, box.y, box.width, box.height);
    }
  });

  return doc.save();
}

function parseHexRgb(hex?: string): [number, number, number] {
  const clean = (hex || '#ffffff').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [1, 1, 1];
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255
  ];
}

export async function addPdfMargins(
  bytes: Uint8Array,
  options: {
    top: number;
    right: number;
    bottom: number;
    left: number;
    unit?: PdfUnit;
    backgroundHex?: string;
    pageIndices?: number[];
  }
): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const unit = options.unit ?? 'pt';
  const topPt = Math.max(0, unitToPoints(options.top, unit));
  const rightPt = Math.max(0, unitToPoints(options.right, unit));
  const bottomPt = Math.max(0, unitToPoints(options.bottom, unit));
  const leftPt = Math.max(0, unitToPoints(options.left, unit));
  const [br, bg, bb] = parseHexRgb(options.backgroundHex);
  const targetSet = options.pageIndices ? new Set(options.pageIndices) : null;

  const total = src.getPageCount();
  for (let i = 0; i < total; i++) {
    if (targetSet && !targetSet.has(i)) {
      const [copied] = await out.copyPages(src, [i]);
      out.addPage(copied);
      continue;
    }
    const srcPage = src.getPage(i);
    const seen = await embedAsSeen(out, srcPage);
    const { width, height } = seen;
    const newW = width + leftPt + rightPt;
    const newH = height + topPt + bottomPt;
    const outPage = out.addPage([newW, newH]);
    outPage.drawRectangle({ x: 0, y: 0, width: newW, height: newH, color: rgb(br, bg, bb) });
    seen.drawOn(outPage, {
      x: leftPt,
      y: bottomPt,
      width,
      height
    });
  }

  return out.save();
}

export type PageSizePreset = 'A4' | 'Letter' | 'Legal' | 'A3' | 'A5' | 'Tabloid' | 'Custom';

export function resolvePageSizeDimensions(
  preset: PageSizePreset,
  customWidthPt = 595.28,
  customHeightPt = 841.89
): [number, number] {
  switch (preset) {
    case 'A4':
      return [...PageSizes.A4];
    case 'Letter':
      return [...PageSizes.Letter];
    case 'Legal':
      return [...PageSizes.Legal];
    case 'A3':
      return [...PageSizes.A3];
    case 'A5':
      return [...PageSizes.A5];
    case 'Tabloid':
      return [...PageSizes.Tabloid];
    case 'Custom':
    default:
      return [Math.max(36, customWidthPt), Math.max(36, customHeightPt)];
  }
}

export async function resizePdfPages(
  bytes: Uint8Array,
  options: {
    preset: PageSizePreset;
    customWidthPt?: number;
    customHeightPt?: number;
    orientation?: 'auto' | 'portrait' | 'landscape';
    fit?: 'contain' | 'cover' | 'stretch';
  }
): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const [baseW, baseH] = resolvePageSizeDimensions(
    options.preset,
    options.customWidthPt,
    options.customHeightPt
  );
  const orient = options.orientation ?? 'auto';
  const fit = options.fit ?? 'contain';
  const total = src.getPageCount();

  for (let i = 0; i < total; i++) {
    const srcPage = src.getPage(i);
    const seen = await embedAsSeen(out, srcPage);
    const { width: srcW, height: srcH } = seen;
    const isSrcLandscape = srcW > srcH;

    let targetW = Math.min(baseW, baseH);
    let targetH = Math.max(baseW, baseH);
    if (options.preset === 'Custom' && orient === 'auto') {
      targetW = baseW;
      targetH = baseH;
    } else if (orient === 'landscape' || (orient === 'auto' && isSrcLandscape)) {
      targetW = Math.max(baseW, baseH);
      targetH = Math.min(baseW, baseH);
    }

    const outPage = out.addPage([targetW, targetH]);
    outPage.drawRectangle({ x: 0, y: 0, width: targetW, height: targetH, color: rgb(1, 1, 1) });

    let drawW = targetW;
    let drawH = targetH;
    if (fit === 'contain') {
      const scale = Math.min(targetW / Math.max(1, srcW), targetH / Math.max(1, srcH));
      drawW = srcW * scale;
      drawH = srcH * scale;
    } else if (fit === 'cover') {
      const scale = Math.max(targetW / Math.max(1, srcW), targetH / Math.max(1, srcH));
      drawW = srcW * scale;
      drawH = srcH * scale;
    }

    seen.drawOn(outPage, {
      x: (targetW - drawW) / 2,
      y: (targetH - drawH) / 2,
      width: drawW,
      height: drawH
    });
  }

  return out.save();
}

export async function createNUpPdf(
  bytes: Uint8Array,
  options: {
    nUp: 2 | 4 | 6 | 9;
    sheetPreset?: 'A4' | 'Letter';
    orientation?: 'auto' | 'portrait' | 'landscape';
    marginPt?: number;
    gutterPt?: number;
    drawBorders?: boolean;
  }
): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const [baseW, baseH] = resolvePageSizeDimensions(options.sheetPreset ?? 'A4');

  const nUp = options.nUp;
  let cols = 2;
  let rows = 1;
  let autoLandscape = true;
  if (nUp === 4) {
    cols = 2;
    rows = 2;
    autoLandscape = false;
  } else if (nUp === 6) {
    cols = 3;
    rows = 2;
    autoLandscape = true;
  } else if (nUp === 9) {
    cols = 3;
    rows = 3;
    autoLandscape = false;
  }

  const orient = options.orientation ?? 'auto';
  const useLandscape = orient === 'landscape' || (orient === 'auto' && autoLandscape);
  const sheetW = useLandscape ? Math.max(baseW, baseH) : Math.min(baseW, baseH);
  const sheetH = useLandscape ? Math.min(baseW, baseH) : Math.max(baseW, baseH);
  if (useLandscape && nUp === 4) {
    cols = 2;
    rows = 2;
  } else if (!useLandscape && nUp === 2) {
    cols = 1;
    rows = 2;
  } else if (!useLandscape && nUp === 6) {
    cols = 2;
    rows = 3;
  }

  const margin = Math.max(0, options.marginPt ?? 18);
  const gutter = Math.max(0, options.gutterPt ?? 10);
  const cellW = Math.max(10, (sheetW - margin * 2 - gutter * (cols - 1)) / cols);
  const cellH = Math.max(10, (sheetH - margin * 2 - gutter * (rows - 1)) / rows);

  const total = src.getPageCount();
  for (let start = 0; start < total; start += nUp) {
    const sheet = out.addPage([sheetW, sheetH]);
    sheet.drawRectangle({ x: 0, y: 0, width: sheetW, height: sheetH, color: rgb(1, 1, 1) });

    for (let slot = 0; slot < nUp && start + slot < total; slot++) {
      const srcPage = src.getPage(start + slot);
      const seen = await embedAsSeen(out, srcPage);
      const { width: srcW, height: srcH } = seen;

      const col = slot % cols;
      const rowFromTop = Math.floor(slot / cols);
      const cellX = margin + col * (cellW + gutter);
      const cellY = sheetH - margin - (rowFromTop + 1) * cellH - rowFromTop * gutter;

      const scale = Math.min(cellW / Math.max(1, srcW), cellH / Math.max(1, srcH));
      const drawW = srcW * scale;
      const drawH = srcH * scale;

      seen.drawOn(sheet, {
        x: cellX + (cellW - drawW) / 2,
        y: cellY + (cellH - drawH) / 2,
        width: drawW,
        height: drawH
      });

      if (options.drawBorders) {
        sheet.drawRectangle({
          x: cellX,
          y: cellY,
          width: cellW,
          height: cellH,
          borderColor: rgb(0.7, 0.7, 0.7),
          borderWidth: 0.75
        });
      }
    }
  }

  return out.save();
}

export function computeBookletImposition(sourcePageCount: number): {
  paddedCount: number;
  sheetCount: number;
  sides: BookletSheetPlan[];
} {
  const safeCount = Math.max(1, sourcePageCount);
  const paddedCount = Math.max(4, Math.ceil(safeCount / 4) * 4);
  const sheetCount = paddedCount / 4;
  const sides: BookletSheetPlan[] = [];

  for (let s = 0; s < sheetCount; s++) {
    const frontLeft = paddedCount - 2 * s;
    const frontRight = 2 * s + 1;
    const backLeft = 2 * s + 2;
    const backRight = paddedCount - 2 * s - 1;

    sides.push({
      sheet: s + 1,
      side: 'Front',
      leftPage: frontLeft <= sourcePageCount ? frontLeft : null,
      rightPage: frontRight <= sourcePageCount ? frontRight : null
    });
    sides.push({
      sheet: s + 1,
      side: 'Back',
      leftPage: backLeft <= sourcePageCount ? backLeft : null,
      rightPage: backRight <= sourcePageCount ? backRight : null
    });
  }

  return { paddedCount, sheetCount, sides };
}

export async function createBookletPdf(
  bytes: Uint8Array,
  options: {
    sheetPreset?: 'A4' | 'Letter';
    marginPt?: number;
    drawFoldLine?: boolean;
  } = {}
): Promise<{ bytes: Uint8Array; plan: BookletSheetPlan[]; paddedCount: number }> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const sourceCount = src.getPageCount();
  const { paddedCount, sides } = computeBookletImposition(sourceCount);
  const out = await PDFDocument.create();

  const [baseW, baseH] = resolvePageSizeDimensions(options.sheetPreset ?? 'Letter');
  const sheetW = Math.max(baseW, baseH);
  const sheetH = Math.min(baseW, baseH);
  const margin = Math.max(0, options.marginPt ?? 12);
  const halfW = (sheetW - margin * 2) / 2;
  const slotH = sheetH - margin * 2;

  const drawHalf = async (
    outPage: ReturnType<PDFDocument['addPage']>,
    pageOneBased: number | null,
    xOrigin: number
  ) => {
    if (!pageOneBased) return;
    const srcPage = src.getPage(pageOneBased - 1);
    const seen = await embedAsSeen(out, srcPage);
    const { width: srcW, height: srcH } = seen;
    const scale = Math.min(halfW / Math.max(1, srcW), slotH / Math.max(1, srcH));
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    seen.drawOn(outPage, {
      x: xOrigin + (halfW - drawW) / 2,
      y: margin + (slotH - drawH) / 2,
      width: drawW,
      height: drawH
    });
  };

  for (const side of sides) {
    const outPage = out.addPage([sheetW, sheetH]);
    outPage.drawRectangle({ x: 0, y: 0, width: sheetW, height: sheetH, color: rgb(1, 1, 1) });
    await drawHalf(outPage, side.leftPage, margin);
    await drawHalf(outPage, side.rightPage, margin + halfW);

    if (options.drawFoldLine) {
      outPage.drawLine({
        start: { x: sheetW / 2, y: 8 },
        end: { x: sheetW / 2, y: sheetH - 8 },
        thickness: 0.6,
        color: rgb(0.78, 0.78, 0.78)
      });
    }
  }

  return {
    bytes: await out.save(),
    plan: sides,
    paddedCount
  };
}

export async function flattenPdfForms(bytes: Uint8Array): Promise<{
  bytes: Uint8Array;
  flattenedFieldCount: number;
  hadForms: boolean;
}> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  let flattenedFieldCount = 0;
  let hadForms = false;
  try {
    const form = doc.getForm();
    const fields = form.getFields();
    flattenedFieldCount = fields.length;
    hadForms = flattenedFieldCount > 0;
    if (hadForms) {
      form.flatten();
    }
  } catch {
    flattenedFieldCount = 0;
    hadForms = false;
  }
  return {
    bytes: await doc.save(),
    flattenedFieldCount,
    hadForms
  };
}

export async function rasterizeFlattenPdf(
  bytes: Uint8Array,
  options: { dpi?: number } = {}
): Promise<Uint8Array> {
  if (typeof document === 'undefined') {
    throw new Error('Rasterized flatten requires a browser canvas environment.');
  }
  const dpi = Math.max(72, Math.min(300, options.dpi ?? 150));
  const scale = dpi / 72;
  const pdfDoc = await openPdfJsDocument(bytes);
  const out = await PDFDocument.create();

  try {
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const baseVp = page.getViewport({ scale: 1 });
      const renderVp = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(renderVp.width));
      canvas.height = Math.max(1, Math.floor(renderVp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Unable to acquire 2D canvas context.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: renderVp }).promise;

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) throw new Error('Failed to encode flattened page bitmap.');
      const pngBytes = new Uint8Array(await blob.arrayBuffer());
      const embeddedImg = await out.embedPng(pngBytes);
      const outPage = out.addPage([baseVp.width, baseVp.height]);
      outPage.drawImage(embeddedImg, {
        x: 0,
        y: 0,
        width: baseVp.width,
        height: baseVp.height
      });
    }
  } finally {
    await pdfDoc.destroy();
  }

  return out.save();
}

export function analyzeCanvasBlankness(
  rgba: Uint8ClampedArray,
  options: {
    whiteCutoff?: number;
    varianceThreshold?: number;
    nonWhiteRatioThreshold?: number;
  } = {}
): { variance: number; nonWhiteRatio: number; isLikelyBlank: boolean } {
  const pixelCount = Math.floor(rgba.length / 4);
  if (pixelCount === 0) {
    return { variance: 0, nonWhiteRatio: 0, isLikelyBlank: true };
  }

  const whiteCutoff = options.whiteCutoff ?? 245;
  const varianceThreshold = options.varianceThreshold ?? 4.0;
  const nonWhiteRatioThreshold = options.nonWhiteRatioThreshold ?? 0.002;

  let sum = 0;
  let sumSq = 0;
  let nonWhite = 0;

  for (let i = 0; i < pixelCount; i++) {
    const idx = i * 4;
    const lum = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
    sum += lum;
    sumSq += lum * lum;
    if (lum < whiteCutoff) {
      nonWhite++;
    }
  }

  const mean = sum / pixelCount;
  const variance = Math.max(0, sumSq / pixelCount - mean * mean);
  const nonWhiteRatio = nonWhite / pixelCount;
  const isLikelyBlank =
    variance <= varianceThreshold && nonWhiteRatio <= nonWhiteRatioThreshold;

  return {
    variance: Math.round(variance * 1000) / 1000,
    nonWhiteRatio: Math.round(nonWhiteRatio * 100000) / 100000,
    isLikelyBlank
  };
}

export async function detectBlankPdfPages(
  bytes: Uint8Array,
  options: {
    varianceThreshold?: number;
    nonWhiteRatioThreshold?: number;
    renderScale?: number;
  } = {}
): Promise<PdfBlankPageReport[]> {
  const pdfDoc = await openPdfJsDocument(bytes);
  const reports: PdfBlankPageReport[] = [];
  const scale = options.renderScale ?? 0.5;

  try {
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const textLength = textContent.items
        .map((item) => ('str' in item ? String(item.str) : ''))
        .join('')
        .trim().length;

      let variance = 0;
      let nonWhiteRatio = 0;
      let pixelBlank = true;

      if (typeof document !== 'undefined') {
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport }).promise;
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const stats = analyzeCanvasBlankness(imgData.data, {
            varianceThreshold: options.varianceThreshold,
            nonWhiteRatioThreshold: options.nonWhiteRatioThreshold
          });
          variance = stats.variance;
          nonWhiteRatio = stats.nonWhiteRatio;
          pixelBlank = stats.isLikelyBlank;
        }
      }

      const isBlank = textLength === 0 && pixelBlank;
      const reason = isBlank
        ? 'No text & uniform blank canvas'
        : textLength > 0
          ? `${textLength} text chars`
          : `Visual content (${(nonWhiteRatio * 100).toFixed(2)}% ink)`;

      reports.push({
        pageNumber: pageNum,
        index: pageNum - 1,
        textLength,
        variance,
        nonWhiteRatio,
        isBlank,
        reason
      });
    }
  } finally {
    await pdfDoc.destroy();
  }

  return reports;
}
