import {
  AlreadyEncryptedError,
  PasswordEncodingError,
  encryptPDF,
  type EncryptPDFOptions
} from '@pdfsmaller/pdf-encrypt-lite';
import {
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRef,
  PDFStream,
  StandardFonts,
  rgb
} from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { resolveAssetUrl } from '../utils/assets';
import { runCompression } from './pdf-compress/client';
export { warmCompression } from './pdf-compress/client';
import type { CleanupOptions } from './pdf-compress/cleanup';
import { LEVEL_SETTINGS, type CompressLevel } from './pdf-compress/levels';
import type { EngineStage } from './pdf-compress/engine';
import type { PageRenderer, SkipReason } from './pdf-compress/images';

interface PromiseWithResolversPolyfill<T> {
  promise: Promise<T>;
  resolve: (value: T | PromiseLike<T>) => void;
  reject: (reason?: unknown) => void;
}

// Node 20 compatibility for pdfjs-dist v4.10.38 Promise.withResolvers usage
const promiseCtor = Promise as unknown as {
  withResolvers?: <T>() => PromiseWithResolversPolyfill<T>;
};
if (typeof promiseCtor.withResolvers !== 'function') {
  promiseCtor.withResolvers = <T>() => {
    let resolve!: (value: T | PromiseLike<T>) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
}

export class PdfPasswordError extends Error {
  readonly code: 'NEED_PASSWORD' | 'INCORRECT_PASSWORD';

  constructor(code: 'NEED_PASSWORD' | 'INCORRECT_PASSWORD', message: string) {
    super(message);
    this.name = 'PdfPasswordError';
    this.code = code;
  }
}

export interface PdfPermissionsOptions {
  allowPrinting: boolean;
  allowHighQualityPrint: boolean;
  allowModifying: boolean;
  allowCopying: boolean;
  allowAnnotating: boolean;
  allowFillingForms: boolean;
  allowExtraction: boolean;
  allowAssembly: boolean;
}

export const DEFAULT_PDF_PERMISSIONS: PdfPermissionsOptions = {
  allowPrinting: true,
  allowHighQualityPrint: true,
  allowModifying: true,
  allowCopying: true,
  allowAnnotating: true,
  allowFillingForms: true,
  allowExtraction: true,
  allowAssembly: true
};

export function configurePdfJsWorker(): void {
  if (typeof Worker !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = resolveAssetUrl('/pdfjs/pdf.worker.min.mjs');
  }
}

export async function openPdfJsDocument(
  pdfBytes: Uint8Array,
  password?: string
): Promise<PDFDocumentProxy> {
  configurePdfJsWorker();
  const isNodeNoWorker = typeof Worker === 'undefined';
  const initParams: Record<string, unknown> = {
    data: pdfBytes.slice(0),
    cMapUrl: resolveAssetUrl('/pdfjs/cmaps/'),
    cMapPacked: true,
    standardFontDataUrl: resolveAssetUrl('/pdfjs/standard_fonts/'),
    wasmUrl: resolveAssetUrl('/pdfjs/wasm/')
  };
  if (password !== undefined) {
    initParams.password = password;
  }
  if (isNodeNoWorker) {
    initParams.useWorkerFetch = false;
  }

  try {
    return await pdfjsLib.getDocument(initParams as Parameters<typeof pdfjsLib.getDocument>[0])
      .promise;
  } catch (err) {
    if (err && typeof err === 'object' && 'name' in err && err.name === 'PasswordException') {
      const codeNum = 'code' in err ? Number((err as { code?: unknown }).code) : 1;
      const isIncorrect = codeNum === 2;
      throw new PdfPasswordError(
        isIncorrect ? 'INCORRECT_PASSWORD' : 'NEED_PASSWORD',
        isIncorrect
          ? 'Incorrect PDF password. Please verify the password and try again.'
          : 'This PDF is password-protected. Enter the password to unlock it.'
      );
    }
    throw err;
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** idx;
  return `${idx === 0 ? value : value.toFixed(value >= 100 ? 0 : 1)} ${units[idx]}`;
}

export function downloadBytes(
  bytes: Uint8Array,
  filename: string,
  mime = 'application/pdf'
): void {
  const blob = new Blob([new Uint8Array(bytes)], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function normalizeEncryptOptions(
  ownerPassword?: string | null,
  perms: Partial<PdfPermissionsOptions> = {}
): EncryptPDFOptions {
  return {
    ownerPassword: ownerPassword || undefined,
    allowPrinting: perms.allowPrinting ?? true,
    allowHighQualityPrint: perms.allowHighQualityPrint ?? true,
    allowModifying: perms.allowModifying ?? true,
    allowCopying: perms.allowCopying ?? true,
    allowAnnotating: perms.allowAnnotating ?? true,
    allowFillingForms: perms.allowFillingForms ?? true,
    allowExtraction: perms.allowExtraction ?? true,
    allowAssembly: perms.allowAssembly ?? true
  };
}

function mapEncryptError(err: unknown): Error {
  if (err instanceof AlreadyEncryptedError || (err instanceof Error && err.name === 'AlreadyEncryptedError')) {
    return new Error(
      'This PDF already has an /Encrypt dictionary. Unlock or remove its password first.'
    );
  }
  if (err instanceof PasswordEncodingError || (err instanceof Error && err.name === 'PasswordEncodingError')) {
    return new Error(
      'Password contains characters outside PDFDocEncoding. Use standard ASCII/Latin-1 characters.'
    );
  }
  return err instanceof Error ? err : new Error('Failed to encrypt PDF.');
}

// ---------------------------------------------------------------------------
// 1. Sample PDF Builders (Offline Fixtures)
// ---------------------------------------------------------------------------

export async function createSamplePdf(
  variant: 'report' | 'deck' | 'metadata' | 'modified' = 'report'
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(
    variant === 'deck'
      ? 'LeelKit Local Presentation Deck'
      : variant === 'modified'
        ? 'LeelKit Q4 Engineering Summary (Revised)'
        : 'LeelKit Q4 Engineering Summary'
  );
  doc.setAuthor('Jane Doe');
  doc.setSubject('Offline Browser PDF Processing & Inspection');
  doc.setKeywords(['leelkit', 'offline', 'pdf', 'local']);
  doc.setCreator('LeelKit Local Engine');
  doc.setProducer('pdf-lib + LeelKit');

  const xmpPayload = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">
      <dc:title><rdf:Alt><rdf:li xml:lang="x-default">LeelKit Local Sample PDF</rdf:li></rdf:Alt></dc:title>
      <dc:creator><rdf:Seq><rdf:li>Jane Doe</rdf:li></rdf:Seq></dc:creator>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
  const xmpStream = doc.context.flateStream(new TextEncoder().encode(xmpPayload), {
    Type: PDFName.of('Metadata'),
    Subtype: PDFName.of('XML')
  });
  doc.catalog.set(PDFName.of('Metadata'), doc.context.register(xmpStream));

  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const courier = await doc.embedFont(StandardFonts.Courier);
  const times = await doc.embedFont(StandardFonts.TimesRoman);

  if (variant === 'deck') {
    const slides: Array<{ title: string; subtitle: string; bullets: string[]; accent: [number, number, number] }> = [
      {
        title: 'LeelKit: Offline First',
        subtitle: 'Slide 1 — Zero-Upload Browser Architecture',
        bullets: [
          'Every PDF tool runs strictly in local browser memory',
          'Supports keyboard navigation: Left, Right, Space, F',
          'Built-in presenter timer for live talks and reviews'
        ],
        accent: [1, 0.85, 0.3]
      },
      {
        title: 'Inspect, Compress & Protect',
        subtitle: 'Slide 2 — Pure TypeScript + WebAssembly Engines',
        bullets: [
          'RC4 128-bit user & owner permission encryption',
          'Stream-level size breakdown across fonts & images',
          'Visual pixel diff + line-by-line text comparison'
        ],
        accent: [0.43, 0.91, 0.72]
      },
      {
        title: 'Ready for Production',
        subtitle: 'Slide 3 — Export & Share Safely',
        bullets: [
          'Strip XMP & Info dictionary metadata in one click',
          'Extract and manage /EmbeddedFiles attachments',
          'Works completely offline as a PWA & Chrome Extension'
        ],
        accent: [0.5, 0.85, 1]
      }
    ];

    for (let idx = 0; idx < slides.length; idx++) {
      const s = slides[idx];
      const page = doc.addPage([842, 474]); // 16:9 landscape slide
      page.drawRectangle({
        x: 0,
        y: 0,
        width: 842,
        height: 474,
        color: rgb(0.96, 0.94, 0.91)
      });
      page.drawRectangle({
        x: 36,
        y: 380,
        width: 770,
        height: 62,
        color: rgb(s.accent[0], s.accent[1], s.accent[2]),
        borderColor: rgb(0.07, 0.07, 0.07),
        borderWidth: 2
      });
      page.drawText(s.title, { x: 52, y: 402, size: 24, font: helveticaBold, color: rgb(0.07, 0.07, 0.07) });
      page.drawText(s.subtitle, { x: 40, y: 342, size: 15, font: helveticaBold, color: rgb(0.25, 0.25, 0.25) });
      s.bullets.forEach((b, bIdx) => {
        page.drawText(`•  ${b}`, {
          x: 52,
          y: 282 - bIdx * 42,
          size: 16,
          font: helvetica,
          color: rgb(0.07, 0.07, 0.07)
        });
      });
      page.drawText(`Slide ${idx + 1} of ${slides.length}`, {
        x: 710,
        y: 28,
        size: 11,
        font: courier,
        color: rgb(0.3, 0.3, 0.3)
      });
    }
    return doc.save();
  }

  // Page 1: A4 Portrait Report
  const p1 = doc.addPage([595.28, 841.89]);
  p1.drawRectangle({
    x: 42,
    y: 720,
    width: 511,
    height: 74,
    color: rgb(1, 0.85, 0.3),
    borderColor: rgb(0.07, 0.07, 0.07),
    borderWidth: 2
  });
  p1.drawText(
    variant === 'modified'
      ? 'LEELKIT ENGINEERING REPORT (REV B)'
      : 'LEELKIT ENGINEERING REPORT',
    { x: 58, y: 752, size: 18, font: helveticaBold, color: rgb(0.07, 0.07, 0.07) }
  );
  p1.drawText('Local Browser PDF Inspection & Encryption Fixture', {
    x: 58,
    y: 732,
    size: 11,
    font: courier,
    color: rgb(0.15, 0.15, 0.15)
  });

  const bodyLinesP1 =
    variant === 'modified'
      ? [
          '1. Executive Summary',
          'All document pipelines run 100% locally in browser memory.',
          'Latency dropped by 42% after enabling worker-based rendering.',
          'Compression presets include Screen 72dpi, Ebook 150dpi, and Lossless.',
          'Zero telemetry or server uploads occur during inspection.'
        ]
      : [
          '1. Executive Summary',
          'All document pipelines run 100% locally in browser memory.',
          'Compression presets include Screen 72dpi, Ebook 150dpi, and Lossless.',
          'Password protection uses RC4 128-bit permission flags.',
          'Zero telemetry or server uploads occur during inspection.'
        ];

  bodyLinesP1.forEach((line, i) => {
    p1.drawText(line, {
      x: 48,
      y: 668 - i * 26,
      size: i === 0 ? 14 : 11.5,
      font: i === 0 ? helveticaBold : times,
      color: rgb(0.08, 0.08, 0.08)
    });
  });

  // Page 2: US Letter Landscape (for page-dimensions & word-counter variety)
  const p2 = doc.addPage([792, 612]);
  p2.drawRectangle({
    x: 42,
    y: 520,
    width: 708,
    height: 48,
    color: rgb(0.43, 0.91, 0.72),
    borderColor: rgb(0.07, 0.07, 0.07),
    borderWidth: 2
  });
  p2.drawText('PAGE 2 — METRICS, FONTS & ATTACHMENTS', {
    x: 58,
    y: 538,
    size: 15,
    font: helveticaBold,
    color: rgb(0.07, 0.07, 0.07)
  });
  p2.drawText(
    variant === 'modified'
      ? 'Updated benchmark figures confirm offline rendering stability across desktop and extension targets.'
      : 'Benchmark figures confirm offline rendering stability across desktop and extension targets.',
    { x: 48, y: 472, size: 12, font: helvetica, color: rgb(0.1, 0.1, 0.1) }
  );
  p2.drawText('Monospace Audit Token: JK-M93-LOCAL-VERIFIED', {
    x: 48,
    y: 432,
    size: 11,
    font: courier,
    color: rgb(0.2, 0.2, 0.2)
  });

  await doc.attach(
    new TextEncoder().encode(
      JSON.stringify({ generatedBy: 'LeelKit', localOnly: true, variant }, null, 2)
    ),
    'manifest-sample.json',
    { mimeType: 'application/json', description: 'Sample JSON attachment' }
  );

  return doc.save();
}

export async function createSampleEncryptedPdf(
  userPassword = 'leelkit',
  ownerPassword = 'leelkit-owner'
): Promise<Uint8Array> {
  const base = await createSamplePdf('report');
  return encryptPDF(base, userPassword, {
    ownerPassword,
    allowPrinting: true,
    allowCopying: false,
    allowModifying: false
  });
}

// ---------------------------------------------------------------------------
// 2. Password & Permissions (pdf-protect, pdf-restrict, pdf-unlock, pdf-change-password)
// ---------------------------------------------------------------------------

export async function protectPdf(
  pdfBytes: Uint8Array,
  userPassword: string,
  options: {
    ownerPassword?: string | null;
    permissions?: Partial<PdfPermissionsOptions>;
  } = {}
): Promise<Uint8Array> {
  if (!userPassword) {
    throw new Error('User open password is required to password-protect a PDF.');
  }
  try {
    return await encryptPDF(
      pdfBytes,
      userPassword,
      normalizeEncryptOptions(options.ownerPassword, options.permissions)
    );
  } catch (err) {
    throw mapEncryptError(err);
  }
}

export async function restrictPdf(
  pdfBytes: Uint8Array,
  ownerPassword: string,
  permissions: Partial<PdfPermissionsOptions>
): Promise<Uint8Array> {
  if (!ownerPassword) {
    throw new Error('Owner password is required to enforce PDF permission restrictions.');
  }
  try {
    return await encryptPDF(pdfBytes, '', normalizeEncryptOptions(ownerPassword, permissions));
  } catch (err) {
    throw mapEncryptError(err);
  }
}

export type PageRasterizer = (
  page: PDFPageProxy,
  scale: number
) => Promise<{ bytes: Uint8Array; format: 'png' | 'jpeg'; widthPt: number; heightPt: number }>;

async function defaultBrowserRasterizer(
  page: PDFPageProxy,
  scale: number,
  jpegQuality?: number
): Promise<{ bytes: Uint8Array; format: 'png' | 'jpeg'; widthPt: number; heightPt: number }> {
  const baseVp = page.getViewport({ scale: 1 });
  const renderVp = page.getViewport({ scale });
  if (typeof document === 'undefined') {
    throw new Error('Canvas rendering requires a browser DOM context.');
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(renderVp.width));
  canvas.height = Math.max(1, Math.round(renderVp.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to acquire 2D canvas context for PDF rendering.');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: renderVp }).promise;

  const mime = jpegQuality !== undefined ? 'image/jpeg' : 'image/png';
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Canvas image encoding failed.'))),
      mime,
      jpegQuality
    );
  });
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    format: jpegQuality !== undefined ? 'jpeg' : 'png',
    widthPt: baseVp.width,
    heightPt: baseVp.height
  };
}

export async function unlockPdf(
  pdfBytes: Uint8Array,
  password: string,
  options: { scale?: number; rasterizer?: PageRasterizer } = {}
): Promise<{ bytes: Uint8Array; wasEncrypted: boolean; pageCount: number }> {
  // Fast path: if unencrypted, copy pages cleanly via pdf-lib without rasterizing
  try {
    const plain = await PDFDocument.load(pdfBytes);
    const out = await PDFDocument.create();
    const pages = await out.copyPages(plain, plain.getPageIndices());
    for (const p of pages) out.addPage(p);
    const bytes = await out.save();
    return { bytes, wasEncrypted: false, pageCount: pages.length };
  } catch {
    // Encrypted (or malformed) — authenticate via pdfjs-dist
  }

  const pdfDoc = await openPdfJsDocument(pdfBytes, password);
  const scale = options.scale ?? 2;
  const rasterize = options.rasterizer ?? ((p, s) => defaultBrowserRasterizer(p, s));

  try {
    const unlocked = await PDFDocument.create();
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const rendered = await rasterize(page, scale);
      const pdfPage = unlocked.addPage([rendered.widthPt, rendered.heightPt]);
      const embedded =
        rendered.format === 'jpeg'
          ? await unlocked.embedJpg(rendered.bytes)
          : await unlocked.embedPng(rendered.bytes);
      pdfPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: rendered.widthPt,
        height: rendered.heightPt
      });
    }
    const bytes = await unlocked.save();
    return { bytes, wasEncrypted: true, pageCount: pdfDoc.numPages };
  } finally {
    await pdfDoc.destroy();
  }
}

