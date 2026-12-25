import { exifWithOnly, isExifSegment, jpegOrientation, jpegParts, jpegSegmentWithOnly, orientationInExif } from './photo-orientation';
import { makePngChunk } from './png-chunk';

export interface StripMetadataResult {
  cleaned: Uint8Array;
  format: 'png' | 'jpeg' | 'unknown';
  removedChunks: string[];
  originalBytes: number;
  cleanedBytes: number;
}

const sameBytes = (first: Uint8Array, second: Uint8Array) => first.length === second.length && first.every((value, n) => value === second[n]);

export function stripJpegMetadata(bytes: Uint8Array): StripMetadataResult {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return {
      cleaned: bytes,
      format: 'unknown',
      removedChunks: [],
      originalBytes: bytes.length,
      cleanedBytes: bytes.length
    };
  }
  const orientation = jpegOrientation(bytes);
  const upright = orientation === 1 ? new Uint8Array() : jpegSegmentWithOnly(orientation);
  const chunks: Uint8Array[] = [bytes.slice(0, 2)];
  const removedChunks: string[] = [];
  let end = 2;
  let placed = false;

  for (const { marker, part } of jpegParts(bytes)) {
    end = part.byteOffset - bytes.byteOffset + part.length;
    const name = String.fromCharCode(...part.subarray(4, 15));
    const isColour = (marker === 0xe2 && name === 'ICC_PROFILE') || (marker === 0xee && name.startsWith('Adobe'));
    const isDetail = ((marker >= 0xe1 && marker <= 0xef) || marker === 0xfe) && !isColour;
    if (!placed && marker !== 0xe0) {
      chunks.push(upright);
      placed = true;
    }
    if (marker === 0xe0) {
      if (name.startsWith('JFIF')) chunks.push(new Uint8Array([0xff, 0xe0, 0, 16, ...part.subarray(4, 16), 0, 0]));
      if (!name.startsWith('JFIF') || part.length > 18) removedChunks.push('APP0');
    } else if (!isDetail) chunks.push(part);
    else if (!(isExifSegment(part) && sameBytes(part, upright))) removedChunks.push(marker === 0xfe ? 'COM' : `APP${marker - 0xe0}`);
  }
  if (end < bytes.length) removedChunks.push('TRAILER');

  const totalLen = chunks.reduce((s, c) => s + c.length, 0);
  const cleaned = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of chunks) {
    cleaned.set(c, pos);
    pos += c.length;
  }

  return {
    cleaned,
    format: 'jpeg',
    removedChunks,
    originalBytes: bytes.length,
    cleanedBytes: cleaned.length
  };
}

const PNG_LOOK = new Set(['tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'cICP', 'mDCV', 'cLLI', 'sBIT', 'bKGD', 'hIST', 'pHYs', 'sPLT', 'acTL', 'fcTL', 'fdAT']);

export function stripPngMetadata(bytes: Uint8Array): StripMetadataResult {
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47;
  if (!isPng) {
    return {
      cleaned: bytes,
      format: 'unknown',
      removedChunks: [],
      originalBytes: bytes.length,
      cleanedBytes: bytes.length
    };
  }

  const kept: Uint8Array[] = [bytes.slice(0, 8)];
  const removedChunks: string[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;

  while (offset + 12 <= bytes.length) {
    const len = view.getUint32(offset, false);
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7]
    );
    const end = Math.min(bytes.length, offset + 12 + len);
    const part = bytes.slice(offset, end);
    const orientation = type === 'eXIf' ? orientationInExif(part.subarray(8, -4)) : 1;
    const upright = orientation === 1 ? null : makePngChunk(type, exifWithOnly(orientation));
    if (upright) kept.push(upright);
    if (type[0] === type[0].toUpperCase() || PNG_LOOK.has(type)) kept.push(part);
    else if (!upright || !sameBytes(part, upright)) removedChunks.push(type);
    offset = end;
    if (type === 'IEND') break;
  }
  if (offset < bytes.length) removedChunks.push('TRAILER');

  const totalLen = kept.reduce((s, c) => s + c.length, 0);
  const cleaned = new Uint8Array(totalLen);
  let pos = 0;
  for (const c of kept) {
    cleaned.set(c, pos);
    pos += c.length;
  }

  return {
    cleaned,
    format: 'png',
    removedChunks,
    originalBytes: bytes.length,
    cleanedBytes: cleaned.length
  };
}

export function stripBinaryMetadata(bytes: Uint8Array): StripMetadataResult {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    return stripJpegMetadata(bytes);
  }
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return stripPngMetadata(bytes);
  }
  return {
    cleaned: bytes,
    format: 'unknown',
    removedChunks: [],
    originalBytes: bytes.length,
    cleanedBytes: bytes.length
  };
}
