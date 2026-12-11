import { zipSync, type Zippable } from 'fflate';
// @ts-expect-error gifenc ships ESM JS without .d.ts declarations
import { GIFEncoder, quantize, applyPalette } from 'gifenc';
// @ts-expect-error omggif ships CommonJS JS without .d.ts declarations
import * as omggifModule from 'omggif';
// @ts-expect-error upng-js ships CommonJS JS without .d.ts declarations
import UPNGDefault from 'upng-js';

interface UpngApi {
  encode(imgs: ArrayBuffer[], w: number, h: number, cnum: number, dels?: number[]): ArrayBuffer;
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
  (UPNGDefault as unknown as { default?: UpngApi }).default ??
  (UPNGDefault as unknown as UpngApi);

const GifReaderCtor: OmggifReaderCtor =
  (omggifModule as unknown as { GifReader?: OmggifReaderCtor; default?: { GifReader?: OmggifReaderCtor } })
    .GifReader ??
  (omggifModule as unknown as { default: { GifReader: OmggifReaderCtor } }).default.GifReader;

export interface DecodedGifFrame {
  index: number;
  width: number;
  height: number;
  delayMs: number;
  startMs: number;
  rgba: Uint8ClampedArray;
}

export interface DecodedGifResult {
  width: number;
  height: number;
  loopCount: number;
  totalDurationMs: number;
  frames: DecodedGifFrame[];
}

export interface GifFrameInput {
  rgba: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
  delayMs?: number;
}

export interface GifEncodeOptions {
  repeat?: number; // 0 = forever, -1 = once, >0 = N loops
  maxColors?: number; // 2..256
  transparent?: boolean;
}

export interface Mp4BoxNode {
  type: string;
  offset: number;
  size: number;
  headerSize: number;
  children?: Mp4BoxNode[];
}

export interface VideoTrackSummary {
  id: number;
  kind: 'video' | 'audio' | 'other';
  codec: string;
  width?: number;
  height?: number;
  durationSeconds?: number;
  timescale?: number;
  sampleRate?: number;
  channels?: number;
  language?: string;
}

export interface VideoBufferInspection {
  container: 'MP4 / ISOBMFF' | 'WebM / EBML' | 'Matroska / MKV' | 'AVI (RIFF)' | 'OGG' | 'Unknown';
  mime: string;
  fileSize: number;
  majorBrand?: string;
  compatibleBrands?: string[];
  width: number;
  height: number;
  aspectRatio: string;
  durationSeconds: number;
  estimatedBitrateKbps: number;
  codecs: string[];
  tracks: VideoTrackSummary[];
  boxes: Mp4BoxNode[];
  creationTime?: string;
  notes: string[];
}

export interface VideoCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface VideoGeometryOptions {
  crop?: VideoCropRect | null;
  targetWidth?: number | null;
  targetHeight?: number | null;
  keepAspect?: boolean;
  rotateDeg?: 0 | 90 | 180 | 270;
}

export interface VideoProcessOptions {
  startSec?: number;
  endSec?: number;
  crop?: VideoCropRect | null;
  targetWidth?: number | null;
  targetHeight?: number | null;
  keepAspect?: boolean;
  rotateDeg?: 0 | 90 | 180 | 270;
  flipH?: boolean;
  flipV?: boolean;
  speed?: number;
  fps?: number;
  videoBitsPerSecond?: number;
  format?: 'auto' | 'webm' | 'webm-vp9' | 'webm-vp8' | 'mp4';
  mute?: boolean;
}

export interface ProcessedVideoResult {
  blob: Blob;
  bytes: Uint8Array;
  mime: string;
  extension: string;
  width: number;
  height: number;
  durationSec: number;
  originalBytes: number;
}

export interface ExtractedVideoFrame {
  index: number;
  timeSec: number;
  width: number;
  height: number;
  bytes: Uint8Array;
  dataUrl: string;
  mime: string;
  filename: string;
}

export interface ContactSheetOptions {
  columns?: number;
  tileWidth?: number;
  padding?: number;
  showTimestamps?: boolean;
  backgroundColor?: string;
  format?: 'png' | 'jpg';
  quality?: number;
}

export interface CaptureCapabilities {
  hasMediaDevices: boolean;
  hasGetUserMedia: boolean;
  hasGetDisplayMedia: boolean;
  hasMediaRecorder: boolean;
  hasAudioContext: boolean;
  preferredVideoMime: string;
  supportedVideoMimes: string[];
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds - Math.floor(seconds)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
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
  if (rw > 64 || rh > 64) return `${ratio}:1`;
  return `${rw}:${rh} (${ratio}:1)`;
}

export function computeBitrateKbps(fileSizeBytes: number, durationSeconds: number): number {
  if (!Number.isFinite(fileSizeBytes) || !Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return 0;
  }
  return Math.round((fileSizeBytes * 8) / (durationSeconds * 1000));
}

export async function readBlobBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    const ab = await blob.arrayBuffer();
    return new Uint8Array(ab);
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(reader.result instanceof ArrayBuffer ? new Uint8Array(reader.result) : new Uint8Array(0));
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file bytes'));
    reader.readAsArrayBuffer(blob);
  });
}

export function encodeRgbaToPng(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number
): Uint8Array {
  const copy = new Uint8Array(rgba.byteLength);
  copy.set(rgba);
  const buf = upngApi.encode([copy.buffer], Math.max(1, width), Math.max(1, height), 0);
  return new Uint8Array(buf);
}

export function createMediaZip(
  entries: ReadonlyArray<{ path: string; data: Uint8Array }>,
  level: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 = 6
): Uint8Array {
  const tree: Zippable = {};
  const seen = new Set<string>();
  for (const entry of entries) {
    let cleanPath = entry.path.replace(/^\/+/, '') || 'frame.png';
    if (seen.has(cleanPath)) {
      const dot = cleanPath.lastIndexOf('.');
      const stem = dot > 0 ? cleanPath.slice(0, dot) : cleanPath;
      const ext = dot > 0 ? cleanPath.slice(dot) : '';
      let n = 2;
      while (seen.has(`${stem}_${n}${ext}`)) n++;
      cleanPath = `${stem}_${n}${ext}`;
    }
    seen.add(cleanPath);
    tree[cleanPath] = [entry.data, { level }];
  }
  return zipSync(tree, { level });
}

export function decodeGifToFrames(gifBytes: Uint8Array): DecodedGifResult {
  const reader = new GifReaderCtor(gifBytes);
  const width = reader.width;
  const height = reader.height;
  const numFrames = reader.numFrames();
  const loopCount = reader.loopCount() ?? 0;
  const frames: DecodedGifFrame[] = [];

  const canvasPixels = new Uint8ClampedArray(width * height * 4);
  let previousSnapshot: Uint8ClampedArray | null = null;
  let elapsedMs = 0;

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

    const delayMs = Math.max(20, (info.delay || 10) * 10);
    frames.push({
      index: i,
      width,
      height,
      delayMs,
      startMs: elapsedMs,
      rgba: new Uint8ClampedArray(canvasPixels)
    });
    elapsedMs += delayMs;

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

  return { width, height, loopCount, totalDurationMs: elapsedMs, frames };
}

