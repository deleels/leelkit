import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFObject, PDFObjectCopier, PDFRawStream, PDFRef, concatTransformationMatrix, drawObject, popGraphicsState, pushGraphicsState } from 'pdf-lib';
import { CODEC_LOAD_ERROR } from './codecs';
import { imagePixelCaps } from './image-caps';
import type { ImageEncoding, ImageJob, ImageResult, ImageSource } from './image-job';
import { N, decodeGeneric, markOptimal, filterNames, lastDecodeParms, lookup, nameOf, num } from './pdf-objects';
import type { ImageTasks } from './tasks';

// Image recompression. Colour spaces stay as they are: an RGB image stays RGB in the same
// colour space object (ICC profiles kept), a CMYK image becomes a CMYK JPEG with the same
// Adobe conventions and Decode array, and gray stays gray. Only the grayscale option converts.

/** Pixels being worked on at once, which bounds memory across the workers. */
const PIXELS_IN_FLIGHT = 80_000_000;

export type ImageMode = 'lossless' | 'lossy';

/** Renders a PDF (one image per page, page size = image size) and returns a JPEG per page. */
export type PageRenderer = (pdfBytes: Uint8Array, quality: number) => Promise<Array<Uint8Array | null>>;

export interface ImageOptions {
  mode: ImageMode;
  dpi: number;
  /** JPEG quality, 1..100. */
  quality: number;
  /** Lowest PSNR (dB) a palette-quantized candidate may have. */
  paletteFloor: number;
  grayscale?: boolean;
  pageRenderer?: PageRenderer;
  /**
   * When set, each image gets the lowest JPEG quality in qualityRange whose PSNR, measured
   * after scaling to 100 DPI (what a reader sees at 100% zoom), reaches this many dB.
   * `quality` is then only the fallback for images that cannot be measured.
   */
  targetPsnr?: number;
  qualityRange?: [number, number];
  /** Lossy levels: a soft mask may become a JPEG when it keeps at least this PSNR. */
  maskPsnr?: number;
  /** CMYK images are print assets: their own resolution cap, quality and chroma sampling. */
  cmyk?: { dpi: number; quality: number; subsample: '420' | '444' };
  tasks: ImageTasks;
  /** Images worked on at once. */
  concurrency: number;
  onProgress?: (done: number, total: number) => void;
}

export type SkipReason = 'bilevel' | 'small' | 'notSmaller' | 'colorKey' | 'failed' | 'unsupported';

export interface ImageStats {
  imagesFound: number;
  imagesRecompressed: number;
  imagesAtTarget: number;
  skipped: Partial<Record<SkipReason, number>>;
}

interface ColorInfo {
  n: 1 | 3 | 4;
  /** The colour space object to keep on the new image. */
  space: PDFObject;
  /** Base space for Indexed images (what the decoded samples are in). */
  indexed?: { base: PDFObject; n: 1 | 3 | 4; hival: number; lookup: Uint8Array };
  /** True for DeviceRGB/DeviceGray/DeviceCMYK, which may be swapped for each other exactly. */
  device: boolean;
}

