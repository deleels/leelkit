import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFObject, PDFObjectCopier, PDFRawStream, PDFRef, concatTransformationMatrix, drawObject, popGraphicsState, pushGraphicsState } from 'pdf-lib';
import { zlibSync } from 'fflate';
import { getCodecs, type Codecs, type RasterImage } from './codecs';
import { imagePixelCaps } from './image-caps';
import { encodePlanarJpeg, encodeYcck } from './jpeg-encoder';
import { mergeYcck } from './jpeg-merge';
import { N, decodeGeneric, filterNames, lastDecodeParms, lookup, nameOf, num } from './pdf-objects';
import { encodePng, parsePng } from './png';
import { undoPngPredictor } from './predictor';
import { countColors, exactPalette, psnr, quantize } from './quantize';
import { decodeJpegPlanes } from './vendor/jpeg-decoder';

// Image recompression. Colour spaces stay as they are: an RGB image stays RGB in the same
// colour space object (ICC profiles kept), a CMYK image becomes a CMYK JPEG with the same
// Adobe conventions and Decode array, and gray stays gray. Only the grayscale option converts.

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

/** Decoded image ready for re-encoding. CMYK is interleaved 4-channel (not RGBA). */
interface Decoded {
  image: RasterImage;
  /** Adobe transform of the source JPEG for CMYK, kept on re-encode; undefined = no APP14. */
  adobe?: number | null;
  /** Keep the source Decode array (CMYK JPEGs with inverted samples). */
  keepDecode?: boolean;
}

function isDefaultDecode(doc: PDFDocument, dict: PDFDict, n: number, bpc: number): boolean {
  const d = lookup(doc, dict.get(N('Decode')));
  if (d === undefined) return true;
  if (!(d instanceof PDFArray) || d.size() !== n * 2) return false;
  const max = 2 ** bpc - 1;
  return d.asArray().every((v, i) => num(lookup(doc, v)) === (i % 2 === 0 ? 0 : max));
}

function unpackSamples(raw: Uint8Array, width: number, height: number, comps: number, bpc: number): Uint8Array | null {
  const rowBytes = Math.ceil((width * comps * bpc) / 8);
  if (raw.length < rowBytes * height) return null;
  if (bpc === 8) {
    if (rowBytes === width * comps) return raw.subarray(0, rowBytes * height);
    return null;
  }
  const out = new Uint8Array(width * height * comps);
  for (let y = 0; y < height; y++) {
    const row = y * rowBytes;
    for (let i = 0; i < width * comps; i++) {
      if (bpc === 16) out[y * width * comps + i] = raw[row + i * 2];
      else {
        const bit = i * bpc;
        const v = (raw[row + (bit >> 3)] >> (8 - bpc - (bit & 7))) & ((1 << bpc) - 1);
        out[y * width * comps + i] = v;
      }
    }
  }
  return out;
}

