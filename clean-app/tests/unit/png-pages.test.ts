import { deflateSync } from 'node:zlib';
import { decodePDFRawStream, PDFDict, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { makePngChunk } from '../../src/engines/png-chunk';
import { embedPng, pngOfSolidDots } from '../../src/engines/png-pages';

const [width, height] = [13, 10];
const [RGB, RGBA] = [2, 6];

function speckled(length: number): Uint8Array {
  let value = 7;
  return Uint8Array.from({ length }, () => (value = (value * 16807) % 2147483647) % 256);
}

function pngFrom(rows: Uint8Array, color: number, packed: Uint8Array = deflateSync(rows)): Uint8Array {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header.set([8, color], 8);
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), makePngChunk('IHDR', header), makePngChunk('IDAT', packed), makePngChunk('IEND', new Uint8Array())]));
}

function rowsOf(dots: Uint8Array, step: number, filter: (y: number) => number): Uint8Array {
  const rows = new Uint8Array((width * step + 1) * height);
  for (let y = 0; y < height; y++) {
    rows[y * (width * step + 1)] = filter(y);
    rows.set(dots.subarray(y * width * step, (y + 1) * width * step), y * (width * step + 1) + 1);
  }
  return rows;
}

async function pictureIn(doc: PDFDocument): Promise<{ colors: Uint8Array; alpha: Uint8Array | null; dict: PDFDict }> {
  await doc.flush();
  const pictures = doc.context.enumerateIndirectObjects().map(([, object]) => object).filter((object): object is PDFRawStream => object instanceof PDFRawStream);
  const main = pictures.find(({ dict }) => dict.has(PDFName.of('SMask'))) ?? pictures[0];
  const mask = main.dict.lookup(PDFName.of('SMask'));
  return { colors: decodePDFRawStream(main).decode(), alpha: mask instanceof PDFRawStream ? decodePDFRawStream(mask).decode() : null, dict: main.dict };
}

async function bothWays(png: Uint8Array) {
  const [quick, library] = [await PDFDocument.create(), await PDFDocument.create()];
  const image = await embedPng(quick, png);
  const expected = await library.embedPng(png);
  expect([image.width, image.height]).toEqual([expected.width, expected.height]);
  return [await pictureIn(quick), await pictureIn(library)];
}

describe('PNG pictures in a PDF', () => {
  it('keeps every color and every see-through value, with each PNG row filter', async () => {
    const [quick, library] = await bothWays(pngFrom(rowsOf(speckled(width * height * 4), 4, (y) => y % 5), RGBA));
    expect(quick.colors).toEqual(library.colors);
    expect(quick.alpha).toEqual(library.alpha);
    expect(quick.alpha).not.toBeNull();
  });

  it('adds no see-through layer to a solid picture', async () => {
    const dots = speckled(width * height * 4).map((value, at) => (at % 4 === 3 ? 255 : value));
    const [quick, library] = await bothWays(pngFrom(rowsOf(dots, 4, () => 0), RGBA));
    expect(quick.colors).toEqual(library.colors);
    expect([quick.alpha, library.alpha]).toEqual([null, null]);
  });

  it('places a picture without a see-through layer without unpacking it', async () => {
    const doc = await PDFDocument.create();
    await embedPng(doc, pngFrom(rowsOf(speckled(width * height * 3), 3, (y) => y % 5), RGB));
    const { dict } = await pictureIn(doc);
    expect(dict.lookup(PDFName.of('DecodeParms'), PDFDict).get(PDFName.of('Predictor'))!.toString()).toBe('15');
  });

  it.each([
    ['cut off inside the picture', (packed: Buffer) => packed.subarray(0, packed.length - 20)],
    ['followed by left-over bytes', (packed: Buffer) => Buffer.concat([packed, Buffer.from('SECRET-LEFTOVER')])]
  ])('never copies picture data that is %s', async (_, change) => {
    const packed = change(deflateSync(rowsOf(speckled(width * height * 3), 3, () => 0)));
    const doc = await PDFDocument.create();
    const placed = await embedPng(doc, pngFrom(new Uint8Array(), RGB, packed)).then(() => true, () => false);
    await doc.flush();
    const saved = Buffer.from(await doc.save({ useObjectStreams: false }));
    expect(saved.includes('SECRET-LEFTOVER')).toBe(false);
    if (placed) expect((await pictureIn(doc)).dict.has(PDFName.of('DecodeParms'))).toBe(false);
  });

  it.each([
    ['colored noise', (at: number, noise: Uint8Array) => noise[at]],
    ['gray noise', (at: number, noise: Uint8Array) => noise[at >> 2]],
    ['a soft gradient', (at: number) => ((at >> 2) % width) * 9 + (at % 4)],
    ['white', () => 255]
  ])('packs a drawn page of %s without changing a dot', async (_, dot) => {
    const noise = speckled(width * height * 4);
    const page = Uint8ClampedArray.from(noise, (_value, at) => (at % 4 === 3 ? 255 : dot(at, noise)));
    const png = await pngOfSolidDots(page, width, height);
    const library = await PDFDocument.create();
    await library.embedPng(png);
    expect((await pictureIn(library)).colors).toEqual(new Uint8Array(page.filter((_value, at) => at % 4 !== 3)));
    const quick = await PDFDocument.create();
    await embedPng(quick, png);
    expect((await pictureIn(quick)).alpha).toBeNull();
  });
});
