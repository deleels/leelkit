import { zlibSync } from 'fflate';
import { concatBytes } from './pdf-objects';

// Builds PNG files for oxipng and reads its output back as PDF image data.
// A PNG IDAT stream is a zlib stream of PNG-filtered rows, which is exactly what PDF's
// FlateDecode with /Predictor 15 expects, so the optimized data is used without re-encoding.

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(parts: Uint8Array[]): number {
  let c = 0xffffffff;
  for (const p of parts) for (let i = 0; i < p.length; i++) c = CRC[(c ^ p[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const t = new Uint8Array([type.charCodeAt(0), type.charCodeAt(1), type.charCodeAt(2), type.charCodeAt(3)]);
  const head = new Uint8Array(4);
  new DataView(head.buffer).setUint32(0, data.length);
  const crc = new Uint8Array(4);
  new DataView(crc.buffer).setUint32(0, crc32([t, data]));
  return concatBytes([head, t, data, crc]);
}

/** Encodes 8-bit gray (1), RGB (3) or palette (indices + palette) samples as a quick PNG. */
export function encodePng(width: number, height: number, channels: 1 | 3, data: Uint8Array, palette?: Uint8Array): Uint8Array {
  const rowLen = width * (palette ? 1 : channels);
  const raw = new Uint8Array((rowLen + 1) * height);
  for (let y = 0; y < height; y++) raw.set(data.subarray(y * rowLen, y * rowLen + rowLen), y * (rowLen + 1) + 1);
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, width);
  v.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = palette ? 3 : channels === 3 ? 2 : 0;
  const parts = [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr)];
  if (palette) parts.push(chunk('PLTE', palette));
  parts.push(chunk('IDAT', zlibSync(raw, { level: 1 })), chunk('IEND', new Uint8Array(0)));
  return concatBytes(parts);
}

export interface PngParts {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  palette: Uint8Array | null;
  hasTransparency: boolean;
  /** Concatenated IDAT data: a zlib stream of filtered rows. */
  idat: Uint8Array;
  interlaced: boolean;
}

export function parsePng(png: Uint8Array): PngParts | null {
  if (png.length < 33 || png[0] !== 0x89 || png[1] !== 0x50) return null;
  const v = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let o = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0, interlaced = false;
  let palette: Uint8Array | null = null;
  let hasTransparency = false;
  const idat: Uint8Array[] = [];
  while (o + 8 <= png.length) {
    const len = v.getUint32(o);
    const type = String.fromCharCode(png[o + 4], png[o + 5], png[o + 6], png[o + 7]);
    const data = png.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') {
      width = v.getUint32(o + 8);
      height = v.getUint32(o + 12);
      bitDepth = png[o + 16];
      colorType = png[o + 17];
      interlaced = png[o + 20] !== 0;
    } else if (type === 'PLTE') palette = data.slice();
    else if (type === 'tRNS') hasTransparency = true;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    o += 12 + len;
  }
  if (!width || !idat.length) return null;
  return { width, height, bitDepth, colorType, palette, hasTransparency, idat: concatBytes(idat), interlaced };
}