async function decodeImage(doc: PDFDocument, stream: PDFRawStream, info: ColorInfo, codecs: Codecs): Promise<Decoded | null> {
  const dict = stream.dict;
  const width = num(lookup(doc, dict.get(N('Width'))))!;
  const height = num(lookup(doc, dict.get(N('Height'))))!;
  const bpc = num(lookup(doc, dict.get(N('BitsPerComponent')))) ?? 8;
  const filters = filterNames(dict, doc);
  if (filters.length === 1 && filters[0] === 'DCTDecode') {
    if (info.indexed) return null;
    if (info.n === 4) {
      try {
        const jp = decodeJpegPlanes(stream.contents);
        if (jp.planes.length !== 4 || jp.width !== width || jp.height !== height) return null;
        const data = new Uint8Array(width * height * 4);
        for (let c = 0; c < 4; c++) { const p = jp.planes[c]; for (let i = 0, o = c; i < p.length; i++, o += 4) data[o] = p[i]; }
        if (jp.adobe?.transformCode === 2) {
          // YCCK: YCbCr to R, G, B, and the stored sample is 255 minus each (Adobe convention).
          const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
          for (let o = 0; o < data.length; o += 4) {
            const Y = data[o], cb = data[o + 1] - 128, cr = data[o + 2] - 128;
            data[o] = 255 - clamp(Y + 1.402 * cr);
            data[o + 1] = 255 - clamp(Y - 0.344136 * cb - 0.714136 * cr);
            data[o + 2] = 255 - clamp(Y + 1.772 * cb);
          }
        }
        return { image: { data, width, height, channels: 4 }, adobe: jp.adobe ? jp.adobe.transformCode : null, keepDecode: true };
      } catch {
        return null;
      }
    }
    if (!isDefaultDecode(doc, dict, info.n, 8)) return null;
    const img = await codecs.decodeJpeg(stream.contents);
    if (!img || img.width !== width || img.height !== height) return null;
    if (info.n === 3 && img.channels === 1) {
      const rgb = new Uint8Array(width * height * 3);
      for (let i = 0; i < width * height; i++) { const g = img.data[i]; rgb[i * 3] = g; rgb[i * 3 + 1] = g; rgb[i * 3 + 2] = g; }
      return { image: { data: rgb, width, height, channels: 3 } };
    }
    if (info.n === 1 && img.channels === 3) {
      const g = new Uint8Array(width * height);
      for (let i = 0; i < g.length; i++) g[i] = img.data[i * 3];
      return { image: { data: g, width, height, channels: 1 } };
    }
    return { image: img };
  }
  if (!filters.every((f) => ['FlateDecode', 'LZWDecode', 'ASCII85Decode', 'ASCIIHexDecode', 'RunLengthDecode'].includes(f))) return null;
  const comps = info.indexed ? 1 : info.n;
  if (![1, 2, 4, 8, 16].includes(bpc) || (!info.indexed && bpc !== 8 && bpc !== 16)) return null;
  if (!isDefaultDecode(doc, dict, comps, bpc)) return null;
  let raw = decodeGeneric(stream, doc);
  if (!raw) return null;
  const parms = lastDecodeParms(dict, doc);
  const predictor = parms ? num(lookup(doc, parms.get(N('Predictor')))) ?? 1 : 1;
  if (predictor >= 10) {
    const colors = num(lookup(doc, parms!.get(N('Colors')))) ?? 1;
    const columns = num(lookup(doc, parms!.get(N('Columns')))) ?? 1;
    const pbpc = num(lookup(doc, parms!.get(N('BitsPerComponent')))) ?? 8;
    if (colors !== comps || columns !== width || pbpc !== bpc) return null;
    const bytesPerPixel = Math.max(1, Math.round((comps * bpc) / 8));
    const rowBytes = Math.ceil((width * comps * bpc) / 8);
    const un = undoPngPredictor(raw, bytesPerPixel, rowBytes / bytesPerPixel);
    if (!un) return null;
    raw = un;
  } else if (predictor !== 1) return null;
  const samples = unpackSamples(raw, width, height, comps, bpc);
  if (!samples) return null;
  if (info.indexed) {
    const { n, lookup: table, hival } = info.indexed;
    const out = new Uint8Array(width * height * n);
    for (let p = 0; p < width * height; p++) {
      const idx = Math.min(samples[p], hival);
      for (let c = 0; c < n; c++) out[p * n + c] = table[idx * n + c];
    }
    return { image: { data: out, width, height, channels: n } };
  }
  return { image: { data: samples, width, height, channels: info.n } };
}

/** For each output index, the source indices it covers and the exact share of each. */
function boxWeights(src: number, dst: number): Array<{ start: number; weights: Float64Array }> {
  const r = src / dst;
  const out = [];
  for (let i = 0; i < dst; i++) {
    const lo = i * r;
    const hi = Math.min(src, (i + 1) * r);
    const start = Math.floor(lo);
    const end = Math.min(src, Math.ceil(hi - 1e-9));
    const weights = new Float64Array(Math.max(1, end - start));
    for (let k = start; k < end; k++) weights[k - start] = (Math.min(hi, k + 1) - Math.max(lo, k)) / r;
    out.push({ start, weights });
  }
  return out;
}

/**
 * Area-average downscale for any channel count. Each output pixel is the mean of the
 * source area it covers, with fractional coverage at its edges. Rows stream through, so
 * memory stays near one output image.
 */