export function encodeFramesToGif(
  frames: ReadonlyArray<GifFrameInput>,
  options: GifEncodeOptions = {}
): Uint8Array {
  if (frames.length === 0) {
    throw new Error('At least one frame is required to encode an animated GIF');
  }
  const maxColors = Math.max(2, Math.min(256, Math.round(options.maxColors ?? 128)));
  const repeat = options.repeat ?? 0;
  const transparent = Boolean(options.transparent);
  const format = transparent ? 'rgba4444' : 'rgb565';
  const gif = GIFEncoder();

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const palette = quantize(f.rgba, maxColors, { format, oneBitAlpha: transparent });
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
      delay: Math.max(20, Math.round(f.delayMs ?? 120)),
      repeat: i === 0 ? repeat : undefined,
      transparent: hasTransparent,
      transparentIndex
    });
  }
  gif.finish();
  return gif.bytes();
}

export function createSampleAnimatedGifBytes(
  width = 160,
  height = 100,
  frameCount = 6,
  delayMs = 140
): Uint8Array {
  const frames: GifFrameInput[] = [];
  const paletteColors = [
    [255, 216, 77],
    [110, 231, 183],
    [127, 216, 255],
    [255, 107, 94],
    [196, 181, 253],
    [184, 243, 74]
  ];
  for (let f = 0; f < frameCount; f++) {
    const rgba = new Uint8ClampedArray(width * height * 4);
    const [br, bg, bb] = paletteColors[f % paletteColors.length];
    const boxSize = Math.max(16, Math.round(Math.min(width, height) * 0.34));
    const travelX = Math.max(1, width - boxSize - 16);
    const bx = 8 + Math.round((travelX * f) / Math.max(1, frameCount - 1));
    const by = Math.round((height - boxSize) / 2 + Math.sin((f / frameCount) * Math.PI * 2) * (height * 0.14));

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const inBorder = x < 3 || y < 3 || x >= width - 3 || y >= height - 3;
        const inBox = x >= bx && x < bx + boxSize && y >= by && y < by + boxSize;
        const inBoxBorder =
          inBox && (x < bx + 3 || y < by + 3 || x >= bx + boxSize - 3 || y >= by + boxSize - 3);

        if (inBorder || inBoxBorder) {
          rgba[idx] = 17;
          rgba[idx + 1] = 17;
          rgba[idx + 2] = 17;
          rgba[idx + 3] = 255;
        } else if (inBox) {
          rgba[idx] = br;
          rgba[idx + 1] = bg;
          rgba[idx + 2] = bb;
          rgba[idx + 3] = 255;
        } else {
          rgba[idx] = 244;
          rgba[idx + 1] = 240;
          rgba[idx + 2] = 232;
          rgba[idx + 3] = 255;
        }
      }
    }
    frames.push({ rgba, width, height, delayMs });
  }
  return encodeFramesToGif(frames, { repeat: 0, maxColors: 64 });
}

export function createSampleAnimatedGifFile(filename = 'sample-animation.gif'): File {
  const bytes = createSampleAnimatedGifBytes();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new File([copy.buffer], filename, { type: 'image/gif' });
}

// --- Binary Container Parsers (MP4/ISOBMFF & WebM/EBML) ---

function readUint32BE(bytes: Uint8Array, off: number): number {
  return (
    ((bytes[off] << 24) |
      (bytes[off + 1] << 16) |
      (bytes[off + 2] << 8) |
      bytes[off + 3]) >>>
    0
  );
}

function readUint16BE(bytes: Uint8Array, off: number): number {
  return ((bytes[off] << 8) | bytes[off + 1]) >>> 0;
}

function readUint64BE(bytes: Uint8Array, off: number): number {
  const hi = readUint32BE(bytes, off);
  const lo = readUint32BE(bytes, off + 4);
  return hi * 4294967296 + lo;
}

function asciiAt(bytes: Uint8Array, off: number, len: number): string {
  if (off < 0 || off + len > bytes.length) return '';
  let s = '';
  for (let i = 0; i < len; i++) {
    const code = bytes[off + i];
    s += code >= 32 && code <= 126 ? String.fromCharCode(code) : '.';
  }
  return s;
}

const MP4_CONTAINER_BOXES = new Set([
  'moov',
  'trak',
  'mdia',
  'minf',
  'stbl',
  'edts',
  'udta',
  'dinf',
  'mvex'
]);

export function parseMp4Boxes(
  bytes: Uint8Array,
  start = 0,
  end = bytes.length,
  depth = 0
): Mp4BoxNode[] {
  if (depth > 8) return [];
  const boxes: Mp4BoxNode[] = [];
  let pos = start;
  while (pos + 8 <= end) {
    const size32 = readUint32BE(bytes, pos);
    const type = asciiAt(bytes, pos + 4, 4);
    let headerSize = 8;
    let size = size32;
    if (size32 === 1) {
      if (pos + 16 > end) break;
      size = readUint64BE(bytes, pos + 8);
      headerSize = 16;
    } else if (size32 === 0) {
      size = end - pos;
    }
    if (size < headerSize || pos + size > end) break;
    const node: Mp4BoxNode = { type, offset: pos, size, headerSize };
    if (MP4_CONTAINER_BOXES.has(type)) {
      node.children = parseMp4Boxes(bytes, pos + headerSize, pos + size, depth + 1);
    }
    boxes.push(node);
    pos += size;
  }
  return boxes;
}

function findMp4Box(boxes: readonly Mp4BoxNode[], type: string): Mp4BoxNode | undefined {
  for (const b of boxes) {
    if (b.type === type) return b;
    if (b.children) {
      const hit = findMp4Box(b.children, type);
      if (hit) return hit;
    }
  }
  return undefined;
}

function mp4TimestampToIso(secondsSince1904: number): string | undefined {
  if (!Number.isFinite(secondsSince1904) || secondsSince1904 <= 0) return undefined;
  const unixSec = secondsSince1904 - 2082844800;
  if (unixSec <= 0 || unixSec > 4102444800) return undefined;
  return new Date(unixSec * 1000).toISOString();
}

function decodeIso639Lang(packed: number): string {
  const c1 = ((packed >> 10) & 0x1f) + 0x60;
  const c2 = ((packed >> 5) & 0x1f) + 0x60;
  const c3 = (packed & 0x1f) + 0x60;
  const str = String.fromCharCode(c1, c2, c3);
  return /^[a-z]{3}$/.test(str) ? str : 'und';
}