function colorInfo(doc: PDFDocument, csObj: PDFObject | undefined): ColorInfo | null {
  const cs = lookup(doc, csObj);
  if (!cs || !csObj) return null;
  const name = nameOf(cs);
  if (name === 'DeviceRGB') return { n: 3, space: csObj, device: true };
  if (name === 'DeviceGray') return { n: 1, space: csObj, device: true };
  if (name === 'DeviceCMYK') return { n: 4, space: csObj, device: true };
  if (name === 'CalRGB') return { n: 3, space: csObj, device: false };
  if (name === 'CalGray') return { n: 1, space: csObj, device: false };
  if (cs instanceof PDFArray && cs.size() >= 1) {
    const fam = nameOf(lookup(doc, cs.get(0)));
    if (fam === 'CalRGB') return { n: 3, space: csObj, device: false };
    if (fam === 'CalGray') return { n: 1, space: csObj, device: false };
    if (fam === 'ICCBased') {
      const icc = lookup(doc, cs.get(1));
      const n = icc instanceof PDFRawStream ? num(lookup(doc, icc.dict.get(N('N')))) : undefined;
      if (n === 1 || n === 3 || n === 4) return { n, space: csObj, device: false };
      return null;
    }
    // One ink: a gray image whose samples are tint values. DeviceN with one colorant is the same.
    if (fam === 'Separation') return { n: 1, space: csObj, device: false };
    if (fam === 'DeviceN') {
      const names = lookup(doc, cs.get(1));
      return names instanceof PDFArray && names.size() === 1 ? { n: 1, space: csObj, device: false } : null;
    }
    if (fam === 'Indexed' && cs.size() === 4) {
      const base = colorInfo(doc, cs.get(1));
      const hival = num(lookup(doc, cs.get(2)));
      const lk = lookup(doc, cs.get(3));
      if (!base || base.indexed || hival === undefined) return null;
      let table: Uint8Array | null = null;
      if (lk instanceof PDFRawStream) table = decodeGeneric(lk, doc);
      else if (lk && 'asBytes' in lk && typeof (lk as { asBytes?: unknown }).asBytes === 'function') table = (lk as unknown as { asBytes(): Uint8Array }).asBytes();
      if (!table || table.length < (hival + 1) * base.n) return null;
      return { n: base.n, space: base.space, indexed: { base: base.space, n: base.n, hival, lookup: table }, device: base.device };
    }
  }
  return null;
}

function isDefaultDecode(doc: PDFDocument, dict: PDFDict, n: number, bpc: number): boolean {
  const d = lookup(doc, dict.get(N('Decode')));
  if (d === undefined) return true;
  if (!(d instanceof PDFArray) || d.size() !== n * 2) return false;
  const max = 2 ** bpc - 1;
  return d.asArray().every((v, i) => num(lookup(doc, v)) === (i % 2 === 0 ? 0 : max));
}

/** Describes an image's samples for a worker, or null when only pdf.js may be able to read them. */
function imageSource(doc: PDFDocument, stream: PDFRawStream, info: ColorInfo): ImageSource | null {
  const dict = stream.dict;
  const w = num(lookup(doc, dict.get(N('Width'))))!;
  const h = num(lookup(doc, dict.get(N('Height'))))!;
  const bpc = num(lookup(doc, dict.get(N('BitsPerComponent')))) ?? 8;
  const filters = filterNames(dict, doc);
  if (filters.length === 1 && filters[0] === 'DCTDecode') {
    if (info.indexed) return null;
    // A CMYK JPEG keeps its Decode array, so any is fine there.
    if (info.n !== 4 && !isDefaultDecode(doc, dict, info.n, 8)) return null;
    return { kind: 'jpeg', bytes: stream.contents, w, h, n: info.n };
  }
  if (!filters.every((f) => ['FlateDecode', 'LZWDecode', 'ASCII85Decode', 'ASCIIHexDecode', 'RunLengthDecode'].includes(f))) return null;
  const n = info.indexed ? 1 : info.n;
  if (![1, 2, 4, 8, 16].includes(bpc) || (!info.indexed && bpc !== 8 && bpc !== 16)) return null;
  if (!isDefaultDecode(doc, dict, n, bpc)) return null;
  const parms = lastDecodeParms(dict, doc);
  const predictor = parms ? num(lookup(doc, parms.get(N('Predictor')))) ?? 1 : 1;
  if (predictor >= 10) {
    const colors = num(lookup(doc, parms!.get(N('Colors')))) ?? 1;
    const columns = num(lookup(doc, parms!.get(N('Columns')))) ?? 1;
    const pbpc = num(lookup(doc, parms!.get(N('BitsPerComponent')))) ?? 8;
    if (colors !== n || columns !== w || pbpc !== bpc) return null;
  } else if (predictor !== 1) return null;
  const plain = filters.length === 1 && filters[0] === 'FlateDecode';
  const bytes = plain ? stream.contents : decodeGeneric(stream, doc);
  return bytes && { kind: 'flate', bytes, w, h, n, bpc, deflated: plain, rowFilter: predictor >= 10, indexed: info.indexed };
}

