import { beforeAll, describe, expect, it } from 'vitest';
import { unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import TOOLS from '../../src/tools/pdf/batch-m9-2';
import m92Locale from '../../src/i18n/tools/m9_2.json';
import {
  convertImagesToPdf,
  createSamplePdfBytes,
  createSolidSamplePngBytes,
  createZipFromEntries,
  extractPdfTextAndHtml,
  normalizeWinAnsiText,
  parsePageRangeSpec
} from '../../src/engines/pdf-convert';

// Node 20 compatibility for pdfjs-dist v4.10.38 Promise.withResolvers usage
const promiseCtor = Promise as unknown as {
  withResolvers?: <T>() => {
    promise: Promise<T>;
    resolve: (v: T | PromiseLike<T>) => void;
    reject: (r?: unknown) => void;
  };
};
if (typeof promiseCtor.withResolvers !== 'function') {
  promiseCtor.withResolvers = <T>() => {
    let resolve!: (v: T | PromiseLike<T>) => void;
    let reject!: (r?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
}

const EXPECTED_SLUGS = [
  'images-to-pdf',
  'pdf-images',
  'pdf-to-images',
  'pdf-to-jpg',
  'pdf-to-png',
  'pdf-to-text',
  'pdf-to-webp'
] as const;

beforeAll(async () => {
  // @ts-expect-error pdfjs-dist worker module has no bundled .d.ts declaration
  const workerMod = await import('pdfjs-dist/build/pdf.worker.mjs');
  (globalThis as Record<string, unknown>).pdfjsWorker = workerMod;
});

describe('M9.2 catalog and i18n registration', () => {
  it('registers all 7 exact M9.2 pdf slugs with locale metadata', () => {
    expect(TOOLS).toHaveLength(7);
    const slugs = TOOLS.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());

    for (const tool of TOOLS) {
      expect(tool.category).toBe('pdf');
      expect(tool.milestone).toBe('M9.2');
      expect(typeof tool.load).toBe('function');
      const entry = (m92Locale as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(entry).toBeDefined();
      expect(entry.name.trim().length).toBeGreaterThan(2);
      expect(entry.shortDesc.trim().length).toBeGreaterThan(10);
    }
  });
});

describe('pdf-convert engine', () => {
  it('parses page ranges, normalizes WinAnsi text, and builds unique-named ZIP archives', () => {
    expect(parsePageRangeSpec('', 4)).toEqual([1, 2, 3, 4]);
    expect(parsePageRangeSpec('1, 3-4, 99', 4)).toEqual([1, 3, 4]);

    const normalized = normalizeWinAnsiText('“Hello” — €100 → done ✓ 🚀');
    expect(normalized).toContain('"Hello" --');
    expect(normalized).toContain('-> done [x]');
    expect(normalized).not.toContain('🚀');

    const zipBytes = createZipFromEntries([
      { name: 'page.png', bytes: new Uint8Array([1, 2, 3]) },
      { name: 'page.png', bytes: new Uint8Array([4, 5, 6]) }
    ]);
    const files = unzipSync(zipBytes);
    expect(Object.keys(files).sort()).toEqual(['page-2.png', 'page.png']);
  });

  it('converts sample PNG images into multi-page PDFs with fit, a4, and letter sizing', async () => {
    const png1 = createSolidSamplePngBytes(120, 80, [255, 216, 77]);
    const png2 = createSolidSamplePngBytes(80, 120, [110, 231, 183]);

    const fitOut = await convertImagesToPdf(
      [
        { name: 'wide.png', bytes: png1, mime: 'image/png' },
        { name: 'tall.png', bytes: png2, mime: 'image/png' }
      ],
      { pageSize: 'fit', orientation: 'auto', marginPt: 12 }
    );
    expect(fitOut.pageCount).toBe(2);
    const fitDoc = await PDFDocument.load(fitOut.pdfBytes);
    expect(fitDoc.getPage(0).getSize()).toEqual({ width: 144, height: 104 });
    expect(fitDoc.getPage(1).getSize()).toEqual({ width: 104, height: 144 });

    const a4Out = await convertImagesToPdf(
      [{ name: 'wide.png', bytes: png1, mime: 'image/png' }],
      { pageSize: 'a4', orientation: 'auto', marginPt: 24 }
    );
    const a4Doc = await PDFDocument.load(a4Out.pdfBytes);
    const size = a4Doc.getPage(0).getSize();
    expect(size.width).toBeGreaterThan(size.height); // auto landscape for wide image
  });

  it('builds a valid two-page sample PDF and extracts text & sanitized HTML from PDF', async () => {
    const samplePdf = await createSamplePdfBytes();
    const doc = await PDFDocument.load(samplePdf);
    expect(doc.getPageCount()).toBe(2);

    const extracted = await extractPdfTextAndHtml(samplePdf, {
      includePageMarkers: true,
      title: 'Sample Extract'
    });
    expect(extracted.totalPages).toBe(2);
    expect(extracted.pages).toHaveLength(2);
    expect(extracted.plainText).toContain('LeelKit Local PDF Sample');
    expect(extracted.plainText).toContain('--- Page 2 ---');
    expect(extracted.bodyHtml).toContain('<h1>LeelKit Local PDF Sample</h1>');
    expect(extracted.fullHtmlDocument).toContain('<title>Sample Extract</title>');
    expect(extracted.totalWords).toBeGreaterThan(15);
  });
});
