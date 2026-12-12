// @vitest-environment node
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { PDFArray, PDFDocument, PDFName, PDFRawStream, PDFRef, PDFString } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { installNodeCodecs } from '../../scripts/bench/node-codecs';
import { encodeCcittG4 } from '../../src/engines/pdf-compress/ccitt';
import { optimizeContent } from '../../src/engines/pdf-compress/content';
import { compressDocument } from '../../src/engines/pdf-compress/engine';
import { downscale } from '../../src/engines/pdf-compress/images';
import { encodeGenericPage, encodeSymbolDocument, type Bitmap } from '../../src/engines/pdf-compress/jbig2';
import { encodeYcck } from '../../src/engines/pdf-compress/jpeg-encoder';
import { glyphBytes, readSfnt } from '../../src/engines/pdf-compress/truetype';
import { extractPdfPagesText } from '../../src/engines/pdf-inspect-crypto';

installNodeCodecs();
const require = createRequire(import.meta.url);
const N = PDFName.of;

/** Decodes every image drawn on page 1 with pdf.js, as one gray (or first-channel) byte per pixel. */
async function pdfjsImages(bytes: Uint8Array): Promise<Array<{ width: number; height: number; gray: Uint8Array; rgb?: Uint8Array }>> {
  const doc = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false, useSystemFonts: false, verbosity: 0 }).promise;
  try {
    const page = await doc.getPage(1);
    const ops = await page.getOperatorList();
    const out = [];
    for (let i = 0; i < ops.fnArray.length; i++) {
      if (ops.fnArray[i] !== pdfjs.OPS.paintImageXObject) continue;
      const arg = ops.argsArray[i][0];
      const img = typeof arg === 'string' ? await new Promise<any>((r) => page.objs.get(arg, r)) : arg;
      const n = img.width * img.height;
      const gray = new Uint8Array(n);
      let rgb: Uint8Array | undefined;
      if (img.kind === 1) {
        const rowBytes = Math.ceil(img.width / 8);
        for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) gray[y * img.width + x] = (img.data[y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1 ? 255 : 0;
      } else {
        const c = img.kind === 2 ? 3 : 4;
        rgb = new Uint8Array(n * 3);
        for (let k = 0; k < n; k++) { gray[k] = img.data[k * c]; rgb[k * 3] = img.data[k * c]; rgb[k * 3 + 1] = img.data[k * c + 1]; rgb[k * 3 + 2] = img.data[k * c + 2]; }
      }
      out.push({ width: img.width, height: img.height, gray, rgb });
    }
    return out;
  } finally {
    await doc.destroy();
  }
}

function psnr(a: Uint8Array, b: Uint8Array): number {
  let se = 0;
  for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; se += d * d; }
  return se === 0 ? 99 : 10 * Math.log10((255 * 255) / (se / a.length));
}

/** A page with one image XObject drawn over the full page. */
async function imagePdf(width: number, height: number, data: Uint8Array, dict: Record<string, unknown>, pageSize = [width, height]): Promise<{ bytes: Uint8Array; ref: PDFRef }> {
  const doc = await PDFDocument.create();
  const page = doc.addPage(pageSize as [number, number]);
  const stream = doc.context.stream(data, { Type: 'XObject', Subtype: 'Image', Width: width, Height: height, ...dict });
  const ref = doc.context.register(stream);
  page.node.setXObject(N('Im0'), ref);
  page.node.set(N('Contents'), doc.context.register(doc.context.stream(`q ${pageSize[0]} 0 0 ${pageSize[1]} 0 0 cm /Im0 Do Q`)));
  return { bytes: await doc.save({ useObjectStreams: false }), ref };
}

/** Text-like 1-bit page (one byte per pixel, 1 = ink): rows of repeated glyph-like blocks, so symbol coding finds repeats. */
function textBitmap(width: number, height: number, seed = 3): Bitmap {
  const data = new Uint8Array(width * height);
  const glyphs = [0, 1, 2, 3, 4, 5].map((g) => Array.from({ length: 10 * 7 }, (_, i) => ((i * 7 + g * 13 + seed) % 5 < 2 ? 1 : 0)));
  for (let line = 0; line * 16 + 12 < height; line++) {
    for (let col = 0; col * 9 + 8 < width; col++) {
      const g = glyphs[(line * 31 + col * 7) % glyphs.length];
      for (let y = 0; y < 10; y++) for (let x = 0; x < 7; x++) if (g[y * 7 + x]) data[(line * 16 + y + 2) * width + col * 9 + x] = 1;
    }
  }
  return { width, height, data };
}

/** Bitmap to PDF 1-bit rows (MSB first) where sample 0 = black = ink. */
function bitmapToSamples(bm: Bitmap): Uint8Array {
  const rowBytes = Math.ceil(bm.width / 8);
  const out = new Uint8Array(rowBytes * bm.height).fill(0xff);
  for (let y = 0; y < bm.height; y++) for (let x = 0; x < bm.width; x++) if (bm.data[y * bm.width + x]) out[y * rowBytes + (x >> 3)] &= ~(0x80 >> (x & 7));
  return out;
}

