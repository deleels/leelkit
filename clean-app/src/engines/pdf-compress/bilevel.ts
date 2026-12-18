import { PDFArray, PDFDocument, PDFName, PDFRawStream, PDFRef } from 'pdf-lib';
import { N, decodeGeneric, filterNames, lastDecodeParms, lookup, nameOf, num } from './pdf-objects';
import { undoPngPredictor } from './predictor';
import type { ImageTasks, PackedBitmap } from './tasks';

// Lossless recompression of 1-bit images (scans, stencil masks) as JBIG2 or CCITT G4.
// Every candidate decodes to exactly the same samples; the smallest one wins.

interface BilevelImage {
  ref: PDFRef;
  stream: PDFRawStream;
  width: number;
  height: number;
  bitmap: PackedBitmap;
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
  const bitmap = { samples: raw, width, height, inkIsZero };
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

/**
 * Images that share one symbol dictionary. Compared with 1 dictionary for the whole file,
 * groups cost a few percent in size, and they bound memory and let groups run in parallel.
 */
const GROUP = 8;

function isBilevelCandidate(obj: unknown, doc: PDFDocument): obj is PDFRawStream {
  if (!(obj instanceof PDFRawStream) || nameOf(obj.dict.get(N('Subtype'))) !== 'Image') return false;
  return lookup(doc, obj.dict.get(N('ImageMask')))?.toString() === 'true' || num(lookup(doc, obj.dict.get(N('BitsPerComponent')))) === 1;
}

/** Replaces 1-bit images with the smallest of JBIG2 (symbol or generic) and CCITT G4. */
export async function recompressBilevel(
  doc: PDFDocument,
  options: { tasks: ImageTasks; concurrency: number; onProgress?: (done: number, total: number) => void }
): Promise<BilevelStats> {
  const ctx = doc.context;
  const entries = [...ctx.enumerateIndirectObjects()].filter((e): e is [PDFRef, PDFRawStream] => isBilevelCandidate(e[1], doc));
  const stats: BilevelStats = { images: 0, saved: 0 };
  let next = 0;
  let done = 0;

  const runGroup = async (group: Array<[PDFRef, PDFRawStream]>) => {
    const images = group.map(([ref, obj]) => readBilevel(ref, obj, doc)).filter((i): i is BilevelImage => i !== null);
    if (!images.length) return;
    const res = await options.tasks.bilevelGroup(images.map((i) => i.bitmap));
    const before = images.reduce((s, i) => s + i.stream.contents.length, 0);
    const after = res.images.reduce((s, i) => s + i.data.length, res.globals?.length ?? 0);
    // Symbol pages depend on the shared dictionary, so they are used together or not at all.
    if (res.symbol && after >= before) return;
    const globalsRef = res.globals ? ctx.register(PDFRawStream.of(ctx.obj({}), res.globals)) : undefined;
    if (res.globals) stats.saved -= res.globals.length;
    images.forEach((img, i) => {
      const { data, kind } = res.images[i];
      if (!res.symbol && data.length >= img.stream.contents.length) return;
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
      stats.saved += img.stream.contents.length - data.length;
      ctx.assign(img.ref, PDFRawStream.of(dict, data));
      stats.images++;
    });
  };

  if (entries.length) options.onProgress?.(0, entries.length);
  await Promise.all(Array.from({ length: options.concurrency }, async () => {
    while (next < entries.length) {
      const group = entries.slice(next, next + GROUP);
      next += GROUP;
      await runGroup(group);
      done += group.length;
      options.onProgress?.(done, entries.length);
    }
  }));
  return stats;
}
