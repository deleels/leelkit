import { PDFImage, PngEmbedder, type PDFContext, type PDFDocument, type PDFRef } from 'pdf-lib';
import { makePngChunk } from './png-chunk';

interface Png { width: number; height: number; color: number; packed: Uint8Array }

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const EIGHT_BITS = 8;
const [GRAY, RGB, RGBA] = [0, 2, 6];
const BYTES_PER_DOT: Partial<Record<number, number>> = { [GRAY]: 1, [RGB]: 3, [RGBA]: 4 };
const ANY_ROW_FILTER = 15;
const [AS_IS, FROM_LEFT, FROM_ABOVE, AVERAGE, NEAREST] = [0, 1, 2, 3, 4];

function joined(parts: Uint8Array[]): Uint8Array {
  const all = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let end = 0;
  for (const part of parts) {
    all.set(part, end);
    end += part.length;
  }
  return all;
}

async function through(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  const written = Promise.all([writer.write(bytes as Uint8Array<ArrayBuffer>), writer.close()]);
  const [result] = await Promise.all([new Response(stream.readable).arrayBuffer(), written]);
  return new Uint8Array(result);
}

const pack = (bytes: Uint8Array) => through(bytes, new CompressionStream('deflate'));
const unpack = (bytes: Uint8Array) => through(bytes, new DecompressionStream('deflate'));
const canPack = () => typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';

function readPng(bytes: Uint8Array): Png | null {
  if (!SIGNATURE.every((value, at) => bytes[at] === value)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts: Uint8Array[] = [];
  let header: Omit<Png, 'packed'> | null = null;
  for (let at = SIGNATURE.length; at + 12 <= bytes.length;) {
    const length = view.getUint32(at);
    const start = at + 8;
    if (start + length + 4 > bytes.length) return null;
    const type = String.fromCharCode(...bytes.subarray(at + 4, start));
    if (type === 'IHDR') {
      const [depth, color, ...otherWays] = bytes.subarray(start + 8, start + 13);
      if (depth !== EIGHT_BITS || !BYTES_PER_DOT[color] || otherWays.some((way) => way !== 0)) return null;
      header = { width: view.getUint32(start), height: view.getUint32(start + 4), color };
    } else if (type === 'tRNS' || type === 'acTL') {
      return null;
    } else if (type === 'IDAT') {
      parts.push(bytes.subarray(start, start + length));
    } else if (type === 'IEND') {
      return header && header.width > 0 && header.height > 0 && parts.length > 0 ? { ...header, packed: joined(parts) } : null;
    }
    at = start + length + 4;
  }
  return null;
}

async function rowsOf({ width, height, color, packed }: Png): Promise<Uint8Array> {
  const step = width * BYTES_PER_DOT[color]! + 1;
  const rows = await unpack(packed);
  if (rows.length !== step * height) throw new Error('This PNG is damaged.');
  for (let at = 0; at < rows.length; at += step) if (rows[at] > NEAREST) throw new Error('This PNG is damaged.');
  return rows;
}

function undoRowFilters(rows: Uint8Array, rowLength: number, height: number, step: number): void {
  for (let y = 0; y < height; y++) {
    const start = y * (rowLength + 1) + 1;
    const end = start + rowLength;
    const above = y === 0 ? 0 : rowLength + 1;
    const filter = rows[start - 1];
    if (filter === FROM_LEFT) {
      for (let at = start + step; at < end; at++) rows[at] += rows[at - step];
    } else if (filter === FROM_ABOVE && above) {
      for (let at = start; at < end; at++) rows[at] += rows[at - above];
    } else if (filter === AVERAGE) {
      for (let at = start; at < end; at++) {
        rows[at] += ((at - start < step ? 0 : rows[at - step]) + (above ? rows[at - above] : 0)) >> 1;
      }
    } else if (filter === NEAREST) {
      for (let at = start; at < end; at++) {
        const left = at - start < step ? 0 : rows[at - step];
        const up = above ? rows[at - above] : 0;
        const corner = above && at - start >= step ? rows[at - above - step] : 0;
        const [toLeft, toUp, toCorner] = [Math.abs(up - corner), Math.abs(left - corner), Math.abs(left + up - 2 * corner)];
        rows[at] += toLeft <= toUp && toLeft <= toCorner ? left : toUp <= toCorner ? up : corner;
      }
    }
  }
}

const distance = (byte: number) => Math.min(byte & 255, -byte & 255);

function bestFilter(rows: Uint8Array, start: number, end: number, above: number, step: number): number {
  let [same, fromLeft, fromAbove] = [0, 0, 0];
  for (let at = start; at < end; at++) {
    const left = at - start < step ? 0 : rows[at - step];
    if (rows[at] === left) same++;
    fromLeft += distance(rows[at] - left);
    fromAbove += distance(rows[at] - (above ? rows[at - above] : 0));
  }
  if (same * 2 > end - start) return AS_IS;
  return fromAbove < fromLeft ? FROM_ABOVE : FROM_LEFT;
}

function filterRows(rows: Uint8Array, rowLength: number, height: number, step: number): void {
  for (let y = height - 1; y >= 0; y--) {
    const start = y * (rowLength + 1) + 1;
    const end = start + rowLength;
    const above = y === 0 ? 0 : rowLength + 1;
    const filter = bestFilter(rows, start, end, above, step);
    rows[start - 1] = filter;
    if (filter === FROM_LEFT) {
      for (let at = end - 1; at >= start + step; at--) rows[at] -= rows[at - step];
    } else if (filter === FROM_ABOVE && above) {
      for (let at = start; at < end; at++) rows[at] -= rows[at - above];
    }
  }
}

function splitAlpha({ width, height }: Png, rows: Uint8Array): { colors: Uint8Array; alpha: Uint8Array | null } {
  undoRowFilters(rows, width * 4, height, 4);
  const colors = new Uint8Array((width * 3 + 1) * height);
  const alpha = new Uint8Array(width * height);
  let isSeeThrough = false;
  for (let y = 0, from = 0, to = 0, n = 0; y < height; y++) {
    from++;
    to++;
    for (let x = 0; x < width; x++, from += 4, to += 3, n++) {
      colors[to] = rows[from];
      colors[to + 1] = rows[from + 1];
      colors[to + 2] = rows[from + 2];
      alpha[n] = rows[from + 3];
      if (alpha[n] < 255) isSeeThrough = true;
    }
  }
  filterRows(colors, width * 3, height, 3);
  return { colors, alpha: isSeeThrough ? alpha : null };
}

type Extras = Parameters<PDFContext['stream']>[1];

function addPicture(context: PDFContext, { width, height }: Png, packed: Uint8Array, extras: Extras): PDFRef {
  return context.register(context.stream(packed, {
    Type: 'XObject', Subtype: 'Image', BitsPerComponent: EIGHT_BITS, Width: width, Height: height, Filter: 'FlateDecode', ...extras
  }));
}

async function placePng(context: PDFContext, png: Png): Promise<PDFRef> {
  const rows = await rowsOf(png);
  const layout = { Predictor: ANY_ROW_FILTER, Colors: png.color === GRAY ? 1 : 3, BitsPerComponent: EIGHT_BITS, Columns: png.width };
  if (png.color !== RGBA) {
    return addPicture(context, png, png.packed, { ColorSpace: png.color === GRAY ? 'DeviceGray' : 'DeviceRGB', DecodeParms: layout });
  }
  const { colors, alpha } = splitAlpha(png, rows);
  const [packedColors, packedAlpha] = await Promise.all([pack(colors), alpha && pack(alpha)]);
  const mask = packedAlpha && addPicture(context, png, packedAlpha, { ColorSpace: 'DeviceGray', Decode: [0, 1] });
  return addPicture(context, png, packedColors, { ColorSpace: 'DeviceRGB', DecodeParms: layout, ...(mask ? { SMask: mask } : {}) });
}

export async function embedPng(doc: PDFDocument, bytes: Uint8Array): Promise<PDFImage> {
  const png = canPack() ? readPng(bytes) : null;
  const ref = png && await placePng(doc.context, png).catch(() => null);
  if (!png || !ref) return doc.embedPng(bytes);
  const embedder: PngEmbedder = Object.assign(Object.create(PngEmbedder.prototype), { width: png.width, height: png.height, embedIntoContext: async () => ref });
  return PDFImage.of(ref, doc, embedder);
}

async function encodedByBrowser(page: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => { page.toBlob(resolve, 'image/png'); });
  if (!blob) throw new Error('Failed to encode the page as a picture.');
  return new Uint8Array(await blob.arrayBuffer());
}