export async function changePdfPassword(
  pdfBytes: Uint8Array,
  options: {
    oldPassword?: string;
    newUserPassword: string;
    newOwnerPassword?: string;
    permissions?: Partial<PdfPermissionsOptions>;
    rasterizer?: PageRasterizer;
  }
): Promise<{ bytes: Uint8Array; wasEncrypted: boolean; pageCount: number }> {
  // With an owner password alone, the new file would open without any password.
  if (!options.newUserPassword) {
    throw new Error('Provide a new user password.');
  }
  const unlocked = await unlockPdf(pdfBytes, options.oldPassword ?? '', {
    scale: 2,
    rasterizer: options.rasterizer
  });
  try {
    const encrypted = await encryptPDF(
      unlocked.bytes,
      options.newUserPassword,
      normalizeEncryptOptions(options.newOwnerPassword, options.permissions)
    );
    return {
      bytes: encrypted,
      wasEncrypted: unlocked.wasEncrypted,
      pageCount: unlocked.pageCount
    };
  } catch (err) {
    throw mapEncryptError(err);
  }
}

// ---------------------------------------------------------------------------
// 3. Compression (pdf-compress)
// ---------------------------------------------------------------------------

export type CompressPreset = 'lossless' | 'ebook' | 'screen' | 'flatten';

