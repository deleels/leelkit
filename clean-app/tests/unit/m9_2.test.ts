import { beforeAll, describe, expect, it } from 'vitest';
import { unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import TOOLS from '../../src/tools/pdf/batch-m9-2';
import m92Locale from '../../src/i18n/tools/m9_2.json';
import {
  convertDocxToPdf,
  convertHtmlToPdf,
  convertImagesToPdf,
  convertMarkdownToPdf,
  convertPptxToPdf,
  convertTextToPdf,
  createSampleDocxBytes,
  createSamplePdfBytes,
  createSamplePptxBytes,
  createSolidSamplePngBytes,
  createZipFromEntries,
  extractPdfTextAndHtml,
  M92_DEFAULT_SAMPLES,
  normalizeWinAnsiText,
  parseHtmlToBlocks,
  parseMarkdownToBlocks,
  parsePageRangeSpec,
  parsePlainTextToBlocks,
  parsePptxSlides,
  sanitizeHtmlForPdf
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
  'docx-to-pdf',
  'html-to-pdf',
  'images-to-pdf',
  'markdown-to-pdf',
  'pdf-images',
  'pdf-screenshot',
  'pdf-to-html',
  'pdf-to-images',
  'pdf-to-jpg',
  'pdf-to-png',
  'pdf-to-text',
  'pdf-to-webp',
  'pptx-to-pdf',
  'text-to-pdf'
] as const;

beforeAll(async () => {
  // @ts-expect-error pdfjs-dist worker module has no bundled .d.ts declaration
  const workerMod = await import('pdfjs-dist/build/pdf.worker.mjs');
  (globalThis as Record<string, unknown>).pdfjsWorker = workerMod;
});

describe('M9.2 catalog and i18n registration', () => {
  it('registers all 14 exact M9.2 pdf slugs with locale metadata', () => {
    expect(TOOLS).toHaveLength(14);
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

  it('converts plain text and Markdown into paginated PDFs', async () => {
    const txtBlocks = parsePlainTextToBlocks(M92_DEFAULT_SAMPLES.text);
    expect(txtBlocks.length).toBeGreaterThan(3);

    const txtRes = await convertTextToPdf(M92_DEFAULT_SAMPLES.text, {
      pageSize: 'letter',
      fontFamily: 'courier',
      fontSize: 11,
      showPageNumbers: true
    });
    expect(txtRes.pageCount).toBeGreaterThanOrEqual(1);
    const txtDoc = await PDFDocument.load(txtRes.pdfBytes);
    expect(txtDoc.getPageCount()).toBe(txtRes.pageCount);

    const mdBlocks = parseMarkdownToBlocks(M92_DEFAULT_SAMPLES.markdown);
    expect(mdBlocks.some((b) => b.type === 'heading' && b.level === 1)).toBe(true);
    expect(mdBlocks.some((b) => b.type === 'code')).toBe(true);
    expect(mdBlocks.some((b) => b.type === 'list-item')).toBe(true);

    const mdRes = await convertMarkdownToPdf(M92_DEFAULT_SAMPLES.markdown, {
      pageSize: 'a4',
      fontFamily: 'helvetica',
      title: 'Markdown Demo'
    });
    expect(mdRes.html).toContain('<h1>');
    expect(mdRes.blockCount).toBe(mdBlocks.length);
    const mdDoc = await PDFDocument.load(mdRes.pdfBytes);
    expect(mdDoc.getTitle()).toBe('Markdown Demo');
  });

  it('sanitizes dirty HTML with DOMPurify and converts HTML to PDF', async () => {
    const dirty = '<h1>Title</h1><script>alert(1)</script><p onclick="hack()">Safe <strong>text</strong></p>';
    const clean = sanitizeHtmlForPdf(dirty);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onclick');
    expect(clean).toContain('<strong>text</strong>');

    const blocks = parseHtmlToBlocks(M92_DEFAULT_SAMPLES.html);
    expect(blocks.some((b) => b.type === 'heading')).toBe(true);
    expect(blocks.some((b) => b.type === 'list-item')).toBe(true);

    const htmlRes = await convertHtmlToPdf(dirty, { pageSize: 'a4', fontFamily: 'times' });
    expect(htmlRes.cleanHtml).not.toContain('script');
    expect(htmlRes.pageCount).toBeGreaterThanOrEqual(1);
    const htmlDoc = await PDFDocument.load(htmlRes.pdfBytes);
    expect(htmlDoc.getPageCount()).toBe(htmlRes.pageCount);
  });

  it('converts sample DOCX and PPTX archives to PDFs cleanly', async () => {
    const docxBytes = createSampleDocxBytes();
    const docxRes = await convertDocxToPdf(docxBytes, { pageSize: 'a4', fontFamily: 'helvetica' });
    expect(docxRes.html).toContain('Jellykit Quarterly Architecture Brief');
    expect(docxRes.pageCount).toBeGreaterThanOrEqual(1);
    const docxDoc = await PDFDocument.load(docxRes.pdfBytes);
    expect(docxDoc.getPageCount()).toBe(docxRes.pageCount);

    const pptxBytes = createSamplePptxBytes();
    const parsedSlides = parsePptxSlides(pptxBytes);
    expect(parsedSlides).toHaveLength(3);
    expect(parsedSlides[0].title).toBe('Local Browser Deck Conversion');
    expect(parsedSlides[0].notes).toContain('PPTX-to-PDF');

    const pptxRes = await convertPptxToPdf(pptxBytes, {
      slideTheme: 'dark',
      accentHex: '#6ee7b7',
      includeNotes: true
    });
    expect(pptxRes.pageCount).toBe(3);
    const pptxDoc = await PDFDocument.load(pptxRes.pdfBytes);
    expect(pptxDoc.getPage(0).getSize()).toEqual({ width: 960, height: 540 });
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
    expect(extracted.plainText).toContain('Jellykit Local PDF Sample');
    expect(extracted.plainText).toContain('--- Page 2 ---');
    expect(extracted.bodyHtml).toContain('<h1>Jellykit Local PDF Sample</h1>');
    expect(extracted.fullHtmlDocument).toContain('<title>Sample Extract</title>');
    expect(extracted.totalWords).toBeGreaterThan(15);
  });
});
