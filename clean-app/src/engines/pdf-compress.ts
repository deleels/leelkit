import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFObject,
  PDFRawStream,
  PDFRef,
  PDFObjectCopier,
  PDFStream,
  concatTransformationMatrix,
  decodePDFRawStream,
  drawObject,
  popGraphicsState,
  pushGraphicsState
} from 'pdf-lib';

// ---------------------------------------------------------------------------
// Image-aware PDF compression.
//
// Large PDFs are almost always large because of embedded photos or scans.
// This engine keeps text, vectors, links and forms untouched and only:
//   1. downsamples each embedded image to a target DPI (based on page size),
//   2. re-encodes it as JPEG at the chosen quality, when that is smaller,
//   3. deflates streams that were stored uncompressed,
//   4. drops unreachable objects, XMP metadata, page thumbnails and
//      editor-private data (PieceInfo),
//   5. saves with object streams.
// ---------------------------------------------------------------------------

export type ImageSource =
  | { kind: 'jpeg'; bytes: Uint8Array; width: number; height: number }
  | { kind: 'rgba'; data: Uint8ClampedArray; width: number; height: number };

export interface RecompressedImage {
  bytes: Uint8Array;
  width: number;
  height: number;
}

/** Decodes an image, scales it to fit maxWidth × maxHeight, and encodes it as JPEG. */
export type ImageRecompressor = (
  source: ImageSource,
  maxWidth: number,
  maxHeight: number,
  quality: number
) => Promise<RecompressedImage | null>;

/**
 * Renders each page of a PDF to a JPEG at exactly the page size in points (1 pt = 1 px).
 * Used for image types the browser cannot decode directly (CMYK, JPEG 2000, palette,
 * spot colours, unusual bit depths). Returns null for a page that failed.
 */
export type PageJpegRenderer = (pdfBytes: Uint8Array, quality: number) => Promise<Array<Uint8Array | null>>;

export interface ImageCompressOptions {
  dpi: number;
  jpegQuality: number;
  pruneMetadata?: boolean;
  recompressor?: ImageRecompressor;
  pageRenderer?: PageJpegRenderer;
  onProgress?: (done: number, total: number) => void;
}

/** Why an image was left as is. */
export type SkipReason = 'bilevel' | 'small' | 'notSmaller' | 'colorKey' | 'failed';

export interface ImageCompressStats {
  bytes: Uint8Array;
  pageCount: number;
  imagesFound: number;
  imagesRecompressed: number;
  /** Images already at or below the target DPI, so only re-encoding could help. */
  imagesAtTarget: number;
  skipped: Partial<Record<SkipReason, number>>;
}

const N = (name: string) => PDFName.of(name);

function num(obj: PDFObject | undefined): number | undefined {
  return obj instanceof PDFNumber ? obj.asNumber() : undefined;
}

function filterNames(dict: PDFDict, doc: PDFDocument): string[] {
  const f = doc.context.lookup(dict.get(N('Filter')));
  if (f instanceof PDFName) return [f.decodeText()];
  if (f instanceof PDFArray) {
    return f.asArray().map((x) => {
      const v = doc.context.lookup(x);
      return v instanceof PDFName ? v.decodeText() : '?';
    });
  }
  return [];
}

/** Returns the number of colour components, or null for colour spaces we do not convert. */
function colorComponents(dict: PDFDict, doc: PDFDocument): { n: number; cmyk: boolean } | null {
  const cs = doc.context.lookup(dict.get(N('ColorSpace')));
  if (cs instanceof PDFName) {
    const name = cs.decodeText();
    if (name === 'DeviceRGB' || name === 'CalRGB') return { n: 3, cmyk: false };
    if (name === 'DeviceGray' || name === 'CalGray') return { n: 1, cmyk: false };
    if (name === 'DeviceCMYK') return { n: 4, cmyk: true };
    return null;
  }
  if (cs instanceof PDFArray && cs.size() >= 2) {
    const family = doc.context.lookup(cs.get(0));
    if (!(family instanceof PDFName)) return null;
    const fam = family.decodeText();
    if (fam === 'CalRGB') return { n: 3, cmyk: false };
    if (fam === 'CalGray') return { n: 1, cmyk: false };
    if (fam === 'ICCBased') {
      const icc = doc.context.lookup(cs.get(1));
      const n = icc instanceof PDFStream ? num(icc.dict.get(N('N'))) : undefined;
      if (n === 3) return { n: 3, cmyk: false };
      if (n === 1) return { n: 1, cmyk: false };
      if (n === 4) return { n: 4, cmyk: true };
    }
  }
  return null;
}