export interface CompressPdfResult {
  bytes: Uint8Array;
  originalBytes: number;
  compressedBytes: number;
  savingsPct: number;
  pageCount: number;
  mode: CompressPreset;
  /** Number of embedded images found, and how many were shrunk (image presets only). */
  imagesFound?: number;
  imagesRecompressed?: number;
  /** True when compression could not beat the original, so the original bytes are returned. */
  keptOriginal?: boolean;
  /** Images already at or below the target DPI (image presets only). */
  imagesAtTarget?: number;
  /** Images left as is, by reason (image presets only). */
  skipped?: Partial<Record<SkipReason, number>>;
}

/** Renders each page with pdf.js at 1 px per point and encodes it as JPEG. */
const pdfJsPageJpegRenderer: PageRenderer = async (pdfBytes, quality) => {
  if (typeof document === 'undefined') throw new Error('Rendering requires a browser DOM context.');
  const pdfDoc = await openPdfJsDocument(pdfBytes);
  const out: Array<Uint8Array | null> = [];
  try {
    for (let i = 1; i <= pdfDoc.numPages; i++) {
      try {
        const page = await pdfDoc.getPage(i);
        const viewport = page.getViewport({ scale: 1 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) { out.push(null); continue; }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
        out.push(blob ? new Uint8Array(await blob.arrayBuffer()) : null);
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      } catch {
        out.push(null);
      }
    }
  } finally {
    await pdfDoc.destroy();
  }
  return out;
};

export const COMPRESS_PRESET_DEFAULTS: Record<Exclude<CompressPreset, 'lossless'>, { dpi: number; jpegQuality: number }> = {
  ebook: { dpi: LEVEL_SETTINGS.recommended.dpi, jpegQuality: LEVEL_SETTINGS.recommended.quality / 100 },
  screen: { dpi: LEVEL_SETTINGS.strong.dpi, jpegQuality: LEVEL_SETTINGS.strong.quality / 100 },
  flatten: { dpi: 110, jpegQuality: 0.6 }
};

const PRESET_LEVEL: Record<Exclude<CompressPreset, 'flatten'>, CompressLevel> = { lossless: 'lossless', ebook: 'recommended', screen: 'strong' };

function finishCompression(
  originalBytes: Uint8Array,
  bytes: Uint8Array,
  pageCount: number,
  mode: CompressPreset,
  extra: Partial<CompressPdfResult> = {}
): CompressPdfResult {
  const keptOriginal = bytes.byteLength >= originalBytes.byteLength;
  const out = keptOriginal ? originalBytes : bytes;
  const savingsPct =
    originalBytes.byteLength > 0
      ? Math.round(((originalBytes.byteLength - out.byteLength) / originalBytes.byteLength) * 1000) / 10
      : 0;
  return {
    bytes: out,
    originalBytes: originalBytes.byteLength,
    compressedBytes: out.byteLength,
    savingsPct,
    pageCount,
    mode,
    keptOriginal,
    ...extra
  };
}

/**
 * Presets:
 * - lossless: exact. Subsets fonts, recodes 1-bit images as JBIG2 or CCITT, optimizes content
 *   streams and PNG-style images, merges duplicates and writes compact object streams.
 * - ebook (Recommended) / screen (Strong): also downsamples and re-encodes photos. Text stays text.
 * - flatten: renders every page to a JPEG. Smallest for scanned files, but text is no longer selectable.
 * The engine runs in a Web Worker in the browser.
 */
export async function compressPdf(
  pdfBytes: Uint8Array,
  preset: CompressPreset = 'ebook',
  options: {
    dpi?: number;
    jpegQuality?: number;
    grayscale?: boolean;
    cleanup?: CleanupOptions;
    rasterizer?: PageRasterizer;
    pageRenderer?: PageRenderer;
    onProgress?: (done: number, total: number, stage?: EngineStage) => void;
  } = {}
): Promise<CompressPdfResult> {
  if (preset !== 'flatten') {
    const level = PRESET_LEVEL[preset];
    const res = await runCompression(
      pdfBytes,
      {
        level,
        dpi: level === 'lossless' ? undefined : options.dpi,
        quality: level === 'lossless' || options.jpegQuality === undefined ? undefined : Math.round(options.jpegQuality * 100),
        grayscale: options.grayscale,
        cleanup: options.cleanup
      },
      {
        pageRenderer: options.pageRenderer ?? pdfJsPageJpegRenderer,
        onProgress: (stage, done, total) => options.onProgress?.(done, total, stage)
      }
    );
    const img = res.images;
    return finishCompression(pdfBytes, res.bytes, res.pageCount, preset, img ? {
      imagesFound: img.imagesFound,
      imagesRecompressed: img.imagesRecompressed,
      imagesAtTarget: img.imagesAtTarget,
      skipped: img.skipped
    } : {});
  }

  const defaults = COMPRESS_PRESET_DEFAULTS[preset];
  const targetDpi = options.dpi ?? defaults.dpi;
  const quality = options.jpegQuality ?? defaults.jpegQuality;

  const scale = targetDpi / 72;
  const pdfDoc = await openPdfJsDocument(pdfBytes);
  try {
    const out = await PDFDocument.create();
    const rasterize = options.rasterizer ?? ((p, s) => defaultBrowserRasterizer(p, s, quality));
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      options.onProgress?.(pageNum, pdfDoc.numPages);
      const page = await pdfDoc.getPage(pageNum);
      const rendered = await rasterize(page, scale);
      const pdfPage = out.addPage([rendered.widthPt, rendered.heightPt]);
      const img = rendered.format === 'jpeg' ? await out.embedJpg(rendered.bytes) : await out.embedPng(rendered.bytes);
      pdfPage.drawImage(img, { x: 0, y: 0, width: rendered.widthPt, height: rendered.heightPt });
      page.cleanup();
    }
    const bytes = await out.save({ useObjectStreams: true });
    return finishCompression(pdfBytes, bytes, pdfDoc.numPages, preset);
  } finally {
    await pdfDoc.destroy();
  }
}