export function inspectMp4Buffer(bytes: Uint8Array): VideoBufferInspection {
  const boxes = parseMp4Boxes(bytes);
  const ftyp = findMp4Box(boxes, 'ftyp');
  let majorBrand = '';
  const compatibleBrands: string[] = [];
  if (ftyp && ftyp.offset + 16 <= bytes.length) {
    majorBrand = asciiAt(bytes, ftyp.offset + ftyp.headerSize, 4);
    for (
      let p = ftyp.offset + ftyp.headerSize + 8;
      p + 4 <= ftyp.offset + ftyp.size;
      p += 4
    ) {
      compatibleBrands.push(asciiAt(bytes, p, 4));
    }
  }

  let durationSeconds = 0;
  let creationTime: string | undefined;
  const mvhd = findMp4Box(boxes, 'mvhd');
  if (mvhd) {
    const p = mvhd.offset + mvhd.headerSize;
    const version = bytes[p] ?? 0;
    if (version === 1 && p + 32 <= bytes.length) {
      creationTime = mp4TimestampToIso(readUint64BE(bytes, p + 4));
      const timescale = readUint32BE(bytes, p + 20) || 1;
      const duration = readUint64BE(bytes, p + 24);
      durationSeconds = duration / timescale;
    } else if (p + 20 <= bytes.length) {
      creationTime = mp4TimestampToIso(readUint32BE(bytes, p + 4));
      const timescale = readUint32BE(bytes, p + 12) || 1;
      const duration = readUint32BE(bytes, p + 16);
      durationSeconds = duration / timescale;
    }
  }

  const moov = findMp4Box(boxes, 'moov');
  const traks = (moov?.children ?? []).filter((b) => b.type === 'trak');
  const tracks: VideoTrackSummary[] = [];
  const codecs = new Set<string>();
  let videoWidth = 0;
  let videoHeight = 0;

  for (const trak of traks) {
    const children = trak.children ?? [];
    const tkhd = findMp4Box(children, 'tkhd');
    const mdhd = findMp4Box(children, 'mdhd');
    const hdlr = findMp4Box(children, 'hdlr');
    const stsd = findMp4Box(children, 'stsd');

    let trackId = tracks.length + 1;
    let tkWidth = 0;
    let tkHeight = 0;
    if (tkhd) {
      const p = tkhd.offset + tkhd.headerSize;
      const version = bytes[p] ?? 0;
      if (version === 1 && p + 96 <= bytes.length) {
        trackId = readUint32BE(bytes, p + 20);
        tkWidth = Math.round(readUint32BE(bytes, p + 88) / 65536);
        tkHeight = Math.round(readUint32BE(bytes, p + 92) / 65536);
      } else if (p + 84 <= bytes.length) {
        trackId = readUint32BE(bytes, p + 12);
        tkWidth = Math.round(readUint32BE(bytes, p + 76) / 65536);
        tkHeight = Math.round(readUint32BE(bytes, p + 80) / 65536);
      }
    }

    let timescale: number | undefined;
    let trackDur: number | undefined;
    let language: string | undefined;
    if (mdhd) {
      const p = mdhd.offset + mdhd.headerSize;
      const version = bytes[p] ?? 0;
      if (version === 1 && p + 34 <= bytes.length) {
        timescale = readUint32BE(bytes, p + 20) || 1;
        trackDur = readUint64BE(bytes, p + 24) / timescale;
        language = decodeIso639Lang(readUint16BE(bytes, p + 32));
      } else if (p + 22 <= bytes.length) {
        timescale = readUint32BE(bytes, p + 12) || 1;
        trackDur = readUint32BE(bytes, p + 16) / timescale;
        language = decodeIso639Lang(readUint16BE(bytes, p + 20));
      }
    }

    let kind: 'video' | 'audio' | 'other' = 'other';
    if (hdlr && hdlr.offset + hdlr.headerSize + 12 <= bytes.length) {
      const handler = asciiAt(bytes, hdlr.offset + hdlr.headerSize + 8, 4);
      if (handler === 'vide') kind = 'video';
      else if (handler === 'soun') kind = 'audio';
    } else if (tkWidth > 0 && tkHeight > 0) {
      kind = 'video';
    }

    let codec = 'unknown';
    let sampleRate: number | undefined;
    let channels: number | undefined;
    if (stsd && stsd.offset + stsd.headerSize + 16 <= bytes.length) {
      const entryStart = stsd.offset + stsd.headerSize + 8;
      codec = asciiAt(bytes, entryStart + 4, 4);
      codecs.add(codec);
      if (kind === 'video' && entryStart + 36 <= bytes.length && (tkWidth === 0 || tkHeight === 0)) {
        const w = readUint16BE(bytes, entryStart + 32);
        const h = readUint16BE(bytes, entryStart + 34);
        if (w > 0 && h > 0) {
          tkWidth = w;
          tkHeight = h;
        }
      }
      if (kind === 'audio' && entryStart + 34 <= bytes.length) {
        channels = readUint16BE(bytes, entryStart + 24);
        sampleRate = readUint32BE(bytes, entryStart + 32) >>> 16;
      }
    }

    if (kind === 'video' && tkWidth > 0 && tkHeight > 0 && videoWidth === 0) {
      videoWidth = tkWidth;
      videoHeight = tkHeight;
    }

    tracks.push({
      id: trackId,
      kind,
      codec,
      width: kind === 'video' ? tkWidth : undefined,
      height: kind === 'video' ? tkHeight : undefined,
      durationSeconds: trackDur,
      timescale,
      sampleRate,
      channels,
      language
    });
  }

  return {
    container: 'MP4 / ISOBMFF',
    mime: majorBrand === 'qt  ' ? 'video/quicktime' : 'video/mp4',
    fileSize: bytes.length,
    majorBrand: majorBrand || undefined,
    compatibleBrands,
    width: videoWidth,
    height: videoHeight,
    aspectRatio: computeAspectRatioLabel(videoWidth, videoHeight),
    durationSeconds,
    estimatedBitrateKbps: computeBitrateKbps(bytes.length, durationSeconds),
    codecs: Array.from(codecs),
    tracks,
    boxes,
    creationTime,
    notes: [
      `Parsed ${boxes.length} top-level ISOBMFF box(es)`,
      majorBrand ? `Major brand: ${majorBrand}` : 'No ftyp brand header'
    ]
  };
}

// --- EBML / WebM Parser ---

function readEbmlVint(bytes: Uint8Array, pos: number, maskLeadingBit: boolean): {
  value: number;
  length: number;
  unknown: boolean;
} | null {
  if (pos >= bytes.length) return null;
  const first = bytes[pos];
  if (first === 0) return null;
  let len = 1;
  let mask = 0x80;
  while (len <= 8 && (first & mask) === 0) {
    mask >>= 1;
    len++;
  }
  if (len > 8 || pos + len > bytes.length) return null;

  let val = maskLeadingBit ? first & ~mask : first;
  let allOnes = (first & ~mask) === mask - 1;
  for (let i = 1; i < len; i++) {
    const b = bytes[pos + i];
    val = val * 256 + b;
    if (b !== 0xff) allOnes = false;
  }
  return { value: val, length: len, unknown: maskLeadingBit && allOnes };
}

function readEbmlUint(bytes: Uint8Array, pos: number, len: number): number {
  let v = 0;
  for (let i = 0; i < len; i++) {
    v = v * 256 + bytes[pos + i];
  }
  return v;
}

function readEbmlFloat(bytes: Uint8Array, pos: number, len: number): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset + pos, len);
  if (len === 4) return view.getFloat32(0, false);
  if (len === 8) return view.getFloat64(0, false);
  return 0;
}

