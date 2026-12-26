// @vitest-environment node
import { ImageData, createCanvas } from '@napi-rs/canvas';
import { PDFDocument, PDFHexString, PDFName, PDFRawStream, concatTransformationMatrix, drawObject, popGraphicsState, pushGraphicsState } from 'pdf-lib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installNodeCodecs } from '../../scripts/bench/node-codecs';
import { encodeCcittG4 } from '../../src/engines/pdf-compress/ccitt';
import { failureReason } from '../../src/engines/pdf-compress/failure';
import { compressPdf } from '../../src/engines/pdf-inspect-crypto';
import { endlessPdf, writtenPdf } from '../features/compress-samples';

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

const page = (more: string) => `<</Type/Page/Parent 2 0 R/MediaBox[0 0 9 9]${more}>>`;
const stream = (dict: string, body: string) => `<<${dict}/Length ${body.length}>>stream\n${body}\nendstream`;
const nestedPages = (depth: number) => [...Array.from({ length: depth }, (_, n) => `<</Type/Pages/Count 1/Kids[${n + 3} 0 R]${n ? `/Parent ${n + 1} 0 R` : ''}>>`), `<</Type/Page/Parent ${depth + 1} 0 R/MediaBox[0 0 9 9]>>`];
const pageWithPicture = page('/Contents 4 0 R/Resources<</XObject<</I 5 0 R>>>>');
const picture = (colours: string, size = 90) => stream(`/Type/XObject/Subtype/Image/Width ${size}/Height ${size}/BitsPerComponent 8/ColorSpace ${colours}`, 'x'.repeat(8100));
const onePage = '<</Type/Pages/Kids[3 0 R]/Count 1>>';

describe('structures without an end', () => {
  it.each([
    ['a page list in itself', endlessPdf()],
    ['two page lists in each other', writtenPdf('<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Pages/Kids[2 0 R]/Count 1/Parent 2 0 R>>')],
    ['a page list that is a link to itself', writtenPdf('<</Type/Pages/Kids 3 0 R/Count 1>>', '3 0 R')],
    ['lists in lists', writtenPdf(onePage, page('/X 4 0 R'), '['.repeat(2000) + ']'.repeat(2000))],
    ['page lists in page lists', writtenPdf(...nestedPages(20_000))]
  ])('%s is called damaged, not too large for the memory', async (_, bytes) => {
    for (const preset of ['ebook', 'screen', 'lossless'] as const) {
      const reason = await compressPdf(bytes, preset).then(() => 'done', failureReason);
      expect(reason, preset).toBe('damaged');
    }
  }, 60_000);

  it.each([
    ['colours made of themselves', writtenPdf(onePage, pageWithPicture, stream('', '9 0 0 9 0 0 cm /I Do'), picture('6 0 R'), '[/Indexed 6 0 R 255 6 0 R]')],
    ['a colour profile that leads to itself', writtenPdf(onePage, pageWithPicture, stream('', '9 0 0 9 0 0 cm /I Do'), picture('6 0 R'), '[/ICCBased 7 0 R]', stream('/N 3/Alternate 6 0 R', ''))],
    ['a picture with an impossible size', writtenPdf(onePage, pageWithPicture, stream('', '9 0 0 9 0 0 cm /I Do'), picture('/DeviceRGB', 99_999_999))]
  ])('%s never blames the memory', async (_, bytes) => {
    for (const preset of ['ebook', 'screen', 'lossless'] as const) {
      expect(await compressPdf(bytes, preset).then(() => 'done', failureReason), preset).not.toBe('memory');
    }
  });
});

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