// ---------------------------------------------------------------------------
// 4. Text Extraction, Word Counter, Viewer Search & Compare
// ---------------------------------------------------------------------------

export interface PageTextMetrics {
  pageNumber: number;
  text: string;
  words: number;
  characters: number;
  charactersNoSpaces: number;
  lines: number;
  readingTimeSec: number;
}

export async function extractPdfPagesText(
  pdfBytes: Uint8Array,
  password?: string
): Promise<PageTextMetrics[]> {
  const pdfDoc = await openPdfJsDocument(pdfBytes, password);
  try {
    const pages: PageTextMetrics[] = [];
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const content = await page.getTextContent();
      const chunks: string[] = [];
      for (const item of content.items) {
        if ('str' in item) {
          chunks.push(item.str);
          if (item.hasEOL) chunks.push('\n');
          else chunks.push(' ');
        }
      }
      const text = chunks
        .join('')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/[ \t]{2,}/g, ' ')
        .trim();
      const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
      const characters = text.length;
      const charactersNoSpaces = text.replace(/\s+/g, '').length;
      const lines = text ? text.split(/\r?\n/).length : 0;
      pages.push({
        pageNumber: pageNum,
        text,
        words,
        characters,
        charactersNoSpaces,
        lines,
        readingTimeSec: Math.round((words / 200) * 60)
      });
    }
    return pages;
  } finally {
    await pdfDoc.destroy();
  }
}

