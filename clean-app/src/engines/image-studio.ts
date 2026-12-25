import exifr from 'exifr';
import { exifWithOnly, isExifSegment, jpegOrientation, jpegParts, jpegSegmentWithOnly, orientationInExif } from './photo-orientation';
import { makePngChunk } from './png-chunk';

export type ImageExportFormat = 'image/png' | 'image/jpeg' | 'image/webp';

export type RedactMode = 'solid' | 'blur' | 'pixelate';

export interface RedactionBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  mode: RedactMode;
  color?: string;
  strength?: number;
}

export interface StitchLayoutItem {
  width: number;
  height: number;
  name?: string;
}

export interface StitchLayoutOptions {
  direction: 'horizontal' | 'vertical' | 'grid';
  columns?: number;
  gap?: number;
  padding?: number;
  align?: 'start' | 'center' | 'end';
  matchScale?: boolean;
  labelHeight?: number;
}

export interface StitchPlacement {
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
  labelY?: number;
  name?: string;
}

export interface StitchLayoutResult {
  canvasWidth: number;
  canvasHeight: number;
  placements: StitchPlacement[];
}

export interface ParsedImageMetadata {
  fileName: string;
  mimeType: string;
  byteSize: number;
  format: string;
  width: number | null;
  height: number | null;
  aspectRatio: string | null;
  exif: Record<string, unknown>;
  gps: { latitude: number; longitude: number } | null;
  sections: Array<{ group: string; entries: Array<{ key: string; value: string }> }>;
  hasMetadata: boolean;
}

export interface StripMetadataResult {
  cleaned: Uint8Array;
  format: 'png' | 'jpeg' | 'unknown';
  removedChunks: string[];
  originalBytes: number;
  cleanedBytes: number;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function createSampleSvgDataUrl(
  variant: 'dashboard' | 'photo' | 'after' | 'portrait' = 'dashboard',
  width = 960,
  height = 600
): string {
  let body = '';
  if (variant === 'photo') {
    body = `
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#5b7cfa"/>
          <stop offset="55%" stop-color="#7fd8ff"/>
          <stop offset="100%" stop-color="#ffd84d"/>
        </linearGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#sky)"/>
      <circle cx="${width * 0.76}" cy="${height * 0.28}" r="${height * 0.13}" fill="#ffd84d" stroke="#111111" stroke-width="5"/>
      <polygon points="0,${height} ${width * 0.34},${height * 0.42} ${width * 0.68},${height}" fill="#6ee7b7" stroke="#111111" stroke-width="5"/>
      <polygon points="${width * 0.36},${height} ${width * 0.68},${height * 0.36} ${width},${height}" fill="#ff6b5e" stroke="#111111" stroke-width="5"/>
      <rect x="44" y="40" width="290" height="58" rx="10" fill="#ffffff" stroke="#111111" stroke-width="4"/>
      <text x="64" y="77" font-family="sans-serif" font-weight="800" font-size="24" fill="#111111">LEELKIT SAMPLE</text>
    `;
  } else if (variant === 'after') {
    body = `
      <defs>
        <linearGradient id="sky2" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#ff5c8a"/>
          <stop offset="55%" stop-color="#c4b5fd"/>
          <stop offset="100%" stop-color="#6ee7b7"/>
        </linearGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#sky2)"/>
      <circle cx="${width * 0.76}" cy="${height * 0.28}" r="${height * 0.13}" fill="#ffffff" stroke="#111111" stroke-width="5"/>
      <polygon points="0,${height} ${width * 0.34},${height * 0.42} ${width * 0.68},${height}" fill="#ffd84d" stroke="#111111" stroke-width="5"/>
      <polygon points="${width * 0.36},${height} ${width * 0.68},${height * 0.36} ${width},${height}" fill="#5b7cfa" stroke="#111111" stroke-width="5"/>
      <rect x="44" y="40" width="290" height="58" rx="10" fill="#111111" stroke="#ffffff" stroke-width="4"/>
      <text x="64" y="77" font-family="sans-serif" font-weight="800" font-size="24" fill="#ffd84d">AFTER EDITING</text>
    `;
  } else if (variant === 'portrait') {
    body = `
      <rect width="${width}" height="${height}" fill="#f4f0e8"/>
      <rect x="28" y="28" width="${width - 56}" height="${height - 56}" rx="18" fill="#ffd84d" stroke="#111111" stroke-width="6"/>
      <circle cx="${width / 2}" cy="${height * 0.38}" r="${Math.min(width, height) * 0.16}" fill="#ffffff" stroke="#111111" stroke-width="6"/>
      <path d="M ${width * 0.28} ${height * 0.84} C ${width * 0.28} ${height * 0.58}, ${width * 0.72} ${height * 0.58}, ${width * 0.72} ${height * 0.84} Z" fill="#6ee7b7" stroke="#111111" stroke-width="6"/>
    `;
  } else {
    body = `
      <rect width="${width}" height="${height}" fill="#f4f0e8"/>
      <rect x="36" y="32" width="${width - 72}" height="74" rx="12" fill="#ffd84d" stroke="#111111" stroke-width="4"/>
      <text x="64" y="78" font-family="sans-serif" font-weight="800" font-size="28" fill="#111111">LEELKIT STUDIO · LOCAL WORKSPACE</text>
      <rect x="36" y="128" width="${(width - 96) * 0.38}" height="${height - 172}" rx="12" fill="#ffffff" stroke="#111111" stroke-width="4"/>
      <rect x="60" y="156" width="180" height="24" rx="6" fill="#6ee7b7" stroke="#111111" stroke-width="3"/>
      <rect x="60" y="200" width="240" height="18" rx="4" fill="#eae4d7"/>
      <rect x="60" y="232" width="200" height="18" rx="4" fill="#eae4d7"/>
      <rect x="60" y="276" width="240" height="140" rx="10" fill="#c4b5fd" stroke="#111111" stroke-width="3"/>
      <rect x="${60 + (width - 96) * 0.38}" y="128" width="${(width - 96) * 0.62}" height="${height - 172}" rx="12" fill="#ffffff" stroke="#111111" stroke-width="4"/>
      <rect x="${88 + (width - 96) * 0.38}" y="160" width="420" height="220" rx="10" fill="#7fd8ff" stroke="#111111" stroke-width="3"/>
      <text x="${112 + (width - 96) * 0.38}" y="220" font-family="monospace" font-weight="700" font-size="22" fill="#111111">API_KEY=tb_demo_secret_9821</text>
      <text x="${112 + (width - 96) * 0.38}" y="264" font-family="monospace" font-weight="700" font-size="20" fill="#111111">Email: user@example.local</text>
      <rect x="${88 + (width - 96) * 0.38}" y="406" width="180" height="48" rx="8" fill="#ff6b5e" stroke="#111111" stroke-width="3"/>
      <text x="${118 + (width - 96) * 0.38}" y="438" font-family="sans-serif" font-weight="800" font-size="18" fill="#111111">100% OFFLINE</text>
    `;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file as Data URL'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('File read error'));
    reader.readAsDataURL(file);
  });
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to decode image'));
    img.src = src;
  });
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: ImageExportFormat = 'image/png',
  quality = 0.92
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Canvas export failed'));
      },
      mime,
      quality
    );
  });
}

function parseHexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0
    ];
  }
  if (clean.length >= 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 0,
      parseInt(clean.slice(4, 6), 16) || 0
    ];
  }
  return [17, 17, 17];
}

export function applyRedactionsToPixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  boxes: readonly RedactionBox[]
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  for (const box of boxes) {
    const x0 = clamp(Math.floor(box.x * width), 0, width);
    const y0 = clamp(Math.floor(box.y * height), 0, height);
    const x1 = clamp(Math.ceil((box.x + box.width) * width), x0, width);
    const y1 = clamp(Math.ceil((box.y + box.height) * height), y0, height);
    if (x1 <= x0 || y1 <= y0) continue;

    if (box.mode === 'solid') {
      const [cr, cg, cb] = parseHexToRgb(box.color ?? '#111111');
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const idx = (y * width + x) * 4;
          out[idx] = cr;
          out[idx + 1] = cg;
          out[idx + 2] = cb;
          out[idx + 3] = 255;
        }
      }
    } else if (box.mode === 'pixelate') {
      const block = Math.max(4, Math.round(box.strength ?? 14));
      for (let by = y0; by < y1; by += block) {
        for (let bx = x0; bx < x1; bx += block) {
          const bw = Math.min(block, x1 - bx);
          const bh = Math.min(block, y1 - by);
          let sr = 0;
          let sg = 0;
          let sb = 0;
          let count = 0;
          for (let py = by; py < by + bh; py++) {
            for (let px = bx; px < bx + bw; px++) {
              const idx = (py * width + px) * 4;
              sr += out[idx];
              sg += out[idx + 1];
              sb += out[idx + 2];
              count++;
            }
          }
          const ar = Math.round(sr / count);
          const ag = Math.round(sg / count);
          const ab = Math.round(sb / count);
          for (let py = by; py < by + bh; py++) {
            for (let px = bx; px < bx + bw; px++) {
              const idx = (py * width + px) * 4;
              out[idx] = ar;
              out[idx + 1] = ag;
              out[idx + 2] = ab;
            }
          }
        }
      }
    } else {
      const radius = Math.max(3, Math.round(box.strength ?? 8));
      const copy = new Uint8ClampedArray(out);
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          let sr = 0;
          let sg = 0;
          let sb = 0;
          let count = 0;
          const ry0 = Math.max(y0, y - radius);
          const ry1 = Math.min(y1 - 1, y + radius);
          const rx0 = Math.max(x0, x - radius);
          const rx1 = Math.min(x1 - 1, x + radius);
          for (let ny = ry0; ny <= ry1; ny += 2) {
            for (let nx = rx0; nx <= rx1; nx += 2) {
              const idx = (ny * width + nx) * 4;
              sr += copy[idx];
              sg += copy[idx + 1];
              sb += copy[idx + 2];
              count++;
            }
          }
          const dst = (y * width + x) * 4;
          out[dst] = Math.round(sr / count);
          out[dst + 1] = Math.round(sg / count);
          out[dst + 2] = Math.round(sb / count);
        }
      }
    }
  }
  return out;
}

