// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import TOOLS from '../../src/tools/pdf/batch-m9-3';
import m93Locale from '../../src/i18n/tools/m9_3.json';
import {
  addPdfAttachment,
  analyzePdfSize,
  changePdfPassword,
  comparePdfText,
  compressPdf,
  computePixelDiffImageData,
  createSampleEncryptedPdf,
  createSamplePdf,
  formatBytes,
  inspectPdfAttachments,
  inspectPdfColorSpaces,
  inspectPdfDimensions,
  inspectPdfFonts,
  inspectPdfMetadata,
  inspectPdfOverview,
  inspectPdfStructure,
  inspectPdfVersion,
  inspectPdfWords,
  PdfPasswordError,
  protectPdf,
  removePdfMetadata,
  restrictPdf,
  unlockPdf,
  type PageRasterizer
} from '../../src/engines/pdf-inspect-crypto';
import { createSolidSamplePngBytes } from '../../src/engines/pdf-convert';

const EXPECTED_SLUGS = [
  'pdf-attachments',
  'pdf-change-password',
  'pdf-color-space',
  'pdf-compare',
  'pdf-compress',
  'pdf-fonts',
  'pdf-inspector',
  'pdf-page-counter',
  'pdf-page-dimensions',
  'pdf-presentation',
  'pdf-protect',
  'pdf-remove-metadata',
  'pdf-restrict',
  'pdf-size-analyzer',
  'pdf-structure',
  'pdf-unlock',
  'pdf-version',
  'pdf-viewer',
  'pdf-word-counter'
] as const;

const mockRasterizer: PageRasterizer = async (page) => {
  const vp = page.getViewport({ scale: 1 });
  return {
    bytes: createSolidSamplePngBytes(32, 32, [255, 216, 77]),
    format: 'png',
    widthPt: vp.width,
    heightPt: vp.height
  };
};

describe('M9.3 catalog and i18n registration', () => {
  it('registers all 19 exact M9.3 pdf slugs with locale metadata', () => {
    expect(TOOLS).toHaveLength(19);
    const slugs = TOOLS.map((t) => t.slug).sort();
    expect(slugs).toEqual([...EXPECTED_SLUGS].sort());

    for (const tool of TOOLS) {
      expect(tool.category).toBe('pdf');
      expect(tool.milestone).toBe('M9.3');
      expect(typeof tool.load).toBe('function');
      const entry = (m93Locale as Record<string, { name: string; shortDesc: string }>)[tool.slug];
      expect(entry).toBeDefined();
      expect(entry.name.trim().length).toBeGreaterThan(2);
      expect(entry.shortDesc.trim().length).toBeGreaterThan(10);
    }
  });
});