const EBML_CONTAINERS = new Set([
  0x1a45dfa3, // EBML
  0x18538067, // Segment
  0x1549a966, // Info
  0x1654ae6b, // Tracks
  0xae,       // TrackEntry
  0xe0,       // Video
  0xe1        // Audio
]);

export function inspectWebmBuffer(bytes: Uint8Array): VideoBufferInspection {
  let docType = 'webm';
  let timecodeScale = 1_000_000;
  let rawDuration = 0;
  const tracks: VideoTrackSummary[] = [];
  const codecs = new Set<string>();
  const topBoxes: Mp4BoxNode[] = [];
  let currentTrack: VideoTrackSummary | null = null;

  function walk(start: number, end: number, depth: number): void {
    if (depth > 6) return;
    let pos = start;
    while (pos < end) {
      const idRead = readEbmlVint(bytes, pos, false);
      if (!idRead) break;
      const sizeRead = readEbmlVint(bytes, pos + idRead.length, true);
      if (!sizeRead) break;
      const headerSize = idRead.length + sizeRead.length;
      const payloadStart = pos + headerSize;
      const payloadEnd = sizeRead.unknown ? end : Math.min(end, payloadStart + sizeRead.value);
      const id = idRead.value;

      if (depth === 0) {
        topBoxes.push({
          type: `0x${id.toString(16).toUpperCase()}`,
          offset: pos,
          size: payloadEnd - pos,
          headerSize
        });
      }

      if (id === 0xae) {
        currentTrack = { id: tracks.length + 1, kind: 'other', codec: 'unknown' };
        tracks.push(currentTrack);
        walk(payloadStart, payloadEnd, depth + 1);
        currentTrack = null;
      } else if (EBML_CONTAINERS.has(id)) {
        walk(payloadStart, payloadEnd, depth + 1);
      } else {
        const len = payloadEnd - payloadStart;
        if (id === 0x4282) {
          docType = asciiAt(bytes, payloadStart, len).replace(/\0+$/, '');
        } else if (id === 0x2ad7b1 && len > 0 && len <= 8) {
          timecodeScale = readEbmlUint(bytes, payloadStart, len) || 1_000_000;
        } else if (id === 0x4489 && (len === 4 || len === 8)) {
          rawDuration = readEbmlFloat(bytes, payloadStart, len);
        } else if (currentTrack) {
          if (id === 0xd7 && len > 0 && len <= 8) {
            currentTrack.id = readEbmlUint(bytes, payloadStart, len);
          } else if (id === 0x83 && len > 0 && len <= 4) {
            const tType = readEbmlUint(bytes, payloadStart, len);
            currentTrack.kind = tType === 1 ? 'video' : tType === 2 ? 'audio' : 'other';
          } else if (id === 0x86) {
            const c = asciiAt(bytes, payloadStart, len).replace(/\0+$/, '');
            currentTrack.codec = c;
            codecs.add(c);
          } else if (id === 0xb0 && len > 0 && len <= 4) {
            currentTrack.width = readEbmlUint(bytes, payloadStart, len);
          } else if (id === 0xba && len > 0 && len <= 4) {
            currentTrack.height = readEbmlUint(bytes, payloadStart, len);
          } else if (id === 0xb5 && (len === 4 || len === 8)) {
            currentTrack.sampleRate = Math.round(readEbmlFloat(bytes, payloadStart, len));
          } else if (id === 0x9f && len > 0 && len <= 4) {
            currentTrack.channels = readEbmlUint(bytes, payloadStart, len);
          }
        }
      }

      if (payloadEnd <= pos) break;
      pos = payloadEnd;
      // Stop after Tracks + Info for very large WebM files so inspection stays instant
      if (id === 0x1654ae6b && depth === 1) break;
    }
  }

  walk(0, Math.min(bytes.length, 512 * 1024), 0);

  const durationSeconds = rawDuration > 0 ? (rawDuration * timecodeScale) / 1_000_000_000 : 0;
  const videoTrack = tracks.find((t) => t.kind === 'video');
  const width = videoTrack?.width ?? 0;
  const height = videoTrack?.height ?? 0;
  const isWebm = docType.toLowerCase().includes('webm');

  return {
    container: isWebm ? 'WebM / EBML' : 'Matroska / MKV',
    mime: isWebm ? 'video/webm' : 'video/x-matroska',
    fileSize: bytes.length,
    majorBrand: docType,
    width,
    height,
    aspectRatio: computeAspectRatioLabel(width, height),
    durationSeconds,
    estimatedBitrateKbps: computeBitrateKbps(bytes.length, durationSeconds),
    codecs: Array.from(codecs),
    tracks,
    boxes: topBoxes,
    notes: [`EBML DocType: ${docType}`, `TimecodeScale: ${timecodeScale} ns`]
  };
}

export function inspectVideoBuffer(
  bytes: Uint8Array,
  _fileName = '',
  mimeHint = ''
): VideoBufferInspection {
  if (bytes.length >= 12 && asciiAt(bytes, 4, 4) === 'ftyp') {
    return inspectMp4Buffer(bytes);
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return inspectWebmBuffer(bytes);
  }
  if (
    bytes.length >= 12 &&
    asciiAt(bytes, 0, 4) === 'RIFF' &&
    asciiAt(bytes, 8, 4) === 'AVI '
  ) {
    return {
      container: 'AVI (RIFF)',
      mime: 'video/x-msvideo',
      fileSize: bytes.length,
      width: 0,
      height: 0,
      aspectRatio: '—',
      durationSeconds: 0,
      estimatedBitrateKbps: 0,
      codecs: [],
      tracks: [],
      boxes: [],
      notes: ['RIFF AVI container detected; media element supplies frame metadata']
    };
  }
  if (bytes.length >= 4 && asciiAt(bytes, 0, 4) === 'OggS') {
    return {
      container: 'OGG',
      mime: 'video/ogg',
      fileSize: bytes.length,
      width: 0,
      height: 0,
      aspectRatio: '—',
      durationSeconds: 0,
      estimatedBitrateKbps: 0,
      codecs: [],
      tracks: [],
      boxes: [],
      notes: ['Ogg stream container detected']
    };
  }
  return {
    container: 'Unknown',
    mime: mimeHint || 'application/octet-stream',
    fileSize: bytes.length,
    width: 0,
    height: 0,
    aspectRatio: '—',
    durationSeconds: 0,
    estimatedBitrateKbps: 0,
    codecs: [],
    tracks: [],
    boxes: [],
    notes: ['Unrecognized binary video header; relying on browser <video> metadata']
  };
}

// --- Synthetic Binary MP4 & WebM Generators (for offline tests & samples) ---

