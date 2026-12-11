import { beforeAll, describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import TOOLS from '../../src/tools/pdf/batch-m9-4';
import m94Locale from '../../src/i18n/tools/m9_4.json';
import {
  applyBatesNumberingToPdf,
  applyDateStampToPdf,
  applyHeaderFooterToPdf,
  applyPageNumbersToPdf,
  applyWatermarkToPdf,
  bakePdfAnnotations,
  exportSecureRedactedPdf,
  findTextRedactionMatches,
  formatBatesNumber,
  formatStampDate,
  generateSamplePdfBytes,
  hexToRgb01,
  normToPdfPoint,
  parsePageRanges,
  safeWinAnsiText,
  toRoman,
  type PageRasterizer
} from '../../src/engines/pdf-editor-studio';
import { createSolidSamplePngBytes } from '../../src/engines/pdf-convert';
import { extractPdfPagesText, inspectPdfMetadata } from '../../src/engines/pdf-inspect-crypto';

const EXPECTED_SLUGS = [
  'pdf-add-date',
  'pdf-annotate',
  'pdf-bates',
  'pdf-editor',
  'pdf-header-footer',
  'pdf-page-numbers',
  'pdf-redact',
  'pdf-sign',
  'pdf-studio',
  'pdf-watermark'
] as const;

beforeAll(async () => {
  // @ts-expect-error pdfjs-dist worker module has no bundled .d.ts declaration
  const workerMod = await import('pdfjs-dist/build/pdf.worker.mjs');
  (globalThis as Record<string, unknown>).pdfjsWorker = workerMod;
});

describe('M9.4 catalog and i18n registration', () => {
  it('registers all 10 exact M9.4 pdf slugs with locale metadata', () => {
    expect(TOOLS).toHaveLength(10);
    const slugs = TOOLS.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());

    for (const tool of TOOLS) {
      expect(tool.category).toBe('pdf');
      expect(tool.milestone).toBe('M9.4');
      expect(typeof tool.load).toBe('function');
      const entry = (m94Locale as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(entry).toBeDefined();
      expect(entry.name.trim().length).toBeGreaterThan(2);
      expect(entry.shortDesc.trim().length).toBeGreaterThan(10);
    }
  });
});

describe('pdf-editor-studio engine', () => {
  it('handles Roman numerals, color parsing, page ranges, WinAnsi safety, and rotation coordinates', () => {
    expect(toRoman(4, true)).toBe('IV');
    expect(toRoman(14, false)).toBe('xiv');
    expect(parsePageRanges('all', 4)).toEqual([1, 2, 3, 4]);
    expect(parsePageRanges('1, 3-4', 5)).toEqual([1, 3, 4]);
    expect(hexToRgb01('#ff0000')).toEqual({ r: 1, g: 0, b: 0 });
    expect(safeWinAnsiText('“Hi” — • 🚀')).toBe('"Hi" -- * ??');
    expect(normToPdfPoint(0.5, 0.25, 600, 800, 0)).toEqual({ x: 300, y: 600 });
    expect(normToPdfPoint(0, 0, 600, 800, 180)).toEqual({ x: 600, y: 0 });
  });

  it('applies watermark, page numbers, header/footer, Bates numbers, and date stamps into readable PDFs', async () => {
    const sample = await generateSamplePdfBytes('general');

    const wmBytes = await applyWatermarkToPdf(sample, {
      text: 'DRAFT COPY',
      layout: 'tiled',
      opacity: 0.3,
      pageRange: '1-2'
    });
    const wmText = await extractPdfPagesText(wmBytes);
    expect(wmText[0].text).toContain('DRAFT COPY');
    expect(wmText[1].text).toContain('DRAFT COPY');

    const pnBytes = await applyPageNumbersToPdf(sample, {
      format: 'page-of-total',
      numberStyle: 'roman-upper',
      position: 'bottom-center',
      skipFirstPage: true
    });
    const pnText = await extractPdfPagesText(pnBytes);
    expect(pnText[0].text).not.toContain('Page I of II');
    expect(pnText[1].text).toContain('Page II of II');

    const hfBytes = await applyHeaderFooterToPdf(sample, {
      headerLeft: '{title}',
      headerRight: '{date}',
      footerCenter: 'Page {page} of {total}',
      titleValue: 'Audit Brief',
      dateValue: '2026-12-07',
      dividerLine: true
    });
    const hfText = await extractPdfPagesText(hfBytes);
    expect(hfText[0].text).toContain('Audit Brief');
    expect(hfText[0].text).toContain('2026-12-07');
    expect(hfText[0].text).toContain('Page 1 of 2');

    expect(formatBatesNumber(7, 'DOC-', 5, '-A')).toBe('DOC-00007-A');
    const bates = await applyBatesNumberingToPdf(sample, {
      prefix: 'EXHIBIT-',
      digits: 4,
      startNumber: 12
    });
    expect(bates.firstCode).toBe('EXHIBIT-0012');
    expect(bates.lastCode).toBe('EXHIBIT-0013');
    expect(bates.stampedPages).toBe(2);
    const batesText = await extractPdfPagesText(bates.bytes);
    expect(batesText[0].text).toContain('EXHIBIT-0012');
    expect(batesText[1].text).toContain('EXHIBIT-0013');

    expect(formatStampDate('2026-12-07', 'MMM D, YYYY')).toBe('Dec 7, 2026');
    const dated = await applyDateStampToPdf(sample, {
      dateValue: '2026-12-07',
      format: 'YYYY-MM-DD',
      prefixLabel: 'Filed: ',
      boxBorder: true,
      pageRange: '1'
    });
    expect(dated.stampText).toBe('Filed: 2026-12-07');
    expect(dated.stampedPages).toBe(1);
    const datedText = await extractPdfPagesText(dated.bytes);
    expect(datedText[0].text).toContain('Filed: 2026-12-07');
  });

  it('bakes text, ink, shapes, highlights, arrows, signatures, and page plan transforms into PDFs', async () => {
    const contract = await generateSamplePdfBytes('contract');
    const sigPng = createSolidSamplePngBytes(120, 40, [17, 17, 17]);

    const baked = await bakePdfAnnotations(
      contract,
      [
        {
          id: 't1',
          type: 'text',
          pageIndex: 1,
          x: 0.1,
          y: 0.2,
          text: 'Verified Offline',
          fontSize: 14,
          color: '#111111',
          bgColor: '#ffd84d',
          fontFamily: 'sans',
          bold: true
        },
        {
          id: 'i1',
          type: 'ink',
          pageIndex: 0,
          points: [
            { x: 0.1, y: 0.3 },
            { x: 0.2, y: 0.35 }
          ],
          color: '#111111',
          strokeWidth: 3
        },
        {
          id: 'h1',
          type: 'highlight',
          pageIndex: 0,
          x: 0.1,
          y: 0.4,
          width: 0.3,
          height: 0.04,
          color: '#ffd84d',
          opacity: 0.35
        },
        {
          id: 'r1',
          type: 'rect',
          pageIndex: 0,
          x: 0.1,
          y: 0.48,
          width: 0.2,
          height: 0.08,
          color: '#ff6b5e',
          strokeWidth: 2
        },
        {
          id: 'c1',
          type: 'circle',
          pageIndex: 0,
          x: 0.4,
          y: 0.48,
          width: 0.15,
          height: 0.1,
          color: '#5b7cfa',
          strokeWidth: 2
        },
        {
          id: 'a1',
          type: 'arrow',
          pageIndex: 0,
          x1: 0.6,
          y1: 0.5,
          x2: 0.8,
          y2: 0.45,
          color: '#111111',
          strokeWidth: 2
        },
        {
          id: 's1',
          type: 'signature',
          pageIndex: 0,
          x: 0.15,
          y: 0.65,
          width: 0.25,
          height: 0.08,
          pngBytes: sigPng,
          dataUrl: 'data:image/png;base64,',
          label: 'Signer'
        }
      ],
      [
        { sourcePageIndex: 1, rotationDelta: 90 },
        { sourcePageIndex: 0, rotationDelta: 0 }
      ]
    );

    const outDoc = await PDFDocument.load(baked);
    expect(outDoc.getPageCount()).toBe(2);
    expect(outDoc.getPage(0).getRotation().angle).toBe(90);

    const pagesText = await extractPdfPagesText(baked);
    expect(pagesText[1].text).toContain('Verified Offline');
  });

  it('finds sensitive text matches and performs >=200 DPI secure rasterization with zero surviving text', async () => {
    const redactPdf = await generateSamplePdfBytes('redact');
    const matches = await findTextRedactionMatches(redactPdf, '123-45-6789');
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(matches[0].pageIndex).toBe(0);

    let observedScale = 0;
    const customRasterizer: PageRasterizer = async (_pageIndex, scale) => {
      observedScale = scale;
      return {
        imageBytes: createSolidSamplePngBytes(64, 64, [255, 255, 255]),
        format: 'png',
        widthPt: 612,
        heightPt: 792
      };
    };

    const redactedBytes = await exportSecureRedactedPdf(redactPdf, matches, {
      dpi: 120, // Below minimum 200 DPI — engine must clamp up to >= 200 DPI
      stripMetadata: true,
      customRasterizer
    });

    expect(observedScale).toBeGreaterThanOrEqual(200 / 72);

    // Page 1 was rasterized -> zero extractable text remains; Page 2 untouched
    const extracted = await extractPdfPagesText(redactedBytes);
    expect(extracted[0].text).toBe('');
    expect(extracted[0].words).toBe(0);
    expect(extracted[1].text).toContain('Appendix A');

    const meta = await inspectPdfMetadata(redactedBytes);
    expect(meta.title).toBe('');
    expect(meta.author).toBe('');
  });
});
