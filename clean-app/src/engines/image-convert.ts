import { zipSync, type Zippable } from 'fflate';
// @ts-expect-error gifenc ships ESM JS without .d.ts declarations
import { GIFEncoder, quantize, applyPalette } from 'gifenc';
// @ts-expect-error omggif ships CommonJS JS without .d.ts declarations
import * as omggifModule from 'omggif';
// @ts-expect-error upng-js ships CommonJS JS without .d.ts declarations
import UPNGDefault from 'upng-js';

interface UpngDecoded {
  width: number;
  height: number;
  depth: number;
  ctype: number;
  frames: Array<{ delay?: number }>;
  tabs: Record<string, unknown>;
  data: Uint8Array;
}

interface UpngApi {
  encode(imgs: ArrayBuffer[], w: number, h: number, cnum: number, dels?: number[]): ArrayBuffer;
  decode(buffer: ArrayBuffer): UpngDecoded;
  toRGBA8(img: UpngDecoded): ArrayBuffer[];
}

interface OmggifFrameInfo {
  x: number;
  y: number;
  width: number;
  height: number;
  delay: number;
  disposal: number;
  transparent_index: number | null;
}

interface OmggifReaderInstance {
  width: number;
  height: number;
  numFrames(): number;
  loopCount(): number | null;
  frameInfo(frameNum: number): OmggifFrameInfo;
  decodeAndBlitFrameRGBA(frameNum: number, pixels: Uint8Array | Uint8ClampedArray): void;
}

type OmggifReaderCtor = new (buf: Uint8Array) => OmggifReaderInstance;

const upngApi: UpngApi =
  ((UPNGDefault as unknown as { default?: UpngApi }).default ??
    (UPNGDefault as unknown as UpngApi));

const GifReaderCtor: OmggifReaderCtor =
  (omggifModule as unknown as { GifReader?: OmggifReaderCtor; default?: { GifReader?: OmggifReaderCtor } })
    .GifReader ??
  (omggifModule as unknown as { default: { GifReader: OmggifReaderCtor } }).default.GifReader;

export type ImageOutputFormat = 'png' | 'jpg' | 'webp' | 'avif' | 'ico' | 'gif';

export const ICO_DEFAULT_SIZES = [16, 32, 48, 256] as const;

export interface ImageHeaderInfo {
  format: string;
  mime: string;
  width: number;
  height: number;
  aspectRatio: string;
  megapixels: string;
  bitDepth: number | null;
  channels: number | null;
  colorDepthLabel: string;
  hasAlpha: boolean;
  frameCount: number;
  notes: string;
}

export interface ResizeCalcOptions {
  mode: 'exact' | 'width' | 'height' | 'percent' | 'fit' | 'cover';
  width?: number;
  height?: number;
  percent?: number;
  keepAspect?: boolean;
}

export interface SplitGridTile {
  index: number;
  row: number;
  col: number;
  x: number;
  y: number;
  width: number;
  height: number;
  filename: string;
}

