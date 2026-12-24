// Typed access to kernel.wasm (sources in /native): JPEG, Flate, pixel scaling and palettes.
// Pixels stay in the module's memory between steps, so an image job copies its input in
// once and its result out once.

interface Exports {
  memory: WebAssembly.Memory;
  _initialize(): void;
  alloc(bytes: number): number;
  release(ptr: number): void;
  downscale(src: number, sw: number, sh: number, c: number, dst: number, dw: number, dh: number): void;
  unpack(raw: number, w: number, h: number, comps: number, bpc: number, table: number, n: number, hival: number): number;
  convert(src: number, px: number, from: number, to: number, luma: number): number;
  fill_hidden(px: number, w: number, h: number, c: number, alpha: number): void;
  flatness(px: number, w: number, h: number, c: number): number;
  flat_exact(px: number, w: number, h: number, c: number, indexed: number): number;
  flat_quantized(px: number, w: number, h: number, floor: number): number;
  flat_pack(flat: number, strategies: number, trial: number, level: number, len: number, info: number): number;
  flat_free(flat: number): void;
  unfilter(data: number, row: number, rows: number, bpp: number): number;
  zlib_pack(data: number, n: number, level: number, len: number): number;
  zlib_unpack(data: number, n: number, guess: number, len: number): number;
  psnr(a: number, b: number, n: number): number;
  jpeg_decode(jpg: number, n: number, w: number, h: number, tw: number, th: number, info: number): number;
  jpeg_encode(px: number, w: number, h: number, c: number, quality: number, sub420: number, progressive: number, ycck: number, len: number): number;
  jpeg_at_target(px: number, w: number, h: number, c: number, alpha: number, factor: number, target: number, min: number, max: number, guess: number, sub420: number, beat: number, len: number, quality: number): number;
}

/** An image in the kernel's memory, `c` bytes per pixel. CMYK (4) holds the samples as stored. */
export interface Pixels { ptr: number; w: number; h: number; c: 1 | 3 | 4 }

/** Flate data of PNG-filtered rows, for a PDF image with /Predictor 15. */
export interface FlatData {
  data: Uint8Array;
  /** 1 gray or palette indexes, 3 RGB. */
  colors: 1 | 3;
  depth: number;
  palette: Uint8Array | null;
}

/** Row filter strategies for flat_pack, as a bit mask. */
export const FILTER = { none: 1, sums: 2, entropy: 4, up: 8, sub: 16, paeth: 32, pairs: 64 };

/** Past this much memory the next job gets a new instance, since WebAssembly memory cannot shrink. */
const KEEP_BYTES = 64 * 1024 * 1024;

export class Kernel {
  private x!: Exports;
  private info = 0;
  private owned: number[] = [];

  constructor(private readonly module: WebAssembly.Module) { this.start(); }

  private start(): void {
    // A system call that returns 0 without writing its results leaves the C code with random values.
    const calls: Record<string, (...args: number[]) => number> = {
      random_get: (ptr, n) => { crypto.getRandomValues(new Uint8Array(this.x.memory.buffer, ptr, n)); return 0; }
    };
    const wasi = new Proxy(calls, { get: (own, name: string) => own[name] ?? (() => { throw new Error(`The kernel made the system call ${name}.`); }) });
    this.x = new WebAssembly.Instance(this.module, { wasi_snapshot_preview1: wasi }).exports as unknown as Exports;
    this.x._initialize();
    this.info = this.x.alloc(32) >>> 0;
    this.owned = [];
  }

  /** Runs one job and frees its memory. A job that fails inside the module gets a new instance. */
  job<T>(work: () => T): T {
    try {
      const out = work();
      if (this.x.memory.buffer.byteLength > KEEP_BYTES) this.start();
      else { for (const p of this.owned) this.x.release(p); this.owned = []; }
      return out;
    } catch (err) {
      this.start();
      throw err;
    }
  }

  private own(ptr: number): number {
    if (!ptr) throw new Error('Out of memory.');
    this.owned.push(ptr >>> 0);
    return ptr >>> 0;
  }

  /** Frees an allocation before the job ends. */
  private drop(ptr: number): void {
    const i = this.owned.lastIndexOf(ptr);
    if (i >= 0) { this.owned.splice(i, 1); this.x.release(ptr); }
  }

  private ints(): Int32Array { return new Int32Array(this.x.memory.buffer, this.info, 8); }
  private copy(ptr: number, n: number): Uint8Array { return new Uint8Array(this.x.memory.buffer, ptr, n).slice(); }

  private put(bytes: Uint8Array): number {
    const p = this.own(this.x.alloc(bytes.length));
    new Uint8Array(this.x.memory.buffer).set(bytes, p);
    return p;
  }

  private takeResult(ptr: number): Uint8Array {
    const out = this.copy(ptr >>> 0, this.ints()[0]);
    this.x.release(ptr);
    return out;
  }

  load(bytes: Uint8Array, w: number, h: number, c: 1 | 3 | 4): Pixels {
    if (bytes.length < w * h * c) throw new Error('The image data is too short.');
    return { ptr: this.put(bytes), w, h, c };
  }

  read(img: Pixels): Uint8Array { return this.copy(img.ptr, img.w * img.h * img.c); }
  free(img: Pixels): void { this.drop(img.ptr); }