function makeMp4Box(type: string, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + payload.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, out.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(payload, 8);
  return out;
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

export function createMinimalMp4Sample(width = 1280, height = 720, durationSec = 5): Uint8Array {
  const ftypPayload = new Uint8Array(16);
  'isom'.split('').forEach((c, i) => (ftypPayload[i] = c.charCodeAt(0)));
  new DataView(ftypPayload.buffer).setUint32(4, 512, false);
  'isom'.split('').forEach((c, i) => (ftypPayload[8 + i] = c.charCodeAt(0)));
  'mp41'.split('').forEach((c, i) => (ftypPayload[12 + i] = c.charCodeAt(0)));
  const ftyp = makeMp4Box('ftyp', ftypPayload);

  const mvhdPayload = new Uint8Array(100);
  const mvhdView = new DataView(mvhdPayload.buffer);
  mvhdView.setUint32(12, 1000, false); // timescale
  mvhdView.setUint32(16, durationSec * 1000, false); // duration
  mvhdView.setUint32(20, 0x00010000, false); // rate 1.0
  mvhdView.setUint16(24, 0x0100, false); // volume 1.0
  mvhdView.setUint32(96, 3, false); // next_track_id
  const mvhd = makeMp4Box('mvhd', mvhdPayload);

  const tkhdPayload = new Uint8Array(84);
  const tkhdView = new DataView(tkhdPayload.buffer);
  tkhdView.setUint32(0, 0x00000007, false);
  tkhdView.setUint32(12, 1, false); // track_id
  tkhdView.setUint32(20, durationSec * 1000, false);
  tkhdView.setUint32(76, width << 16, false);
  tkhdView.setUint32(80, height << 16, false);
  const tkhd = makeMp4Box('tkhd', tkhdPayload);

  const mdhdPayload = new Uint8Array(24);
  const mdhdView = new DataView(mdhdPayload.buffer);
  mdhdView.setUint32(12, 30000, false);
  mdhdView.setUint32(16, durationSec * 30000, false);
  mdhdView.setUint16(20, 0x55c4, false); // 'und'
  const mdhd = makeMp4Box('mdhd', mdhdPayload);

  const hdlrPayload = new Uint8Array(24);
  'vide'.split('').forEach((c, i) => (hdlrPayload[8 + i] = c.charCodeAt(0)));
  const hdlr = makeMp4Box('hdlr', hdlrPayload);

  const stsdEntry = new Uint8Array(40);
  new DataView(stsdEntry.buffer).setUint32(0, 40, false);
  'avc1'.split('').forEach((c, i) => (stsdEntry[4 + i] = c.charCodeAt(0)));
  new DataView(stsdEntry.buffer).setUint16(32, width, false);
  new DataView(stsdEntry.buffer).setUint16(34, height, false);
  const stsdPayload = new Uint8Array(8 + stsdEntry.length);
  new DataView(stsdPayload.buffer).setUint32(4, 1, false);
  stsdPayload.set(stsdEntry, 8);
  const stsd = makeMp4Box('stsd', stsdPayload);

  const stbl = makeMp4Box('stbl', stsd);
  const minf = makeMp4Box('minf', stbl);
  const mdia = makeMp4Box('mdia', concatBytes(mdhd, hdlr, minf));
  const trak = makeMp4Box('trak', concatBytes(tkhd, mdia));
  const moov = makeMp4Box('moov', concatBytes(mvhd, trak));

  return concatBytes(ftyp, moov);
}

function makeEbmlElem(idBytes: number[], payload: Uint8Array): Uint8Array {
  const len = payload.length;
  let sizeBytes: number[];
  if (len < 127) {
    sizeBytes = [0x80 | len];
  } else {
    sizeBytes = [0x40 | ((len >> 8) & 0x3f), len & 0xff];
  }
  const out = new Uint8Array(idBytes.length + sizeBytes.length + len);
  out.set(idBytes, 0);
  out.set(sizeBytes, idBytes.length);
  out.set(payload, idBytes.length + sizeBytes.length);
  return out;
}

export function createMinimalWebmSample(width = 640, height = 360, durationSec = 3): Uint8Array {
  const docType = makeEbmlElem([0x42, 0x82], new TextEncoder().encode('webm'));
  const ebml = makeEbmlElem([0x1a, 0x45, 0xdf, 0xa3], docType);

  const tsPayload = new Uint8Array([0x0f, 0x42, 0x40]); // 1_000_000 ns
  const timecodeScale = makeEbmlElem([0x2a, 0xd7, 0xb1], tsPayload);
  const durPayload = new Uint8Array(8);
  new DataView(durPayload.buffer).setFloat64(0, durationSec * 1000, false);
  const duration = makeEbmlElem([0x44, 0x89], durPayload);
  const info = makeEbmlElem([0x15, 0x49, 0xa9, 0x66], concatBytes(timecodeScale, duration));

  const tNum = makeEbmlElem([0xd7], new Uint8Array([1]));
  const tType = makeEbmlElem([0x83], new Uint8Array([1]));
  const codec = makeEbmlElem([0x86], new TextEncoder().encode('V_VP9'));
  const wBuf = new Uint8Array(2);
  new DataView(wBuf.buffer).setUint16(0, width, false);
  const hBuf = new Uint8Array(2);
  new DataView(hBuf.buffer).setUint16(0, height, false);
  const vid = makeEbmlElem(
    [0xe0],
    concatBytes(makeEbmlElem([0xb0], wBuf), makeEbmlElem([0xba], hBuf))
  );
  const trackEntry = makeEbmlElem([0xae], concatBytes(tNum, tType, codec, vid));
  const tracks = makeEbmlElem([0x16, 0x54, 0xae, 0x6b], trackEntry);
  const segment = makeEbmlElem([0x18, 0x53, 0x80, 0x67], concatBytes(info, tracks));

  return concatBytes(ebml, segment);
}

// --- Video Geometry & Codec Helpers ---

function toEvenDimension(v: number): number {
  const rounded = Math.max(2, Math.round(v));
  return rounded % 2 === 0 ? rounded : rounded + 1;
}

export function computeVideoCropRect(
  srcWidth: number,
  srcHeight: number,
  crop?: VideoCropRect | null
): VideoCropRect {
  const sw = Math.max(2, Math.round(srcWidth));
  const sh = Math.max(2, Math.round(srcHeight));
  if (!crop) return { x: 0, y: 0, width: sw, height: sh };
  const x = Math.max(0, Math.min(sw - 2, Math.round(crop.x)));
  const y = Math.max(0, Math.min(sh - 2, Math.round(crop.y)));
  const width = Math.max(2, Math.min(sw - x, Math.round(crop.width)));
  const height = Math.max(2, Math.min(sh - y, Math.round(crop.height)));
  return { x, y, width, height };
}

export function computeVideoOutputSize(
  srcWidth: number,
  srcHeight: number,
  opts: VideoGeometryOptions = {}
): { width: number; height: number; crop: VideoCropRect } {
  const crop = computeVideoCropRect(srcWidth, srcHeight, opts.crop);
  let w = crop.width;
  let h = crop.height;
  const keepAspect = opts.keepAspect ?? true;

  if (opts.targetWidth && opts.targetHeight && !keepAspect) {
    w = opts.targetWidth;
    h = opts.targetHeight;
  } else if (opts.targetWidth && opts.targetWidth > 0) {
    const scale = opts.targetWidth / crop.width;
    w = opts.targetWidth;
    h = Math.round(crop.height * scale);
  } else if (opts.targetHeight && opts.targetHeight > 0) {
    const scale = opts.targetHeight / crop.height;
    h = opts.targetHeight;
    w = Math.round(crop.width * scale);
  }

  if (opts.rotateDeg === 90 || opts.rotateDeg === 270) {
    const tmp = w;
    w = h;
    h = tmp;
  }

  return {
    width: toEvenDimension(w),
    height: toEvenDimension(h),
    crop
  };
}

export function selectSupportedRecorderMime(
  preferred: 'auto' | 'webm' | 'webm-vp9' | 'webm-vp8' | 'mp4' = 'auto'
): { mime: string; extension: string; label: string; fallbackUsed: boolean } {
  const isSupported = (mime: string): boolean => {
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
      return false;
    }
    try {
      return MediaRecorder.isTypeSupported(mime);
    } catch {
      return false;
    }
  };

  const candidates: Record<string, Array<{ mime: string; ext: string; label: string }>> = {
    'webm-vp9': [
      { mime: 'video/webm;codecs=vp9,opus', ext: 'webm', label: 'WebM (VP9 + Opus)' },
      { mime: 'video/webm;codecs=vp9', ext: 'webm', label: 'WebM (VP9)' },
      { mime: 'video/webm;codecs=vp8', ext: 'webm', label: 'WebM (VP8)' },
      { mime: 'video/webm', ext: 'webm', label: 'WebM' }
    ],
    'webm-vp8': [
      { mime: 'video/webm;codecs=vp8,opus', ext: 'webm', label: 'WebM (VP8 + Opus)' },
      { mime: 'video/webm;codecs=vp8', ext: 'webm', label: 'WebM (VP8)' },
      { mime: 'video/webm', ext: 'webm', label: 'WebM' }
    ],
    mp4: [
      { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4', label: 'MP4 (H.264 + AAC)' },
      { mime: 'video/mp4;codecs=avc1', ext: 'mp4', label: 'MP4 (H.264)' },
      { mime: 'video/mp4', ext: 'mp4', label: 'MP4' },
      { mime: 'video/webm;codecs=vp9,opus', ext: 'webm', label: 'WebM (VP9 fallback)' },
      { mime: 'video/webm', ext: 'webm', label: 'WebM (fallback)' }
    ],
    webm: [
      { mime: 'video/webm;codecs=vp9,opus', ext: 'webm', label: 'WebM (VP9 + Opus)' },
      { mime: 'video/webm;codecs=vp8,opus', ext: 'webm', label: 'WebM (VP8 + Opus)' },
      { mime: 'video/webm;codecs=vp9', ext: 'webm', label: 'WebM (VP9)' },
      { mime: 'video/webm;codecs=vp8', ext: 'webm', label: 'WebM (VP8)' },
      { mime: 'video/webm', ext: 'webm', label: 'WebM' }
    ],
    auto: [
      { mime: 'video/webm;codecs=vp9,opus', ext: 'webm', label: 'WebM (VP9 + Opus)' },
      { mime: 'video/webm;codecs=vp8,opus', ext: 'webm', label: 'WebM (VP8 + Opus)' },
      { mime: 'video/webm;codecs=vp9', ext: 'webm', label: 'WebM (VP9)' },
      { mime: 'video/webm;codecs=vp8', ext: 'webm', label: 'WebM (VP8)' },
      { mime: 'video/webm', ext: 'webm', label: 'WebM' },
      { mime: 'video/mp4', ext: 'mp4', label: 'MP4' }
    ]
  };

  const list = candidates[preferred] ?? candidates.auto;
  for (let i = 0; i < list.length; i++) {
    if (isSupported(list[i].mime)) {
      return {
        mime: list[i].mime,
        extension: list[i].ext,
        label: list[i].label,
        fallbackUsed: preferred === 'mp4' && list[i].ext !== 'mp4'
      };
    }
  }
  return { mime: 'video/webm', extension: 'webm', label: 'WebM (default)', fallbackUsed: preferred === 'mp4' };
}

export function checkCaptureCapabilities(): CaptureCapabilities {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const mediaDevices = nav?.mediaDevices;
  const hasMediaDevices = Boolean(mediaDevices);
  const hasGetUserMedia = typeof mediaDevices?.getUserMedia === 'function';
  const hasGetDisplayMedia = typeof mediaDevices?.getDisplayMedia === 'function';
  const hasMediaRecorder = typeof MediaRecorder !== 'undefined';
  const hasAudioContext =
    typeof AudioContext !== 'undefined' ||
    typeof (globalThis as unknown as { webkitAudioContext?: unknown }).webkitAudioContext !== 'undefined';

  const probeMimes = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4;codecs=avc1',
    'video/mp4'
  ];
  const supportedVideoMimes = hasMediaRecorder && typeof MediaRecorder.isTypeSupported === 'function'
    ? probeMimes.filter((m) => {
        try {
          return MediaRecorder.isTypeSupported(m);
        } catch {
          return false;
        }
      })
    : [];

  return {
    hasMediaDevices,
    hasGetUserMedia,
    hasGetDisplayMedia,
    hasMediaRecorder,
    hasAudioContext,
    preferredVideoMime: selectSupportedRecorderMime('auto').mime,
    supportedVideoMimes
  };
}