export interface SpriteSheetPlacement {
  index: number;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SpriteSheetLayoutResult {
  width: number;
  height: number;
  placements: SpriteSheetPlacement[];
  cssText: string;
  jsonText: string;
}

export interface CanvasTransformOptions {
  crop?: { x: number; y: number; width: number; height: number } | null;
  resize?: { width: number; height: number } | null;
  rotateDeg?: number;
  flipH?: boolean;
  flipV?: boolean;
  circleCrop?: boolean;
  cornerRadiusPx?: number;
  backgroundColor?: string | null;
}

export interface EncodeImageOptions {
  format: 'png' | 'jpg' | 'webp' | 'avif';
  quality?: number; // 0.05..1.0
  pngQuantizeColors?: number; // 0 = lossless, 2..256 = quantized via upng-js
  backgroundColor?: string;
}

export interface GifFrameInput {
  rgba: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
  delayMs?: number;
}

export interface GifEncodeOptions {
  repeat?: number; // 0 = forever, -1 = once, >0 = N times
  maxColors?: number; // 2..256
  transparent?: boolean;
}

export interface DecodedGifFrame {
  index: number;
  width: number;
  height: number;
  delayMs: number;
  rgba: Uint8ClampedArray;
}

export interface DecodedGifResult {
  width: number;
  height: number;
  loopCount: number;
  frames: DecodedGifFrame[];
}

export interface Base64Outputs {
  rawBase64: string;
  dataUrl: string;
  cssUrl: string;
  htmlImg: string;
  byteLength: number;
  base64Length: number;
}

export interface ParsedIcoEntry {
  width: number;
  height: number;
  colorCount: number;
  planes: number;
  bpp: number;
  size: number;
  offset: number;
  isPngPayload: boolean;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function computeAspectRatioLabel(width: number, height: number): string {
  if (width <= 0 || height <= 0) return '—';
  const d = gcd(width, height);
  const rw = Math.round(width / d);
  const rh = Math.round(height / d);
  const ratio = (width / height).toFixed(2);
  if (rw > 64 || rh > 64) {
    return `${ratio}:1`;
  }
  return `${rw}:${rh} (${ratio}:1)`;
}

export function computeMegapixels(width: number, height: number): string {
  if (width <= 0 || height <= 0) return '0.00 MP';
  return `${((width * height) / 1_000_000).toFixed(2)} MP`;
}

export function formatToMime(fmt: 'png' | 'jpg' | 'jpeg' | 'webp' | 'avif' | 'bmp' | 'gif' | 'ico'): string {
  switch (fmt) {
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
    case 'avif':
      return 'image/avif';
    case 'bmp':
      return 'image/bmp';
    case 'gif':
      return 'image/gif';
    case 'ico':
      return 'image/x-icon';
  }
}

export function mimeToExtension(mime: string): string {
  const m = mime.toLowerCase();
  if (m === 'image/jpeg' || m === 'image/jpg') return 'jpg';
  if (m === 'image/png') return 'png';
  if (m === 'image/webp') return 'webp';
  if (m === 'image/avif') return 'avif';
  if (m === 'image/bmp') return 'bmp';
  if (m === 'image/gif') return 'gif';
  if (m === 'image/x-icon' || m === 'image/vnd.microsoft.icon') return 'ico';
  if (m === 'image/svg+xml') return 'svg';
  return 'png';
}

export function replaceFileExtension(name: string, nextExt: string): string {
  const cleanExt = nextExt.replace(/^\./, '');
  const stem = (name || 'image').replace(/\.[^/.]+$/, '') || 'image';
  return `${stem}.${cleanExt}`;
}

export function uint8ToBase64(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

export function base64ToUint8(b64: string): Uint8Array {
  const clean = b64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  const binary = atob(clean);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function buildBase64Outputs(
  bytes: Uint8Array,
  mime: string,
  altText = 'Embedded image'
): Base64Outputs {
  const rawBase64 = uint8ToBase64(bytes);
  const safeMime = mime || 'image/png';
  const dataUrl = `data:${safeMime};base64,${rawBase64}`;
  const cssUrl = `background-image: url("${dataUrl}");`;
  const escapedAlt = altText.replace(/"/g, '&quot;');
  const htmlImg = `<img src="${dataUrl}" alt="${escapedAlt}" />`;
  return {
    rawBase64,
    dataUrl,
    cssUrl,
    htmlImg,
    byteLength: bytes.length,
    base64Length: rawBase64.length
  };
}

function readUint16LE(bytes: Uint8Array, off: number): number {
  return bytes[off] | (bytes[off + 1] << 8);
}

function readUint16BE(bytes: Uint8Array, off: number): number {
  return (bytes[off] << 8) | bytes[off + 1];
}

function readUint32BE(bytes: Uint8Array, off: number): number {
  return (
    ((bytes[off] << 24) |
      (bytes[off + 1] << 16) |
      (bytes[off + 2] << 8) |
      bytes[off + 3]) >>>
    0
  );
}

function readUint32LE(bytes: Uint8Array, off: number): number {
  return (
    (bytes[off] |
      (bytes[off + 1] << 8) |
      (bytes[off + 2] << 16) |
      (bytes[off + 3] << 24)) >>>
    0
  );
}

function asciiStr(bytes: Uint8Array, off: number, len: number): string {
  if (bytes.length < off + len) return '';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += String.fromCharCode(bytes[off + i]);
  }
  return out;
}

export function inspectImageHeader(
  bytes: Uint8Array,
  fileName = '',
  mimeHint = ''
): ImageHeaderInfo {
  // PNG
  if (
    bytes.length >= 26 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    const width = readUint32BE(bytes, 16);
    const height = readUint32BE(bytes, 20);
    const bitDepth = bytes[24];
    const colorType = bytes[25];
    const channelsMap: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
    const channels = channelsMap[colorType] ?? 4;
    const hasAlpha = colorType === 4 || colorType === 6;
    const bpp = colorType === 3 ? bitDepth : bitDepth * channels;
    return {
      format: 'PNG',
      mime: 'image/png',
      width,
      height,
      aspectRatio: computeAspectRatioLabel(width, height),
      megapixels: computeMegapixels(width, height),
      bitDepth,
      channels,
      colorDepthLabel: `${bpp}-bit (${bitDepth} bpc · ${hasAlpha ? 'RGBA' : colorType === 3 ? 'Indexed' : 'RGB'})`,
      hasAlpha,
      frameCount: 1,
      notes: 'IHDR chunk parsed locally'
    };
  }

  // GIF
  if (
    bytes.length >= 11 &&
    (asciiStr(bytes, 0, 6) === 'GIF87a' || asciiStr(bytes, 0, 6) === 'GIF89a')
  ) {
    const width = readUint16LE(bytes, 6);
    const height = readUint16LE(bytes, 8);
    const packed = bytes[10];
    const colorRes = ((packed >> 4) & 0x07) + 1;
    let frameCount = 1;
    try {
      const reader = new GifReaderCtor(bytes);
      frameCount = reader.numFrames();
    } catch {
      frameCount = 1;
    }
    return {
      format: asciiStr(bytes, 0, 6),
      mime: 'image/gif',
      width,
      height,
      aspectRatio: computeAspectRatioLabel(width, height),
      megapixels: computeMegapixels(width, height),
      bitDepth: colorRes,
      channels: 4,
      colorDepthLabel: `8-bit Indexed (<= 256 colors)`,
      hasAlpha: true,
      frameCount,
      notes: `${frameCount} frame(s)`
    };
  }

  // JPEG
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset++;
        continue;
      }
      const marker = bytes[offset + 1];
      if (marker === 0xd9 || marker === 0xda) break;
      if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
        offset += 2;
        continue;
      }
      const segLen = readUint16BE(bytes, offset + 2);
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        if (offset + 9 < bytes.length) {
          const bitDepth = bytes[offset + 4];
          const height = readUint16BE(bytes, offset + 5);
          const width = readUint16BE(bytes, offset + 7);
          const channels = bytes[offset + 9];
          return {
            format: 'JPEG',
            mime: 'image/jpeg',
            width,
            height,
            aspectRatio: computeAspectRatioLabel(width, height),
            megapixels: computeMegapixels(width, height),
            bitDepth,
            channels,
            colorDepthLabel: `${bitDepth * channels}-bit (${bitDepth} bpc · ${channels === 1 ? 'Grayscale' : 'YCbCr'})`,
            hasAlpha: false,
            frameCount: 1,
            notes: `SOF${(marker - 0xc0).toString(16).toUpperCase()} marker parsed`
          };
        }
      }
      offset += 2 + Math.max(2, segLen);
    }
  }

  // WebP
  if (
    bytes.length >= 30 &&
    asciiStr(bytes, 0, 4) === 'RIFF' &&
    asciiStr(bytes, 8, 4) === 'WEBP'
  ) {
    const chunk = asciiStr(bytes, 12, 4);
    let width = 0;
    let height = 0;
    let hasAlpha = false;
    if (chunk === 'VP8X' && bytes.length >= 30) {
      hasAlpha = (bytes[20] & 0x10) !== 0;
      width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
      height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
    } else if (chunk === 'VP8L' && bytes.length >= 25 && bytes[20] === 0x2f) {
      const b0 = bytes[21];
      const b1 = bytes[22];
      const b2 = bytes[23];
      const b3 = bytes[24];
      width = 1 + (((b1 & 0x3f) << 8) | b0);
      height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
      hasAlpha = (b3 & 0x10) !== 0;
    } else if (chunk === 'VP8 ' && bytes.length >= 30) {
      width = readUint16LE(bytes, 26) & 0x3fff;
      height = readUint16LE(bytes, 28) & 0x3fff;
    }
    return {
      format: `WebP (${chunk.trim()})`,
      mime: 'image/webp',
      width,
      height,
      aspectRatio: computeAspectRatioLabel(width, height),
      megapixels: computeMegapixels(width, height),
      bitDepth: 8,
      channels: hasAlpha ? 4 : 3,
      colorDepthLabel: hasAlpha ? '32-bit RGBA' : '24-bit RGB',
      hasAlpha,
      frameCount: 1,
      notes: 'RIFF WEBP header parsed'
    };
  }

  // BMP
  if (bytes.length >= 30 && asciiStr(bytes, 0, 2) === 'BM') {
    const width = Math.abs(readUint32LE(bytes, 18) | 0);
    const rawH = readUint32LE(bytes, 22) | 0;
    const height = Math.abs(rawH);
    const bpp = readUint16LE(bytes, 28);
    return {
      format: 'BMP',
      mime: 'image/bmp',
      width,
      height,
      aspectRatio: computeAspectRatioLabel(width, height),
      megapixels: computeMegapixels(width, height),
      bitDepth: bpp >= 24 ? 8 : bpp,
      channels: bpp === 32 ? 4 : 3,
      colorDepthLabel: `${bpp}-bit BMP`,
      hasAlpha: bpp === 32,
      frameCount: 1,
      notes: 'BITMAPINFOHEADER parsed'
    };
  }

  // ICO
  if (
    bytes.length >= 22 &&
    bytes[0] === 0x00 &&
    bytes[1] === 0x00 &&
    bytes[2] === 0x01 &&
    bytes[3] === 0x00
  ) {
    const entries = parseIcoHeader(bytes);
    const largest = entries.reduce(
      (best, cur) => (cur.width * cur.height > best.width * best.height ? cur : best),
      entries[0] ?? { width: 0, height: 0, bpp: 32 }
    );
    return {
      format: 'ICO',
      mime: 'image/x-icon',
      width: largest.width,
      height: largest.height,
      aspectRatio: computeAspectRatioLabel(largest.width, largest.height),
      megapixels: computeMegapixels(largest.width, largest.height),
      bitDepth: 8,
      channels: 4,
      colorDepthLabel: `${largest.bpp || 32}-bit RGBA`,
      hasAlpha: true,
      frameCount: entries.length,
      notes: `${entries.length} icon size(s): ${entries.map((e) => `${e.width}×${e.height}`).join(', ')}`
    };
  }

  // AVIF (ISOBMFF ftyp + ispe box scan)
  if (bytes.length >= 12 && asciiStr(bytes, 4, 4) === 'ftyp') {
    const brand = asciiStr(bytes, 8, 4);
    if (brand === 'avif' || brand === 'avis' || brand === 'mif1') {
      let width = 0;
      let height = 0;
      for (let i = 0; i + 16 < bytes.length; i++) {
        if (
          bytes[i] === 0x69 &&
          bytes[i + 1] === 0x73 &&
          bytes[i + 2] === 0x70 &&
          bytes[i + 3] === 0x65
        ) {
          width = readUint32BE(bytes, i + 8);
          height = readUint32BE(bytes, i + 12);
          break;
        }
      }
      return {
        format: 'AVIF',
        mime: 'image/avif',
        width,
        height,
        aspectRatio: computeAspectRatioLabel(width, height),
        megapixels: computeMegapixels(width, height),
        bitDepth: 8,
        channels: 4,
        colorDepthLabel: '8/10-bit AVIF',
        hasAlpha: true,
        frameCount: 1,
        notes: `ISOBMFF brand "${brand}"`
      };
    }
  }

  // SVG heuristic
  const textHead = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, 2048));
  if (/<svg[\s>]/i.test(textHead)) {
    const vbMatch = textHead.match(/viewBox\s*=\s*["']\s*[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
    const wMatch = textHead.match(/\bwidth\s*=\s*["']\s*([\d.]+)/i);
    const hMatch = textHead.match(/\bheight\s*=\s*["']\s*([\d.]+)/i);
    const width = Math.round(Number(wMatch?.[1] ?? vbMatch?.[1] ?? 0));
    const height = Math.round(Number(hMatch?.[1] ?? vbMatch?.[2] ?? 0));
    return {
      format: 'SVG',
      mime: 'image/svg+xml',
      width,
      height,
      aspectRatio: computeAspectRatioLabel(width, height),
      megapixels: computeMegapixels(width, height),
      bitDepth: null,
      channels: null,
      colorDepthLabel: 'Vector (Resolution Independent)',
      hasAlpha: true,
      frameCount: 1,
      notes: fileName ? `SVG markup (${fileName})` : 'SVG vector markup'
    };
  }

  return {
    format: mimeHint ? mimeHint.replace('image/', '').toUpperCase() : 'Image',
    mime: mimeHint || 'application/octet-stream',
    width: 0,
    height: 0,
    aspectRatio: '—',
    megapixels: '0.00 MP',
    bitDepth: null,
    channels: null,
    colorDepthLabel: 'Decoded via browser canvas',
    hasAlpha: false,
    frameCount: 1,
    notes: 'Fallback metadata'
  };
}

export function encodeBmpRgba(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number): Uint8Array {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const pixelDataSize = w * h * 4;
  const headerSize = 14 + 40;
  const totalSize = headerSize + pixelDataSize;
  const out = new Uint8Array(totalSize);
  const view = new DataView(out.buffer);

  // BITMAPFILEHEADER
  out[0] = 0x42; // 'B'
  out[1] = 0x4d; // 'M'
  view.setUint32(2, totalSize, true);
  view.setUint32(10, headerSize, true);

  // BITMAPINFOHEADER
  view.setUint32(14, 40, true);
  view.setInt32(18, w, true);
  view.setInt32(22, -h, true); // top-down
  view.setUint16(26, 1, true);
  view.setUint16(28, 32, true); // 32-bit BGRA
  view.setUint32(30, 0, true); // BI_RGB
  view.setUint32(34, pixelDataSize, true);

  let dst = headerSize;
  for (let i = 0; i < w * h * 4; i += 4) {
    out[dst++] = rgba[i + 2]; // B
    out[dst++] = rgba[i + 1]; // G
    out[dst++] = rgba[i];     // R
    out[dst++] = rgba[i + 3]; // A
  }
  return out;
}

export function decodeBmpToRgba(bytes: Uint8Array): { width: number; height: number; rgba: Uint8ClampedArray } {
  if (bytes.length < 54 || bytes[0] !== 0x42 || bytes[1] !== 0x4d) {
    throw new Error('Invalid BMP signature');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const pixelOffset = view.getUint32(10, true);
  const width = Math.abs(view.getInt32(18, true));
  const rawHeight = view.getInt32(22, true);
  const topDown = rawHeight < 0;
  const height = Math.abs(rawHeight);
  const bpp = view.getUint16(28, true);
  const compression = view.getUint32(30, true);
  if (compression !== 0 && compression !== 3) {
    throw new Error(`Unsupported BMP compression (${compression})`);
  }
  if (bpp !== 24 && bpp !== 32) {
    throw new Error(`Unsupported BMP bit depth (${bpp}-bit)`);
  }

  const rgba = new Uint8ClampedArray(width * height * 4);
  const bytesPerPixel = bpp / 8;
  const rowStride = Math.floor((bpp * width + 31) / 32) * 4;

  for (let y = 0; y < height; y++) {
    const srcRow = topDown ? y : height - 1 - y;
    const rowStart = pixelOffset + srcRow * rowStride;
    for (let x = 0; x < width; x++) {
      const si = rowStart + x * bytesPerPixel;
      const di = (y * width + x) * 4;
      if (si + bytesPerPixel > bytes.length) continue;
      rgba[di] = bytes[si + 2];     // R
      rgba[di + 1] = bytes[si + 1]; // G
      rgba[di + 2] = bytes[si];     // B
      rgba[di + 3] = bpp === 32 ? bytes[si + 3] : 255;
    }
  }
  return { width, height, rgba };
}

export function encodeIcoFromPngEntries(
  entries: ReadonlyArray<{ width: number; height: number; pngBytes: Uint8Array }>
): Uint8Array {
  if (entries.length === 0) {
    throw new Error('At least one PNG entry is required to build an ICO file');
  }
  const dirHeaderSize = 6 + entries.length * 16;
  const totalPayload = entries.reduce((sum, e) => sum + e.pngBytes.length, 0);
  const out = new Uint8Array(dirHeaderSize + totalPayload);
  const view = new DataView(out.buffer);

  // ICONDIR header
  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type 1 = ICO
  view.setUint16(4, entries.length, true);

  let dataOffset = dirHeaderSize;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const headerOff = 6 + i * 16;
    const w = Math.max(1, Math.min(256, Math.round(entry.width)));
    const h = Math.max(1, Math.min(256, Math.round(entry.height)));
    out[headerOff] = w >= 256 ? 0 : w;
    out[headerOff + 1] = h >= 256 ? 0 : h;
    out[headerOff + 2] = 0; // color palette count (0 = >=256 colors)
    out[headerOff + 3] = 0; // reserved
    view.setUint16(headerOff + 4, 1, true); // color planes
    view.setUint16(headerOff + 6, 32, true); // bits per pixel
    view.setUint32(headerOff + 8, entry.pngBytes.length, true);
    view.setUint32(headerOff + 12, dataOffset, true);

    out.set(entry.pngBytes, dataOffset);
    dataOffset += entry.pngBytes.length;
  }
  return out;
}

export function parseIcoHeader(bytes: Uint8Array): ParsedIcoEntry[] {
  if (bytes.length < 6) return [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const reserved = view.getUint16(0, true);
  const type = view.getUint16(2, true);
  const count = view.getUint16(4, true);
  if (reserved !== 0 || type !== 1 || count === 0) return [];
  const entries: ParsedIcoEntry[] = [];
  for (let i = 0; i < count; i++) {
    const off = 6 + i * 16;
    if (off + 16 > bytes.length) break;
    const w = bytes[off] === 0 ? 256 : bytes[off];
    const h = bytes[off + 1] === 0 ? 256 : bytes[off + 1];
    const colorCount = bytes[off + 2];
    const planes = view.getUint16(off + 4, true);
    const bpp = view.getUint16(off + 6, true);
    const size = view.getUint32(off + 8, true);
    const offset = view.getUint32(off + 12, true);
    const isPngPayload =
      offset + 4 <= bytes.length &&
      bytes[offset] === 0x89 &&
      bytes[offset + 1] === 0x50 &&
      bytes[offset + 2] === 0x4e &&
      bytes[offset + 3] === 0x47;
    entries.push({ width: w, height: h, colorCount, planes, bpp, size, offset, isPngPayload });
  }
  return entries;
}

export function encodePngWithUpng(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  colors = 0
): Uint8Array {
  const copy = new Uint8Array(rgba.byteLength);
  copy.set(rgba);
  const cnum = colors <= 0 ? 0 : Math.max(2, Math.min(256, Math.round(colors)));
  const buf = upngApi.encode([copy.buffer], width, height, cnum);
  return new Uint8Array(buf);
}

export function decodePngWithUpng(pngBytes: Uint8Array): {
  width: number;
  height: number;
  depth: number;
  ctype: number;
  rgba: Uint8Array;
} {
  const copy = new Uint8Array(pngBytes.byteLength);
  copy.set(pngBytes);
  const decoded = upngApi.decode(copy.buffer);
  const frames = upngApi.toRGBA8(decoded);
  const rgba = new Uint8Array(frames[0] ?? new ArrayBuffer(0));
  return {
    width: decoded.width,
    height: decoded.height,
    depth: decoded.depth,
    ctype: decoded.ctype,
    rgba
  };
}

export function encodeAnimatedGif(
  frames: ReadonlyArray<GifFrameInput>,
  options: GifEncodeOptions = {}
): Uint8Array {
  if (frames.length === 0) {
    throw new Error('At least one frame is required to encode a GIF');
  }
  const maxColors = Math.max(2, Math.min(256, Math.round(options.maxColors ?? 256)));
  const repeat = options.repeat ?? 0;
  const transparent = Boolean(options.transparent);
  const format = transparent ? 'rgba4444' : 'rgb565';
  const gif = GIFEncoder();

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const palette = quantize(f.rgba, maxColors, {
      format,
      oneBitAlpha: transparent
    });
    const index = applyPalette(f.rgba, palette, format);
    let transparentIndex = 0;
    let hasTransparent = false;
    if (transparent) {
      for (let p = 0; p < palette.length; p++) {
        if ((palette[p][3] ?? 255) < 128) {
          transparentIndex = p;
          hasTransparent = true;
          break;
        }
      }
    }
    gif.writeFrame(index, f.width, f.height, {
      palette,
      delay: Math.max(20, Math.round(f.delayMs ?? 250)),
      repeat: i === 0 ? repeat : undefined,
      transparent: hasTransparent,
      transparentIndex
    });
  }
  gif.finish();
  return gif.bytes();
}

export function decodeGifFrames(gifBytes: Uint8Array): DecodedGifResult {
  const reader = new GifReaderCtor(gifBytes);
  const width = reader.width;
  const height = reader.height;
  const numFrames = reader.numFrames();
  const loopCount = reader.loopCount() ?? 0;
  const frames: DecodedGifFrame[] = [];

  const canvasPixels = new Uint8ClampedArray(width * height * 4);
  let previousSnapshot: Uint8ClampedArray | null = null;

  for (let i = 0; i < numFrames; i++) {
    const info = reader.frameInfo(i);
    if (info.disposal === 3) {
      previousSnapshot = new Uint8ClampedArray(canvasPixels);
    }
    const frameBlit = new Uint8Array(width * height * 4);
    reader.decodeAndBlitFrameRGBA(i, frameBlit);

    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        const px = info.x + x;
        const py = info.y + y;
        if (px < 0 || py < 0 || px >= width || py >= height) continue;
        const idx = (py * width + px) * 4;
        const a = frameBlit[idx + 3];
        if (a > 0) {
          canvasPixels[idx] = frameBlit[idx];
          canvasPixels[idx + 1] = frameBlit[idx + 1];
          canvasPixels[idx + 2] = frameBlit[idx + 2];
          canvasPixels[idx + 3] = a;
        }
      }
    }

    frames.push({
      index: i,
      width,
      height,
      delayMs: Math.max(20, (info.delay || 10) * 10),
      rgba: new Uint8ClampedArray(canvasPixels)
    });

    if (info.disposal === 2) {
      for (let y = 0; y < info.height; y++) {
        for (let x = 0; x < info.width; x++) {
          const px = info.x + x;
          const py = info.y + y;
          if (px < 0 || py < 0 || px >= width || py >= height) continue;
          const idx = (py * width + px) * 4;
          canvasPixels[idx] = 0;
          canvasPixels[idx + 1] = 0;
          canvasPixels[idx + 2] = 0;
          canvasPixels[idx + 3] = 0;
        }
      }
    } else if (info.disposal === 3 && previousSnapshot) {
      canvasPixels.set(previousSnapshot);
    }
  }

  return { width, height, loopCount, frames };
}

export function createImagesZip(
  entries: ReadonlyArray<{ path: string; data: Uint8Array }>,
  level: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 = 6
): Uint8Array {
  const tree: Zippable = {};
  const seen = new Set<string>();
  for (const entry of entries) {
    let cleanPath = entry.path.replace(/^\/+/, '') || 'image.png';
    if (seen.has(cleanPath)) {
      const dot = cleanPath.lastIndexOf('.');
      const stem = dot > 0 ? cleanPath.slice(0, dot) : cleanPath;
      const ext = dot > 0 ? cleanPath.slice(dot) : '';
      let n = 2;
      while (seen.has(`${stem}-${n}${ext}`)) n++;
      cleanPath = `${stem}-${n}${ext}`;
    }
    seen.add(cleanPath);
    tree[cleanPath] = [entry.data, { level }];
  }
  return zipSync(tree);
}

export function computeResizeDimensions(
  srcWidth: number,
  srcHeight: number,
  options: ResizeCalcOptions
): { width: number; height: number } {
  const sw = Math.max(1, Math.round(srcWidth));
  const sh = Math.max(1, Math.round(srcHeight));
  const ratio = sw / sh;
  const reqW = Math.max(1, Math.round(options.width ?? sw));
  const reqH = Math.max(1, Math.round(options.height ?? sh));

  switch (options.mode) {
    case 'percent': {
      const scale = Math.max(1, options.percent ?? 100) / 100;
      return {
        width: Math.max(1, Math.round(sw * scale)),
        height: Math.max(1, Math.round(sh * scale))
      };
    }
    case 'width':
      return {
        width: reqW,
        height: Math.max(1, Math.round(reqW / ratio))
      };
    case 'height':
      return {
        width: Math.max(1, Math.round(reqH * ratio)),
        height: reqH
      };
    case 'fit': {
      const s = Math.min(reqW / sw, reqH / sh);
      return {
        width: Math.max(1, Math.round(sw * s)),
        height: Math.max(1, Math.round(sh * s))
      };
    }
    case 'cover': {
      const s = Math.max(reqW / sw, reqH / sh);
      return {
        width: Math.max(1, Math.round(sw * s)),
        height: Math.max(1, Math.round(sh * s))
      };
    }
    case 'exact':
    default:
      if (options.keepAspect) {
        return {
          width: reqW,
          height: Math.max(1, Math.round(reqW / ratio))
        };
      }
      return { width: reqW, height: reqH };
  }
}

export function computeSplitGrid(
  width: number,
  height: number,
  rows: number,
  cols: number,
  stem = 'tile',
  ext = 'png'
): SplitGridTile[] {
  const rCount = Math.max(1, Math.min(20, Math.round(rows)));
  const cCount = Math.max(1, Math.min(20, Math.round(cols)));
  const W = Math.max(1, Math.round(width));
  const H = Math.max(1, Math.round(height));
  const tiles: SplitGridTile[] = [];
  let idx = 0;

  for (let r = 0; r < rCount; r++) {
    const y0 = Math.round((r * H) / rCount);
    const y1 = Math.round(((r + 1) * H) / rCount);
    for (let c = 0; c < cCount; c++) {
      const x0 = Math.round((c * W) / cCount);
      const x1 = Math.round(((c + 1) * W) / cCount);
      const tw = Math.max(1, x1 - x0);
      const th = Math.max(1, y1 - y0);
      tiles.push({
        index: idx++,
        row: r + 1,
        col: c + 1,
        x: x0,
        y: y0,
        width: tw,
        height: th,
        filename: `${stem}_r${r + 1}_c${c + 1}.${ext}`
      });
    }
  }
  return tiles;
}

export function computeSpriteSheetLayout(
  items: ReadonlyArray<{ name: string; width: number; height: number }>,
  options: { mode: 'horizontal' | 'vertical' | 'grid'; columns?: number; padding?: number }
): SpriteSheetLayoutResult {
  const pad = Math.max(0, Math.round(options.padding ?? 0));
  if (items.length === 0) {
    return { width: 0, height: 0, placements: [], cssText: '', jsonText: '[]' };
  }

  const placements: SpriteSheetPlacement[] = [];
  let totalWidth = 0;
  let totalHeight = 0;

  if (options.mode === 'horizontal') {
    let cursorX = pad;
    let maxH = 0;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      placements.push({ index: i, name: it.name, x: cursorX, y: pad, width: it.width, height: it.height });
      cursorX += it.width + pad;
      if (it.height > maxH) maxH = it.height;
    }
    totalWidth = Math.max(1, cursorX);
    totalHeight = Math.max(1, maxH + pad * 2);
  } else if (options.mode === 'vertical') {
    let cursorY = pad;
    let maxW = 0;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      placements.push({ index: i, name: it.name, x: pad, y: cursorY, width: it.width, height: it.height });
      cursorY += it.height + pad;
      if (it.width > maxW) maxW = it.width;
    }
    totalWidth = Math.max(1, maxW + pad * 2);
    totalHeight = Math.max(1, cursorY);
  } else {
    const cols = Math.max(1, Math.round(options.columns ?? Math.ceil(Math.sqrt(items.length))));
    const rows = Math.ceil(items.length / cols);
    const colWidths = new Array<number>(cols).fill(0);
    const rowHeights = new Array<number>(rows).fill(0);

    for (let i = 0; i < items.length; i++) {
      const c = i % cols;
      const r = Math.floor(i / cols);
      if (items[i].width > colWidths[c]) colWidths[c] = items[i].width;
      if (items[i].height > rowHeights[r]) rowHeights[r] = items[i].height;
    }

    const colOffsets = new Array<number>(cols).fill(pad);
    for (let c = 1; c < cols; c++) {
      colOffsets[c] = colOffsets[c - 1] + colWidths[c - 1] + pad;
    }
    const rowOffsets = new Array<number>(rows).fill(pad);
    for (let r = 1; r < rows; r++) {
      rowOffsets[r] = rowOffsets[r - 1] + rowHeights[r - 1] + pad;
    }

    for (let i = 0; i < items.length; i++) {
      const c = i % cols;
      const r = Math.floor(i / cols);
      placements.push({
        index: i,
        name: items[i].name,
        x: colOffsets[c],
        y: rowOffsets[r],
        width: items[i].width,
        height: items[i].height
      });
    }
    totalWidth = Math.max(1, colOffsets[cols - 1] + colWidths[cols - 1] + pad);
    totalHeight = Math.max(1, rowOffsets[rows - 1] + rowHeights[rows - 1] + pad);
  }

  const cssLines = [
    `.sprite { background-image: url("sprite-sheet.png"); background-repeat: no-repeat; display: inline-block; }`
  ];
  for (const p of placements) {
    const cls = p.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || `item-${p.index}`;
    cssLines.push(
      `.sprite-${cls} { width: ${p.width}px; height: ${p.height}px; background-position: -${p.x}px -${p.y}px; }`
    );
  }

  return {
    width: totalWidth,
    height: totalHeight,
    placements,
    cssText: cssLines.join('\n'),
    jsonText: JSON.stringify({ width: totalWidth, height: totalHeight, frames: placements }, null, 2)
  };
}

// Browser Canvas operations

export async function readBlobBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    return new Uint8Array(await blob.arrayBuffer());
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(new Uint8Array(reader.result));
      } else {
        resolve(new Uint8Array(0));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file bytes'));
    reader.readAsArrayBuffer(blob);
  });
}

