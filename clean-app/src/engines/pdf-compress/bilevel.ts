import { PDFArray, PDFDocument, PDFName, PDFRawStream, PDFRef } from 'pdf-lib';
import { encodeCcittG4 } from './ccitt';
import { bitmapFromSamples, encodeGenericPage, encodeSymbolDocument, type Bitmap } from './jbig2';
import { N, decodeGeneric, filterNames, lastDecodeParms, lookup, nameOf, num } from './pdf-objects';
import { undoPngPredictor } from './predictor';

// Lossless recompression of 1-bit images (scans, stencil masks) as JBIG2 or CCITT G4.
// Every candidate decodes to exactly the same samples; the smallest one wins.

interface BilevelImage {
  ref: PDFRef;
  stream: PDFRawStream;
  width: number;
  height: number;
  /** 1 = foreground in JBIG2 terms. */
  bitmap: Bitmap;
  /** True when the JBIG2 foreground maps to PDF sample 1, so Decode must be flipped. */
  flipped: boolean;
  isMask: boolean;
}

function readBilevel(ref: PDFRef, stream: PDFRawStream, doc: PDFDocument): BilevelImage | null {
  const dict = stream.dict;
  if (nameOf(dict.get(N('Subtype'))) !== 'Image') return null;
  const width = num(lookup(doc, dict.get(N('Width'))));
  const height = num(lookup(doc, dict.get(N('Height'))));
  if (!width || !height) return null;
  const isMask = lookup(doc, dict.get(N('ImageMask')))?.toString() === 'true';
  const bpc = num(lookup(doc, dict.get(N('BitsPerComponent'))));
  if (!isMask && bpc !== 1) return null;
  if (!isMask) {
    // Only single-component colour spaces: DeviceGray, CalGray, ICCBased N=1, Indexed with 1-bit samples.
    const cs = lookup(doc, dict.get(N('ColorSpace')));
    const name = nameOf(cs);
    let oneComponent = name === 'DeviceGray' || name === 'CalGray';
    if (cs instanceof PDFArray) {
      const fam = nameOf(lookup(doc, cs.get(0)));
      if (fam === 'CalGray' || fam === 'Indexed' || fam === 'Separation') oneComponent = true;
      if (fam === 'ICCBased') {
        const icc = lookup(doc, cs.get(1));
        oneComponent = icc instanceof PDFRawStream && num(lookup(doc, icc.dict.get(N('N')))) === 1;
      }
    }
    if (!oneComponent) return null;
  }
  if (dict.has(N('Mask')) && lookup(doc, dict.get(N('Mask'))) instanceof PDFArray) return null;
  const filters = filterNames(dict, doc);
  if (filters.some((f) => f === 'CCITTFaxDecode' || f === 'JBIG2Decode' || f === 'DCTDecode' || f === 'JPXDecode')) return null;
  let raw = decodeGeneric(stream, doc);
  if (!raw) return null;
  const parms = lastDecodeParms(dict, doc);
  const predictor = parms ? num(lookup(doc, parms.get(N('Predictor')))) ?? 1 : 1;
  if (predictor >= 10) {
    const columns = num(lookup(doc, parms!.get(N('Columns')))) ?? 1;
    const colors = num(lookup(doc, parms!.get(N('Colors')))) ?? 1;
    const bits = num(lookup(doc, parms!.get(N('BitsPerComponent')))) ?? 1;
    if (columns !== width || colors !== 1 || bits !== 1) return null;
    const un = undoPngPredictor(raw, 1, Math.ceil(width / 8));
    if (!un) return null;
    raw = un;
  } else if (predictor !== 1) return null;
  const rowBytes = Math.ceil(width / 8);
  if (raw.length < rowBytes * height) return null;
  // Decide which sample value is the foreground (the minority).
  let ones = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < rowBytes; x++) {
      let b = raw[y * rowBytes + x];
      if (x === rowBytes - 1 && width % 8) b &= 0xff << (8 - (width % 8));
      ones += POPCOUNT[b];
    }
  }
  const zeros = width * height - ones;
  const inkIsZero = zeros <= ones;
  const bitmap = bitmapFromSamples(raw, width, height, inkIsZero);
  return { ref, stream, width, height, bitmap, flipped: !inkIsZero, isMask };
}