/** Reverses PNG row predictors (Predictor >= 10) for 8-bit samples. */
export function undoPngPredictor(data: Uint8Array, colors: number, columns: number): Uint8Array | null {
  const bpp = colors;
  const rowLen = columns * colors;
  const rows = Math.floor(data.length / (rowLen + 1));
  const out = new Uint8Array(rows * rowLen);
  for (let r = 0; r < rows; r++) {
    const type = data[r * (rowLen + 1)];
    const src = r * (rowLen + 1) + 1;
    const dst = r * rowLen;
    const prev = dst - rowLen;
    for (let i = 0; i < rowLen; i++) {
      const x = data[src + i];
      const a = i >= bpp ? out[dst + i - bpp] : 0;
      const b = r > 0 ? out[prev + i] : 0;
      const c = r > 0 && i >= bpp ? out[prev + i - bpp] : 0;
      let v: number;
      switch (type) {
        case 0: v = x; break;
        case 1: v = x + a; break;
        case 2: v = x + b; break;
        case 3: v = x + ((a + b) >> 1); break;
        case 4: {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
          break;
        }
        default: return null;
      }
      out[dst + i] = v & 0xff;
    }
  }
  return out;
}

/** True when /Decode is absent or equal to the default [0 1 0 1 ...]. */
function hasDefaultDecode(dict: PDFDict, doc: PDFDocument): boolean {
  const d = doc.context.lookup(dict.get(N('Decode')));
  if (d === undefined) return true;
  if (!(d instanceof PDFArray)) return false;
  return d.asArray().every((v, i) => num(doc.context.lookup(v) as PDFObject) === (i % 2 === 0 ? 0 : 1));
}

type Route =
  | { route: 'fast'; source: ImageSource; width: number; height: number }
  | { route: 'render'; width: number; height: number }
  | { route: 'skip'; reason: SkipReason };

const BILEVEL_FILTERS = new Set(['CCITTFaxDecode', 'JBIG2Decode']);

/** Decides how an image XObject is handled. */
function classifyImage(stream: PDFRawStream, doc: PDFDocument): Route {
  const dict = stream.dict;
  const width = num(dict.get(N('Width'))) ?? 0;
  const height = num(dict.get(N('Height'))) ?? 0;
  if (!width || !height) return { route: 'skip', reason: 'failed' };
  const bpc = num(doc.context.lookup(dict.get(N('BitsPerComponent'))) as PDFObject);
  const filters = filterNames(dict, doc);
  // Black-and-white scans and stencil masks are already compact, and JPEG would blur them.
  if (dict.get(N('ImageMask')) || bpc === 1 || filters.some((f) => BILEVEL_FILTERS.has(f))) {
    return { route: 'skip', reason: 'bilevel' };
  }
  const smaskInData = num(dict.get(N('SMaskInData'))) ?? 0;
  if (dict.get(N('Mask')) instanceof PDFArray || smaskInData > 0) return { route: 'skip', reason: 'colorKey' };
  if (stream.contents.length < 12 * 1024) return { route: 'skip', reason: 'small' };
  const source = readImage(stream, doc);
  if (source) return { route: 'fast', source, width, height };
  return { route: 'render', width, height };
}