export function downscale(img: RasterImage, dw: number, dh: number): RasterImage {
  const { width: sw, height: sh, channels: c, data } = img;
  if (dw >= sw && dh >= sh) return img;
  dw = Math.min(dw, sw);
  dh = Math.min(dh, sh);
  const xw = boxWeights(sw, dw);
  const yw = boxWeights(sh, dh);
  const out = new Uint8Array(dw * dh * c);
  const rowLen = dw * c;
  // Horizontally resampled source rows; adjacent output rows share at most one, so a tiny cache suffices.
  let cachedIndex = -1;
  let cached = new Float64Array(rowLen);
  let spare = new Float64Array(rowLen);
  const hrow = (yy: number): Float64Array => {
    if (yy === cachedIndex) return cached;
    const row = spare;
    const base = yy * sw * c;
    for (let x = 0; x < dw; x++) {
      const { start, weights } = xw[x];
      for (let k = 0; k < c; k++) {
        let sum = 0;
        for (let j = 0; j < weights.length; j++) sum += data[base + (start + j) * c + k] * weights[j];
        row[x * c + k] = sum;
      }
    }
    spare = cached;
    cached = row;
    cachedIndex = yy;
    return row;
  };
  const acc = new Float64Array(rowLen);
  for (let y = 0; y < dh; y++) {
    const { start, weights } = yw[y];
    acc.fill(0);
    for (let j = 0; j < weights.length; j++) {
      const row = hrow(start + j);
      const w = weights[j];
      for (let i = 0; i < rowLen; i++) acc[i] += row[i] * w;
    }
    const o = y * rowLen;
    for (let i = 0; i < rowLen; i++) out[o + i] = Math.min(255, Math.round(acc[i]));
  }
  return { data: out, width: dw, height: dh, channels: c };
}

function toGray(img: RasterImage): RasterImage {
  if (img.channels === 1) return img;
  const n = img.width * img.height;
  const g = new Uint8Array(n);
  const d = img.data;
  if (img.channels === 3) for (let p = 0; p < n; p++) g[p] = Math.round(0.299 * d[p * 3] + 0.587 * d[p * 3 + 1] + 0.114 * d[p * 3 + 2]);
  else for (let p = 0; p < n; p++) {
    const k = d[p * 4 + 3];
    const r = 255 - Math.min(255, d[p * 4] + k), gg = 255 - Math.min(255, d[p * 4 + 1] + k), b = 255 - Math.min(255, d[p * 4 + 2] + k);
    g[p] = Math.round(0.299 * r + 0.587 * gg + 0.114 * b);
  }
  return { data: g, width: img.width, height: img.height, channels: 1 };
}

interface Candidate {
  data: Uint8Array;
  dict: Record<string, unknown>;
  label: string;
  /** Pixel size when it differs from the decoded, capped image. */
  w?: number;
  h?: number;
}

/** A PNG produced by oxipng, mapped onto a PDF image in the given colour space. */
function pngToPdf(png: Uint8Array, space: PDFObject, n: 1 | 3, doc: PDFDocument): Candidate | null {
  const p = parsePng(png);
  if (!p || p.interlaced || p.hasTransparency) return null;
  const ctx = doc.context;
  let colorSpace: PDFObject;
  let colors: number;
  if (p.colorType === 0) {
    if (n === 1) { colorSpace = space; colors = 1; }
    else {
      const levels = 1 << p.bitDepth;
      const table = new Uint8Array(levels * 3);
      for (let i = 0; i < levels; i++) { const v = Math.round((i * 255) / (levels - 1)); table[i * 3] = v; table[i * 3 + 1] = v; table[i * 3 + 2] = v; }
      colorSpace = ctx.obj([N('Indexed'), space, levels - 1, hexString(table)]);
      colors = 1;
    }
  } else if (p.colorType === 2) {
    if (n !== 3 || p.bitDepth !== 8) return null;
    colorSpace = space; colors = 3;
  } else if (p.colorType === 3 && p.palette) {
    const entries = p.palette.length / 3;
    let table: Uint8Array;
    if (n === 1) {
      table = new Uint8Array(entries);
      for (let i = 0; i < entries; i++) {
        if (p.palette[i * 3] !== p.palette[i * 3 + 1] || p.palette[i * 3] !== p.palette[i * 3 + 2]) return null;
        table[i] = p.palette[i * 3];
      }
    } else table = p.palette;
    colorSpace = ctx.obj([N('Indexed'), space, entries - 1, hexString(table)]);
    colors = 1;
  } else return null;
  return {
    data: p.idat,
    label: 'png',
    dict: {
      ColorSpace: colorSpace,
      BitsPerComponent: p.bitDepth,
      Filter: N('FlateDecode'),
      DecodeParms: ctx.obj({ Predictor: 15, Colors: colors, BitsPerComponent: p.bitDepth, Columns: p.width })
    }
  };
}

function hexString(bytes: Uint8Array): PDFObject {
  let s = '';
  for (const b of bytes) s += b.toString(16).padStart(2, '0');
  return PDFHexString.of(s);
}

