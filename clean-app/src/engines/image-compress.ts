import { zlibSync } from 'fflate';
import { encodeImage } from './pdf-compress/image-job';
import type { FlatData, Kernel } from './pdf-compress/native/kernel';

// Compresses one picture with the PDF compressor's kernel: mozjpeg with a quality search, and
// PNG with a palette when the picture has few colours. No DOM, so it runs in a worker and in tests.

export type ImageLevel = 'recommended' | 'strong' | 'lossless';
export type ImageTarget = 'auto' | 'jpg' | 'png';

/**
 * JPEG quality is the lowest in `range` that reaches `psnr` dB at full size. A picture is viewed at
 * full size more often than a PDF page is, so the targets are higher than the PDF ones.
 */
export const IMAGE_LEVELS = {
  recommended: { psnr: 38, range: [50, 85] as [number, number], paletteFloor: 40 },
  strong: { psnr: 34, range: [30, 70] as [number, number], paletteFloor: 36 }
};

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < 8 + data.length; i++) crc = CRC_TABLE[(crc ^ out[i]) & 255] ^ (crc >>> 8);
  view.setUint32(8 + data.length, (crc ^ 0xffffffff) >>> 0);
  return out;
}

/** The kernel's Flate rows carry PNG filters, so they are the IDAT data of a PNG file as they are. */
export function flatToPng(flat: FlatData, w: number, h: number): Uint8Array {
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, w);
  view.setUint32(4, h);
  ihdr[8] = flat.depth;
  ihdr[9] = flat.palette ? 3 : flat.colors === 3 ? 2 : 0;
  const parts = [
    Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    chunk('IHDR', ihdr),
    ...(flat.palette ? [chunk('PLTE', flat.palette)] : []),
    chunk('IDAT', flat.data.length ? flat.data : zlibSync(new Uint8Array(0))),
    chunk('IEND', new Uint8Array(0))
  ];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

export interface CompressedImage { bytes: Uint8Array; format: 'jpg' | 'png' }

/** Compresses opaque RGB samples. */
export function compressRgb(k: Kernel, rgb: Uint8Array, w: number, h: number, level: ImageLevel, target: ImageTarget): CompressedImage {
  if (target === 'png' && level !== 'lossless') {
    const floor = IMAGE_LEVELS[level].paletteFloor;
    const flat = k.job(() => {
      const img = k.load(rgb, w, h, 3);
      // 256 colours when that keeps the picture close enough, every colour otherwise.
      const f = k.quantized(img, floor) || k.exact(img);
      const packed = k.packFlat(f, 127, 1, 10);
      k.freeFlat(f);
      return packed;
    });
    return { bytes: flatToPng(flat, w, h), format: 'png' };
  }
  const set = level === 'lossless' ? null : IMAGE_LEVELS[level];
  const run = (lossy: boolean, paletteFloor: number) =>
    encodeImage(k, {
      source: { kind: 'flate', bytes: rgb, w, h, n: 3, bpc: 8, deflated: false, rowFilter: false },
      w, h, lossy, grayscale: false, alpha: null, quality: 92, paletteFloor,
      target: set ? { psnr: set.psnr, range: set.range, factor: 1 } : undefined,
      cmyk: { quality: 60, subsample: '420' }, limit: Infinity
    });
  if (target === 'jpg') {
    const jpeg = k.job(() => {
      const img = k.load(rgb, w, h, 3);
      const subsample = k.flatness(img).flat || !set ? '444' : '420';
      return set
        ? k.jpegAtTarget(img, null, { factor: 1, target: set.psnr, range: set.range, subsample })
        : k.encodeJpeg(img, 95, subsample);
    });
    if (!jpeg) throw new Error('This image could not be compressed.');
    return { bytes: jpeg, format: 'jpg' };
  }
  const result = run(level !== 'lossless', set?.paletteFloor ?? 99);
  if (result.status !== 'ok' || !result.best) throw new Error('This image could not be compressed.');
  return result.best.kind === 'flat'
    ? { bytes: flatToPng(result.best, w, h), format: 'png' }
    : { bytes: result.best.data, format: 'jpg' };
}