/** Builds a source the browser can decode directly, or null when pdf.js must decode it. */
function readImage(stream: PDFRawStream, doc: PDFDocument): ImageSource | null {
  const dict = stream.dict;
  if (dict.get(N('ImageMask'))) return null;
  if (!hasDefaultDecode(dict, doc)) return null;
  if (dict.get(N('Mask')) instanceof PDFArray) return null; // colour-key masking depends on exact values
  const width = num(dict.get(N('Width')));
  const height = num(dict.get(N('Height')));
  const bpc = num(doc.context.lookup(dict.get(N('BitsPerComponent'))) as PDFObject);
  if (!width || !height) return null;
  const filters = filterNames(dict, doc);
  const comps = colorComponents(dict, doc);
  if (!comps) return null;

  // Browsers and PDF viewers disagree on how to read CMYK JPEGs (Adobe inverted
  // channels), so CMYK goes through pdf.js, which follows the PDF rules.
  if (comps.cmyk) return null;

  if (filters.length === 1 && filters[0] === 'DCTDecode') {
    return { kind: 'jpeg', bytes: stream.contents, width, height };
  }

  if (bpc !== 8) return null;
  if (filters.some((f) => !['FlateDecode', 'LZWDecode', 'ASCII85Decode', 'ASCIIHexDecode', 'RunLengthDecode'].includes(f))) {
    return null;
  }
  let raw: Uint8Array;
  try {
    raw = filters.length ? decodePDFRawStream(stream).decode() : stream.contents;
  } catch {
    return null;
  }
  const parms = doc.context.lookup(dict.get(N('DecodeParms')));
  const parmDict = parms instanceof PDFDict ? parms : parms instanceof PDFArray ? doc.context.lookup(parms.get(parms.size() - 1)) : undefined;
  if (parmDict instanceof PDFDict) {
    const predictor = num(parmDict.get(N('Predictor'))) ?? 1;
    if (predictor >= 10) {
      const colors = num(parmDict.get(N('Colors'))) ?? 1;
      const columns = num(parmDict.get(N('Columns'))) ?? 1;
      if (colors !== comps.n || columns !== width) return null;
      const un = undoPngPredictor(raw, colors, columns);
      if (!un) return null;
      raw = un;
    } else if (predictor !== 1) {
      return null;
    }
  }
  const pixels = width * height;
  if (raw.length < pixels * comps.n) return null;
  const rgba = new Uint8ClampedArray(pixels * 4);
  if (comps.n === 3) {
    for (let p = 0, s = 0, d = 0; p < pixels; p++, s += 3, d += 4) {
      rgba[d] = raw[s]; rgba[d + 1] = raw[s + 1]; rgba[d + 2] = raw[s + 2]; rgba[d + 3] = 255;
    }
  } else {
    for (let p = 0, d = 0; p < pixels; p++, d += 4) {
      const g = raw[p];
      rgba[d] = g; rgba[d + 1] = g; rgba[d + 2] = g; rgba[d + 3] = 255;
    }
  }
  return { kind: 'rgba', data: rgba, width, height };
}

/** Default recompressor using the browser's image decoder and canvas JPEG encoder. */
export const browserImageRecompressor: ImageRecompressor = async (source, maxWidth, maxHeight, quality) => {
  if (typeof createImageBitmap !== 'function') {
    throw new Error('Image recompression requires a browser with createImageBitmap.');
  }
  let bitmap: ImageBitmap;
  try {
    if (source.kind === 'jpeg') {
      bitmap = await createImageBitmap(new Blob([source.bytes as BlobPart], { type: 'image/jpeg' }));
    } else {
      bitmap = await createImageBitmap(new ImageData(source.data as Uint8ClampedArray<ArrayBuffer>, source.width, source.height));
    }
  } catch {
    return null; // undecodable image: keep the original
  }
  const ratio = Math.min(1, maxWidth / bitmap.width, maxHeight / bitmap.height);
  const width = Math.max(1, Math.round(bitmap.width * ratio));
  const height = Math.max(1, Math.round(bitmap.height * ratio));
  let blob: Blob;
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
  } else {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('JPEG encoding failed.'))), 'image/jpeg', quality)
    );
  }
  bitmap.close();
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width, height };
};