/** True when the image has large flat areas and few colours (screenshots, charts, slides). */
function flatness(img: RasterImage): { colors: number; flat: boolean } {
  const ch = img.channels === 4 ? 0 : img.channels;
  if (!ch) return { colors: -1, flat: false };
  const colors = countColors(img.data, ch as 1 | 3, 4096);
  if (colors >= 0) return { colors, flat: true };
  // Many colours: flat if most neighbouring pixels are identical.
  let same = 0, total = 0;
  const step = Math.max(1, Math.floor(img.height / 200));
  for (let y = 0; y < img.height; y += step) {
    for (let x = 1; x < img.width; x++) {
      const a = (y * img.width + x) * ch;
      let eq = true;
      for (let k = 0; k < ch; k++) if (img.data[a + k] !== img.data[a - ch + k]) { eq = false; break; }
      if (eq) same++;
      total++;
    }
  }
  return { colors: -1, flat: total > 0 && same / total > 0.6 };
}

async function losslessPng(img: RasterImage, space: PDFObject, codecs: Codecs, doc: PDFDocument, level: number): Promise<Candidate | null> {
  if (img.channels === 4) return null;
  const ch = img.channels as 1 | 3;
  const pal = img.width * img.height <= 40_000_000 ? exactPalette(img.data, ch) : null;
  let png: Uint8Array;
  if (pal && ch === 3) png = encodePng(img.width, img.height, 1, pal.indices, pal.palette);
  else png = encodePng(img.width, img.height, ch, img.data);
  try {
    const opt = await codecs.optimizePng(png, level);
    return pngToPdf(opt, space, ch, doc);
  } catch {
    return null;
  }
}

const KEEP_KEYS = new Set(['Type', 'Subtype', 'Width', 'Height', 'SMask', 'Interpolate', 'Intent', 'Name', 'OC', 'Metadata', 'StructParent', 'Alternates', 'ID', 'OPI']);

/**
 * Soft masks: tries the mask at the image's new size and at its own size, each through
 * oxipng, and keeps the smallest, including the original. Values stay exact at the chosen size.
 */