// --- Browser Video Decoding, Seeking & Canvas Processing ---

export async function loadVideoElement(source: File | Blob): Promise<{
  video: HTMLVideoElement;
  objectUrl: string;
  duration: number;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  const objectUrl = URL.createObjectURL(source);
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';
  video.src = objectUrl;

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Timed out loading video metadata'));
    }, 10_000);

    const onReady = () => {
      clearTimeout(timer);
      // Handle WebM files whose duration starts as Infinity until seeked
      if (!Number.isFinite(video.duration) || video.duration === 0) {
        const onSeeked = () => {
          video.removeEventListener('seeked', onSeeked);
          video.currentTime = 0;
          resolve();
        };
        video.addEventListener('seeked', onSeeked, { once: true });
        try {
          video.currentTime = 1e6;
        } catch {
          resolve();
        }
      } else {
        resolve();
      }
    };

    const onError = () => {
      clearTimeout(timer);
      reject(new Error('Browser could not decode this video file'));
    };

    video.addEventListener('loadeddata', onReady, { once: true });
    video.addEventListener('error', onError, { once: true });
    video.load();
  });

  const width = video.videoWidth || 320;
  const height = video.videoHeight || 180;
  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1.0;

  return {
    video,
    objectUrl,
    duration,
    width,
    height,
    cleanup: () => {
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(objectUrl);
    }
  };
}

export async function seekVideoTo(video: HTMLVideoElement, targetSec: number): Promise<void> {
  const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : targetSec + 1;
  const clamped = Math.max(0, Math.min(dur - 0.005, targetSec));
  if (Math.abs(video.currentTime - clamped) < 0.01 && video.readyState >= 2) {
    return;
  }
  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, 1200);
    video.addEventListener('seeked', done, { once: true });
    try {
      video.currentTime = clamped;
    } catch {
      done();
    }
  });
}

async function canvasToBlobBytes(
  canvas: HTMLCanvasElement,
  mime: string,
  quality = 0.92
): Promise<Uint8Array> {
  if (typeof canvas.toBlob === 'function') {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));
    if (blob) {
      return readBlobBytes(blob);
    }
  }
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    return encodeRgbaToPng(rgba, canvas.width, canvas.height);
  }
  return new Uint8Array(0);
}