// ---------------------------------------------------------------------------
// 5. Structural, Version, Dimension, Font, Color Space & Size Inspectors
// ---------------------------------------------------------------------------

export interface PdfVersionInfo {
  headerVersion: string;
  catalogVersion: string | null;
  effectiveVersion: string;
  isEncrypted: boolean;
  isLinearized: boolean;
  hasXrefStream: boolean;
  hasEofMarker: boolean;
  fileSizeBytes: number;
}

export async function inspectPdfVersion(pdfBytes: Uint8Array): Promise<PdfVersionInfo> {
  const headText = new TextDecoder('latin1').decode(pdfBytes.subarray(0, 2048));
  const tailText = new TextDecoder('latin1').decode(
    pdfBytes.subarray(Math.max(0, pdfBytes.byteLength - 2048))
  );
  const headerMatch = headText.match(/%PDF-(\d+\.\d+)/);
  const headerVersion = headerMatch ? headerMatch[1] : 'Unknown';
  const isLinearized = /\/Linearized\b/.test(headText);
  const hasXrefStream = /\/Type\s*\/XRef\b/.test(tailText);
  const hasEofMarker = /%%EOF/.test(tailText);

  let catalogVersion: string | null = null;
  let isEncrypted = false;
  try {
    const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
    isEncrypted = doc.isEncrypted;
    const verObj = doc.catalog.get(PDFName.of('Version'));
    if (verObj instanceof PDFName) {
      catalogVersion = verObj.decodeText().replace(/^\//, '');
    }
  } catch {
    // Fallback to raw header only
  }

  return {
    headerVersion,
    catalogVersion,
    effectiveVersion: catalogVersion || headerVersion,
    isEncrypted,
    isLinearized,
    hasXrefStream,
    hasEofMarker,
    fileSizeBytes: pdfBytes.byteLength
  };
}

// ---------------------------------------------------------------------------
// 6. Metadata & Attachments (pdf-remove-metadata, pdf-attachments, pdf-inspector)
// ---------------------------------------------------------------------------

export interface PdfMetadataSnapshot {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  creationDate: string;
  modificationDate: string;
  hasXmpMetadata: boolean;
  xmpBytes: number;
  infoEntryCount: number;
}

export async function inspectPdfMetadata(pdfBytes: Uint8Array): Promise<PdfMetadataSnapshot> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
  const xmpObj = doc.catalog.lookup(PDFName.of('Metadata'));
  const hasXmpMetadata = doc.catalog.has(PDFName.of('Metadata'));
  const xmpBytes = xmpObj instanceof PDFStream ? xmpObj.sizeInBytes() : 0;

  let infoEntryCount = 0;
  const infoRef = doc.context.trailerInfo.Info;
  const infoObj = infoRef ? doc.context.lookup(infoRef) : undefined;
  if (infoObj instanceof PDFDict) {
    infoEntryCount = infoObj.keys().length;
  }

  return {
    title: doc.getTitle() ?? '',
    author: doc.getAuthor() ?? '',
    subject: doc.getSubject() ?? '',
    keywords: doc.getKeywords() ?? '',
    creator: doc.getCreator() ?? '',
    producer: doc.getProducer() ?? '',
    creationDate: doc.getCreationDate()?.toISOString() ?? '',
    modificationDate: doc.getModificationDate()?.toISOString() ?? '',
    hasXmpMetadata,
    xmpBytes,
    infoEntryCount
  };
}