export async function decodeImageFileToCanvas(file: File | Blob): Promise<{
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
}> {
  const probe = document.createElement('canvas');
  if (!probe.getContext('2d')) {
    throw new Error('Canvas 2D context unavailable');
  }
  const bytes = await readBlobBytes(file);
  // Handle BMP directly if needed or as reliable fallback
  if (bytes.length >= 54 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    try {
      const decoded = decodeBmpToRgba(bytes);
      const canvas = document.createElement('canvas');
      canvas.width = decoded.width;
      canvas.height = decoded.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const imgData = new ImageData(new Uint8ClampedArray(decoded.rgba), decoded.width, decoded.height);
        ctx.putImageData(imgData, 0, 0);
        return { canvas, width: decoded.width, height: decoded.height };
      }
    } catch {
      // Fall through to native browser image decoder
    }
  }

  const blobUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image in this browser'));
      el.src = blobUrl;
    });
    const width = Math.max(1, img.naturalWidth || img.width || 1);
    const height = Math.max(1, img.naturalHeight || img.height || 1);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, width, height);
    }
    return { canvas, width, height };
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export function renderTransformedCanvas(
  source: HTMLCanvasElement,
  options: CanvasTransformOptions
): HTMLCanvasElement {
  // 1. Crop stage
  const crop = options.crop;
  const cx = crop ? Math.max(0, Math.min(source.width - 1, Math.round(crop.x))) : 0;
  const cy = crop ? Math.max(0, Math.min(source.height - 1, Math.round(crop.y))) : 0;
  const cw = crop ? Math.max(1, Math.min(source.width - cx, Math.round(crop.width))) : source.width;
  const ch = crop ? Math.max(1, Math.min(source.height - cy, Math.round(crop.height))) : source.height;

  const cropped = document.createElement('canvas');
  cropped.width = cw;
  cropped.height = ch;
  const cropCtx = cropped.getContext('2d');
  cropCtx?.drawImage(source, cx, cy, cw, ch, 0, 0, cw, ch);

  // 2. Resize stage
  const rw = options.resize ? Math.max(1, Math.round(options.resize.width)) : cw;
  const rh = options.resize ? Math.max(1, Math.round(options.resize.height)) : ch;
  const resized = document.createElement('canvas');
  resized.width = rw;
  resized.height = rh;
  const rCtx = resized.getContext('2d');
  if (rCtx) {
    rCtx.imageSmoothingEnabled = true;
    rCtx.imageSmoothingQuality = 'high';
    rCtx.drawImage(cropped, 0, 0, rw, rh);
  }

  // 3. Rotate + Flip stage
  const deg = options.rotateDeg ?? 0;
  const rad = (deg * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));
  const outW = deg === 0 ? rw : Math.max(1, Math.round(rw * absCos + rh * absSin));
  const outH = deg === 0 ? rh : Math.max(1, Math.round(rw * absSin + rh * absCos));

  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  if (options.backgroundColor) {
    ctx.fillStyle = options.backgroundColor;
    ctx.fillRect(0, 0, outW, outH);
  }

  ctx.save();
  if (options.circleCrop) {
    const r = Math.min(outW, outH) / 2;
    ctx.beginPath();
    ctx.arc(outW / 2, outH / 2, r, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
  } else if (options.cornerRadiusPx && options.cornerRadiusPx > 0) {
    const r = Math.min(options.cornerRadiusPx, outW / 2, outH / 2);
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(outW - r, 0);
    ctx.quadraticCurveTo(outW, 0, outW, r);
    ctx.lineTo(outW, outH - r);
    ctx.quadraticCurveTo(outW, outH, outW - r, outH);
    ctx.lineTo(r, outH);
    ctx.quadraticCurveTo(0, outH, 0, outH - r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();
    ctx.clip();
  }

  ctx.translate(outW / 2, outH / 2);
  if (deg !== 0) ctx.rotate(rad);
  ctx.scale(options.flipH ? -1 : 1, options.flipV ? -1 : 1);
  ctx.drawImage(resized, -rw / 2, -rh / 2);
  ctx.restore();

  return out;
}

export async function encodeCanvasToFormat(
  canvas: HTMLCanvasElement,
  options: EncodeImageOptions
): Promise<{ bytes: Uint8Array; mime: string; actualFormat: string }> {
  if (options.format === 'png' && options.pngQuantizeColors && options.pngQuantizeColors > 0) {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const bytes = encodePngWithUpng(imgData.data, canvas.width, canvas.height, options.pngQuantizeColors);
      return { bytes, mime: 'image/png', actualFormat: 'png' };
    }
  }

  let targetCanvas = canvas;
  const targetMime = formatToMime(options.format);

  // JPEG has no alpha channel: composite onto background color
  if (options.format === 'jpg') {
    const flat = document.createElement('canvas');
    flat.width = canvas.width;
    flat.height = canvas.height;
    const fctx = flat.getContext('2d');
    if (fctx) {
      fctx.fillStyle = options.backgroundColor || '#ffffff';
      fctx.fillRect(0, 0, flat.width, flat.height);
      fctx.drawImage(canvas, 0, 0);
    }
    targetCanvas = flat;
  }

  const quality = Math.max(0.05, Math.min(1, options.quality ?? 0.9));
  const blob = await new Promise<Blob | null>((resolve) => {
    targetCanvas.toBlob((b) => resolve(b), targetMime, quality);
  });

  if (blob && blob.size > 0) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const actualExt = mimeToExtension(blob.type || targetMime);
    return {
      bytes,
      mime: blob.type || targetMime,
      actualFormat: actualExt
    };
  }

  // Fallback to PNG if requested encoder (e.g., AVIF in older headless browser) returned null
  const pngBlob = await new Promise<Blob>((resolve) => {
    targetCanvas.toBlob((b) => resolve(b ?? new Blob()), 'image/png');
  });
  const bytes = new Uint8Array(await pngBlob.arrayBuffer());
  return { bytes, mime: 'image/png', actualFormat: 'png' };
}

