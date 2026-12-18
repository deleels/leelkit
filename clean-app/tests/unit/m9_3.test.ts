// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  PDFDocument, PDFName, PDFNumber, PDFRawStream, StandardFonts,
  concatTransformationMatrix, drawObject, popGraphicsState, pushGraphicsState
} from 'pdf-lib';
import { downscale } from '../../src/engines/pdf-compress/images';
import { undoPngPredictor } from '../../src/engines/pdf-compress/predictor';
import { installNodeCodecs } from '../../scripts/bench/node-codecs';

installNodeCodecs();
import TOOLS from '../../src/tools/pdf/batch-m9-3';
import m93Locale from '../../src/i18n/tools/m9_3.json';
import {
  addPdfAttachment,
  analyzePdfSize,
  changePdfPassword,
  comparePdfText,
  compressPdf,
  extractPdfPagesText,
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

    // Change password from encrypted sample ('leelkit') -> 'rotated-pw'
    const sampleEnc = await createSampleEncryptedPdf('leelkit', 'leelkit-owner');
    const changed = await changePdfPassword(sampleEnc, {
      oldPassword: 'leelkit',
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

    const lossless = await compressPdf(sample, 'lossless', { cleanup: { metadata: true } });
    expect(lossless.mode).toBe('lossless');
    expect(lossless.pageCount).toBe(2);
    expect(lossless.compressedBytes).toBeGreaterThan(0);

    const flat = await compressPdf(sample, 'flatten', { rasterizer: mockRasterizer });
    expect(flat.mode).toBe('flatten');
    expect(flat.pageCount).toBe(2);
    expect((await PDFDocument.load(flat.bytes)).getPageCount()).toBe(2);
    // Never returns a file larger than the input.
    expect(flat.compressedBytes).toBeLessThanOrEqual(flat.originalBytes);
  });

  it('downsamples embedded images and keeps text in the image presets', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([612, 792]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText('Selectable text survives', { x: 50, y: 740, size: 14, font });
    // A 1200x1200 noisy RGB image stored with Flate, as many scanners write it.
    const w = 1200;
    const h = 1200;
    const pixels = new Uint8Array(w * h * 3);
    // A smooth photo-like gradient with xorshift noise, which Flate cannot shrink much.
    let seed = 7;
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        for (let c = 0; c < 3; c++, i++) {
          seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0;
          pixels[i] = Math.min(255, ((x + y * (c + 1)) >> 3) % 200 + (seed & 31));
        }
      }
    }
    const imgRef = doc.context.register(doc.context.flateStream(pixels, {
      Type: 'XObject', Subtype: 'Image', Width: w, Height: h, ColorSpace: 'DeviceRGB', BitsPerComponent: 8
    }));
    page.node.setXObject(PDFName.of('Im0'), imgRef);
    // Drawn at 300 x 300 pt, inside a form-like nested q/Q with a translate.
    page.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(1, 0, 0, 1, 20, 20),
      pushGraphicsState(),
      concatTransformationMatrix(300, 0, 0, 300, 50, 300),
      drawObject('Im0'),
      popGraphicsState(),
      popGraphicsState()
    );
    const sample = await doc.save();

    const res = await compressPdf(sample, 'screen');
    expect(res.mode).toBe('screen');
    expect(res.imagesFound).toBe(1);
    expect(res.imagesRecompressed).toBe(1);
    expect(res.keptOriginal).toBe(false);
    expect(res.savingsPct).toBeGreaterThan(90);

    const out = await PDFDocument.load(res.bytes);
    const replaced = out.context.lookup(imgRef);
    expect(replaced).toBeInstanceOf(PDFRawStream);
    const dict = (replaced as PDFRawStream).dict;
    expect(dict.get(PDFName.of('Filter'))).toBe(PDFName.of('DCTDecode'));
    // Drawn 300 pt wide at 100 DPI caps the image near 417 px.
    expect(Math.abs((dict.get(PDFName.of('Width')) as PDFNumber).asNumber() - 417)).toBeLessThanOrEqual(1);
    const text = (await extractPdfPagesText(res.bytes))[0].text;
    expect(text).toContain('Selectable text survives');
  });

  it('area-averages grayscale soft masks', () => {
    const src = new Uint8Array([0, 255, 100, 100, 255, 0, 100, 100]); // 4x2
    expect(Array.from(downscale({ data: src, width: 4, height: 2, channels: 1 }, 2, 1).data)).toEqual([128, 100]);
  });

  it('sends two-ink images to the page renderer and reports skipped images', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 600]);
    let seed = 11;
    const noise = (n: number) => {
      const b = new Uint8Array(n);
      for (let i = 0; i < n; i++) { seed = (seed * 1103515245 + 12345) >>> 0; b[i] = seed >>> 24; }
      return b;
    };
    // Two inks (DeviceN). One-ink Separation images are handled without the renderer.
    const tint = doc.context.stream('{0 0}', { FunctionType: 4, Domain: [0, 1, 0, 1], Range: [0, 1, 0, 1, 0, 1, 0, 1] });
    const tintRef = doc.context.register(tint);
    const sep = doc.context.register(doc.context.flateStream(noise(800 * 800 * 2), {
      Type: 'XObject', Subtype: 'Image', Width: 800, Height: 800, BitsPerComponent: 8,
      ColorSpace: [PDFName.of('DeviceN'), [PDFName.of('PANTONE 300 C'), PDFName.of('Black')], PDFName.of('DeviceCMYK'), tintRef]
    }));
    // A 1-bit scan stays as is.
    const bw = doc.context.register(doc.context.flateStream(noise(800 * 100), {
      Type: 'XObject', Subtype: 'Image', Width: 800, Height: 800, BitsPerComponent: 1, ColorSpace: 'DeviceGray'
    }));
    page.node.setXObject(PDFName.of('Sep'), sep);
    page.node.setXObject(PDFName.of('Bw'), bw);
    page.pushOperators(
      pushGraphicsState(), concatTransformationMatrix(300, 0, 0, 300, 0, 0), drawObject('Sep'), popGraphicsState(),
      pushGraphicsState(), concatTransformationMatrix(300, 0, 0, 300, 300, 0), drawObject('Bw'), popGraphicsState()
    );
    const sample = await doc.save();

    const rendered: Array<{ w: number; h: number }> = [];
    const res = await compressPdf(sample, 'ebook', {
      pageRenderer: async (bytes) => {
        const tmp = await PDFDocument.load(bytes);
        return tmp.getPages().map((p) => {
          const { width, height } = p.getSize();
          rendered.push({ w: width, h: height });
          return new Uint8Array([0xff, 0xd8, 0xff, 0xd9, 9, 9]);
        });
      }
    });
    // Recommended caps images at 300 DPI: 300 pt is 1250 px, so the 800 px image keeps its size.
    expect(rendered).toEqual([{ w: 800, h: 800 }]);
    expect(res.imagesFound).toBe(2);
    expect(res.imagesRecompressed).toBe(1);
    expect(res.skipped).toEqual({ bilevel: 1 });
    const out = await PDFDocument.load(res.bytes);
    // Objects are renumbered on save, so find the image by its new filter.
    const dict = out.context.enumerateIndirectObjects().map(([, o]) => o).find((o): o is PDFRawStream => o instanceof PDFRawStream && o.dict.get(PDFName.of('Filter')) === PDFName.of('DCTDecode'))!.dict;
    expect(dict.get(PDFName.of('ColorSpace'))).toBe(PDFName.of('DeviceRGB'));
    expect((dict.get(PDFName.of('Width')) as PDFNumber).asNumber()).toBe(800);
  });

  it('reverses PNG predictors for Flate images', () => {
    // 2x2 RGB rows: filter Sub (1) then Up (2)
    const encoded = new Uint8Array([1, 10, 20, 30, 5, 5, 5, 2, 1, 1, 1, 2, 2, 2]);
    expect(Array.from(undoPngPredictor(encoded, 3, 2)!)).toEqual([10, 20, 30, 15, 25, 35, 11, 21, 31, 17, 27, 37]);
  });

  it('strips Info dictionary & XMP metadata and manages embedded attachments', async () => {
    const sample = await createSamplePdf('metadata');
    const before = await inspectPdfMetadata(sample);
    expect(before.title).toContain('LeelKit');
    expect(before.author).toBe('Jane Doe');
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
    expect(words.fullText).toContain('LEELKIT ENGINEERING REPORT');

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