  /** Decodes a JPEG that must be w x h, at tw x th. `adobe` is its Adobe transform, or null without the marker. */
  decodeJpeg(bytes: Uint8Array, size?: { w: number; h: number; tw: number; th: number }): (Pixels & { adobe: number | null }) | null {
    const src = this.put(bytes);
    const out = this.x.jpeg_decode(src, bytes.length, size?.w ?? 0, size?.h ?? 0, size?.tw ?? 0, size?.th ?? 0, this.info);
    this.drop(src);
    if (!out) return null;
    const [c, adobe, w, h] = this.ints();
    return { ptr: this.own(out), w: size?.tw ?? w, h: size?.th ?? h, c: c as 1 | 3 | 4, adobe: adobe < 0 ? null : adobe };
  }

  /** Progressive JPEG. `ycck` applies to CMYK: transformed with the Adobe marker, or stored as is without it. */
  encodeJpeg(img: Pixels, quality: number, subsample: '420' | '444', ycck = false): Uint8Array {
    return this.takeResult(this.x.jpeg_encode(img.ptr, img.w, img.h, img.c, Math.round(quality), subsample === '420' ? 1 : 0, 1, ycck ? 1 : 0, this.info));
  }

  /** The smallest JPEG that reaches the target PSNR at `factor` times less resolution. Null when it cannot beat `beat` bytes. */
  jpegAtTarget(img: Pixels, alpha: Pixels | null, o: { factor: number; target: number; range: [number, number]; subsample: '420' | '444'; beat?: number }): Uint8Array | null {
    const out = this.x.jpeg_at_target(img.ptr, img.w, img.h, img.c, alpha?.ptr ?? 0, o.factor, o.target, o.range[0], o.range[1], 0, o.subsample === '420' ? 1 : 0, o.beat ?? 0, this.info, this.info + 4);
    return out ? this.takeResult(out) : null;
  }

  /** Frees `img` when it makes a smaller copy. */
  downscale(img: Pixels, w: number, h: number): Pixels {
    if (w >= img.w && h >= img.h) return img;
    const out: Pixels = { ptr: this.own(this.x.alloc(w * h * img.c)), w, h, c: img.c };
    this.x.downscale(img.ptr, img.w, img.h, img.c, out.ptr, w, h);
    this.free(img);
    return out;
  }

  /** A copy with another channel count: gray to RGB, CMYK to inverted C, M, Y, or to gray by one channel or by brightness. */
  convert(img: Pixels, to: 1 | 3, from: 'luma' | 0 | 3 = 0): Pixels {
    return { w: img.w, h: img.h, c: to, ptr: this.own(this.x.convert(img.ptr, img.w * img.h, img.c, to, from === 'luma' ? 1 : -1 - from)) };
  }

  /** PDF samples of any bit depth to one byte each, through the palette when there is one. */
  unpack(raw: Uint8Array, w: number, h: number, comps: 1 | 3 | 4, bpc: number, o: { rowFilter?: boolean; indexed?: { n: 1 | 3 | 4; hival: number; lookup: Uint8Array } } = {}): Pixels | null {
    const row = Math.ceil((w * comps * bpc) / 8);
    if (raw.length < (row + (o.rowFilter ? 1 : 0)) * h) return null;
    let src = this.put(raw);
    if (o.rowFilter) {
      const un = this.x.unfilter(src, row, h, Math.max(1, (comps * bpc) >> 3));
      this.drop(src);
      if (!un) return null;
      src = this.own(un);
    }
    if (bpc === 8 && !o.indexed) return { ptr: src, w, h, c: comps };
    const t = o.indexed ? this.put(o.indexed.lookup) : 0;
    const out = this.own(this.x.unpack(src, w, h, comps, bpc, t, o.indexed?.n ?? 0, o.indexed?.hival ?? 0));
    this.drop(src);
    return { ptr: out, w, h, c: o.indexed?.n ?? comps };
  }

  fillHidden(img: Pixels, alpha: Pixels): void { this.x.fill_hidden(img.ptr, img.w, img.h, img.c, alpha.ptr); }

  /** True for screenshots, charts and slides. `colors` is null when there are too many to count. */
  flatness(img: Pixels): { flat: boolean; colors: number | null } {
    const n = this.x.flatness(img.ptr, img.w, img.h, img.c);
    return { flat: n >= -1, colors: n >= 0 ? n : null };
  }

  psnr(a: Pixels, b: Pixels): number { return this.x.psnr(a.ptr, b.ptr, a.w * a.h * a.c); }

  /** The exact image as a Flat for `packFlat`. `palette` false keeps gray as gray. */
  exact(img: Pixels, palette = true): number { return this.x.flat_exact(img.ptr, img.w, img.h, img.c, palette ? 1 : 0); }
  /** The image in 256 colours, or 0 when that leaves its PSNR below the floor. */
  quantized(img: Pixels, floor: number): number { return this.x.flat_quantized(img.ptr, img.w, img.h, floor); }
  freeFlat(flat: number): void { this.x.flat_free(flat); }

  packFlat(flat: number, filters: number, trial: number, level: number): FlatData {
    const out = this.x.flat_pack(flat, filters, trial, level, this.info, this.info + 4);
    const [, depth, entries, at, colors] = this.ints();
    return { data: this.takeResult(out), depth, colors: colors as 1 | 3, palette: entries ? this.copy(at >>> 0, entries * 3) : null };
  }

  deflate(bytes: Uint8Array, level = 12): Uint8Array {
    const p = this.put(bytes);
    const out = this.takeResult(this.x.zlib_pack(p, bytes.length, level, this.info));
    this.drop(p);
    return out;
  }

  /** Null when the data is damaged. */
  inflate(bytes: Uint8Array, size = bytes.length * 4): Uint8Array | null {
    const p = this.put(bytes);
    const out = this.x.zlib_unpack(p, bytes.length, size, this.info);
    this.drop(p);
    return out ? this.takeResult(out) : null;
  }
}