type Matrix = [number, number, number, number, number, number];
const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[1] * n[2],
    m[0] * n[1] + m[1] * n[3],
    m[2] * n[0] + m[3] * n[2],
    m[2] * n[1] + m[3] * n[3],
    m[4] * n[0] + m[5] * n[2] + n[4],
    m[4] * n[1] + m[5] * n[3] + n[5]
  ];
}

const DELIMS = new Set([0x28, 0x29, 0x3c, 0x3e, 0x5b, 0x5d, 0x7b, 0x7d, 0x2f, 0x25]);
const isSpace = (c: number) => c === 0x20 || c === 0x0a || c === 0x0d || c === 0x09 || c === 0x0c || c === 0x00;

/**
 * Minimal content-stream scanner. Yields operators with their numeric and name operands,
 * skipping strings, dictionaries and inline image data.
 */
function* scanContent(data: Uint8Array): Generator<{ op: string; nums: number[]; name?: string }> {
  let i = 0;
  let nums: number[] = [];
  let name: string | undefined;
  const n = data.length;
  while (i < n) {
    const c = data[i];
    if (isSpace(c)) { i++; continue; }
    if (c === 0x25) { while (i < n && data[i] !== 0x0a && data[i] !== 0x0d) i++; continue; } // comment
    if (c === 0x28) { // literal string
      let depth = 1; i++;
      while (i < n && depth > 0) {
        if (data[i] === 0x5c) i += 2;
        else { if (data[i] === 0x28) depth++; else if (data[i] === 0x29) depth--; i++; }
      }
      nums = []; continue;
    }
    if (c === 0x3c) { // hex string or dictionary
      if (data[i + 1] === 0x3c) { i += 2; continue; }
      while (i < n && data[i] !== 0x3e) i++;
      i++; nums = []; continue;
    }
    if (c === 0x3e || c === 0x5b || c === 0x5d || c === 0x7b || c === 0x7d) { i++; continue; }
    if (c === 0x2f) { // name
      let j = i + 1;
      while (j < n && !isSpace(data[j]) && !DELIMS.has(data[j])) j++;
      name = String.fromCharCode(...data.subarray(i + 1, j)).replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
      i = j; continue;
    }
    let j = i;
    while (j < n && !isSpace(data[j]) && !DELIMS.has(data[j])) j++;
    if (j === i) { i++; continue; }
    const tok = String.fromCharCode(...data.subarray(i, Math.min(j, i + 32)));
    i = j;
    const value = Number(tok);
    if (tok !== '' && !Number.isNaN(value) && /^[+-]?(\d|\.)/.test(tok)) { nums.push(value); continue; }
    if (tok === 'true' || tok === 'false' || tok === 'null') continue;
    if (tok === 'ID') { // inline image data runs until whitespace + EI + whitespace
      i++;
      while (i < n - 2 && !(isSpace(data[i]) && data[i + 1] === 0x45 && data[i + 2] === 0x49 && (i + 3 >= n || isSpace(data[i + 3])))) i++;
      i += 3; nums = []; name = undefined; continue;
    }
    yield { op: tok, nums, name };
    nums = []; name = undefined;
  }
}

function streamBytes(obj: PDFObject | undefined): Uint8Array | null {
  if (!(obj instanceof PDFRawStream)) return null;
  try {
    return obj.dict.get(N('Filter')) ? decodePDFRawStream(obj).decode() : obj.contents;
  } catch {
    return null;
  }
}