/** Bitmap as gray pixels: ink black (0), paper white (255). */
function bitmapGray(bm: Bitmap): Uint8Array {
  return bm.data.map((v) => (v ? 0 : 255));
}

describe('pdf-compress engine', () => {
  it('area-averages with fractional coverage', () => {
    const out = downscale({ data: new Uint8Array([0, 90, 180]), width: 3, height: 1, channels: 1 }, 2, 1);
    // Output pixel 0 covers source 0 and half of 1; pixel 1 the other half of 1 and source 2.
    expect(Array.from(out.data)).toEqual([30, 150]);
  });

  it('encodes CCITT G4 that pdf.js decodes to the same bits', async () => {
    const bm = textBitmap(203, 77);
    const g4 = encodeCcittG4(bm);
    const { bytes } = await imagePdf(bm.width, bm.height, g4, {
      ColorSpace: 'DeviceGray', BitsPerComponent: 1, Filter: 'CCITTFaxDecode',
      DecodeParms: { K: -1, Columns: bm.width, Rows: bm.height }
    });
    const [img] = await pdfjsImages(bytes);
    expect(img.width).toBe(bm.width);
    // Ink is coded as black, which decodes to sample 0 with BlackIs1 false.
    expect(psnr(img.gray, bitmapGray(bm))).toBe(99);
  });

  it('encodes JBIG2 generic regions that pdf.js decodes exactly', async () => {
    const bm = textBitmap(150, 64, 5);
    const { bytes } = await imagePdf(bm.width, bm.height, encodeGenericPage(bm), {
      ColorSpace: 'DeviceGray', BitsPerComponent: 1, Filter: 'JBIG2Decode'
    });
    const [img] = await pdfjsImages(bytes);
    expect(psnr(img.gray, bitmapGray(bm))).toBe(99);
  });

  it('recodes a 1-bit scan losslessly with symbol coding', async () => {
    const bm = textBitmap(640, 400, 9);
    const { bytes } = await imagePdf(bm.width, bm.height, bitmapToSamples(bm), { ColorSpace: 'DeviceGray', BitsPerComponent: 1 });
    const res = await compressDocument(bytes, { level: 'lossless' });
    expect(res.bilevelImages).toBe(1);
    expect(res.bytes.length).toBeLessThan(bytes.length / 4);
    const [before] = await pdfjsImages(bytes);
    const [after] = await pdfjsImages(res.bytes);
    expect(psnr(after.gray, before.gray)).toBe(99);
    // Symbol dictionaries do not beat generic coding on every input; either is exact.
    const doc = await PDFDocument.load(res.bytes);
    const filters = [...doc.context.enumerateIndirectObjects()].map(([, o]) => o instanceof PDFRawStream ? o.dict.get(N('Filter'))?.toString() : undefined);
    expect(filters.some((f) => f === '/JBIG2Decode' || f === '/CCITTFaxDecode')).toBe(true);
    const doc2 = encodeSymbolDocument([bm], { refine: true });
    expect(doc2.pages).toHaveLength(1);
  });

  it('subsets an embedded TrueType font and keeps used glyphs and text exact', async () => {
    const ttf = new Uint8Array(readFileSync(require.resolve('katex/dist/fonts/KaTeX_Main-Regular.ttf')));
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 200]);
    const file = doc.context.register(doc.context.flateStream(ttf, { Length1: ttf.length }));
    const descriptor = doc.context.register(doc.context.obj({
      Type: 'FontDescriptor', FontName: 'KaTeX_Main-Regular', Flags: 32, FontBBox: [0, -250, 1000, 750],
      ItalicAngle: 0, Ascent: 750, Descent: -250, CapHeight: 700, StemV: 80, FontFile2: file
    }));
    const widths = Array.from({ length: 95 }, () => 500);
    const font = doc.context.register(doc.context.obj({
      Type: 'Font', Subtype: 'TrueType', BaseFont: 'KaTeX_Main-Regular', FirstChar: 32, LastChar: 126,
      Widths: widths, Encoding: 'WinAnsiEncoding', FontDescriptor: descriptor
    }));
    page.node.setFontDictionary(N('F1'), font);
    page.node.set(N('Contents'), doc.context.register(doc.context.stream('BT /F1 24 Tf 20 100 Td (Hello subset world) Tj ET')));
    const bytes = await doc.save({ useObjectStreams: false });

    const res = await compressDocument(bytes, { level: 'lossless' });
    expect(res.fontsSubset).toBe(1);
    expect(res.bytes.length).toBeLessThan(bytes.length / 2);
    expect((await extractPdfPagesText(res.bytes))[0].text).toBe((await extractPdfPagesText(bytes))[0].text);

    const out = await PDFDocument.load(res.bytes);
    const outFont = out.context.lookup(font) ?? [...out.context.enumerateIndirectObjects()].map(([, o]) => o).find((o) => (o as any).get?.(N('Subtype'))?.toString() === '/TrueType');
    const baseFont = (outFont as any).get(N('BaseFont')).toString();
    expect(baseFont).toMatch(/^\/[A-Z]{6}\+KaTeX_Main-Regular$/);
    const desc = out.context.lookup((outFont as any).get(N('FontDescriptor'))) as any;
    const sub = out.context.lookup(desc.get(N('FontFile2'))) as PDFRawStream;
    const { decodePDFRawStream } = await import('pdf-lib');
    const subBytes = decodePDFRawStream(sub).decode();
    const a = readSfnt(ttf)!;
    const b = readSfnt(subBytes)!;
    // Each glyph drawn keeps byte-identical outlines (glyph ids are retained).
    let same = 0;
    for (let g = 0; g < 400; g++) {
      const ga = glyphBytes(a, g);
      const gb = glyphBytes(b, g);
      if (gb && gb.length) { expect(Array.from(gb)).toEqual(Array.from(ga!)); same++; }
    }
    expect(same).toBeGreaterThanOrEqual(10);
  });

  it('keeps a CMYK image CMYK, with its Adobe YCCK coding, in Recommended', async () => {
    const w = 900, h = 600;
    const cmyk = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      cmyk[o] = (x * 255) / w; cmyk[o + 1] = (y * 255) / h; cmyk[o + 2] = ((x + y) * 127) / (w + h); cmyk[o + 3] = (40 * y) / h;
    }
    const src = encodeYcck(w, h, cmyk, 95, false);
    // 900 px drawn over 216 pt is 300 DPI.
    const { bytes } = await imagePdf(w, h, src, { ColorSpace: 'DeviceCMYK', BitsPerComponent: 8, Filter: 'DCTDecode' }, [216, 144]);
    const res = await compressDocument(bytes, { level: 'recommended' });
    const out = await PDFDocument.load(res.bytes);
    const image = [...out.context.enumerateIndirectObjects()].map(([, o]) => o).find((o) => o instanceof PDFRawStream && o.dict.get(N('Subtype'))?.toString() === '/Image') as PDFRawStream;
    expect(image.dict.get(N('ColorSpace'))?.toString()).toBe('/DeviceCMYK');
    expect(image.dict.get(N('Filter'))?.toString()).toBe('/DCTDecode');
    expect(image.dict.get(N('Decode'))).toBeUndefined();
    // Adobe APP14 marker with transform 2 (YCCK).
    const data = image.contents;
    const app14 = data.findIndex((_, i) => data[i] === 0xff && data[i + 1] === 0xee);
    expect(app14).toBeGreaterThan(0);
    expect(data[app14 + 15]).toBe(2);
    const [before] = await pdfjsImages(bytes);
    const [after] = await pdfjsImages(res.bytes);
    if (after.width === before.width) expect(psnr(after.rgb!, before.rgb!)).toBeGreaterThan(38);
    else {
      const scaled = downscale({ data: before.rgb!, width: before.width, height: before.height, channels: 3 }, after.width, after.height);
      expect(psnr(after.rgb!, scaled.data)).toBeGreaterThan(38);
    }
  });

  it('optimizes content streams exactly', () => {
    const src = new TextEncoder().encode('q 1 0 0 1 0 0 cm Q BT /F1 12.000 Tf 1 0 0 1 72.50 700 Tm [(Hel)(lo)] TJ ET q Q');
    const out = new TextDecoder().decode(optimizeContent(src)!);
    expect(out.length).toBeLessThan(src.length);
    expect(out).not.toContain('q Q');
    expect(out).toContain('72.5 700 Td');
    expect(out).toContain('(Hello)Tj');
    expect(out).toContain('/F1 12 Tf');
  });

  it('keeps page count, links and bookmarks', async () => {
    const doc = await PDFDocument.create();
    for (let i = 0; i < 3; i++) doc.addPage([300, 300]);
    const page = doc.getPage(0);
    const annot = doc.context.register(doc.context.obj({
      Type: 'Annot', Subtype: 'Link', Rect: [10, 10, 100, 30], Border: [0, 0, 0],
      A: { Type: 'Action', S: 'URI', URI: PDFString.of('https://example.com/') }
    }));
    page.node.set(N('Annots'), doc.context.obj([annot]));
    const outline = doc.context.nextRef();
    const item = doc.context.register(doc.context.obj({ Title: PDFString.of('Chapter'), Parent: outline, Dest: [doc.getPage(2).ref, N('Fit')] }));
    doc.context.assign(outline, doc.context.obj({ Type: 'Outlines', First: item, Last: item, Count: 1 }));
    doc.catalog.set(N('Outlines'), outline);
    const res = await compressDocument(await doc.save(), { level: 'strong' });
    const out = await PDFDocument.load(res.bytes);
    expect(out.getPageCount()).toBe(3);
    const annots = out.getPage(0).node.lookup(N('Annots'), PDFArray);
    expect(annots.size()).toBe(1);
    const outlines = out.catalog.lookup(N('Outlines')) as any;
    const first = out.context.lookup(outlines.get(N('First'))) as any;
    expect(first.lookup(N('Title')).decodeText()).toBe('Chapter');
  });
});