/** The 8-bit gray samples of a soft mask, or null when it has features this code does not handle. */
function maskSource(doc: PDFDocument, mask: PDFObject | undefined): ImageSource | null {
  if (!(mask instanceof PDFRawStream)) return null;
  const dict = mask.dict;
  if (dict.get(N('Matte')) || dict.get(N('Decode'))) return null;
  if (!num(lookup(doc, dict.get(N('Width')))) || !num(lookup(doc, dict.get(N('Height')))) || num(lookup(doc, dict.get(N('BitsPerComponent')))) !== 8) return null;
  if (filterNames(dict, doc).some((f) => f !== 'FlateDecode')) return null;
  return imageSource(doc, mask, { n: 1, space: N('DeviceGray'), device: true });
}

/** Writes the colour space and filter entries for an encoding, in the given colour space of `n` components. */
function setEncoding(dict: PDFDict, e: ImageEncoding, space: PDFObject, n: 1 | 3 | 4, width: number, doc: PDFDocument): void {
  const ctx = doc.context;
  if (e.kind !== 'flat') {
    dict.set(N('ColorSpace'), space);
    dict.set(N('BitsPerComponent'), ctx.obj(8));
    dict.set(N('Filter'), N('DCTDecode'));
    return;
  }
  let colorSpace = space;
  let table = e.palette;
  if (!table && e.colors === 1 && n === 3) {
    // A gray ramp, so a gray image can stay in its RGB space.
    const levels = 1 << e.depth;
    table = new Uint8Array(levels * 3).map((_, i) => Math.round((Math.floor(i / 3) * 255) / (levels - 1)));
  }
  if (table) {
    if (n === 1) table = table.filter((_, i) => i % 3 === 0);
    colorSpace = ctx.obj([N('Indexed'), space, table.length / n - 1, hexString(table)]);
  }
  dict.set(N('ColorSpace'), colorSpace);
  dict.set(N('BitsPerComponent'), ctx.obj(e.depth));
  dict.set(N('Filter'), N('FlateDecode'));
  dict.set(N('DecodeParms'), ctx.obj({ Predictor: 15, Colors: e.colors, BitsPerComponent: e.depth, Columns: width }));
}


function hexString(bytes: Uint8Array): PDFObject {
  let s = '';
  for (const b of bytes) s += b.toString(16).padStart(2, '0');
  return PDFHexString.of(s);
}

const KEEP_KEYS = new Set(['Type', 'Subtype', 'Width', 'Height', 'SMask', 'Interpolate', 'Intent', 'Name', 'OC', 'Metadata', 'StructParent', 'Alternates', 'ID', 'OPI']);

async function shrinkMask(doc: PDFDocument, ref: PDFRef, w: number, h: number, tasks: ImageTasks, jpegFloor?: number): Promise<void> {
  const mask = doc.context.lookup(ref);
  const source = maskSource(doc, mask);
  if (!source) return;
  const res = await tasks.mask({ source, w, h, jpegFloor });
  if (!res || res.best.data.length >= (mask as PDFRawStream).contents.length) return;
  const out = doc.context.stream(res.best.data, { Type: 'XObject', Subtype: 'Image', Width: res.w, Height: res.h });
  setEncoding(out.dict, res.best, N('DeviceGray'), 1, res.w, doc);
  doc.context.assign(ref, markOptimal(out));
}

