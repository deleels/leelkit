import { encodeCcittG4 } from './ccitt';
import { getCodecs, type Codecs, type JpegEncodeOptions, type RasterImage } from './codecs';
import { bitmapFromSamples, encodeGenericPage, encodeSymbolDocument } from './jbig2';
import { encodePng } from './png';
import { exactPalette, psnr, quantize } from './quantize';
import { downscale, toGray } from './resample';

// The heavy, self-contained steps of the engine: samples in, encoded bytes out, no PDF
// objects. In the browser they run in a pool of workers (task-pool.ts); tests and the Node
// benchmark run them in place.

export interface JpegTargetJob {
  image: RasterImage;
  /** Opacity per pixel at the image's size, when it has a soft mask. */
  alpha: RasterImage | null;
  viewFactor: number;
  targetPsnr: number;
  range: [number, number];
  subsample: '420' | '444';
  /** Size of another candidate. The search stops once a JPEG good enough would be larger. */
  beat?: number;
}

/** A 1-bit image as PDF sample rows (MSB first, rows padded to whole bytes). */
export interface PackedBitmap {
  samples: Uint8Array;
  width: number;
  height: number;
  inkIsZero: boolean;
}

export interface BilevelGroupResult {
  /** Symbol dictionary shared by the group's JBIG2 pages, when that was smallest. */
  globals: Uint8Array | null;
  symbol: boolean;
  images: Array<{ data: Uint8Array; kind: 'jbig2' | 'g4' }>;
}

export interface ImageTasks {
  decodeJpeg(bytes: Uint8Array): Promise<RasterImage | null>;
  /** Decodes a JPEG whose size must be width x height, then scales it to tw x th. */
  decodeJpegScaled(bytes: Uint8Array, width: number, height: number, tw: number, th: number): Promise<RasterImage | null>;
  downscale(image: RasterImage, width: number, height: number): Promise<RasterImage>;
  encodeJpeg(image: RasterImage, options: JpegEncodeOptions): Promise<Uint8Array>;
  optimizePng(png: Uint8Array, level: number): Promise<Uint8Array>;
  /** Encodes at the lowest JPEG quality that reaches the target PSNR. Null when it cannot beat `beat`. */
  jpegAtTarget(job: JpegTargetJob): Promise<Uint8Array | null>;
  /** Exact PNG of a gray or RGB image, with a palette when it has at most 256 colours. */
  losslessPng(image: RasterImage, level: number): Promise<Uint8Array>;
  /** 256-colour PNG of an RGB image, or null when its PSNR is below the floor. */
  quantizedPng(image: RasterImage, floor: number, level: number): Promise<Uint8Array | null>;
  bilevelGroup(pages: PackedBitmap[]): Promise<BilevelGroupResult>;
}

export function localTasks(load: () => Promise<Codecs> = getCodecs): ImageTasks {
  return {
    decodeJpeg: async (bytes) => (await load()).decodeJpeg(bytes),
    async decodeJpegScaled(bytes, width, height, tw, th) {
      const img = await (await load()).decodeJpeg(bytes);
      return img && img.width === width && img.height === height ? downscale(img, tw, th) : null;
    },
    downscale: async (image, width, height) => downscale(image, width, height),
    encodeJpeg: async (image, options) => (await load()).encodeJpeg(image, options),
    optimizePng: async (png, level) => (await load()).optimizePng(png, level),
    async jpegAtTarget({ image, alpha, viewFactor, targetPsnr, range, subsample, beat }) {
      const codecs = await load();
      const quality = await searchQuality(image, viewFactor, targetPsnr, range, subsample, codecs, alpha, beat);
      if (quality === null) return null;
      return codecs.encodeJpeg(image, { quality, subsample });
    },
    async losslessPng(image, level) {
      const ch = image.channels as 1 | 3;
      const pal = ch === 3 && image.width * image.height <= 40_000_000 ? exactPalette(image.data, 3) : null;
      const png = pal ? encodePng(image.width, image.height, 1, pal.indices, pal.palette) : encodePng(image.width, image.height, ch, image.data);
      return (await load()).optimizePng(png, level);
    },
    async quantizedPng(image, floor, level) {
      const q = quantize(image.data, 256);
      const back = new Uint8Array(image.data.length);
      for (let p = 0; p < q.indices.length; p++) { const k = q.indices[p] * 3; back[p * 3] = q.palette[k]; back[p * 3 + 1] = q.palette[k + 1]; back[p * 3 + 2] = q.palette[k + 2]; }
      if (psnr(image.data, back) < floor) return null;
      return (await load()).optimizePng(encodePng(image.width, image.height, 1, q.indices, q.palette), level);
    },
    async bilevelGroup(pages) {
      const bitmaps = pages.map((p) => bitmapFromSamples(p.samples, p.width, p.height, p.inkIsZero));
      const images = bitmaps.map((bm): BilevelGroupResult['images'][number] => {
        const generic = encodeGenericPage(bm);
        // CCITT G4 uses 0 = black with BlackIs1 false; our foreground is "black".
        const g4 = encodeCcittG4(bm);
        return g4.length < generic.length ? { data: g4, kind: 'g4' } : { data: generic, kind: 'jbig2' };
      });
      const symbolDoc = encodeSymbolDocument(bitmaps);
      const total = symbolDoc.pages.reduce((s, p) => s + p.length, symbolDoc.globals?.length ?? 0);
      if (total >= images.reduce((s, c) => s + c.data.length, 0)) return { globals: null, symbol: false, images };
      return { globals: symbolDoc.globals, symbol: true, images: symbolDoc.pages.map((data) => ({ data, kind: 'jbig2' as const })) };
    }
  };
}

