import { mergeYcck } from './jpeg-merge';
import { FILTER, type FlatData, type Kernel, type Pixels } from './native/kernel';

export type ImageSource =
  | { kind: 'jpeg'; bytes: Uint8Array; w: number; h: number; n: 1 | 3 | 4 }
  | {
      kind: 'flate'; bytes: Uint8Array; w: number; h: number; n: 1 | 3 | 4; bpc: number;
      deflated: boolean;
      rowFilter: boolean;
      indexed?: { n: 1 | 3 | 4; hival: number; lookup: Uint8Array };
    };

export interface ImageJob {
  source: ImageSource;
  w: number;
  h: number;
  lossy: boolean;
  grayscale: boolean;
  alpha: ImageSource | null;
  quality: number;
  target?: { psnr: number; range: [number, number]; factor: number };
  paletteFloor: number;
  cmyk: { quality: number; subsample: '420' | '444' };
  limit: number;
}

export type ImageEncoding = { kind: 'jpeg' | 'cmyk'; data: Uint8Array } | ({ kind: 'flat' } & FlatData);

export type ImageResult =
  | { status: 'ok'; channels: 1 | 3 | 4; best: ImageEncoding | null }
  | { status: 'inflate' | 'unreadable' };

export interface MaskJob {
  source: ImageSource;
  w: number;
  h: number;
  jpegFloor?: number;
}
export type MaskResult = { w: number; h: number; best: ImageEncoding } | null;

class Damaged extends Error {}

function decode(k: Kernel, s: ImageSource, w: number, h: number): (Pixels & { adobe?: number | null }) | null {
  if (s.kind === 'jpeg') {
    let img = k.decodeJpeg(s.bytes, { w: s.w, h: s.h, tw: w, th: h });
    if (!img || (img.c === 4) !== (s.n === 4)) return null;
    if (img.c !== s.n) { const src = img; img = { ...k.convert(src, s.n as 1 | 3), adobe: null }; k.free(src); }
    return img;
  }
  const row = Math.ceil((s.w * s.n * s.bpc) / 8) + (s.rowFilter ? 1 : 0);
  const raw = s.deflated ? k.inflate(s.bytes, row * s.h + 64) : s.bytes;
  if (!raw) throw new Damaged();
  const img = k.unpack(raw, s.w, s.h, s.n, s.bpc, { rowFilter: s.rowFilter, indexed: s.indexed });
  return img && k.downscale(img, w, h);
}

const GRAPHIC = FILTER.none | FILTER.sums | FILTER.entropy;
const EVERY = GRAPHIC | FILTER.up | FILTER.sub | FILTER.paeth | FILTER.pairs;

const flat = (data: FlatData): ImageEncoding => ({ kind: 'flat', ...data });

export function encodeImage(k: Kernel, job: ImageJob): ImageResult {
  try {
    return k.job(() => run(k, job));
  } catch (err) {
    if (err instanceof Damaged) return { status: 'inflate' };
    return { status: 'unreadable' };
  }
}