describe('pdf-inspect-crypto engine', () => {
  it('protects, restricts, unlocks, and changes PDF passwords cleanly', async () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(2048)).toBe('2.0 KB');

    const basePdf = await createSamplePdf('report');

    // Protect with user password
    const protectedBytes = await protectPdf(basePdf, 'open123', {
      ownerPassword: 'owner456',
      permissions: { allowPrinting: true, allowCopying: false }
    });
    const protVersion = await inspectPdfVersion(protectedBytes);
    expect(protVersion.isEncrypted).toBe(true);

    // Restrict with owner password only (empty user open password)
    const restrictedBytes = await restrictPdf(basePdf, 'owner789', {
      allowPrinting: true,
      allowModifying: false
    });
    expect((await inspectPdfVersion(restrictedBytes)).isEncrypted).toBe(true);

    // Wrong password rejects with PdfPasswordError
    await expect(
      unlockPdf(protectedBytes, 'wrong-password', { rasterizer: mockRasterizer })
    ).rejects.toBeInstanceOf(PdfPasswordError);

    // Correct password unlocks via rasterizer
    const unlocked = await unlockPdf(protectedBytes, 'open123', { rasterizer: mockRasterizer });
    expect(unlocked.wasEncrypted).toBe(true);
    expect(unlocked.pageCount).toBe(2);
    expect((await inspectPdfVersion(unlocked.bytes)).isEncrypted).toBe(false);

    // Unencrypted fast-path copies without rasterizing
    const fastUnlock = await unlockPdf(basePdf, '');
    expect(fastUnlock.wasEncrypted).toBe(false);
    expect(fastUnlock.pageCount).toBe(2);

    // Change password from encrypted sample ('jellykit') -> 'rotated-pw'
    const sampleEnc = await createSampleEncryptedPdf('jellykit', 'jellykit-owner');
    const changed = await changePdfPassword(sampleEnc, {
      oldPassword: 'jellykit',
      newUserPassword: 'rotated-pw',
      rasterizer: mockRasterizer
    });
    expect(changed.wasEncrypted).toBe(true);
    expect(changed.pageCount).toBe(2);
    expect((await inspectPdfVersion(changed.bytes)).isEncrypted).toBe(true);
    const reunlocked = await unlockPdf(changed.bytes, 'rotated-pw', { rasterizer: mockRasterizer });
    expect(reunlocked.pageCount).toBe(2);
  });

  it('compresses PDFs in lossless and rasterized preset modes', async () => {
    const sample = await createSamplePdf('report');

    const lossless = await compressPdf(sample, 'lossless', { pruneMetadata: true });
    expect(lossless.mode).toBe('lossless');
    expect(lossless.pageCount).toBe(2);
    expect(lossless.compressedBytes).toBeGreaterThan(0);

    const screen = await compressPdf(sample, 'screen', { rasterizer: mockRasterizer });
    expect(screen.mode).toBe('screen');
    expect(screen.pageCount).toBe(2);
    expect((await PDFDocument.load(screen.bytes)).getPageCount()).toBe(2);
  });

  it('strips Info dictionary & XMP metadata and manages embedded attachments', async () => {
    const sample = await createSamplePdf('metadata');
    const before = await inspectPdfMetadata(sample);
    expect(before.title).toContain('Jellykit');
    expect(before.author).toBe('Vishal Arora');
    expect(before.hasXmpMetadata).toBe(true);

    const stripped = await removePdfMetadata(sample);
    expect(stripped.removedFields).toContain('XMP /Metadata');
    expect(stripped.after.title).toBe('');
    expect(stripped.after.author).toBe('');
    expect(stripped.after.hasXmpMetadata).toBe(false);
    expect(stripped.after.infoEntryCount).toBe(0);

    const initialAttach = await inspectPdfAttachments(sample);
    expect(initialAttach).toHaveLength(1);
    expect(initialAttach[0].name).toBe('manifest-sample.json');

    const extraBytes = new TextEncoder().encode('col1,col2\n1,2\n');
    const updatedPdf = await addPdfAttachment(sample, 'metrics.csv', extraBytes, {
      mimeType: 'text/csv',
      description: 'Metrics table'
    });
    const afterAttach = await inspectPdfAttachments(updatedPdf);
    expect(afterAttach.map((a) => a.name).sort()).toEqual(['manifest-sample.json', 'metrics.csv']);
    const csvItem = afterAttach.find((a) => a.name === 'metrics.csv')!;
    expect(new TextDecoder().decode(csvItem.bytes)).toBe('col1,col2\n1,2\n');
  });

  it('inspects version, dimensions, fonts, color spaces, size, structure, words, and diffs', async () => {
    const report = await createSamplePdf('report');
    const modified = await createSamplePdf('modified');

    const overview = await inspectPdfOverview(report, 'report.pdf');
    expect(overview.fileName).toBe('report.pdf');
    expect(overview.version.hasEofMarker).toBe(true);
    expect(overview.dimensions).toHaveLength(2);
    expect(overview.dimensions[0].paperFormat).toBe('A4');
    expect(overview.dimensions[0].orientation).toBe('Portrait');
    expect(overview.dimensions[1].paperFormat).toBe('US Letter');
    expect(overview.dimensions[1].orientation).toBe('Landscape');

    expect(overview.fonts.length).toBeGreaterThanOrEqual(3);
    expect(overview.colorSpaces.some((c) => c.colorSpace === 'DeviceRGB')).toBe(true);
    expect(overview.sizeAnalysis.totalFileBytes).toBe(report.byteLength);
    expect(overview.sizeAnalysis.categories.length).toBeGreaterThan(0);
    expect(overview.structure.pageCount).toBe(2);
    expect(overview.structure.hasEmbeddedFiles).toBe(true);
    expect(overview.structure.hasXmpMetadata).toBe(true);

    const words = await inspectPdfWords(report);
    expect(words.pageCount).toBe(2);
    expect(words.totalWords).toBeGreaterThan(20);
    expect(words.fullText).toContain('JELLYKIT ENGINEERING REPORT');

    const textDiff = await comparePdfText(report, modified);
    expect(textDiff.leftPages).toBe(2);
    expect(textDiff.rightPages).toBe(2);
    expect(textDiff.addedLines).toBeGreaterThan(0);
    expect(textDiff.patch).toContain('--- left.pdf.txt');

    // Pixel diff engine check
    const pxA = new Uint8ClampedArray([255, 255, 255, 255, 10, 10, 10, 255]);
    const pxB = new Uint8ClampedArray([255, 255, 255, 255, 240, 240, 240, 255]);
    const pxDiff = computePixelDiffImageData(pxA, pxB, 2, 1, 18);
    expect(pxDiff.totalPixels).toBe(2);
    expect(pxDiff.changedPixels).toBe(1);
    expect(pxDiff.diffPercent).toBe(50);

    // Individual inspectors consistency
    expect((await inspectPdfDimensions(report))).toEqual(overview.dimensions);
    expect((await inspectPdfFonts(report))).toEqual(overview.fonts);
    expect((await inspectPdfColorSpaces(report))).toEqual(overview.colorSpaces);
    expect((await analyzePdfSize(report)).objectCount).toBe(overview.sizeAnalysis.objectCount);
    expect((await inspectPdfStructure(report)).objectCount).toBe(overview.structure.objectCount);
  });
});
