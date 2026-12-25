import { describe, expect, it } from 'vitest';
import { unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import TOOLS from '../../src/tools/pdf/batch-pages';
import {
  addPdfMargins,
  analyzeCanvasBlankness,
  computeBookletImposition,
  createBookletPdf,
  createNUpPdf,
  cropPdfPages,
  deletePdfPages,
  extractOddEvenPdf,
  extractPdfPages,
  flattenPdfForms,
  generateSamplePdf,
  inspectPdfMetadata,
  interleavePdfs,
  mergePdfs,
  organizePdfPages,
  parsePageRange,
  reorderPdfPages,
  resizePdfPages,
  resolvePageSizeDimensions,
  reversePdfPages,
  splitPdf,
  unitToPoints,
  writePageRange,
  zipSplitOutputs
} from '../../src/engines/pdf-assembly';

const EXPECTED_SLUGS = [
  'pdf-booklet',
  'pdf-crop',
  'pdf-delete-blank',
  'pdf-extract',
  'pdf-extract-odd-even',
  'pdf-flatten',
  'pdf-interleave',
  'pdf-margins',
  'pdf-merge',
  'pdf-n-up',
  'pdf-organizer',
  'pdf-reorder',
  'pdf-resize',
  'pdf-reverse',
  'pdf-split'
] as const;

describe('catalog registration', () => {
  it('registers all 15 exact pdf slugs with a name and a description', () => {
    expect(TOOLS).toHaveLength(15);
    const slugs = TOOLS.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());

    for (const tool of TOOLS) {
      expect(tool.category).toBe('pdf');
      expect(typeof tool.load).toBe('function');
      expect(tool.name.trim().length).toBeGreaterThan(2);
      expect(tool.shortDesc.trim().length).toBeGreaterThan(10);
    }
  });
});