function pageContentBytes(doc: PDFDocument, contents: PDFObject | undefined): Uint8Array | null {
  const resolved = doc.context.lookup(contents);
  const parts: Uint8Array[] = [];
  const list = resolved instanceof PDFArray ? resolved.asArray().map((x) => doc.context.lookup(x)) : [resolved];
  for (const part of list) {
    const bytes = streamBytes(part);
    if (!bytes) return null;
    parts.push(bytes, new Uint8Array([0x0a]));
  }
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/**
 * Walks a content stream and records, for every image it draws, the largest size
 * in pixels it is shown at for the given DPI. Recurses into form XObjects.
 */
function measureImageUse(
  doc: PDFDocument,
  data: Uint8Array,
  resources: PDFDict | undefined,
  base: Matrix,
  dpi: number,
  caps: Map<string, { w: number; h: number }>,
  depth: number
): void {
  const xobjects = resources ? doc.context.lookup(resources.get(N('XObject'))) : undefined;
  let ctm = base;
  const stack: Matrix[] = [];
  for (const { op, nums, name } of scanContent(data)) {
    if (op === 'q') stack.push(ctm);
    else if (op === 'Q') ctm = stack.pop() ?? base;
    else if (op === 'cm' && nums.length >= 6) ctm = multiply(nums.slice(-6) as Matrix, ctm);
    else if (op === 'Do' && name && xobjects instanceof PDFDict) {
      const ref = xobjects.get(N(name));
      const target = doc.context.lookup(ref);
      if (!(target instanceof PDFStream)) continue;
      const subtype = target.dict.get(N('Subtype'));
      const kind = subtype instanceof PDFName ? subtype.decodeText() : '';
      if (kind === 'Image' && ref instanceof PDFRef) {
        const w = Math.ceil((Math.hypot(ctm[0], ctm[1]) / 72) * dpi);
        const h = Math.ceil((Math.hypot(ctm[2], ctm[3]) / 72) * dpi);
        const key = ref.toString();
        const prev = caps.get(key);
        caps.set(key, { w: Math.max(prev?.w ?? 0, w, 16), h: Math.max(prev?.h ?? 0, h, 16) });
      } else if (kind === 'Form' && depth < 6) {
        const formData = streamBytes(target);
        if (!formData) continue;
        const m = doc.context.lookup(target.dict.get(N('Matrix')));
        const formMatrix = m instanceof PDFArray && m.size() === 6 ? (m.asArray().map((x) => num(x) ?? 0) as Matrix) : IDENTITY;
        const formRes = doc.context.lookup(target.dict.get(N('Resources')));
        measureImageUse(doc, formData, formRes instanceof PDFDict ? formRes : resources, multiply(formMatrix, ctm), dpi, caps, depth + 1);
      }
    }
  }
}

/** Maps each image ref to the largest pixel box it needs at the target DPI. */
function imagePixelCaps(doc: PDFDocument, dpi: number): { caps: Map<string, { w: number; h: number }>; fallback: { w: number; h: number } } {
  const caps = new Map<string, { w: number; h: number }>();
  const pageCaps = new Map<string, { w: number; h: number }>();
  let fallback = { w: 0, h: 0 };
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const long = Math.ceil((Math.max(width, height) / 72) * dpi);
    const box = { w: long, h: long };
    if (box.w > fallback.w) fallback = box;
    const resources = page.node.Resources();
    let measured = false;
    try {
      const data = pageContentBytes(doc, page.node.get(N('Contents')));
      if (data) {
        // User space includes /UserUnit when set; otherwise 1 unit = 1/72 inch.
        const unit = num(page.node.get(N('UserUnit'))) ?? 1;
        measureImageUse(doc, data, resources, [unit, 0, 0, unit, 0, 0], dpi, caps, 0);
        measured = true;
      }
    } catch {
      measured = false;
    }
    if (!measured) {
      // Could not read this page's drawing commands: fall back to the page size for its images.
      const xobjects = resources ? doc.context.lookup(resources.get(N('XObject'))) : undefined;
      if (!(xobjects instanceof PDFDict)) continue;
      for (const [, value] of xobjects.entries()) {
        if (value instanceof PDFRef) pageCaps.set(value.toString(), box);
      }
    }
  }
  for (const [key, box] of pageCaps) {
    const prev = caps.get(key);
    if (!prev || prev.w < box.w) caps.set(key, box);
  }
  return { caps, fallback };
}