/** Cuts a tile out of an image. */
function crop(img: RasterImage, x: number, y: number, w: number, h: number): RasterImage {
  const c = img.channels;
  const out = new Uint8Array(w * h * c);
  for (let r = 0; r < h; r++) out.set(img.data.subarray(((y + r) * img.width + x) * c, ((y + r) * img.width + x + w) * c), r * w * c);
  return { data: out, width: w, height: h, channels: c };
}

/**
 * Finds the lowest JPEG quality whose PSNR reaches `target` dB once source and result are
 * both scaled down by `viewFactor` (to 100 DPI). Large images are measured on a 3 x 3 grid
 * of tiles. Each step interpolates between the qualities already measured, which takes
 * about 4 measurements where a plain bisection that starts at both ends takes 8.
 */
async function searchQuality(img: RasterImage, viewFactor: number, target: number, range: [number, number], subsample: '420' | '444', codecs: Codecs, alpha: RasterImage | null = null, beat = Infinity): Promise<number | null> {
  const f = viewFactor > 1.15 ? viewFactor : 1;
  const tiles: RasterImage[] = [];
  const masks: Array<RasterImage | null> = [];
  if (img.width * img.height <= 900_000) { tiles.push(img); masks.push(alpha); }
  else {
    // Tile size: a multiple of 16 (whole MCUs) that is also close to a whole number of view pixels.
    const size = Math.min(304, img.width, img.height) & ~15;
    for (let gy = 0; gy < 3; gy++) for (let gx = 0; gx < 3; gx++) {
      const x = Math.floor(((img.width - size) * (gx + 0.5)) / 3 / 16) * 16;
      const y = Math.floor(((img.height - size) * (gy + 0.5)) / 3 / 16) * 16;
      tiles.push(crop(img, Math.max(0, x), Math.max(0, y), size, size));
      masks.push(alpha ? crop(alpha, Math.max(0, x), Math.max(0, y), size, size) : null);
    }
  }
  const view = (t: RasterImage) => (f > 1 ? downscale(t, Math.max(1, Math.round(t.width / f)), Math.max(1, Math.round(t.height / f))) : t);
  const refs = tiles.map(view);
  const weights = masks.map((m) => (m ? view(m).data : null));
  let bytes = 0;
  const score = async (q: number): Promise<number> => {
    let se = 0, n = 0;
    bytes = 0;
    for (let i = 0; i < tiles.length; i++) {
      const jpeg = await codecs.encodeJpeg(tiles[i], { quality: q, subsample, progressive: false });
      bytes += jpeg.length;
      const dec = await codecs.decodeJpeg(jpeg);
      if (!dec) return 0;
      // The decoder may return RGB for a gray tile or the reverse; compare on the source layout.
      const got = dec.channels === tiles[i].channels ? dec : dec.channels === 3 && tiles[i].channels === 1 ? toGray(dec) : null;
      if (!got) return 0;
      const a = view(got).data, b = refs[i].data;
      const wt = weights[i];
      if (!wt) {
        for (let k = 0; k < a.length; k++) { const d = a[k] - b[k]; se += d * d; }
        n += a.length;
      } else {
        // Composited over the page, a pixel's visible error is its opacity times its difference.
        const c = tiles[i].channels;
        for (let k = 0; k < a.length; k++) { const w = wt[(k / c) | 0] / 255; const d = (a[k] - b[k]) * w; se += d * d; }
        n += a.length;
      }
    }
    return se === 0 ? 99 : 10 * Math.log10((255 * 255 * n) / se);
  };
  // fail = highest quality known to miss the target, pass = lowest known to meet it.
  const [min, max] = range;
  let fail = min - 1, pass = max + 1;
  let failAt = NaN, passAt = NaN;
  let q = Math.max(min, Math.min(max, Math.round(min + (max - min) * 0.4)));
  for (;;) {
    const got = await score(q);
    if (got >= target) { pass = q; passAt = got; } else {
      fail = q;
      failAt = got;
      // Higher quality only adds bytes. The final progressive file is up to about 10% smaller.
      if (tiles[0] === img && bytes * 0.9 >= beat) return null;
      // Far out of reach: measuring the top quality would not change the answer.
      if (q + (target - got) * 14 > max + 10) return max;
    }
    if (pass <= min) return min;
    if (fail >= max) return max;
    if (pass <= max && pass - fail <= 2) return pass;
    let next: number;
    if (Number.isNaN(failAt)) next = pass - Math.max(6, Math.ceil((passAt - target) * 14));
    else if (Number.isNaN(passAt)) next = fail + Math.max(6, Math.ceil((target - failAt) * 14));
    else next = Math.ceil(fail + ((pass - fail) * (target - failAt)) / (passAt - failAt));
    // Strictly inside the bracket, so every step shrinks it.
    q = Math.max(min, fail + 1, Math.min(max, pass - 1, next));
  }
}
