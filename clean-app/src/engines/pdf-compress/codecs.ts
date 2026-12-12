import { zlibSync } from 'fflate';

// Codec access for the compression engine. Heavy codecs are WASM modules that load on
// first use. The browser loader imports them lazily; tests and the Node benchmark
// install their own loader with setCodecLoader().

export interface RasterImage {
  /** Interleaved samples, `channels` bytes per pixel. */
  data: Uint8Array;
  width: number;
  height: number;
  channels: 1 | 3 | 4;
}

export interface JpegEncodeOptions {
  quality: number; // 0..100
  /** 4:2:0 for photos, 4:4:4 for images with fine colored detail. */
  subsample: '420' | '444';
  progressive?: boolean;
}

export interface Codecs {
  /** Decodes a gray or RGB JPEG to gray (1) or RGB (3) samples. Null when it cannot. */
  decodeJpeg(bytes: Uint8Array): Promise<RasterImage | null>;
  /** Encodes gray (1 channel) or RGB (3 channel) samples with mozjpeg. */
  encodeJpeg(image: RasterImage, options: JpegEncodeOptions): Promise<Uint8Array>;
  /** Losslessly optimizes a PNG file with oxipng. */
  optimizePng(png: Uint8Array, level: number): Promise<Uint8Array>;
  /** zlib-wrapped Zopfli deflate. */
  zopfli(data: Uint8Array, iterations: number): Promise<Uint8Array>;
  /** Raw harfbuzz-subset.wasm instance exports. */
  harfbuzz(): Promise<WebAssembly.Exports>;
}

export type CodecLoader = () => Promise<Codecs>;

let loader: CodecLoader | null = null;
let cached: Promise<Codecs> | null = null;

export function setCodecLoader(next: CodecLoader): void {
  loader = next;
  cached = null;
}

export function getCodecs(): Promise<Codecs> {
  if (!cached) {
    const l = loader ?? browserCodecLoader;
    cached = l().catch((err) => { cached = null; throw err; });
  }
  return cached;
}

export function deflate9(data: Uint8Array): Uint8Array {
  return zlibSync(data, { level: 9, mem: 12 });
}

function toImageData(image: RasterImage): ImageData {
  const px = image.width * image.height;
  const rgba = new Uint8ClampedArray(px * 4);
  const d = image.data;
  if (image.channels === 1) {
    for (let p = 0, o = 0; p < px; p++, o += 4) { const g = d[p]; rgba[o] = g; rgba[o + 1] = g; rgba[o + 2] = g; rgba[o + 3] = 255; }
  } else if (image.channels === 3) {
    for (let p = 0, s = 0, o = 0; p < px; p++, s += 3, o += 4) { rgba[o] = d[s]; rgba[o + 1] = d[s + 1]; rgba[o + 2] = d[s + 2]; rgba[o + 3] = 255; }
  } else {
    rgba.set(d.subarray(0, px * 4));
  }
  if (typeof ImageData !== 'undefined') return new ImageData(rgba, image.width, image.height);
  return { data: rgba, width: image.width, height: image.height, colorSpace: 'srgb' } as ImageData;
}

/** Collapses RGBA to gray when every pixel has R = G = B, else to RGB. */
export function fromRgba(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number, wantGray: boolean): RasterImage {
  const px = width * height;
  if (wantGray) {
    const g = new Uint8Array(px);
    for (let p = 0; p < px; p++) g[p] = rgba[p * 4];
    return { data: g, width, height, channels: 1 };
  }
  const rgb = new Uint8Array(px * 3);
  for (let p = 0, s = 0, o = 0; p < px; p++, s += 4, o += 3) { rgb[o] = rgba[s]; rgb[o + 1] = rgba[s + 1]; rgb[o + 2] = rgba[s + 2]; }
  return { data: rgb, width, height, channels: 3 };
}

/** Builds the mozjpeg encoder options for a quality and subsampling choice. */
export function mozjpegOptions(image: RasterImage, options: JpegEncodeOptions) {
  return {
    quality: Math.round(options.quality),
    baseline: false,
    arithmetic: false,
    progressive: options.progressive !== false,
    optimize_coding: true,
    smoothing: 0,
    color_space: image.channels === 1 ? 1 : 3,
    quant_table: 3,
    trellis_multipass: false,
    trellis_opt_zero: false,
    trellis_opt_table: false,
    trellis_loops: 1,
    auto_subsample: false,
    chroma_subsample: options.subsample === '444' ? 1 : 2,
    separate_chroma_quality: false,
    chroma_quality: Math.round(options.quality)
  };
}

export function makeCodecs(mods: {
  jpegEncode: (data: ImageData, opts: object) => Promise<ArrayBuffer>;
  jpegDecode: (data: ArrayBuffer) => Promise<ImageData>;
  oxipng: (data: ArrayBuffer, opts: object) => Promise<ArrayBuffer>;
  zopfliZlib: (data: Uint8Array, opts: object) => Promise<Uint8Array>;
  harfbuzzWasm: () => Promise<WebAssembly.Exports>;
}): Codecs {
  let hb: Promise<WebAssembly.Exports> | null = null;
  return {
    async decodeJpeg(bytes) {
      try {
        const copy = bytes.slice().buffer;
        const img = await mods.jpegDecode(copy);
        let gray = true;
        const d = img.data;
        for (let p = 0; p < d.length; p += 4) if (d[p] !== d[p + 1] || d[p] !== d[p + 2]) { gray = false; break; }
        return fromRgba(d, img.width, img.height, gray);
      } catch {
        return null;
      }
    },
    async encodeJpeg(image, options) {
      const out = await mods.jpegEncode(toImageData(image), mozjpegOptions(image, options));
      return new Uint8Array(out);
    },
    async optimizePng(png, level) {
      const out = await mods.oxipng(png.slice().buffer, { level, interlace: false, optimiseAlpha: false });
      return new Uint8Array(out);
    },
    zopfli(data, iterations) {
      return mods.zopfliZlib(data, { numiterations: iterations, blocksplitting: true, blocksplittingmax: 15 });
    },
    harfbuzz() {
      if (!hb) hb = mods.harfbuzzWasm();
      return hb;
    }
  };
}

const browserCodecLoader: CodecLoader = async () => {
  const [enc, dec, oxi, zop] = await Promise.all([
    import('@jsquash/jpeg/encode'),
    import('@jsquash/jpeg/decode'),
    import('@jsquash/oxipng/optimise'),
    import('@gfx/zopfli')
  ]);
  return makeCodecs({
    jpegEncode: (data, opts) => enc.default(data, opts),
    jpegDecode: (data) => dec.default(data),
    oxipng: (data, opts) => oxi.default(data, opts),
    zopfliZlib: (data, opts) => zop.zlibAsync(data, opts),
    harfbuzzWasm: async () => {
      const url = (await import('harfbuzzjs/dist/harfbuzz-subset.wasm?url')).default;
      const { instance } = await WebAssembly.instantiateStreaming(fetch(url), {});
      return instance.exports;
    }
  });
};