async function shrinkMask(doc: PDFDocument, ref: PDFRef, width: number, height: number, codecs: Codecs, jpegFloor?: number): Promise<void> {
  const mask = doc.context.lookup(ref);
  if (!(mask instanceof PDFRawStream)) return;
  const dict = mask.dict;
  if (dict.get(N('Matte')) || dict.get(N('Decode'))) return;
  const sw = num(lookup(doc, dict.get(N('Width'))));
  const sh = num(lookup(doc, dict.get(N('Height'))));
  const bpc = num(lookup(doc, dict.get(N('BitsPerComponent'))));
  if (!sw || !sh || bpc !== 8) return;
  if (filterNames(dict, doc).some((f) => f !== 'FlateDecode')) return;
  let raw = decodeGeneric(mask, doc);
  if (!raw) return;
  const parms = lastDecodeParms(dict, doc);
  if (parms && (num(lookup(doc, parms.get(N('Predictor')))) ?? 1) >= 10) { const un = undoPngPredictor(raw, 1, sw); if (!un) return; raw = un; }
  if (raw.length < sw * sh) return;
  const full: RasterImage = { data: raw.subarray(0, sw * sh), width: sw, height: sh, channels: 1 };
  const sizes = [full];
  if (sw > width || sh > height) sizes.push(downscale(full, Math.min(width, sw), Math.min(height, sh)));
  let best: { data: Uint8Array; dict: Record<string, unknown>; w: number; h: number } | null = null;
  for (const img of sizes) {
    let c: Candidate | null = null;
    try {
      const png = await codecs.optimizePng(encodePng(img.width, img.height, 1, img.data), 2);
      // A mask must stay DeviceGray, so a palette PNG is not usable here.
      if (parsePng(png)?.colorType === 0) c = pngToPdf(png, N('DeviceGray'), 1, doc);
    } catch { c = null; }
    const data = c ? c.data : zlibSync(img.data, { level: 9 });
    const d = c ? c.dict : { ColorSpace: N('DeviceGray'), BitsPerComponent: 8, Filter: N('FlateDecode') };
    if (!best || data.length < best.data.length) best = { data, dict: d, w: img.width, h: img.height };
  }
  // Lossy levels: smooth masks (feathered edges, gradients) compress far better as JPEG.
  // Kept only when the mask itself stays above the floor.
  const small = sizes[sizes.length - 1];
  if (jpegFloor && best) {
    for (const q of [60, 75, 88]) {
      try {
        const jpeg = await codecs.encodeJpeg(small, { quality: q, subsample: '444' });
        if (jpeg.length >= best.data.length) break;
        const dec = await codecs.decodeJpeg(jpeg);
        const got = dec && (dec.channels === 1 ? dec : toGray(dec));
        if (got && got.width === small.width && got.height === small.height && psnr(small.data, got.data) >= jpegFloor) {
          best = { data: jpeg, dict: { ColorSpace: N('DeviceGray'), BitsPerComponent: 8, Filter: N('DCTDecode') }, w: small.width, h: small.height };
          break;
        }
      } catch { break; }
    }
  }
  if (!best || best.data.length >= mask.contents.length) return;
  const out = doc.context.stream(best.data, { Type: 'XObject', Subtype: 'Image', Width: best.w, Height: best.h });
  for (const [k, v] of Object.entries(best.dict)) out.dict.set(N(k), v as PDFObject);
  doc.context.assign(ref, out);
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

export async function recompressImages(doc: PDFDocument, options: ImageOptions): Promise<ImageStats> {
  const ctx = doc.context;
  const codecs = await getCodecs();
  const lossy = options.mode === 'lossy';
  const { caps, fallback } = imagePixelCaps(doc, Math.max(1, options.dpi));
  const images: Array<[PDFRef, PDFRawStream]> = [];
  const smasks = new Set<PDFRef>();
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream) || nameOf(obj.dict.get(N('Subtype'))) !== 'Image') continue;
    images.push([ref, obj]);
    const sm = obj.dict.get(N('SMask'));
    if (sm instanceof PDFRef) smasks.add(sm);
  }
  const stats: ImageStats = { imagesFound: 0, imagesRecompressed: 0, imagesAtTarget: 0, skipped: {} };
  const skip = (r: SkipReason) => { stats.skipped[r] = (stats.skipped[r] ?? 0) + 1; };
  const targets = images.filter(([ref]) => !smasks.has(ref));
  stats.imagesFound = targets.length;
  const toRender: Array<{ ref: PDFRef; stream: PDFRawStream; w: number; h: number }> = [];
  let done = 0;

  const replace = async (ref: PDFRef, stream: PDFRawStream, cand: Candidate, w: number, h: number, keepDecode: boolean) => {
    const dict = ctx.obj({});
    for (const [k, v] of stream.dict.entries()) if (KEEP_KEYS.has(k.decodeText())) dict.set(k, v);
    if (keepDecode && stream.dict.has(N('Decode'))) dict.set(N('Decode'), stream.dict.get(N('Decode'))!);
    dict.set(N('Width'), ctx.obj(w));
    dict.set(N('Height'), ctx.obj(h));
    for (const [k, v] of Object.entries(cand.dict)) dict.set(N(k), typeof v === 'number' ? ctx.obj(v) : (v as PDFObject));
    ctx.assign(ref, PDFRawStream.of(dict, cand.data));
    stats.imagesRecompressed++;
    const sm = stream.dict.get(N('SMask'));
    if (sm instanceof PDFRef && lossy) await shrinkMask(doc, sm, w, h, codecs, options.maskPsnr);
  };

  for (const [ref, stream] of targets) {
    options.onProgress?.(++done, targets.length);
    const dict = stream.dict;
    const width = num(lookup(doc, dict.get(N('Width'))));
    const height = num(lookup(doc, dict.get(N('Height'))));
    if (!width || !height) { skip('failed'); continue; }
    const bpc = num(lookup(doc, dict.get(N('BitsPerComponent'))));
    if (lookup(doc, dict.get(N('ImageMask')))?.toString() === 'true' || (bpc === 1 && !lookup(doc, dict.get(N('ColorSpace')))?.toString().includes('Indexed'))) { skip('bilevel'); continue; }
    if (lookup(doc, dict.get(N('Mask'))) instanceof PDFArray || (num(dict.get(N('SMaskInData'))) ?? 0) > 0) { skip('colorKey'); continue; }
    if (stream.contents.length < 600) { skip('small'); continue; }
    const filters = filterNames(dict, doc);
    const isJpeg = filters.length === 1 && filters[0] === 'DCTDecode';
    if (!lossy && (isJpeg || bpc === 16)) continue; // lossless mode keeps JPEG data and 16-bit samples as they are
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
      if (lossy && (filters.includes('JPXDecode') || !filters.length || filters.every((f) => f === 'FlateDecode'))) toRender.push({ ref, stream, w: tw, h: th });
      else skip('unsupported');
      continue;
    }
    let decoded: Decoded | null = null;
    try { decoded = await decodeImage(doc, stream, info, codecs); } catch { decoded = null; }
    if (!decoded) {
      if (lossy && filters.includes('JPXDecode')) toRender.push({ ref, stream, w: tw, h: th });
      else skip('unsupported');
      continue;
    }
    let img = decoded.image;
    if (tw !== width || th !== height) img = downscale(img, tw, th);
    let space: PDFObject = info.space;
    if (options.grayscale && img.channels !== 1) {
      img = toGray(img);
      space = N('DeviceGray');
      decoded.keepDecode = false;
      decoded.adobe = undefined;
    }
    // Under a soft mask, fully hidden pixels are invisible: flatten them so JPEG spends no
    // bytes there, and weight the quality search by opacity.
    let alpha: RasterImage | null = null;
    if (lossy && img.channels !== 4) {
      const sm = dict.get(N('SMask'));
      if (sm instanceof PDFRef) {
        alpha = maskAt(doc, sm, img.width, img.height);
        if (alpha) img = fillHidden(img, alpha.data);
      }
    }
    const candidates: Candidate[] = [];
    const original = stream.contents.length;
    if (!lossy) {
      const c = await losslessPng(img, space, codecs, doc, 3);
      if (c) candidates.push(c);
    } else {
      const fl = flatness(img);
      if (img.channels === 4) {
        const planes = [0, 1, 2, 3].map((c) => { const p = new Uint8Array(img.width * img.height); for (let i = 0, o = c; i < p.length; i++, o += 4) p[i] = img.data[o]; return p; });
        const adobe = decoded.adobe === undefined ? null : decoded.adobe;
        // With an Adobe marker, a YCCK JPEG decodes to the same stored samples.
        const cq = options.cmyk?.quality ?? options.quality;
        const cmykDict = { ColorSpace: space, BitsPerComponent: 8, Filter: N('DCTDecode') };
        if (adobe !== null) {
          const moz = await encodeYcckMozjpeg(img, cq, options.cmyk?.subsample ?? '444', codecs);
          if (moz) candidates.push({ data: moz, label: 'jpeg-cmyk', dict: cmykDict });
          else candidates.push({ data: encodeYcck(img.width, img.height, img.data, cq, false), label: 'jpeg-cmyk', dict: cmykDict });
        } else {
          const jpeg = encodePlanarJpeg({ width: img.width, height: img.height, planes }, { quality: cq, adobeTransform: null });
          candidates.push({ data: jpeg, label: 'jpeg-cmyk', dict: cmykDict });
        }
      } else {
        const subsample = fl.flat ? '444' : '420';
        const viewW = Math.max(1, (baseCap.w * 100) / Math.max(1, options.dpi));
        const jpegDict = { ColorSpace: space, BitsPerComponent: 8, Filter: N('DCTDecode') };
        if (options.targetPsnr) {
          const q = await searchQuality(img, img.width / viewW, options.targetPsnr, options.qualityRange ?? [10, 90], subsample, codecs, alpha);
          candidates.push({ data: await codecs.encodeJpeg(img, { quality: q, subsample }), label: 'jpeg', dict: jpegDict });
        } else {
          candidates.push({ data: await codecs.encodeJpeg(img, { quality: options.quality, subsample }), label: 'jpeg', dict: jpegDict });
        }
        if (fl.flat) {
          const exact = await losslessPng(img, space, codecs, doc, 2);
          if (exact) candidates.push(exact);
          if ((fl.colors < 0 || fl.colors > 256) && img.channels === 3) {
            const q = quantize(img.data, 256);
            const back = new Uint8Array(img.data.length);
            for (let p = 0; p < q.indices.length; p++) { const k = q.indices[p] * 3; back[p * 3] = q.palette[k]; back[p * 3 + 1] = q.palette[k + 1]; back[p * 3 + 2] = q.palette[k + 2]; }
            if (psnr(img.data, back) >= options.paletteFloor) {
              try {
                const opt = await codecs.optimizePng(encodePng(img.width, img.height, 1, q.indices, q.palette), 2);
                const c = pngToPdf(opt, space, 3, doc);
                if (c) candidates.push(c);
              } catch { /* keep other candidates */ }
            }
          }
        }
      }
    }
    candidates.sort((a, b) => a.data.length - b.data.length);
    const best = candidates[0];
    const bw = best?.w ?? img.width;
    const bh = best?.h ?? img.height;
    const resized = bw !== width || bh !== height;
    // Re-encoding a JPEG at the same size must save at least 10% to be worth the generation loss.
    const needed = isJpeg && !resized ? original * 0.9 : original;
    if (!best || (best.data.length >= needed && !options.grayscale)) { skip('notSmaller'); continue; }
    await replace(ref, stream, best, bw, bh, !!decoded.keepDecode && best.label === 'jpeg-cmyk');
    await new Promise((r) => setTimeout(r, 0));
  }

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
        await replace(item.ref, item.stream, { data: jpeg, label: 'render', dict: { ColorSpace: N('DeviceRGB'), BitsPerComponent: 8, Filter: N('DCTDecode') } }, item.w, item.h, false);
      }
    }
  } else {
    for (let i = 0; i < toRender.length; i++) skip('unsupported');
  }

  // Lossless mode: soft masks are images too; optimize their Flate data.
  if (!lossy) {
    for (const ref of smasks) {
      const m = ctx.lookup(ref);
      if (!(m instanceof PDFRawStream)) continue;
      const info = colorInfo(doc, N('DeviceGray'));
      const dec = await decodeImage(doc, m, info!, codecs).catch(() => null);
      if (!dec) continue;
      const c = await losslessPng(dec.image, N('DeviceGray'), codecs, doc, 3);
      if (c && c.data.length < m.contents.length) {
        const dict = ctx.obj({});
        for (const [k, v] of m.dict.entries()) if (!['Filter', 'DecodeParms', 'Length', 'BitsPerComponent', 'ColorSpace'].includes(k.decodeText())) dict.set(k, v);
        for (const [k, v] of Object.entries(c.dict)) dict.set(N(k), typeof v === 'number' ? ctx.obj(v) : (v as PDFObject));
        ctx.assign(ref, PDFRawStream.of(dict, c.data));
      }
    }
  }
  return stats;
}