function collectReachable(doc: PDFDocument): Set<string> {
  const seen = new Set<string>();
  const stack: PDFObject[] = [];
  const { Root, Info, Encrypt } = doc.context.trailerInfo;
  for (const o of [Root, Info, Encrypt]) if (o) stack.push(o);
  while (stack.length) {
    const obj = stack.pop()!;
    if (obj instanceof PDFRef) {
      const key = obj.toString();
      if (seen.has(key)) continue;
      seen.add(key);
      const target = doc.context.lookup(obj);
      if (target) stack.push(target);
    } else if (obj instanceof PDFDict) {
      for (const [, v] of obj.entries()) stack.push(v);
    } else if (obj instanceof PDFArray) {
      for (const v of obj.asArray()) stack.push(v);
    } else if (obj instanceof PDFStream) {
      stack.push(obj.dict);
    }
  }
  return seen;
}

/** Removes data that viewers never need. Safe for every compression level. */
export function pruneUnneededObjects(doc: PDFDocument, pruneMetadata = true): void {
  if (pruneMetadata && doc.catalog.has(N('Metadata'))) doc.catalog.delete(N('Metadata'));
  for (const page of doc.getPages()) {
    page.node.delete(N('Thumb'));
    page.node.delete(N('PieceInfo'));
  }
  doc.catalog.delete(N('PieceInfo'));
  const reachable = collectReachable(doc);
  for (const [ref] of doc.context.enumerateIndirectObjects()) {
    if (!reachable.has(ref.toString())) doc.context.delete(ref);
  }
}

/** Deflates streams that were stored without any filter. */
function deflateUncompressedStreams(doc: PDFDocument): void {
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    if (obj.dict.get(N('Filter')) || obj.contents.length < 64) continue;
    const type = obj.dict.get(N('Type'));
    if (type instanceof PDFName && (type.decodeText() === 'XRef' || type.decodeText() === 'ObjStm')) continue;
    const dict: Record<string, PDFObject> = {};
    for (const [k, v] of obj.dict.entries()) {
      const name = k.decodeText();
      if (name !== 'Length' && name !== 'DecodeParms') dict[name] = v;
    }
    const flated = doc.context.flateStream(obj.contents, {});
    for (const [k, v] of Object.entries(dict)) flated.dict.set(N(k), v);
    if (flated.contents.length < obj.contents.length) doc.context.assign(ref, flated);
  }
}

/** Area-average downscale of 8-bit grayscale pixels. */
export function downscaleGray(src: Uint8Array, sw: number, sh: number, dw: number, dh: number): Uint8Array {
  const out = new Uint8Array(dw * dh);
  const xRatio = sw / dw;
  const yRatio = sh / dh;
  for (let y = 0; y < dh; y++) {
    const y0 = Math.floor(y * yRatio);
    const y1 = Math.max(y0 + 1, Math.min(sh, Math.floor((y + 1) * yRatio)));
    for (let x = 0; x < dw; x++) {
      const x0 = Math.floor(x * xRatio);
      const x1 = Math.max(x0 + 1, Math.min(sw, Math.floor((x + 1) * xRatio)));
      let sum = 0;
      for (let yy = y0; yy < y1; yy++) {
        const row = yy * sw;
        for (let xx = x0; xx < x1; xx++) sum += src[row + xx];
      }
      out[y * dw + x] = Math.round(sum / ((y1 - y0) * (x1 - x0)));
    }
  }
  return out;
}