export function renderRedactedCanvas(
  img: HTMLImageElement,
  boxes: readonly RedactionBox[]
): HTMLCanvasElement {
  const w = Math.max(1, img.naturalWidth || img.width);
  const h = Math.max(1, img.naturalHeight || img.height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.drawImage(img, 0, 0, w, h);
  if (boxes.length === 0) return canvas;
  const imgData = ctx.getImageData(0, 0, w, h);
  const redacted = applyRedactionsToPixels(imgData.data, w, h, boxes);
  imgData.data.set(redacted);
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

export function detectImageDimensionsFromBytes(bytes: Uint8Array): {
  format: string;
  width: number | null;
  height: number | null;
} {
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { format: 'PNG', width: view.getUint32(16, false), height: view.getUint32(20, false) };
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      const marker = bytes[offset + 1];
      if (marker === 0xd9 || marker === 0xda) break;
      const len = (bytes[offset + 2] << 8) | bytes[offset + 3];
      if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7)) {
        if (offset + 9 < bytes.length) {
          const h = (bytes[offset + 5] << 8) | bytes[offset + 6];
          const w = (bytes[offset + 7] << 8) | bytes[offset + 8];
          return { format: 'JPEG', width: w, height: h };
        }
      }
      offset += 2 + Math.max(2, len);
    }
    return { format: 'JPEG', width: null, height: null };
  }
  if (bytes.length >= 10 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { format: 'GIF', width: view.getUint16(6, true), height: view.getUint16(8, true) };
  }
  if (
    bytes.length >= 30 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { format: 'WebP', width: null, height: null };
  }
  return { format: 'Image', width: null, height: null };
}

const dayFirst = (time: string) => time.trim().replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3');

function formatMetaValue(val: unknown): string {
  if (Array.isArray(val)) return val.slice(0, 8).map((v) => String(v)).join(', ');
  if (val instanceof Uint8Array) return `<${val.length} bytes>`;
  if (typeof val === 'object' && val !== null) return JSON.stringify(val);
  return String(val);
}