/**
 * YCCK with mozjpeg: the inverted C, M, Y samples go through mozjpeg as RGB, whose YCbCr
 * transform is the YCCK one, and K as a gray JPEG. The two files are merged into one.
 */
async function encodeYcckMozjpeg(img: RasterImage, quality: number, subsample: '420' | '444', codecs: Codecs): Promise<Uint8Array | null> {
  const px = img.width * img.height;
  const rgb = new Uint8Array(px * 3);
  const k = new Uint8Array(px);
  for (let p = 0, s = 0, o = 0; p < px; p++, s += 4, o += 3) {
    rgb[o] = 255 - img.data[s]; rgb[o + 1] = 255 - img.data[s + 1]; rgb[o + 2] = 255 - img.data[s + 2];
    k[p] = img.data[s + 3];
  }
  try {
    const color = await codecs.encodeJpeg({ data: rgb, width: img.width, height: img.height, channels: 3 }, { quality, subsample });
    const gray = await codecs.encodeJpeg({ data: k, width: img.width, height: img.height, channels: 1 }, { quality, subsample: '444' });
    return mergeYcck(color, gray);
  } catch {
    return null;
  }
}

/** Cuts a tile out of an image. */
function crop(img: RasterImage, x: number, y: number, w: number, h: number): RasterImage {
  const c = img.channels;
  const out = new Uint8Array(w * h * c);
  for (let r = 0; r < h; r++) out.set(img.data.subarray(((y + r) * img.width + x) * c, ((y + r) * img.width + x + w) * c), r * w * c);
  return { data: out, width: w, height: h, channels: c };
}