const POPCOUNT = new Uint8Array(256).map((_, i) => { let c = 0; for (let v = i; v; v >>= 1) c += v & 1; return c; });

function decodeArray(doc: PDFDocument, img: BilevelImage): number[] | null {
  const d = lookup(doc, img.stream.dict.get(N('Decode')));
  if (d instanceof PDFArray && d.size() === 2) {
    const a = num(lookup(doc, d.get(0)));
    const b = num(lookup(doc, d.get(1)));
    if (a === undefined || b === undefined) return null;
    return [a, b];
  }
  if (d !== undefined) return null;
  // Default Decode: [0 1] for images and masks; for Indexed it is [0 2^bpc-1] = [0 1].
  return [0, 1];
}

export interface BilevelStats { images: number; saved: number }

/** Replaces 1-bit images with the smallest of JBIG2 (symbol or generic) and CCITT G4. */
export function recompressBilevel(doc: PDFDocument, options: { symbolMode: boolean }): BilevelStats {
  const ctx = doc.context;
  const images: BilevelImage[] = [];
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const img = readBilevel(ref, obj, doc);
    if (img) images.push(img);
  }
  if (images.length === 0) return { images: 0, saved: 0 };

  type Candidate = { data: Uint8Array; kind: 'jbig2' | 'g4' };
  const perImage: Candidate[] = images.map((img) => {
    const generic = encodeGenericPage(img.bitmap);
    // CCITT G4 uses 0 = black with BlackIs1 false; our foreground is "black".
    const g4 = encodeCcittG4(img.bitmap);
    return g4.length < generic.length ? { data: g4, kind: 'g4' } : { data: generic, kind: 'jbig2' };
  });
  const perImageTotal = perImage.reduce((s, c) => s + c.data.length, 0);

  let symbolDoc: ReturnType<typeof encodeSymbolDocument> | null = null;
  if (options.symbolMode) {
    symbolDoc = encodeSymbolDocument(images.map((i) => i.bitmap));
    const total = symbolDoc.pages.reduce((s, p) => s + p.length, 0) + (symbolDoc.globals?.length ?? 0);
    if (total >= perImageTotal) symbolDoc = null;
  }

  let globalsRef: PDFRef | undefined;
  if (symbolDoc?.globals) globalsRef = ctx.register(PDFRawStream.of(ctx.obj({}), symbolDoc.globals));

  let saved = 0;
  let count = 0;
  images.forEach((img, i) => {
    const data = symbolDoc ? symbolDoc.pages[i] : perImage[i].data;
    const kind = symbolDoc ? 'jbig2' : perImage[i].kind;
    // The globals are shared; count them against the whole set, not one image.
    if (!symbolDoc && data.length >= img.stream.contents.length) return;
    const dict = img.stream.dict.clone(ctx);
    dict.delete(PDFName.Length);
    dict.delete(N('DecodeParms'));
    dict.set(N('BitsPerComponent'), ctx.obj(1));
    if (kind === 'jbig2') {
      dict.set(N('Filter'), N('JBIG2Decode'));
      if (globalsRef) dict.set(N('DecodeParms'), ctx.obj({ JBIG2Globals: globalsRef }));
    } else {
      dict.set(N('Filter'), N('CCITTFaxDecode'));
      dict.set(N('DecodeParms'), ctx.obj({ K: -1, Columns: img.width, Rows: img.height, BlackIs1: false, EncodedByteAlign: false }));
    }
    if (img.flipped) {
      const dec = decodeArray(doc, img);
      if (!dec) return;
      dict.set(N('Decode'), ctx.obj([dec[1], dec[0]]));
    }
    saved += img.stream.contents.length - data.length;
    ctx.assign(img.ref, PDFRawStream.of(dict, data));
    count++;
  });
  if (symbolDoc?.globals) saved -= symbolDoc.globals.length;
  return { images: count, saved };
}
