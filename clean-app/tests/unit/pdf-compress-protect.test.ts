// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRawStream, StandardFonts,
  concatTransformationMatrix, drawObject, popGraphicsState, pushGraphicsState
} from 'pdf-lib';
import { smallPdf } from '../features/compress-samples';
import { downscale } from './helpers/pixels';
import { undoPngPredictor } from '../../src/engines/pdf-compress/predictor';
import { installNodeCodecs } from '../../scripts/bench/node-codecs';

installNodeCodecs();
import TOOLS from '../../src/tools/pdf/batch-compress-protect';
import {
  changePdfPassword,
  compressPdf,
  extractPdfPagesText,
  createSampleEncryptedPdf,
  createSamplePdf,
  formatBytes,
  inspectPdfVersion,
  openPdfJsDocument,
  PdfPasswordError,
  protectPdf,
  unlockPdf,
  type PageRasterizer
} from '../../src/engines/pdf-inspect-crypto';
import { inspectPdfMetadata, removePdfMetadata } from '../../src/engines/pdf-metadata';
import { md5, RC4 } from '@pdfsmaller/pdf-encrypt-lite';
import { createSolidSamplePngBytes } from '../../src/engines/pdf-convert';

const EXPECTED_SLUGS = [
  'pdf-change-password',
  'pdf-compress',
  'pdf-protect',
  'pdf-remove-metadata',
  'pdf-unlock'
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

const PADDING = Buffer.from('28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a', 'hex');
const padded = (password: string) => Buffer.concat([Buffer.from(password, 'latin1'), PADDING]).subarray(0, 32);

function ownerPasswordOpens(lock: PDFDict, owner: string, user: string): boolean {
  let key: Uint8Array = padded(owner);
  for (let i = 0; i < 51; i++) key = md5(key);
  let found = lock.lookup(PDFName.of('O'), PDFHexString).asBytes();
  for (let i = 19; i >= 0; i--) found = new RC4(key.map((byte) => byte ^ i)).process(found);
  return Buffer.from(found).equals(padded(user));
}

describe('catalog registration', () => {
  it('registers all 5 exact pdf slugs with a name and a description', () => {
    expect(TOOLS).toHaveLength(5);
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

describe('pdf-inspect-crypto engine', () => {
  it('protects, unlocks, and changes PDF passwords cleanly', async () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(2048)).toBe('2.0 KB');

    const basePdf = await createSamplePdf('report');

    const protectedBytes = await protectPdf(basePdf, 'open123');
    const protVersion = await inspectPdfVersion(protectedBytes);
    expect(protVersion.isEncrypted).toBe(true);

    await expect(
      unlockPdf(protectedBytes, 'wrong-password', { rasterizer: mockRasterizer })
    ).rejects.toBeInstanceOf(PdfPasswordError);

    const unlocked = await unlockPdf(protectedBytes, 'open123', { rasterizer: mockRasterizer });
    expect(unlocked.wasEncrypted).toBe(true);
    expect(unlocked.pageCount).toBe(2);
    expect((await inspectPdfVersion(unlocked.bytes)).isEncrypted).toBe(false);

    const fastUnlock = await unlockPdf(basePdf, '');
    expect(fastUnlock.wasEncrypted).toBe(false);
    expect(fastUnlock.pageCount).toBe(2);

    const sampleEnc = await createSampleEncryptedPdf('leelkit');
    const changed = await changePdfPassword(sampleEnc, {
      oldPassword: 'leelkit',
      newPassword: 'rotated-pw',
      rasterizer: mockRasterizer
    });
    expect(changed.wasEncrypted).toBe(true);
    expect(changed.pageCount).toBe(2);
    expect((await inspectPdfVersion(changed.bytes)).isEncrypted).toBe(true);
    const reunlocked = await unlockPdf(changed.bytes, 'rotated-pw', { rasterizer: mockRasterizer });
    expect(reunlocked.pageCount).toBe(2);
  });

  it('refuses an empty password, which would leave the file open to anyone', async () => {
    await expect(protectPdf(await createSamplePdf('report'), '')).rejects.toThrow('Enter a password');
    await expect(changePdfPassword(await createSampleEncryptedPdf('leelkit'), {
      oldPassword: 'leelkit', newPassword: '', rasterizer: mockRasterizer
    })).rejects.toThrow('Enter a new password');
  });

  it.each([
    ['protect', async () => protectPdf(await createSamplePdf('report'), 'My own passw0rd')],
    ['change password', async () => (await changePdfPassword(await createSampleEncryptedPdf('leelkit'), {
      oldPassword: 'leelkit', newPassword: 'My own passw0rd', rasterizer: mockRasterizer
    })).bytes]
  ])('%s: only the chosen password opens the file or removes its protection', async (_name, make) => {
    const bytes = await make();
    await expect(openPdfJsDocument(bytes)).rejects.toMatchObject({ code: 'NEED_PASSWORD' });
    for (const guess of ['', ' ', 'owner', 'password', 'null', 'undefined', 'leelkit', 'leelkit-owner', 'my own passw0rd', 'My own passw0r']) {
      await expect(openPdfJsDocument(bytes, guess), guess).rejects.toBeInstanceOf(PdfPasswordError);
    }
    const opened = await openPdfJsDocument(bytes, 'My own passw0rd');
    expect(opened.numPages).toBe(2);
    await opened.destroy();

    const { context } = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const lock = context.lookup(context.trailerInfo.Encrypt, PDFDict);
    const number = (key: string) => lock.lookup(PDFName.of(key), PDFNumber).asNumber();
    expect([number('V'), number('R'), number('Length'), number('P')]).toEqual([2, 3, 128, -4]);
    expect(ownerPasswordOpens(lock, 'My own passw0rd', 'My own passw0rd')).toBe(true);
    for (const guess of ['', 'owner', 'leelkit', 'leelkit-owner']) {
      expect(ownerPasswordOpens(lock, guess, 'My own passw0rd'), guess).toBe(false);
    }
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
    expect(flat.compressedBytes).toBeLessThanOrEqual(flat.originalBytes);
  });

  it('downsamples embedded images and keeps text in the image presets', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([612, 792]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText('Selectable text survives', { x: 50, y: 740, size: 14, font });
    const w = 1200;
    const h = 1200;
    const pixels = new Uint8Array(w * h * 3);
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
    expect(Math.abs((dict.get(PDFName.of('Width')) as PDFNumber).asNumber() - 417)).toBeLessThanOrEqual(1);
    const text = (await extractPdfPagesText(res.bytes))[0].text;
    expect(text).toContain('Selectable text survives');
  });

  it('area-averages grayscale soft masks', () => {
    const src = new Uint8Array([0, 255, 100, 100, 255, 0, 100, 100]);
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
    const tint = doc.context.stream('{0 0}', { FunctionType: 4, Domain: [0, 1, 0, 1], Range: [0, 1, 0, 1, 0, 1, 0, 1] });
    const tintRef = doc.context.register(tint);
    const sep = doc.context.register(doc.context.flateStream(noise(800 * 800 * 2), {
      Type: 'XObject', Subtype: 'Image', Width: 800, Height: 800, BitsPerComponent: 8,
      ColorSpace: [PDFName.of('DeviceN'), [PDFName.of('PANTONE 300 C'), PDFName.of('Black')], PDFName.of('DeviceCMYK'), tintRef]
    }));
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
    expect(rendered).toEqual([{ w: 800, h: 800 }]);
    expect(res.imagesFound).toBe(2);
    expect(res.imagesRecompressed).toBe(1);
    expect(res.skipped).toEqual({ bilevel: 1 });
    const out = await PDFDocument.load(res.bytes);
    const dict = out.context.enumerateIndirectObjects().map(([, o]) => o).find((o): o is PDFRawStream => o instanceof PDFRawStream && o.dict.get(PDFName.of('Filter')) === PDFName.of('DCTDecode'))!.dict;
    expect(dict.get(PDFName.of('ColorSpace'))).toBe(PDFName.of('DeviceRGB'));
    expect((dict.get(PDFName.of('Width')) as PDFNumber).asNumber()).toBe(800);
  });

  it('reverses PNG predictors for Flate images', () => {
    const encoded = new Uint8Array([1, 10, 20, 30, 5, 5, 5, 2, 1, 1, 1, 2, 2, 2]);
    expect(Array.from(undoPngPredictor(encoded, 3, 2)!)).toEqual([10, 20, 30, 15, 25, 35, 11, 21, 31, 17, 27, 37]);
  });

  it('strips Info dictionary & XMP metadata', async () => {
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
  });
});

it.each(['ebook', 'screen', 'lossless'] as const)('keeps the original when %s cannot make the file smaller', async (preset) => {
  const original = new Uint8Array(smallPdf());
  const result = await compressPdf(original, preset);
  expect(result.keptOriginal).toBe(true);
  expect(Buffer.from(result.bytes).equals(Buffer.from(original))).toBe(true);
});