export async function removePdfMetadata(pdfBytes: Uint8Array): Promise<{
  bytes: Uint8Array;
  before: PdfMetadataSnapshot;
  after: PdfMetadataSnapshot;
  removedFields: string[];
}> {
  const before = await inspectPdfMetadata(pdfBytes);
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
  const removedFields: string[] = [];

  if (doc.catalog.has(PDFName.of('Metadata'))) {
    const metaRef = doc.catalog.get(PDFName.of('Metadata'));
    doc.catalog.delete(PDFName.of('Metadata'));
    if (metaRef instanceof PDFRef) doc.context.delete(metaRef);
    removedFields.push('XMP /Metadata');
  }

  const infoRef = doc.context.trailerInfo.Info;
  const infoObj = infoRef ? doc.context.lookup(infoRef) : undefined;
  if (infoObj instanceof PDFDict) {
    for (const k of [...infoObj.keys()]) {
      removedFields.push(k.decodeText().replace(/^\//, ''));
      infoObj.delete(k);
    }
  }
  if (infoRef instanceof PDFRef) {
    doc.context.delete(infoRef);
  }
  doc.context.trailerInfo.Info = undefined;

  const bytes = await doc.save({ useObjectStreams: false });
  const after = await inspectPdfMetadata(bytes);
  return { bytes, before, after, removedFields };
}

export { PDFNumber };
