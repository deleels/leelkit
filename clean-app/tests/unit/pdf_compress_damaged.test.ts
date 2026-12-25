// @vitest-environment node
import { ImageData, createCanvas } from '@napi-rs/canvas';
import { PDFDocument, PDFHexString, PDFName, PDFRawStream, concatTransformationMatrix, drawObject, popGraphicsState, pushGraphicsState } from 'pdf-lib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installNodeCodecs } from '../../scripts/bench/node-codecs';
import { encodeCcittG4 } from '../../src/engines/pdf-compress/ccitt';
import { compressPdf } from '../../src/engines/pdf-inspect-crypto';

installNodeCodecs();
beforeEach(() => {
  vi.stubGlobal('document', { createElement: () => createCanvas(1, 1) });
  vi.stubGlobal('ImageData', ImageData);
});
afterEach(() => { vi.unstubAllGlobals(); });

async function picturePdf(size: number, change: (stored: Uint8Array) => Uint8Array, dict: object = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  let seed = 1;
  const samples = new Uint8Array(size * size * 3).map((_, i) => {
    seed = (seed * 48271) % 2147483647;
    return 60 + (i % (size * 3)) / 3 + (seed % 32);
  });
  const whole = doc.context.flateStream(samples, { Type: 'XObject', Subtype: 'Image', Width: size, Height: size, ColorSpace: 'DeviceRGB', BitsPerComponent: 8 });
  for (const [key, value] of Object.entries(dict)) whole.dict.set(PDFName.of(key), doc.context.obj(value as string));
  const page = doc.addPage([size, size]);
  page.node.setXObject(PDFName.of('Im0'), doc.context.register(PDFRawStream.of(whole.dict, change(whole.contents))));
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(size, 0, 0, size, 0, 0), drawObject('Im0'), popGraphicsState());
  return doc.save({ useObjectStreams: false });
}

async function storedPicture(bytes: Uint8Array): Promise<PDFRawStream> {
  const doc = await PDFDocument.load(bytes);
  return doc.context.enumerateIndirectObjects().map(([, object]) => object)
    .find((object): object is PDFRawStream => object instanceof PDFRawStream && object.dict.get(PDFName.of('Subtype')) === PDFName.of('Image'))!;
}

describe('pictures that only the page renderer can read', () => {
  it.each(['ebook', 'screen'] as const)('keeps a half stored picture instead of saving a white one (%s)', async (preset) => {
    const bytes = await picturePdf(120, (stored) => stored.slice(0, stored.length >> 1));
    const before = await storedPicture(bytes);
    const result = await compressPdf(bytes, preset);
    const after = await storedPicture(result.bytes);
    expect(after.dict.get(PDFName.of('Filter'))).toBe(PDFName.of('FlateDecode'));
    expect(Buffer.from(after.contents).equals(Buffer.from(before.contents))).toBe(true);
    expect(result.skipped).toEqual({ failed: 1 });
  });

  it('refuses to flatten a page when a picture on it cannot be drawn', async () => {
    const half = await picturePdf(120, (stored) => stored.slice(0, stored.length >> 1));
    await expect(compressPdf(half, 'flatten')).rejects.toThrow('Page 1 has a damaged picture');
    const whole = await picturePdf(120, (stored) => stored);
    expect((await compressPdf(whole, 'flatten')).pageCount).toBe(1);
  });

  it('keeps a two colour scan that is only partly readable', async () => {
    const [width, height] = [900, 700];
    let seed = 1;
    const data = new Uint8Array(width * height).map((_, i) => {
      seed = (seed * 48271) % 2147483647;
      return ((i % width) + Math.floor(i / width)) % 40 < 8 || seed % 25 === 0 ? 1 : 0;
    });
    const scan = encodeCcittG4({ width, height, data });
    const bytes = await picturePdf(200, () => scan.slice(0, scan.length * 0.8), {
      Width: width, Height: height, BitsPerComponent: 1, Filter: 'CCITTFaxDecode', DecodeParms: { K: -1, Columns: width, Rows: height },
      ColorSpace: ['Indexed', 'DeviceRGB', 1, PDFHexString.of('cc1122ffffff')]
    });
    const result = await compressPdf(bytes, 'screen');
    expect((await storedPicture(result.bytes)).dict.get(PDFName.of('Filter'))).toBe(PDFName.of('CCITTFaxDecode'));
  });

  it('still makes a readable picture smaller', async () => {
    const bytes = await picturePdf(120, (stored) => stored, { Decode: [1, 0, 1, 0, 1, 0] });
    const result = await compressPdf(bytes, 'ebook');
    expect(result.imagesRecompressed).toBe(1);
    expect((await storedPicture(result.bytes)).dict.get(PDFName.of('Filter'))).toBe(PDFName.of('DCTDecode'));
  });
});