/**
 * Finds the lowest JPEG quality whose PSNR reaches `target` dB once source and result are
 * both scaled down by `viewFactor` (to 100 DPI). Large images are measured on a 3 x 3 grid
 * of tiles, so the search costs a few small encodes plus the final one.
 */
async function searchQuality(img: RasterImage, viewFactor: number, target: number, range: [number, number], subsample: '420' | '444', codecs: Codecs, alpha: RasterImage | null = null): Promise<number> {
  const f = viewFactor > 1.15 ? viewFactor : 1;
  const tiles: RasterImage[] = [];
  const masks: Array<RasterImage | null> = [];
  if (img.width * img.height <= 1_200_000) { tiles.push(img); masks.push(alpha); }
  else {
    // Tile size: a multiple of 16 (whole MCUs) that is also close to a whole number of view pixels.
    const size = Math.min(512, img.width, img.height) & ~15;
    for (let gy = 0; gy < 3; gy++) for (let gx = 0; gx < 3; gx++) {
      const x = Math.floor(((img.width - size) * (gx + 0.5)) / 3 / 16) * 16;
      const y = Math.floor(((img.height - size) * (gy + 0.5)) / 3 / 16) * 16;
      tiles.push(crop(img, Math.max(0, x), Math.max(0, y), size, size));
      masks.push(alpha ? crop(alpha, Math.max(0, x), Math.max(0, y), size, size) : null);
    }
  }
  const view = (t: RasterImage) => (f > 1 ? downscale(t, Math.max(1, Math.round(t.width / f)), Math.max(1, Math.round(t.height / f))) : t);
  const refs = tiles.map(view);
  const weights = masks.map((m) => (m ? view(m).data : null));
  const score = async (q: number): Promise<number> => {
    let se = 0, n = 0;
    for (let i = 0; i < tiles.length; i++) {
      const dec = await codecs.decodeJpeg(await codecs.encodeJpeg(tiles[i], { quality: q, subsample }));
      if (!dec) return 0;
      // The decoder may return RGB for a gray tile or the reverse; compare on the source layout.
      const got = dec.channels === tiles[i].channels ? dec : dec.channels === 3 && tiles[i].channels === 1 ? toGray(dec) : null;
      if (!got) return 0;
      const a = view(got).data, b = refs[i].data;
      const wt = weights[i];
      if (!wt) {
        for (let k = 0; k < a.length; k++) { const d = a[k] - b[k]; se += d * d; }
        n += a.length;
      } else {
        // Composited over the page, a pixel's visible error is its opacity times its difference.
        const c = tiles[i].channels;
        for (let k = 0; k < a.length; k++) { const w = wt[(k / c) | 0] / 255; const d = (a[k] - b[k]) * w; se += d * d; }
        n += a.length;
      }
    }
    return se === 0 ? 99 : 10 * Math.log10((255 * 255 * n) / se);
  };
  let [lo, hi] = range;
  if ((await score(hi)) < target) return hi;
  if ((await score(lo)) >= target) return lo;
  while (hi - lo > 2) {
    const mid = (lo + hi) >> 1;
    if ((await score(mid)) >= target) hi = mid; else lo = mid;
  }
  return hi;
}