function run(k: Kernel, job: ImageJob): ImageResult {
  const decoded = decode(k, job.source, job.w, job.h);
  if (!decoded) return { status: 'unreadable' };
  let img: Pixels = decoded;
  if (job.grayscale && img.c !== 1) { img = k.convert(decoded, 1, 'luma'); k.free(decoded); }
  const ok = (best: ImageEncoding | null): ImageResult => ({ status: 'ok', channels: img.c, best });

  if (!job.lossy) {
    if (img.c === 4) return ok(null);
    const f = k.exact(img);
    const photo = !k.flatness(img).flat;
    k.free(img);
    const best = k.packFlat(f, photo ? GRAPHIC | FILTER.pairs : EVERY, photo ? 1 : 5, 12);
    k.freeFlat(f);
    return ok(flat(best));
  }

  if (img.c === 4) {
    return ok({ kind: 'cmyk', data: encodeCmyk(k, img, job.cmyk, decoded.adobe !== undefined && decoded.adobe !== null) });
  }

  // Under a soft mask, fully hidden pixels are invisible: flatten them so JPEG spends no
  // bytes there, and weight the quality search by opacity.
  let alpha: Pixels | null = null;
  if (job.alpha && job.alpha.w >= img.w && job.alpha.h >= img.h) {
    try { alpha = decode(k, job.alpha, img.w, img.h); } catch (err) { if (!(err instanceof Damaged)) throw err; }
    if (alpha) k.fillHidden(img, alpha);
  }

  const look = k.flatness(img);
  const subsample = look.flat ? '444' : '420';
  const drafts: Array<{ flat: number; size: number }> = [];
  if (look.flat) {
    const add = (f: number, filters = GRAPHIC) => { if (f) drafts.push({ flat: f, size: k.packFlat(f, filters, 1, 1).data.length }); };
    add(k.exact(img), look.colors !== null && look.colors <= 256 ? GRAPHIC : FILTER.sums);
    if ((look.colors === null || look.colors > 256) && img.c === 3) add(k.quantized(img, job.paletteFloor));
    drafts.sort((a, b) => a.size - b.size);
  }
  const draft = drafts[0];
  const beat = Math.min(job.limit, draft ? draft.size * 0.85 : Infinity);
  const jpeg = job.target
    ? k.jpegAtTarget(img, alpha, { factor: job.target.factor, target: job.target.psnr, range: job.target.range, subsample, beat: Number.isFinite(beat) ? beat : undefined })
    : k.encodeJpeg(img, job.quality, subsample);
  let best: ImageEncoding | null = jpeg && { kind: 'jpeg', data: jpeg };
  if (draft && draft.size * 0.5 < Math.min(job.limit, jpeg?.length ?? Infinity)) {
    const tiny = draft.size * 60 < img.w * img.h * img.c;
    const packed = k.packFlat(draft.flat, EVERY, tiny ? 5 : 1, tiny ? 12 : 10);
    if (!best || packed.data.length < best.data.length) best = flat(packed);
  }
  for (const d of drafts) k.freeFlat(d.flat);
  return ok(best);
}

/**
 * With an Adobe marker, a YCCK JPEG decodes to the same stored samples. The inverted C, M, Y
 * samples go through mozjpeg as RGB, whose YCbCr transform is the YCCK one, and K as gray,
 * because mozjpeg only optimizes the scans of files with one or three components.
 */
function encodeCmyk(k: Kernel, img: Pixels, o: ImageJob['cmyk'], ycck: boolean): Uint8Array {
  const merged = ycck && mergeYcck(k.encodeJpeg(k.convert(img, 3), o.quality, o.subsample), k.encodeJpeg(k.convert(img, 1, 3), o.quality, '444'));
  return merged || k.encodeJpeg(img, o.quality, o.subsample, ycck);
}

export function encodeMask(k: Kernel, job: MaskJob): MaskResult {
  try {
    return k.job(() => {
      const { w, h } = job.source;
      const full = decode(k, job.source, w, h);
      if (!full) return null;
      const tw = Math.min(w, job.w), th = Math.min(h, job.h);
      const sizes = [k.exact(full, false)];
      const fullSize = k.packFlat(sizes[0], GRAPHIC, 1, 1).data.length;
      const small = k.downscale(full, tw, th);
      let pick = sizes[0], pw = w, ph = h, draft = fullSize;
      if (tw < w || th < h) {
        sizes.push(k.exact(small, false));
        const size = k.packFlat(sizes[1], GRAPHIC, 1, 1).data.length;
        if (size < fullSize) { pick = sizes[1]; pw = tw; ph = th; draft = size; }
      }
      let jpeg: Uint8Array | null = null;
      if (job.jpegFloor) {
        for (const q of [60, 75, 88]) {
          const data = k.encodeJpeg(small, q, '444');
          if (data.length >= draft) break;
          const back = k.decodeJpeg(data);
          const good = back && k.psnr(small, back) >= job.jpegFloor;
          if (back) k.free(back);
          if (good) { jpeg = data; break; }
        }
      }
      let out: MaskResult = jpeg && { w: tw, h: th, best: { kind: 'jpeg', data: jpeg } };
      if (!jpeg || draft * 0.5 < jpeg.length) {
        const packed = k.packFlat(pick, EVERY, 1, 10);
        if (!jpeg || packed.data.length <= jpeg.length) out = { w: pw, h: ph, best: flat(packed) };
      }
      for (const f of sizes) k.freeFlat(f);
      return out;
    });
  } catch {
    return null;
  }
}