/** Shrinks a soft mask to the new size of its parent image. Returns true when replaced. */
function shrinkSoftMask(doc: PDFDocument, ref: PDFRef, width: number, height: number): boolean {
  const mask = doc.context.lookup(ref);
  if (!(mask instanceof PDFRawStream)) return false;
  const dict = mask.dict;
  if (dict.get(N('Matte')) || !hasDefaultDecode(dict, doc)) return false; // Matte needs the parent's exact size
  const sw = num(dict.get(N('Width')));
  const sh = num(dict.get(N('Height')));
  if (!sw || !sh || (sw <= width && sh <= height)) return false;
  const source = readImage(mask, doc);
  if (!source || source.kind !== 'rgba') return false;
  const gray = new Uint8Array(sw * sh);
  for (let p = 0; p < gray.length; p++) gray[p] = source.data[p * 4];
  const small = downscaleGray(gray, sw, sh, Math.min(width, sw), Math.min(height, sh));
  const replacement = doc.context.flateStream(small, {
    Type: 'XObject',
    Subtype: 'Image',
    Width: Math.min(width, sw),
    Height: Math.min(height, sh),
    ColorSpace: 'DeviceGray',
    BitsPerComponent: 8
  });
  if (replacement.contents.length >= mask.contents.length) return false;
  doc.context.assign(ref, replacement);
  return true;
}

const KEEP_IMAGE_KEYS = new Set(['Type', 'Subtype', 'SMask', 'Interpolate', 'Intent', 'Name', 'OC', 'Metadata', 'StructParent', 'Alternates', 'ID', 'OPI']);

const RENDER_DROP_KEYS = new Set(['SMask', 'Mask', 'Metadata', 'OC', 'StructParent', 'Alternates', 'OPI', 'Length']);

/**
 * Builds a PDF with one page per image, each page sized to the image's target size,
 * so pdf.js decodes the image (any colour space or filter) and scales it in one step.
 */
async function buildRenderDocument(
  src: PDFDocument,
  batch: Array<{ stream: PDFRawStream; w: number; h: number }>
): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  const copier = PDFObjectCopier.for(src.context, out.context);
  for (const { stream, w, h } of batch) {
    const dict = out.context.obj({});
    for (const [k, v] of stream.dict.entries()) {
      if (!RENDER_DROP_KEYS.has(k.decodeText())) dict.set(k, copier.copy(v));
    }
    const ref = out.context.register(PDFRawStream.of(dict, stream.contents));
    const page = out.addPage([w, h]);
    page.node.setXObject(N('Im0'), ref);
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(w, 0, 0, h, 0, 0), drawObject('Im0'), popGraphicsState());
  }
  return out.save({ useObjectStreams: false });
}