export async function createSamplePlayableVideoFile(
  durationSec = 1.2,
  width = 320,
  height = 180,
  fps = 20
): Promise<File> {
  if (
    typeof document === 'undefined' ||
    typeof MediaRecorder === 'undefined'
  ) {
    const bytes = createMinimalWebmSample(width, height, durationSec);
    return new File([new Uint8Array(bytes)], 'sample-video.webm', { type: 'video/webm' });
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const captureFn = (canvas as unknown as { captureStream?: (r?: number) => MediaStream }).captureStream;
  if (!ctx || typeof captureFn !== 'function') {
    const bytes = createMinimalWebmSample(width, height, durationSec);
    return new File([new Uint8Array(bytes)], 'sample-video.webm', { type: 'video/webm' });
  }

  const stream = captureFn.call(canvas, fps);
  const { mime } = selectSupportedRecorderMime('webm');
  const chunks: BlobPart[] = [];

  const drawDemoFrame = (progress: number) => {
    ctx.fillStyle = '#f4f0e8';
    ctx.fillRect(0, 0, width, height);

    // Neo-brutalist color bands
    const bandColors = ['#ffd84d', '#6ee7b7', '#7fd8ff', '#ff6b5e'];
    const bandW = width / bandColors.length;
    for (let i = 0; i < bandColors.length; i++) {
      ctx.fillStyle = bandColors[i];
      ctx.fillRect(i * bandW, 0, bandW, 18);
    }
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, width - 4, height - 4);

    // Animated square
    const sqSize = 44;
    const sx = 20 + progress * (width - sqSize - 40);
    const sy = height / 2 - sqSize / 2 + Math.sin(progress * Math.PI * 2) * 24;
    ctx.fillStyle = '#111111';
    ctx.fillRect(sx + 4, sy + 4, sqSize, sqSize);
    ctx.fillStyle = '#ffd84d';
    ctx.fillRect(sx, sy, sqSize, sqSize);
    ctx.strokeRect(sx, sy, sqSize, sqSize);

    ctx.fillStyle = '#111111';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`JELLYKIT DEMO · ${(progress * durationSec).toFixed(2)}s`, 16, height - 16);
  };

  drawDemoFrame(0);

  const recorder = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: 600_000
  });
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: recorder.mimeType || mime }));
    };
  });

  recorder.start(100);
  const totalFrames = Math.max(8, Math.round(durationSec * fps));
  const frameDelay = Math.max(25, Math.round(1000 / fps));
  for (let i = 0; i <= totalFrames; i++) {
    drawDemoFrame(i / totalFrames);
    await new Promise((r) => setTimeout(r, frameDelay));
  }
  if (recorder.state !== 'inactive') {
    recorder.stop();
  }
  stream.getTracks().forEach((t) => t.stop());

  const blob = await stopped;
  return new File([blob], 'sample-video.webm', { type: blob.type || 'video/webm' });
}

export async function extractVideoFrames(
  file: File,
  options: {
    startSec?: number;
    endSec?: number;
    count?: number;
    targetWidth?: number;
    format?: 'png' | 'jpg';
    quality?: number;
  } = {}
): Promise<{
  videoWidth: number;
  videoHeight: number;
  duration: number;
  frames: ExtractedVideoFrame[];
}> {
  const loaded = await loadVideoElement(file);
  try {
    const startSec = Math.max(0, options.startSec ?? 0);
    const endSec = Math.min(loaded.duration, Math.max(startSec + 0.05, options.endSec ?? loaded.duration));
    const count = Math.max(1, Math.min(60, Math.round(options.count ?? 6)));
    const targetW = Math.max(32, Math.round(options.targetWidth ?? Math.min(loaded.width, 640)));
    const targetH = Math.max(24, Math.round((loaded.height * targetW) / Math.max(1, loaded.width)));
    const fmt = options.format ?? 'png';
    const mime = fmt === 'jpg' ? 'image/jpeg' : 'image/png';
    const quality = options.quality ?? 0.92;

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');

    const frames: ExtractedVideoFrame[] = [];
    for (let i = 0; i < count; i++) {
      const ratio = count === 1 ? 0 : i / (count - 1);
      const t = startSec + ratio * Math.max(0, endSec - startSec);
      await seekVideoTo(loaded.video, t);
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(loaded.video, 0, 0, targetW, targetH);
      const bytes = await canvasToBlobBytes(canvas, mime, quality);
      const dataUrl = canvas.toDataURL(mime, quality);
      frames.push({
        index: i,
        timeSec: Number(t.toFixed(2)),
        width: targetW,
        height: targetH,
        bytes,
        dataUrl,
        mime,
        filename: `frame_${String(i + 1).padStart(3, '0')}.${fmt}`
      });
    }

    return {
      videoWidth: loaded.width,
      videoHeight: loaded.height,
      duration: loaded.duration,
      frames
    };
  } finally {
    loaded.cleanup();
  }
}

export async function buildContactSheetFromFrames(
  frames: ReadonlyArray<ExtractedVideoFrame>,
  options: ContactSheetOptions = {}
): Promise<{ bytes: Uint8Array; dataUrl: string; width: number; height: number; mime: string }> {
  if (frames.length === 0) {
    throw new Error('No frames available to build contact sheet');
  }
  const cols = Math.max(1, Math.min(8, Math.round(options.columns ?? 3)));
  const rows = Math.ceil(frames.length / cols);
  const tileW = Math.max(80, Math.round(options.tileWidth ?? 260));
  const aspect = frames[0].height / Math.max(1, frames[0].width);
  const tileH = Math.max(48, Math.round(tileW * aspect));
  const pad = Math.max(4, Math.round(options.padding ?? 12));
  const headerH = 44;
  const sheetW = pad + cols * (tileW + pad);
  const sheetH = headerH + pad + rows * (tileH + pad);

  const canvas = document.createElement('canvas');
  canvas.width = sheetW;
  canvas.height = sheetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.fillStyle = options.backgroundColor ?? '#f4f0e8';
  ctx.fillRect(0, 0, sheetW, sheetH);

  ctx.fillStyle = '#111111';
  ctx.font = 'bold 16px monospace';
  ctx.fillText(`VIDEO CONTACT SHEET · ${frames.length} THUMBNAILS`, pad, 28);

  const loadImg = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to decode frame thumbnail'));
      img.src = src;
    });

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = pad + col * (tileW + pad);
    const y = headerH + pad + row * (tileH + pad);
    const img = await loadImg(f.dataUrl);
    ctx.drawImage(img, x, y, tileW, tileH);
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, tileW, tileH);

    if (options.showTimestamps !== false) {
      const label = formatTimecode(f.timeSec);
      ctx.fillStyle = 'rgba(17,17,17,0.82)';
      ctx.fillRect(x + 6, y + tileH - 24, 68, 18);
      ctx.fillStyle = '#ffd84d';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(label, x + 11, y + tileH - 11);
    }
  }

  const fmt = options.format ?? 'png';
  const mime = fmt === 'jpg' ? 'image/jpeg' : 'image/png';
  const quality = options.quality ?? 0.92;
  const bytes = await canvasToBlobBytes(canvas, mime, quality);
  return { bytes, dataUrl: canvas.toDataURL(mime, quality), width: sheetW, height: sheetH, mime };
}