export async function buildMultiSizeIcoFromCanvas(
  source: HTMLCanvasElement,
  sizes: ReadonlyArray<number> = ICO_DEFAULT_SIZES
): Promise<{
  bytes: Uint8Array;
  previews: Array<{ size: number; dataUrl: string; byteLength: number }>;
}> {
  const validSizes = [...new Set(sizes.map((s) => Math.max(8, Math.min(256, Math.round(s)))))].sort(
    (a, b) => a - b
  );
  const entries: Array<{ width: number; height: number; pngBytes: Uint8Array }> = [];
  const previews: Array<{ size: number; dataUrl: string; byteLength: number }> = [];

  for (const size of validSizes) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      const scale = Math.min(size / source.width, size / source.height);
      const dw = Math.max(1, Math.round(source.width * scale));
      const dh = Math.max(1, Math.round(source.height * scale));
      const dx = Math.round((size - dw) / 2);
      const dy = Math.round((size - dh) / 2);
      ctx.drawImage(source, dx, dy, dw, dh);
    }
    const blob = await new Promise<Blob>((resolve) => {
      c.toBlob((b) => resolve(b ?? new Blob()), 'image/png');
    });
    const pngBytes = new Uint8Array(await blob.arrayBuffer());
    entries.push({ width: size, height: size, pngBytes });
    previews.push({
      size,
      dataUrl: c.toDataURL('image/png'),
      byteLength: pngBytes.length
    });
  }

  return {
    bytes: encodeIcoFromPngEntries(entries),
    previews
  };
}

