// @vitest-environment node
import fc from 'fast-check';
import { PDFDocument } from 'pdf-lib';
import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { decodeBmpToRgba, decodePngWithUpng, encodeBmpRgba, encodePngWithUpng } from '../../src/engines/image-convert';
import { stripPngMetadata } from '../../src/engines/photo-details';
import { mergePdfs, organizePdfPages, parsePageRange, writePageRange } from '../../src/engines/pdf-assembly';
import { canonicalNumber } from '../../src/engines/pdf-compress/content';
import { parsePageRangeSpec } from '../../src/engines/pdf-convert';
import { parsePageRanges } from '../../src/engines/pdf-editor-studio';

const SAME_EVERY_TIME = { seed: 20261225 };
const total = fc.integer({ min: 1, max: 40 });
const number = fc.integer({ min: 0, max: 60 });
const expression = fc
  .array(fc.oneof(number.map(String), fc.tuple(number, number).map(([a, b]) => `${a}-${b}`), fc.constantFrom('all', 'x', '-', '1-', '')), { maxLength: 6 })
  .map((parts) => parts.join(','));

const firstWidth = 100;
async function pdfWithPages(count: number, from = firstWidth) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < count; i++) doc.addPage([from + i, 200]);
  return doc.save();
}
const widths = async (bytes: Uint8Array) => (await PDFDocument.load(bytes)).getPages().map((page) => page.getWidth() - firstWidth);

const image = fc.record({ width: fc.integer({ min: 1, max: 24 }), height: fc.integer({ min: 1, max: 24 }), levels: fc.constantFrom(2, 4, 256), seed: fc.nat() }).map(({ width, height, levels, seed }) => {
  const rgba = new Uint8Array(width * height * 4).fill(255);
  let state = seed;
  for (let i = 0; i < rgba.length; i++) {
    if (i % 4 === 3) continue;
    state = (state * 1103515245 + 12345) % 2147483648;
    rgba[i] = Math.floor((state / 2147483648) * levels);
  }
  return { width, height, rgba };
});

function chunk(type: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const sum = Buffer.alloc(4);
  sum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, sum]);
}

describe('page numbers typed by hand', () => {
  it('never select a page the PDF does not have', () => {
    fc.assert(fc.property(expression, total, (text, pages) => {
      for (const index of parsePageRange(text, pages).indices) expect(index >= 0 && index < pages).toBe(true);
      for (const list of [parsePageRanges(text, pages), parsePageRangeSpec(text, pages)]) {
        for (const page of list) expect(page >= 1 && page <= pages).toBe(true);
        expect(list).toEqual([...new Set(list)].sort((a, b) => a - b));
      }
    }), { ...SAME_EVERY_TIME, numRuns: 1000 });
  });

  it('come out as they went in when the app writes them down', () => {
    fc.assert(fc.property(fc.uniqueArray(fc.integer({ min: 0, max: 59 })), (pages) => {
      const sorted = [...pages].sort((a, b) => a - b);
      expect(parsePageRange(writePageRange(pages), 60)).toEqual({ indices: sorted, invalidTokens: [] });
    }), SAME_EVERY_TIME);
  });

  it('select nothing when the whole range is past the end', () => {
    fc.assert(fc.property(total, fc.integer({ min: 1, max: 20 }), fc.integer({ min: 0, max: 20 }), (pages, past, length) => {
      const text = `${pages + past}-${pages + past + length}`;
      expect(parsePageRange(text, pages)).toEqual({ indices: [], invalidTokens: [text] });
      expect(parsePageRanges(text, pages)).toEqual([]);
      expect(parsePageRangeSpec(`1,${text}`, pages)).toEqual([1]);
    }), SAME_EVERY_TIME);
  });
});

describe('PDF pages', () => {
  it('come out in the order and turn that was asked, with none lost', async () => {
    const source = await pdfWithPages(6);
    const item = fc.record({ sourceIndex: fc.integer({ min: 0, max: 5 }), rotateDelta: fc.constantFrom(0, 90, 180, 270, -90) });
    await fc.assert(fc.asyncProperty(fc.array(item, { minLength: 1, maxLength: 10 }), async (items) => {
      const pages = (await PDFDocument.load(await organizePdfPages(source, items))).getPages();
      expect(pages.map((page) => page.getWidth() - firstWidth)).toEqual(items.map((i) => i.sourceIndex));
      expect(pages.map((page) => page.getRotation().angle)).toEqual(items.map((i) => (i.rotateDelta + 360) % 360));
    }), { ...SAME_EVERY_TIME, numRuns: 40 });
  });

  it('are all kept, in order, when files are joined', async () => {
    await fc.assert(fc.asyncProperty(fc.array(fc.integer({ min: 1, max: 5 }), { minLength: 1, maxLength: 5 }), async (counts) => {
      const files = await Promise.all(counts.map(async (count, i) => ({ name: `${i}.pdf`, bytes: await pdfWithPages(count, firstWidth + i * 10) })));
      expect(await widths(await mergePdfs(files))).toEqual(counts.flatMap((count, i) => Array.from({ length: count }, (_, p) => i * 10 + p)));
    }), { ...SAME_EVERY_TIME, numRuns: 25 });
  });
});

describe('images', () => {
  it('keep every pixel through a lossless PNG and a BMP', () => {
    fc.assert(fc.property(image, ({ width, height, rgba }) => {
      const file = encodePngWithUpng(rgba, width, height, 0);
      expect(Buffer.from(file).subarray(-8, -4).toString('latin1')).toBe('IEND');
      const png = decodePngWithUpng(file);
      expect(Buffer.from(png.rgba).equals(Buffer.from(rgba))).toBe(true);
      const bmp = decodeBmpToRgba(encodeBmpRgba(rgba, width, height));
      expect(Buffer.from(bmp.rgba.buffer).equals(Buffer.from(rgba))).toBe(true);
    }), { ...SAME_EVERY_TIME, numRuns: 150 });
  });

  it('lose hidden text and keep every pixel when details are removed', () => {
    const secret = fc.string({ minLength: 6, maxLength: 40 }).map((text) => `SECRET${text}`);
    fc.assert(fc.property(image, fc.constantFrom('tEXt', 'zTXt', 'iTXt', 'eXIf'), secret, ({ width, height, rgba }, type, text) => {
      const plain = Buffer.from(encodePngWithUpng(rgba, width, height, 0));
      const tagged = Buffer.concat([plain.subarray(0, 33), chunk(type, Buffer.from(text)), plain.subarray(33)]);
      const { cleaned } = stripPngMetadata(new Uint8Array(tagged));
      expect(Buffer.from(cleaned).includes('SECRET')).toBe(false);
      expect(Buffer.from(decodePngWithUpng(new Uint8Array(cleaned)).rgba).equals(Buffer.from(rgba))).toBe(true);
    }), { ...SAME_EVERY_TIME, numRuns: 150 });
  });
});

describe('PDF numbers', () => {
  it('keep their value when written shorter', () => {
    const digits = fc.stringMatching(/^[+-]?\d{1,6}(\.\d{0,6})?$/);
    fc.assert(fc.property(digits, (text) => {
      expect(Number(canonicalNumber(text))).toBeCloseTo(Number(text), 10);
    }), { ...SAME_EVERY_TIME, numRuns: 1000 });
  });
});