/** The soft mask's opacity at the given size, or null when it cannot be read. */
function maskAt(doc: PDFDocument, ref: PDFRef, width: number, height: number): RasterImage | null {
  const mask = doc.context.lookup(ref);
  if (!(mask instanceof PDFRawStream)) return null;
  const dict = mask.dict;
  if (dict.get(N('Matte')) || dict.get(N('Decode'))) return null;
  const sw = num(lookup(doc, dict.get(N('Width'))));
  const sh = num(lookup(doc, dict.get(N('Height'))));
  if (!sw || !sh || num(lookup(doc, dict.get(N('BitsPerComponent')))) !== 8) return null;
  if (filterNames(dict, doc).some((f) => f !== 'FlateDecode')) return null;
  let raw = decodeGeneric(mask, doc);
  if (!raw) return null;
  const parms = lastDecodeParms(dict, doc);
  if (parms && (num(lookup(doc, parms.get(N('Predictor')))) ?? 1) >= 10) { const un = undoPngPredictor(raw, 1, sw); if (!un) return null; raw = un; }
  if (raw.length < sw * sh) return null;
  const full: RasterImage = { data: raw.subarray(0, sw * sh), width: sw, height: sh, channels: 1 };
  if (sw === width && sh === height) return full;
  if (sw < width || sh < height) return null; // an upscaled mask would need resampling; skip
  return downscale(full, width, height);
}

/**
 * Replaces pixels the mask hides completely with the mean of the visible pixels in their
 * 16 x 16 block (one 4:2:0 MCU), or of the whole image when the block has none.
 */
function fillHidden(img: RasterImage, alpha: Uint8Array): RasterImage {
  const { width: w, height: h, channels: c } = img;
  let hidden = 0;
  for (let p = 0; p < w * h; p++) if (alpha[p] === 0) hidden++;
  if (hidden === 0 || hidden === w * h) return img;
  const data = img.data.slice();
  const global = new Float64Array(c);
  let gn = 0;
  for (let p = 0; p < w * h; p++) if (alpha[p] !== 0) { for (let k = 0; k < c; k++) global[k] += data[p * c + k]; gn++; }
  for (let k = 0; k < c; k++) global[k] /= gn;
  const sum = new Float64Array(c);
  for (let by = 0; by < h; by += 16) {
    for (let bx = 0; bx < w; bx += 16) {
      const ey = Math.min(h, by + 16), ex = Math.min(w, bx + 16);
      sum.fill(0);
      let n = 0, hid = 0;
      for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) {
        const p = y * w + x;
        if (alpha[p] === 0) { hid++; continue; }
        for (let k = 0; k < c; k++) sum[k] += data[p * c + k];
        n++;
      }
      if (!hid) continue;
      for (let y = by; y < ey; y++) for (let x = bx; x < ex; x++) {
        const p = y * w + x;
        if (alpha[p] !== 0) continue;
        for (let k = 0; k < c; k++) data[p * c + k] = Math.round(n ? sum[k] / n : global[k]);
      }
    }
  }
  return { data, width: w, height: h, channels: c };
}