export function generateSampleCanvas(
  width = 480,
  height = 320,
  variant: 'poster' | 'alpha' | 'grid' | 'frame' = 'poster',
  frameIndex = 0
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  if (variant === 'alpha') {
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#5b7cfa';
    ctx.beginPath();
    ctx.roundRect?.(24, 24, width - 48, height - 48, 28);
    if (!ctx.roundRect) ctx.rect(24, 24, width - 48, height - 48);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#111111';
    ctx.stroke();
  } else if (variant === 'frame') {
    const palette = ['#ffd84d', '#6ee7b7', '#7fd8ff', '#ff5c8a'];
    ctx.fillStyle = palette[frameIndex % palette.length];
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#111111';
    ctx.fillRect(24 + frameIndex * 40, height / 2 - 36, 72, 72);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(`F${frameIndex + 1}`, 42 + frameIndex * 40, height / 2 + 10);
    return canvas;
  } else {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#ffd84d');
    grad.addColorStop(0.55, '#7fd8ff');
    grad.addColorStop(1, '#6ee7b7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = 'rgba(17, 17, 17, 0.08)';
    for (let x = 0; x < width; x += 40) {
      ctx.fillRect(x, 0, 1, height);
    }
    for (let y = 0; y < height; y += 40) {
      ctx.fillRect(0, y, width, 1);
    }

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 4;
    ctx.fillRect(36, 36, width - 72, height - 72);
    ctx.strokeRect(36, 36, width - 72, height - 72);
  }

  ctx.fillStyle = '#111111';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText('JELLYKIT SAMPLE', 56, Math.round(height * 0.45));
  ctx.font = 'bold 16px monospace';
  ctx.fillText(`${width}×${height} · LOCAL CANVAS`, 56, Math.round(height * 0.62));
  return canvas;
}

export async function generateSampleImageFile(
  variant: 'png' | 'jpg' | 'webp' | 'bmp' | 'gif' | 'alpha' = 'png'
): Promise<File> {
  if (variant === 'gif') {
    const frames: GifFrameInput[] = [];
    for (let i = 0; i < 3; i++) {
      const c = generateSampleCanvas(240, 160, 'frame', i);
      const ctx = c.getContext('2d');
      const rgba = ctx ? ctx.getImageData(0, 0, 240, 160).data : new Uint8ClampedArray(240 * 160 * 4);
      frames.push({ rgba, width: 240, height: 160, delayMs: 300 });
    }
    const gifBytes = encodeAnimatedGif(frames, { repeat: 0, maxColors: 64 });
    const copy = new Uint8Array(gifBytes.byteLength);
    copy.set(gifBytes);
    return new File([copy.buffer], 'sample-animation.gif', { type: 'image/gif' });
  }

  const canvas = generateSampleCanvas(480, 320, variant === 'alpha' ? 'alpha' : 'poster');
  if (variant === 'bmp') {
    const ctx = canvas.getContext('2d');
    const rgba = ctx ? ctx.getImageData(0, 0, 480, 320).data : new Uint8ClampedArray(480 * 320 * 4);
    const bmpBytes = encodeBmpRgba(rgba, 480, 320);
    const copy = new Uint8Array(bmpBytes.byteLength);
    copy.set(bmpBytes);
    return new File([copy.buffer], 'sample.bmp', { type: 'image/bmp' });
  }

  const mime =
    variant === 'jpg' ? 'image/jpeg' : variant === 'webp' ? 'image/webp' : 'image/png';
  const ext = variant === 'jpg' ? 'jpg' : variant === 'webp' ? 'webp' : 'png';
  const blob = await new Promise<Blob>((resolve) => {
    canvas.toBlob((b) => resolve(b ?? new Blob()), mime, 0.92);
  });
  return new File([blob], `sample.${ext}`, { type: blob.type || mime });
}