describe('pdf-assembly engine', () => {
  it('converts units to points and parses complex page range expressions', () => {
    expect(unitToPoints(72, 'pt')).toBe(72);
    expect(unitToPoints(1, 'in')).toBe(72);
    expect(unitToPoints(25.4, 'mm')).toBeCloseTo(72, 4);

    expect(parsePageRange('1, 3-4', 5)).toEqual({ indices: [0, 2, 3], invalidTokens: [] });
    expect(parsePageRange('all', 3)).toEqual({ indices: [0, 1, 2], invalidTokens: [] });
    expect(parsePageRange('first-2, 4-last, 2', 4, { unique: true })).toEqual({
      indices: [0, 1, 3],
      invalidTokens: []
    });
    expect(parsePageRange('1, 99, bad', 4).invalidTokens).toEqual(['99', 'bad']);
    expect(writePageRange([7, 0, 2, 3, 4])).toBe('1, 3-5, 8');
    expect(writePageRange([])).toBe('');
  });

  it('merges, splits, zips, and interleaves PDFs cleanly', async () => {
    const sampleA = await generateSamplePdf('pair-a');
    const sampleB = await generateSamplePdf('pair-b');

    const merged = await mergePdfs([
      { bytes: sampleA, pageRange: '1-2' },
      { bytes: sampleB, pageRange: '1, 3' }
    ]);
    const mergedMeta = await inspectPdfMetadata(merged);
    expect(mergedMeta.pageCount).toBe(4);

    const splitEvery2 = await splitPdf(merged, { mode: 'every-n', everyN: 2, baseName: 'demo.pdf' });
    expect(splitEvery2).toHaveLength(2);
    expect(splitEvery2[0].pageCount).toBe(2);
    expect(splitEvery2[1].pageCount).toBe(2);

    const splitSingle = await splitPdf(sampleA, { mode: 'single', baseName: 'single' });
    expect(splitSingle).toHaveLength(3);

    const splitRanges = await splitPdf(merged, { mode: 'ranges', rangesText: '1, 2-4', baseName: 'rng' });
    expect(splitRanges.map((s) => s.pageCount)).toEqual([1, 3]);

    const zipBytes = zipSplitOutputs(splitEvery2);
    const unzipped = unzipSync(zipBytes);
    expect(Object.keys(unzipped).sort()).toEqual(splitEvery2.map((s) => s.name).sort());

    const interleaved = await interleavePdfs(sampleA, sampleB, { reverseB: true });
    const interMeta = await inspectPdfMetadata(interleaved);
    expect(interMeta.pageCount).toBe(6);
  });

  it('rotates, reorders, organizes, deletes, extracts, reverses, and duplicates pages', async () => {
    const std = await generateSamplePdf('standard');
    const stdMeta = await inspectPdfMetadata(std);
    expect(stdMeta.pageCount).toBe(4);

    const rotated = await organizePdfPages(std, [90, 0, 180, 0].map((rotateDelta, sourceIndex) => ({ sourceIndex, rotateDelta })));
    const rotMeta = await inspectPdfMetadata(rotated);
    expect(rotMeta.pages[0].rotation).toBe(90);
    expect(rotMeta.pages[1].rotation).toBe(0);
    expect(rotMeta.pages[2].rotation).toBe(180);
    for (const order of [[0, 1, 2, 3], [2, 0]]) {
      const again = await organizePdfPages(rotated, order.map((sourceIndex) => ({ sourceIndex, rotateDelta: 270 })));
      expect((await inspectPdfMetadata(again)).pages.map(({ rotation }) => rotation)).toEqual(order.map((index) => [0, 270, 90, 270][index]));
    }

    const organized = await organizePdfPages(std, [
      { sourceIndex: 3, rotateDelta: 90 },
      { sourceIndex: null, rotateDelta: 270 },
      { sourceIndex: 0 }
    ]);
    const orgMeta = await inspectPdfMetadata(organized);
    expect(orgMeta.pageCount).toBe(3);
    expect(orgMeta.pages.map(({ rotation }) => rotation)).toEqual([90, 270, 0]);

    const reordered = await reorderPdfPages(std, [2, 0]);
    expect((await inspectPdfMetadata(reordered)).pageCount).toBe(2);

    const deleted = await deletePdfPages(std, [1, 3]);
    expect((await inspectPdfMetadata(deleted)).pageCount).toBe(2);

    const extracted = await extractPdfPages(std, [0, 2, 3]);
    expect((await inspectPdfMetadata(extracted)).pageCount).toBe(3);

    const oddOnly = await extractOddEvenPdf(std, 'odd');
    const evenOnly = await extractOddEvenPdf(std, 'even');
    expect((await inspectPdfMetadata(oddOnly)).pageCount).toBe(2);
    expect((await inspectPdfMetadata(evenOnly)).pageCount).toBe(2);

    const reversed = await reversePdfPages(std);
    expect((await inspectPdfMetadata(reversed)).pageCount).toBe(4);

    const dupRepeat = await organizePdfPages(std, [0, 1, 2, 3, 0, 1, 2, 3].map((sourceIndex) => ({ sourceIndex })));
    expect((await inspectPdfMetadata(dupRepeat)).pageCount).toBe(8);

    const dupCounts = await organizePdfPages(std, [0, 0, 2, 3, 3, 3].map((sourceIndex) => ({ sourceIndex })));
    expect((await inspectPdfMetadata(dupCounts)).pageCount).toBe(6);
  });

  it('crops, expands margins, resizes, creates n-up & booklet layouts, and flattens AcroForms', async () => {
    const std = await generateSamplePdf('standard');

    const cropped = await cropPdfPages(std, { top: 36, right: 36, bottom: 36, left: 36, unit: 'pt' });
    const cropMeta = await inspectPdfMetadata(cropped);
    expect(cropMeta.pages[0].width).toBeCloseTo(540, 1);
    expect(cropMeta.pages[0].height).toBeCloseTo(720, 1);

    const margined = await addPdfMargins(std, {
      top: 1,
      right: 1,
      bottom: 1,
      left: 1,
      unit: 'in',
      backgroundHex: '#ffd84d'
    });
    const marginMeta = await inspectPdfMetadata(margined);
    expect(marginMeta.pages[0].width).toBeCloseTo(612 + 144, 1);
    expect(marginMeta.pages[0].height).toBeCloseTo(792 + 144, 1);

    const resized = await resizePdfPages(std, { preset: 'A4', orientation: 'portrait', fit: 'contain' });
    const [a4W, a4H] = resolvePageSizeDimensions('A4');
    const resizeMeta = await inspectPdfMetadata(resized);
    expect(resizeMeta.pages[0].width).toBeCloseTo(a4W, 1);
    expect(resizeMeta.pages[0].height).toBeCloseTo(a4H, 1);

    const twoUp = await createNUpPdf(std, { nUp: 2, sheetPreset: 'A4', drawBorders: true });
    expect((await inspectPdfMetadata(twoUp)).pageCount).toBe(2);

    const fourUp = await createNUpPdf(std, { nUp: 4, sheetPreset: 'Letter' });
    expect((await inspectPdfMetadata(fourUp)).pageCount).toBe(1);

    const plan = computeBookletImposition(5);
    expect(plan.paddedCount).toBe(8);
    expect(plan.sheetCount).toBe(2);
    expect(plan.sides).toHaveLength(4);
    expect(plan.sides[0]).toEqual({ sheet: 1, side: 'Front', leftPage: null, rightPage: 1 });
    expect(plan.sides[1]).toEqual({ sheet: 1, side: 'Back', leftPage: 2, rightPage: null });

    const booklet = await createBookletPdf(std, { sheetPreset: 'Letter', drawFoldLine: true });
    expect(booklet.paddedCount).toBe(4);
    expect((await inspectPdfMetadata(booklet.bytes)).pageCount).toBe(2);

    const formPdf = await generateSamplePdf('with-form');
    expect((await inspectPdfMetadata(formPdf)).formFieldCount).toBe(2);
    const flattened = await flattenPdfForms(formPdf);
    expect(flattened.hadForms).toBe(true);
    expect(flattened.flattenedFieldCount).toBe(2);
    const reloaded = await PDFDocument.load(flattened.bytes);
    expect(reloaded.getForm().getFields()).toHaveLength(0);
  });

  it('detects blank vs non-blank canvas pixel buffers accurately', () => {
    const blankRgba = new Uint8ClampedArray(100 * 4).fill(255);
    const blankReport = analyzeCanvasBlankness(blankRgba);
    expect(blankReport.isLikelyBlank).toBe(true);
    expect(blankReport.variance).toBe(0);

    const inkRgba = new Uint8ClampedArray(100 * 4).fill(255);
    for (let i = 0; i < 20; i++) {
      inkRgba[i * 4] = 10;
      inkRgba[i * 4 + 1] = 10;
      inkRgba[i * 4 + 2] = 10;
    }
    const inkReport = analyzeCanvasBlankness(inkRgba);
    expect(inkReport.isLikelyBlank).toBe(false);
    expect(inkReport.nonWhiteRatio).toBeGreaterThan(0.1);
  });
});