function isGray(data: Uint8ClampedArray): boolean {
  for (let at = 0; at < data.length; at += 4) if (data[at] !== data[at + 1] || data[at] !== data[at + 2]) return false;
  return true;
}

function rowsWithoutAlpha(data: Uint8ClampedArray, width: number, height: number, step: number): Uint8Array {
  const rows = new Uint8Array((width * step + 1) * height);
  for (let y = 0, from = 0, to = 0; y < height; y++) {
    to++;
    for (let x = 0; x < width; x++, from += 4, to += step) for (let part = 0; part < step; part++) rows[to + part] = data[from + part];
  }
  filterRows(rows, width * step, height, step);
  return rows;
}

export async function pngOfSolidDots(data: Uint8ClampedArray, width: number, height: number): Promise<Uint8Array> {
  const color = isGray(data) ? GRAY : RGB;
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([EIGHT_BITS, color], 8);
  const packed = await pack(rowsWithoutAlpha(data, width, height, BYTES_PER_DOT[color]!));
  return joined([Uint8Array.from(SIGNATURE), makePngChunk('IHDR', header), makePngChunk('IDAT', packed), makePngChunk('IEND', new Uint8Array())]);
}

function putOnWhite(context: CanvasRenderingContext2D, width: number, height: number): void {
  context.save();
  context.resetTransform();
  context.globalCompositeOperation = 'destination-over';
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.restore();
}

export async function opaquePageToPng(page: HTMLCanvasElement): Promise<Uint8Array> {
  const context = page.getContext('2d');
  if (!context || !canPack()) return encodedByBrowser(page);
  const { width, height } = page;
  putOnWhite(context, width, height);
  return pngOfSolidDots(context.getImageData(0, 0, width, height).data, width, height);
}