/** Builds a PDF with one page per image, page size = target size, for the page renderer. */
async function renderDocument(src: PDFDocument, batch: Array<{ stream: PDFRawStream; w: number; h: number }>): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  const copier = PDFObjectCopier.for(src.context, out.context);
  const drop = new Set(['SMask', 'Mask', 'Metadata', 'OC', 'StructParent', 'Alternates', 'OPI', 'Length']);
  for (const { stream, w, h } of batch) {
    const dict = out.context.obj({});
    for (const [k, v] of stream.dict.entries()) if (!drop.has(k.decodeText())) dict.set(k, copier.copy(v));
    const ref = out.context.register(PDFRawStream.of(dict, stream.contents));
    const page = out.addPage([w, h]);
    page.node.setXObject(N('Im0'), ref);
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(w, 0, 0, h, 0, 0), drawObject('Im0'), popGraphicsState());
  }
  return out.save({ useObjectStreams: false });
}

/** Runs work over items with at most `limit` at once and at most `budget` total cost (one item always runs). */
async function runLimited<T>(items: T[], limit: number, budget: number, cost: (item: T) => number, work: (item: T) => Promise<void>): Promise<void> {
  const active = new Set<Promise<void>>();
  let load = 0;
  for (const item of items) {
    const c = cost(item);
    while (active.size && (active.size >= limit || load + c > budget)) await Promise.race(active);
    load += c;
    const p: Promise<void> = work(item).finally(() => { active.delete(p); load -= c; });
    active.add(p);
  }
  await Promise.all(active);
}