export async function compressPdfImages(pdfBytes: Uint8Array, options: ImageCompressOptions): Promise<ImageCompressStats> {
  const doc = await PDFDocument.load(pdfBytes, { updateMetadata: false, ignoreEncryption: true });
  if (doc.isEncrypted) {
    throw new Error('This PDF is password protected. Unlock it first with the Unlock PDF tool, then compress it.');
  }
  const recompress = options.recompressor ?? browserImageRecompressor;
  const { caps, fallback } = imagePixelCaps(doc, options.dpi);

  const images: Array<[PDFRef, PDFRawStream]> = [];
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const subtype = obj.dict.get(N('Subtype'));
    if (subtype instanceof PDFName && subtype.decodeText() === 'Image') images.push([ref, obj]);
  }

  // SMasks are referenced by their parent image and must stay grayscale; skip them.
  const smaskRefs = new Set<string>();
  for (const [, img] of images) {
    const sm = img.dict.get(N('SMask'));
    if (sm instanceof PDFRef) smaskRefs.add(sm.toString());
  }

  let recompressed = 0;
  let done = 0;
  const skipped: Partial<Record<SkipReason, number>> = {};
  let atTarget = 0;
  const skip = (reason: SkipReason) => { skipped[reason] = (skipped[reason] ?? 0) + 1; };
  const shrunkMasks = new Set<string>();
  const total = images.length - smaskRefs.size;
  const tick = () => { done++; options.onProgress?.(done, total); };

  const replaceImage = (ref: PDFRef, stream: PDFRawStream, result: RecompressedImage): boolean => {
    if (result.bytes.length >= stream.contents.length * 0.95) return false;
    const replacement = doc.context.stream(result.bytes, {
      Type: 'XObject',
      Subtype: 'Image',
      Width: result.width,
      Height: result.height,
      ColorSpace: 'DeviceRGB',
      BitsPerComponent: 8,
      Filter: 'DCTDecode'
    });
    for (const [k, v] of stream.dict.entries()) {
      const name = k.decodeText();
      if (KEEP_IMAGE_KEYS.has(name) && name !== 'Type' && name !== 'Subtype') replacement.dict.set(k, v);
    }
    doc.context.assign(ref, replacement);
    recompressed++;
    const smask = stream.dict.get(N('SMask'));
    if (smask instanceof PDFRef && !shrunkMasks.has(smask.toString())) {
      shrunkMasks.add(smask.toString());
      shrinkSoftMask(doc, smask, result.width, result.height);
    }
    return true;
  };

  const targetSize = (ref: PDFRef, width: number, height: number) => {
    const cap = caps.get(ref.toString()) ?? fallback;
    const ratio = Math.min(1, cap.w / width, cap.h / height);
    if (ratio >= 0.95) atTarget++;
    return { w: Math.max(1, Math.round(width * ratio)), h: Math.max(1, Math.round(height * ratio)) };
  };

  // Pass 1: images the browser decodes directly.
  const toRender: Array<{ ref: PDFRef; stream: PDFRawStream; w: number; h: number }> = [];
  for (const [ref, stream] of images) {
    if (smaskRefs.has(ref.toString())) continue;
    const route = classifyImage(stream, doc);
    if (route.route === 'skip') { skip(route.reason); tick(); continue; }
    const size = targetSize(ref, route.width, route.height);
    if (route.route === 'render') { toRender.push({ ref, stream, w: size.w, h: size.h }); continue; }
    tick();
    let result: RecompressedImage | null = null;
    try {
      result = await recompress(route.source, size.w, size.h, options.jpegQuality);
    } catch {
      result = null;
    }
    // Give the browser a chance to repaint between large images.
    await new Promise((r) => setTimeout(r, 0));
    if (!result) { toRender.push({ ref, stream, w: size.w, h: size.h }); done--; continue; }
    if (!replaceImage(ref, stream, result)) skip('notSmaller');
  }

  // Pass 2: everything else is decoded by pdf.js, a batch of images per temporary PDF.
  const renderer = options.pageRenderer;
  const BATCH_BYTES = 48 * 1024 * 1024;
  let start = 0;
  while (start < toRender.length) {
    let end = start;
    let bytes = 0;
    while (end < toRender.length && (end === start || bytes + toRender[end].stream.contents.length <= BATCH_BYTES) && end - start < 60) {
      bytes += toRender[end].stream.contents.length;
      end++;
    }
    const batch = toRender.slice(start, end);
    start = end;
    if (!renderer) { batch.forEach(() => { skip('failed'); tick(); }); continue; }
    let rendered: Array<Uint8Array | null> = [];
    try {
      rendered = await renderer(await buildRenderDocument(doc, batch), options.jpegQuality);
    } catch {
      rendered = [];
    }
    batch.forEach((item, i) => {
      tick();
      const jpeg = rendered[i];
      if (!jpeg) { skip('failed'); return; }
      if (!replaceImage(item.ref, item.stream, { bytes: jpeg, width: item.w, height: item.h })) skip('notSmaller');
    });
  }

  pruneUnneededObjects(doc, options.pruneMetadata !== false);
  deflateUncompressedStreams(doc);
  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, pageCount: doc.getPageCount(), imagesFound: total, imagesRecompressed: recompressed, imagesAtTarget: atTarget, skipped };
}
