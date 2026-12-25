export type Orientation = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

const ORIENTATION_TAG = 0x0112;
const EXIF_NAME = [0x45, 0x78, 0x69, 0x66, 0, 0];

export function orientationInExif(tiff: Uint8Array): Orientation {
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  if (tiff.length < 14) return 1;
  const little = view.getUint16(0) === 0x4949;
  const start = view.getUint32(4, little);
  if (start + 2 > tiff.length) return 1;
  const count = view.getUint16(start, little);
  for (let n = 0; n < count; n++) {
    const entry = start + 2 + n * 12;
    if (entry + 12 > tiff.length) return 1;
    if (view.getUint16(entry, little) !== ORIENTATION_TAG) continue;
    const value = view.getUint16(entry + 8, little);
    return value >= 1 && value <= 8 ? (value as Orientation) : 1;
  }
  return 1;
}

export function exifWithOnly(orientation: Orientation): Uint8Array {
  return new Uint8Array([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0]);
}

export function isExifSegment(segment: Uint8Array): boolean {
  return segment[1] === 0xe1 && EXIF_NAME.every((value, n) => segment[4 + n] === value);
}

export function jpegSegmentWithOnly(orientation: Orientation): Uint8Array {
  const exif = exifWithOnly(orientation);
  const length = 2 + EXIF_NAME.length + exif.length;
  return new Uint8Array([0xff, 0xe1, length >> 8, length & 0xff, ...EXIF_NAME, ...exif]);
}

export function* jpegParts(bytes: Uint8Array): Generator<{ marker: number; part: Uint8Array }> {
  let offset = 2;
  while (offset + 1 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset++;
      continue;
    }
    const marker = bytes[offset + 1];
    if (marker === 0xff || marker === 0) {
      offset++;
      continue;
    }
    if (marker === 0xd9) {
      yield { marker, part: bytes.subarray(offset, offset + 2) };
      return;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      yield { marker, part: bytes.subarray(offset, offset + 2) };
      offset += 2;
      continue;
    }
    let end = Math.min(bytes.length, offset + 2 + ((bytes[offset + 2] << 8) | bytes[offset + 3]));
    if (marker === 0xda) {
      while (end < bytes.length && !(bytes[end] === 0xff && end + 1 < bytes.length && bytes[end + 1] !== 0 && bytes[end + 1] !== 0xff && (bytes[end + 1] < 0xd0 || bytes[end + 1] > 0xd7))) end++;
    }
    yield { marker, part: bytes.subarray(offset, end) };
    offset = Math.max(end, offset + 2);
  }
}

export function jpegOrientation(bytes: Uint8Array): Orientation {
  for (const { marker, part } of jpegParts(bytes)) {
    if (marker === 0xda) return 1;
    if (isExifSegment(part)) return orientationInExif(part.subarray(4 + EXIF_NAME.length));
  }
  return 1;
}

export function uprightMatrix(orientation: Orientation, x: number, y: number, width: number, height: number): [number, number, number, number, number, number] {
  const [right, top] = [x + width, y + height];
  switch (orientation) {
    case 2: return [-width, 0, 0, height, right, y];
    case 3: return [-width, 0, 0, -height, right, top];
    case 4: return [width, 0, 0, -height, x, top];
    case 5: return [0, -height, -width, 0, right, top];
    case 6: return [0, -height, width, 0, x, top];
    case 7: return [0, height, width, 0, x, y];
    case 8: return [0, height, -width, 0, right, y];
    default: return [width, 0, 0, height, x, y];
  }
}