export async function convertVideoToGif(
  file: File,
  options: {
    startSec?: number;
    endSec?: number;
    fps?: number;
    targetWidth?: number;
    maxColors?: number;
    repeat?: number;
  } = {}
): Promise<{ bytes: Uint8Array; width: number; height: number; frameCount: number; durationSec: number }> {
  const loaded = await loadVideoElement(file);
  try {
    const startSec = Math.max(0, options.startSec ?? 0);
    const endSec = Math.min(loaded.duration, Math.max(startSec + 0.1, options.endSec ?? loaded.duration));
    const fps = Math.max(2, Math.min(20, options.fps ?? 8));
    const span = Math.max(0.1, endSec - startSec);
    const frameCount = Math.max(2, Math.min(80, Math.round(span * fps)));
    const targetW = Math.max(48, Math.min(800, Math.round(options.targetWidth ?? Math.min(loaded.width, 360))));
    const targetH = Math.max(32, Math.round((loaded.height * targetW) / Math.max(1, loaded.width)));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');

    const delayMs = Math.max(20, Math.round(1000 / fps));
    const gifFrames: GifFrameInput[] = [];
    for (let i = 0; i < frameCount; i++) {
      const t = startSec + (i / Math.max(1, frameCount - 1)) * span;
      await seekVideoTo(loaded.video, t);
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(loaded.video, 0, 0, targetW, targetH);
      const rgba = ctx.getImageData(0, 0, targetW, targetH).data;
      gifFrames.push({ rgba: new Uint8ClampedArray(rgba), width: targetW, height: targetH, delayMs });
    }

    const bytes = encodeFramesToGif(gifFrames, {
      maxColors: options.maxColors ?? 128,
      repeat: options.repeat ?? 0
    });
    return { bytes, width: targetW, height: targetH, frameCount, durationSec: span };
  } finally {
    loaded.cleanup();
  }
}

export async function processVideoWithCanvas(
  file: File,
  options: VideoProcessOptions = {},
  onProgress?: (pct: number) => void
): Promise<ProcessedVideoResult> {
  const loaded = await loadVideoElement(file);
  let audioCtx: AudioContext | null = null;
  try {
    const startSec = Math.max(0, options.startSec ?? 0);
    const endSec = Math.min(loaded.duration, Math.max(startSec + 0.1, options.endSec ?? loaded.duration));
    const speed = Math.max(0.25, Math.min(4, options.speed ?? 1));
    const rotateDeg = options.rotateDeg ?? 0;
    const flipH = Boolean(options.flipH);
    const flipV = Boolean(options.flipV);
    const fps = Math.max(10, Math.min(60, options.fps ?? 24));
    const { width: outW, height: outH, crop } = computeVideoOutputSize(loaded.width, loaded.height, {
      crop: options.crop,
      targetWidth: options.targetWidth,
      targetHeight: options.targetHeight,
      keepAspect: options.keepAspect,
      rotateDeg
    });

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');

    const captureFn = (canvas as unknown as { captureStream?: (r?: number) => MediaStream }).captureStream;
    if (typeof captureFn !== 'function' || typeof MediaRecorder === 'undefined') {
      throw new Error('MediaRecorder or canvas.captureStream is not supported in this browser');
    }

    const canvasStream = captureFn.call(canvas, fps);
    const combinedStream = new MediaStream();
    canvasStream.getVideoTracks().forEach((t) => combinedStream.addTrack(t));

    // Route audio track via AudioContext unless mute is enabled
    if (!options.mute) {
      try {
        const AudioCtxCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtxCtor) {
          audioCtx = new AudioCtxCtor();
          loaded.video.muted = false;
          loaded.video.volume = 1;
          const srcNode = audioCtx.createMediaElementSource(loaded.video);
          const destNode = audioCtx.createMediaStreamDestination();
          srcNode.connect(destNode);
          destNode.stream.getAudioTracks().forEach((t) => combinedStream.addTrack(t));
        }
      } catch {
        // Fallback to video-only stream when audio track routing is unavailable
        loaded.video.muted = true;
      }
    } else {
      loaded.video.muted = true;
    }

    const { mime, extension } = selectSupportedRecorderMime(options.format ?? 'auto');
    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(combinedStream, {
      mimeType: mime,
      videoBitsPerSecond: options.videoBitsPerSecond ?? 1_500_000
    });
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const stopPromise = new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        resolve(new Blob(chunks, { type: recorder.mimeType || mime }));
      };
    });

    const drawCurrentFrame = () => {
      ctx.save();
      ctx.clearRect(0, 0, outW, outH);
      ctx.translate(outW / 2, outH / 2);
      if (rotateDeg) ctx.rotate((rotateDeg * Math.PI) / 180);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      const drawW = rotateDeg === 90 || rotateDeg === 270 ? outH : outW;
      const drawH = rotateDeg === 90 || rotateDeg === 270 ? outW : outH;
      ctx.drawImage(
        loaded.video,
        crop.x,
        crop.y,
        crop.width,
        crop.height,
        -drawW / 2,
        -drawH / 2,
        drawW,
        drawH
      );
      ctx.restore();
    };

    await seekVideoTo(loaded.video, startSec);
    drawCurrentFrame();
    loaded.video.playbackRate = speed;

    recorder.start(100);
    try {
      await loaded.video.play();
    } catch {
      // Fallback: step frames manually if autoplay is blocked
    }

    const expectedRealMs = ((endSec - startSec) / speed) * 1000;
    const maxWallMs = Math.max(3000, expectedRealMs + 4000);
    const startedAt = Date.now();

    await new Promise<void>((resolve) => {
      let rafId = 0;
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        cancelAnimationFrame(rafId);
        loaded.video.pause();
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        onProgress?.(100);
        resolve();
      };

      const tick = () => {
        if (finished) return;
        drawCurrentFrame();
        const span = Math.max(0.05, endSec - startSec);
        const pct = Math.min(99, Math.max(0, Math.round(((loaded.video.currentTime - startSec) / span) * 100)));
        onProgress?.(pct);

        if (
          loaded.video.ended ||
          loaded.video.currentTime >= endSec - 0.02 ||
          Date.now() - startedAt > maxWallMs
        ) {
          finish();
          return;
        }
        rafId = requestAnimationFrame(tick);
      };

      loaded.video.addEventListener('ended', finish, { once: true });
      rafId = requestAnimationFrame(tick);
    });

    combinedStream.getTracks().forEach((t) => t.stop());
    const blob = await stopPromise;
    const bytes = await readBlobBytes(blob);

    return {
      blob,
      bytes,
      mime: blob.type || mime,
      extension,
      width: outW,
      height: outH,
      durationSec: Number(((endSec - startSec) / speed).toFixed(2)),
      originalBytes: file.size
    };
  } finally {
    if (audioCtx) {
      await audioCtx.close().catch(() => undefined);
    }
    loaded.cleanup();
  }
}