export async function recompressImages(doc: PDFDocument, options: ImageOptions): Promise<ImageStats> {
  const ctx = doc.context;
  const { tasks } = options;
  const lossy = options.mode === 'lossy';
  const images: Array<[PDFRef, PDFRawStream]> = [];
  const smasks = new Set<PDFRef>();
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream) || nameOf(obj.dict.get(N('Subtype'))) !== 'Image') continue;
    images.push([ref, obj]);
    const sm = obj.dict.get(N('SMask'));
    if (sm instanceof PDFRef) smasks.add(sm);
  }
  const { caps, fallback } = lossy && images.length ? imagePixelCaps(doc, Math.max(1, options.dpi)) : { caps: new Map(), fallback: { w: 1, h: 1 } };
  const stats: ImageStats = { imagesFound: 0, imagesRecompressed: 0, imagesAtTarget: 0, skipped: {} };
  const skip = (r: SkipReason) => { stats.skipped[r] = (stats.skipped[r] ?? 0) + 1; };
  const targets = images.filter(([ref]) => !smasks.has(ref));
  stats.imagesFound = targets.length;
  const toRender: Array<{ ref: PDFRef; stream: PDFRawStream; w: number; h: number }> = [];
  const maskSizes = new Map<PDFRef, { w: number; h: number }>();

  const replace = (ref: PDFRef, stream: PDFRawStream, best: ImageEncoding, space: PDFObject, n: 1 | 3 | 4, w: number, h: number): void => {
    const dict = ctx.obj({});
    for (const [k, v] of stream.dict.entries()) if (KEEP_KEYS.has(k.decodeText())) dict.set(k, v);
    if (best.kind === 'cmyk' && stream.dict.has(N('Decode'))) dict.set(N('Decode'), stream.dict.get(N('Decode'))!);
    dict.set(N('Width'), ctx.obj(w));
    dict.set(N('Height'), ctx.obj(h));
    setEncoding(dict, best, space, n, w, doc);
    ctx.assign(ref, markOptimal(PDFRawStream.of(dict, best.data)));
    stats.imagesRecompressed++;
    const sm = stream.dict.get(N('SMask'));
    if (sm instanceof PDFRef && lossy) {
      // Masks are shrunk after all images, because images can share one.
      const size = maskSizes.get(sm) ?? { w: 0, h: 0 };
      maskSizes.set(sm, { w: Math.max(size.w, w), h: Math.max(size.h, h) });
    }
  };

  /** Runs a job, and once more with the Flate data read by a more tolerant decoder when the worker's fails. */
  const encode = async (stream: PDFRawStream, job: ImageJob): Promise<ImageResult> => {
    const res = await tasks.image(job);
    if (res.status !== 'inflate' || job.source.kind !== 'flate') return res;
    const bytes = decodeGeneric(stream, doc);
    return bytes ? tasks.image({ ...job, source: { ...job.source, bytes, deflated: false } }) : res;
  };

  const processImage = async ([ref, stream]: [PDFRef, PDFRawStream]): Promise<void> => {
    const dict = stream.dict;
    const width = num(lookup(doc, dict.get(N('Width'))));
    const height = num(lookup(doc, dict.get(N('Height'))));
    if (!width || !height) { skip('failed'); return; }
    const bpc = num(lookup(doc, dict.get(N('BitsPerComponent'))));
    if (lookup(doc, dict.get(N('ImageMask')))?.toString() === 'true' || (bpc === 1 && !lookup(doc, dict.get(N('ColorSpace')))?.toString().includes('Indexed'))) { skip('bilevel'); return; }
    if (lookup(doc, dict.get(N('Mask'))) instanceof PDFArray || (num(dict.get(N('SMaskInData'))) ?? 0) > 0) { skip('colorKey'); return; }
    if (stream.contents.length < 600) { skip('small'); return; }
    const filters = filterNames(dict, doc);
    const isJpeg = filters.length === 1 && filters[0] === 'DCTDecode';
    if (!lossy && (isJpeg || bpc === 16)) return; // lossless mode keeps JPEG data and 16-bit samples as they are
    const info = colorInfo(doc, dict.get(N('ColorSpace')));
    const baseCap = caps.get(ref.toString()) ?? fallback;
    const cmykScale = info?.n === 4 && options.cmyk && options.dpi > 0 ? options.cmyk.dpi / options.dpi : 1;
    const cap = { w: baseCap.w * cmykScale, h: baseCap.h * cmykScale };
    const ratio = lossy ? Math.min(1, cap.w / width, cap.h / height) : 1;
    if (ratio >= 0.95) stats.imagesAtTarget++;
    let tw = ratio >= 0.95 ? width : Math.max(1, Math.round(width * ratio));
    let th = ratio >= 0.95 ? height : Math.max(1, Math.round(height * ratio));
    // A reduction close to a whole factor (2x, 3x, ...) snaps to it, so each output pixel
    // averages whole source pixels and the grid does not drift across the image.
    const factor = Math.round(1 / ratio);
    if (ratio < 0.95 && factor >= 2 && Math.abs(1 / ratio - factor) / factor < 0.04) {
      tw = Math.max(1, Math.round(width / factor));
      th = Math.max(1, Math.round(height / factor));
    }
    if (!info) {
      if (lossy) toRender.push({ ref, stream, w: tw, h: th });
      else skip('unsupported');
      return;
    }
    const source = imageSource(doc, stream, info);
    const original = stream.contents.length;
    const resized = tw !== width || th !== height;
    // Re-encoding a JPEG at the same size must save at least 10% to be worth the generation loss.
    const needed = isJpeg && !resized ? original * 0.9 : original;
    const sm = dict.get(N('SMask'));
    const viewW = Math.max(1, (baseCap.w * 100) / Math.max(1, options.dpi));
    const res = source && await encode(stream, {
      source, w: tw, h: th, lossy, grayscale: !!options.grayscale,
      alpha: lossy && sm instanceof PDFRef ? maskSource(doc, ctx.lookup(sm)) : null,
      quality: options.quality,
      target: options.targetPsnr ? { psnr: options.targetPsnr, range: options.qualityRange ?? [10, 90], factor: tw / viewW } : undefined,
      paletteFloor: options.paletteFloor,
      cmyk: options.cmyk ?? { quality: options.quality, subsample: '444' },
      limit: options.grayscale ? Infinity : needed
    }).catch((err: unknown) => {
      if (err instanceof Error && err.name === CODEC_LOAD_ERROR) throw err;
      return null;
    });
    if (!res || res.status !== 'ok') {
      if (lossy) toRender.push({ ref, stream, w: tw, h: th });
      else skip('unsupported');
      return;
    }
    if (!res.best || (res.best.data.length >= needed && !options.grayscale)) { skip('notSmaller'); return; }
    const space = options.grayscale && info.n !== 1 ? N('DeviceGray') : info.space;
    replace(ref, stream, res.best, space, res.channels, tw, th);
  };

  if (targets.length) options.onProgress?.(1, targets.length);
  let done = 0;
  // A JPEG is scaled as it decodes, so it needs less memory than other images of its size.
  const pixels = ([, s]: [PDFRef, PDFRawStream]) =>
    ((num(lookup(doc, s.dict.get(N('Width')))) ?? 0) * (num(lookup(doc, s.dict.get(N('Height')))) ?? 0)) / (filterNames(s.dict, doc)[0] === 'DCTDecode' ? 3 : 1);
  // Largest first, so no big image is left to run alone at the end.
  targets.sort((a, b) => pixels(b) - pixels(a));
  await runLimited(targets, options.concurrency, PIXELS_IN_FLIGHT, pixels, async (t) => {
    await processImage(t);
    done++;
    options.onProgress?.(Math.min(done + 1, targets.length), targets.length);
  });

  // Images no codec here can decode (JPEG 2000, unusual colour spaces): render with pdf.js.
  if (toRender.length && options.pageRenderer) {
    const BATCH = 40;
    for (let i = 0; i < toRender.length; i += BATCH) {
      const batch = toRender.slice(i, i + BATCH);
      let rendered: Array<Uint8Array | null> = [];
      try { rendered = await options.pageRenderer(await renderDocument(doc, batch), options.quality / 100); } catch { rendered = []; }
      for (let k = 0; k < batch.length; k++) {
        const item = batch[k];
        const jpeg = rendered[k];
        if (!jpeg || jpeg.length >= item.stream.contents.length) { skip(jpeg ? 'notSmaller' : 'failed'); continue; }
        replace(item.ref, item.stream, { kind: 'jpeg', data: jpeg }, N('DeviceRGB'), 3, item.w, item.h);
      }
    }
  } else {
    for (let i = 0; i < toRender.length; i++) skip('unsupported');
  }

  await runLimited([...maskSizes], options.concurrency, PIXELS_IN_FLIGHT, ([, m]) => m.w * m.h, ([ref, m]) => shrinkMask(doc, ref, m.w, m.h, tasks, options.maskPsnr));

  // Lossless mode: soft masks are images too; optimize their Flate data.
  if (!lossy) {
    await runLimited([...smasks], options.concurrency, PIXELS_IN_FLIGHT, () => 0, async (ref) => {
      const m = ctx.lookup(ref);
      if (!(m instanceof PDFRawStream)) return;
      const source = imageSource(doc, m, { n: 1, space: N('DeviceGray'), device: true });
      if (!source || source.kind === 'jpeg' || source.bpc === 16) return;
      const res = await tasks.mask({ source, w: source.w, h: source.h });
      if (!res || res.best.data.length >= m.contents.length) return;
      const dict = ctx.obj({});
      for (const [k, v] of m.dict.entries()) if (!['Filter', 'DecodeParms', 'Length', 'BitsPerComponent', 'ColorSpace'].includes(k.decodeText())) dict.set(k, v);
      setEncoding(dict, res.best, N('DeviceGray'), 1, res.w, doc);
      ctx.assign(ref, markOptimal(PDFRawStream.of(dict, res.best.data)));
    });
  }
  return stats;
}