export async function parseImageMetadata(
  bytes: Uint8Array,
  fileName = 'image',
  mimeType = 'application/octet-stream'
): Promise<ParsedImageMetadata> {
  const headerInfo = detectImageDimensionsFromBytes(bytes);
  let raw: Record<string, unknown> = {};
  try {
    const parts = { tiff: true, exif: true, gps: true, iptc: true, xmp: true, jfif: true, ihdr: true };
    const parsed = await exifr.parse(bytes, parts);
    if (parsed && typeof parsed === 'object') {
      const asWritten = await exifr.parse(bytes, { ...parts, reviveValues: false });
      raw = Object.fromEntries(Object.entries(parsed).map(([key, value]) => [key, value instanceof Date ? dayFirst(String(asWritten[key])) : value]));
    }
  } catch {
    raw = {};
  }

  const width =
    typeof raw.ImageWidth === 'number'
      ? raw.ImageWidth
      : typeof raw.ExifImageWidth === 'number'
      ? raw.ExifImageWidth
      : headerInfo.width;
  const height =
    typeof raw.ImageHeight === 'number'
      ? raw.ImageHeight
      : typeof raw.ExifImageHeight === 'number'
      ? raw.ExifImageHeight
      : headerInfo.height;

  const lat = typeof raw.latitude === 'number' ? raw.latitude : null;
  const lon = typeof raw.longitude === 'number' ? raw.longitude : null;
  const gps = lat !== null && lon !== null ? { latitude: lat, longitude: lon } : null;

  const cameraKeys = ['Make', 'Model', 'LensMake', 'LensModel', 'Software', 'Artist', 'Copyright'];
  const exposureKeys = [
    'ExposureTime',
    'FNumber',
    'ISO',
    'FocalLength',
    'Flash',
    'WhiteBalance',
    'DateTimeOriginal',
    'CreateDate'
  ];

  const cameraEntries: Array<{ key: string; value: string }> = [];
  const exposureEntries: Array<{ key: string; value: string }> = [];
  const otherEntries: Array<{ key: string; value: string }> = [];

  for (const [k, v] of Object.entries(raw)) {
    if (v === undefined || v === null) continue;
    const entry = { key: k, value: formatMetaValue(v) };
    if (cameraKeys.includes(k)) cameraEntries.push(entry);
    else if (exposureKeys.includes(k)) exposureEntries.push(entry);
    else otherEntries.push(entry);
  }

  const sections: ParsedImageMetadata['sections'] = [];
  if (cameraEntries.length > 0) sections.push({ group: 'Camera & Author', entries: cameraEntries });
  if (exposureEntries.length > 0) sections.push({ group: 'Capture & Exposure', entries: exposureEntries });
  if (gps) {
    sections.push({
      group: 'GPS Location',
      entries: [
        { key: 'latitude', value: gps.latitude.toFixed(6) },
        { key: 'longitude', value: gps.longitude.toFixed(6) }
      ]
    });
  }
  if (otherEntries.length > 0) sections.push({ group: 'Additional Tags', entries: otherEntries });

  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  let aspectRatio: string | null = null;
  if (width && height && width > 0 && height > 0) {
    const g = gcd(width, height);
    aspectRatio = `${width / g}:${height / g}`;
  }

  return {
    fileName,
    mimeType,
    byteSize: bytes.length,
    format: headerInfo.format,
    width,
    height,
    aspectRatio,
    exif: raw,
    gps,
    sections,
    hasMetadata: Object.keys(raw).length > 0
  };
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

export function computeStitchLayout(
  items: readonly StitchLayoutItem[],
  opts: StitchLayoutOptions
): StitchLayoutResult {
  if (items.length === 0) {
    return { canvasWidth: 1, canvasHeight: 1, placements: [] };
  }
  const gap = Math.max(0, opts.gap ?? 12);
  const padding = Math.max(0, opts.padding ?? 16);
  const labelH = Math.max(0, opts.labelHeight ?? 0);
  const align = opts.align ?? 'center';

  if (opts.direction === 'grid') {
    const cols = Math.max(1, Math.min(items.length, opts.columns ?? 3));
    const cellW = Math.max(...items.map((it) => it.width));
    const cellH = Math.max(...items.map((it) => it.height));
    const rows = Math.ceil(items.length / cols);
    const canvasWidth = padding * 2 + cols * cellW + Math.max(0, cols - 1) * gap;
    const canvasHeight = padding * 2 + rows * (cellH + labelH) + Math.max(0, rows - 1) * gap;

    const placements: StitchPlacement[] = items.map((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const scale = Math.min(cellW / item.width, cellH / item.height, 1);
      const dw = Math.round(item.width * scale);
      const dh = Math.round(item.height * scale);
      const cellX = padding + col * (cellW + gap);
      const cellY = padding + row * (cellH + labelH + gap);
      return {
        index: idx,
        x: Math.round(cellX + (cellW - dw) / 2),
        y: Math.round(cellY + (cellH - dh) / 2),
        width: dw,
        height: dh,
        labelY: labelH > 0 ? cellY + cellH + Math.round(labelH * 0.65) : undefined,
        name: item.name
      };
    });
    return { canvasWidth, canvasHeight, placements };
  }

  if (opts.direction === 'horizontal') {
    const targetH = opts.matchScale
      ? Math.max(...items.map((i) => i.height))
      : Math.max(...items.map((i) => i.height));
    const scaled = items.map((it) => {
      const s = opts.matchScale ? targetH / it.height : 1;
      return { w: Math.round(it.width * s), h: Math.round(it.height * s), name: it.name };
    });
    const maxH = Math.max(...scaled.map((s) => s.h));
    const totalInnerW = scaled.reduce((acc, s) => acc + s.w, 0) + Math.max(0, scaled.length - 1) * gap;
    let cursorX = padding;
    const placements: StitchPlacement[] = scaled.map((s, idx) => {
      const yOffset =
        align === 'start' ? 0 : align === 'end' ? maxH - s.h : Math.round((maxH - s.h) / 2);
      const p: StitchPlacement = {
        index: idx,
        x: cursorX,
        y: padding + yOffset,
        width: s.w,
        height: s.h,
        name: s.name
      };
      cursorX += s.w + gap;
      return p;
    });
    return {
      canvasWidth: totalInnerW + padding * 2,
      canvasHeight: maxH + padding * 2,
      placements
    };
  }

  const targetW = Math.max(...items.map((i) => i.width));
  const scaled = items.map((it) => {
    const s = opts.matchScale ? targetW / it.width : 1;
    return { w: Math.round(it.width * s), h: Math.round(it.height * s), name: it.name };
  });
  const maxW = Math.max(...scaled.map((s) => s.w));
  const totalInnerH = scaled.reduce((acc, s) => acc + s.h, 0) + Math.max(0, scaled.length - 1) * gap;
  let cursorY = padding;
  const placements: StitchPlacement[] = scaled.map((s, idx) => {
    const xOffset =
      align === 'start' ? 0 : align === 'end' ? maxW - s.w : Math.round((maxW - s.w) / 2);
    const p: StitchPlacement = {
      index: idx,
      x: padding + xOffset,
      y: cursorY,
      width: s.w,
      height: s.h,
      name: s.name
    };
    cursorY += s.h + gap;
    return p;
  });
  return {
    canvasWidth: maxW + padding * 2,
    canvasHeight: totalInnerH + padding * 2,
    placements
  };
}

export function renderStitchToCanvas(
  images: Array<{ img: HTMLImageElement; name?: string }>,
  opts: StitchLayoutOptions & { bgColor: string; textColor?: string }
): HTMLCanvasElement {
  const layout = computeStitchLayout(
    images.map((item) => ({
      width: Math.max(1, item.img.naturalWidth || item.img.width),
      height: Math.max(1, item.img.naturalHeight || item.img.height),
      name: item.name
    })),
    opts
  );

  const canvas = document.createElement('canvas');
  canvas.width = layout.canvasWidth;
  canvas.height = layout.canvasHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = opts.bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (const p of layout.placements) {
    const entry = images[p.index];
    if (!entry) continue;
    ctx.drawImage(entry.img, p.x, p.y, p.width, p.height);
    if (p.labelY !== undefined && p.name) {
      ctx.fillStyle = opts.textColor || '#111111';
      ctx.font = '700 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(p.name.slice(0, 24), p.x + p.width / 2, p.labelY);
    }
  }
  return canvas;
}

export function renderWatermarkToCanvas(
  img: HTMLImageElement,
  opts: {
    text: string;
    mode: 'tiled' | 'corner' | 'center';
    corner: 'br' | 'bl' | 'tr' | 'tl';
    opacity: number;
    fontSize: number;
    color: string;
    angle: number;
    spacing: number;
  }
): HTMLCanvasElement {
  const w = Math.max(1, img.naturalWidth || img.width);
  const h = Math.max(1, img.naturalHeight || img.height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.drawImage(img, 0, 0, w, h);
  const text = opts.text.trim();
  if (!text) return canvas;

  ctx.save();
  ctx.globalAlpha = clamp(opts.opacity, 0.05, 1);
  ctx.fillStyle = opts.color;
  const scaledSize = Math.max(12, Math.round(opts.fontSize * (w / 800)));
  ctx.font = `800 ${scaledSize}px sans-serif`;

  if (opts.mode === 'tiled') {
    const step = Math.max(scaledSize * 2.5, opts.spacing * (w / 800));
    const rad = (opts.angle * Math.PI) / 180;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let y = -h * 0.5; y < h * 1.5; y += step) {
      for (let x = -w * 0.5; x < w * 1.5; x += step * 1.4) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rad);
        ctx.fillText(text, 0, 0);
        ctx.restore();
      }
    }
  } else if (opts.mode === 'center') {
    ctx.translate(w / 2, h / 2);
    ctx.rotate((opts.angle * Math.PI) / 180);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0);
  } else {
    const margin = Math.round(scaledSize * 0.9);
    const isRight = opts.corner === 'br' || opts.corner === 'tr';
    const isBottom = opts.corner === 'br' || opts.corner === 'bl';
    ctx.textAlign = isRight ? 'right' : 'left';
    ctx.textBaseline = isBottom ? 'bottom' : 'top';
    ctx.fillText(text, isRight ? w - margin : margin, isBottom ? h - margin : margin);
  }
  ctx.restore();
  return canvas;
}
