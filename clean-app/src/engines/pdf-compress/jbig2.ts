// Lossless JBIG2 encoder (ITU-T T.88) for 1-bit images, for PDF's JBIG2Decode filter.
//
// Two modes:
//   - generic region: the whole page coded with the context-based arithmetic coder,
//   - symbol mode: connected components become symbols in a dictionary shared by all
//     pages (JBIG2Globals), and each page is a text region that places them.
//
// Symbol mode only reuses a symbol when two components are bit-for-bit identical, and
// each component keeps only its own pixels, so OR-ing the placements gives back the
// exact page. No pattern matching, no refinement, no lossy substitution.
//
// Bitmaps here use 1 = foreground (JBIG2 "black"). The PDF JBIG2Decode filter inverts
// on output, so a PDF sample value of 0 corresponds to JBIG2 1.

const QE: ReadonlyArray<readonly [number, number, number, number]> = [
  [0x5601, 1, 1, 1], [0x3401, 2, 6, 0], [0x1801, 3, 9, 0], [0x0ac1, 4, 12, 0], [0x0521, 5, 29, 0], [0x0221, 38, 33, 0],
  [0x5601, 7, 6, 1], [0x5401, 8, 14, 0], [0x4801, 9, 14, 0], [0x3801, 10, 14, 0], [0x3001, 11, 17, 0], [0x2401, 12, 18, 0],
  [0x1c01, 13, 20, 0], [0x1601, 29, 21, 0], [0x5601, 15, 14, 1], [0x5401, 16, 14, 0], [0x5101, 17, 15, 0], [0x4801, 18, 16, 0],
  [0x3801, 19, 17, 0], [0x3401, 20, 18, 0], [0x3001, 21, 19, 0], [0x2801, 22, 19, 0], [0x2401, 23, 20, 0], [0x2201, 24, 21, 0],
  [0x1c01, 25, 22, 0], [0x1801, 26, 23, 0], [0x1601, 27, 24, 0], [0x1401, 28, 25, 0], [0x1201, 29, 26, 0], [0x1101, 30, 27, 0],
  [0x0ac1, 31, 28, 0], [0x09c1, 32, 29, 0], [0x08a1, 33, 30, 0], [0x0521, 34, 31, 0], [0x0441, 35, 32, 0], [0x02a1, 36, 33, 0],
  [0x0221, 37, 34, 0], [0x0141, 38, 35, 0], [0x0111, 39, 36, 0], [0x0085, 40, 37, 0], [0x0049, 41, 38, 0], [0x0025, 42, 39, 0],
  [0x0015, 43, 40, 0], [0x0009, 44, 41, 0], [0x0005, 45, 42, 0], [0x0001, 45, 43, 0], [0x5601, 46, 46, 0]
];

/** Adaptive context: state index and MPS packed as index*2 + mps. */
export class Contexts {
  readonly s: Uint8Array;
  constructor(size: number) { this.s = new Uint8Array(size * 2); }
}

/** MQ arithmetic encoder (T.88 Annex E). */
export class MQEncoder {
  private a = 0x8000;
  private c = 0;
  private ct = 12;
  private out: number[] = [0]; // out[0] is the dummy byte before the stream
  private get b() { return this.out[this.out.length - 1]; }

  encode(cx: Contexts, i: number, d: number): void {
    const st = cx.s;
    const idx = st[i * 2];
    const mps = st[i * 2 + 1];
    const [qe, nmps, nlps, sw] = QE[idx];
    this.a -= qe;
    if (d === mps) {
      if ((this.a & 0x8000) === 0) {
        if (this.a < qe) this.a = qe;
        else this.c += qe;
        st[i * 2] = nmps;
        this.renorm();
      } else {
        this.c += qe;
      }
    } else {
      if (this.a < qe) this.c += qe;
      else this.a = qe;
      if (sw) st[i * 2 + 1] = 1 - mps;
      st[i * 2] = nlps;
      this.renorm();
    }
  }

  private renorm(): void {
    do {
      this.a = (this.a << 1) & 0xffff;
      this.c = this.c * 2;
      this.ct--;
      if (this.ct === 0) this.byteOut();
    } while ((this.a & 0x8000) === 0);
  }

  private byteOut(): void {
    if (this.b === 0xff) {
      this.out.push(Math.floor(this.c / 0x100000) & 0xff);
      this.c = this.c % 0x100000;
      this.ct = 7;
    } else if (this.c < 0x8000000) {
      this.out.push(Math.floor(this.c / 0x80000) & 0xff);
      this.c = this.c % 0x80000;
      this.ct = 8;
    } else {
      this.out[this.out.length - 1]++;
      if (this.b === 0xff) {
        this.c = this.c % 0x8000000;
        this.out.push(Math.floor(this.c / 0x100000) & 0xff);
        this.c = this.c % 0x100000;
        this.ct = 7;
      } else {
        this.out.push(Math.floor(this.c / 0x80000) & 0xff);
        this.c = this.c % 0x80000;
        this.ct = 8;
      }
    }
  }

  finish(): Uint8Array {
    // SETBITS
    const tempc = this.c + this.a;
    this.c = this.c | 0xffff;
    if (this.c >= tempc) this.c -= 0x8000;
    this.c = this.c * 2 ** this.ct;
    this.byteOut();
    this.c = this.c * 2 ** this.ct;
    this.byteOut();
    if (this.b !== 0xff) this.out.push(0xff);
    this.out.push(0xac);
    return Uint8Array.from(this.out.slice(1));
  }
}

/** Integer arithmetic coder (T.88 Annex A.2). */
export class IntCoder {
  readonly cx = new Contexts(512);
  encode(enc: MQEncoder, value: number | null): void {
    let prev = 1;
    const bit = (d: number) => {
      enc.encode(this.cx, prev, d);
      prev = prev < 256 ? (prev << 1) | d : (((prev << 1) | d) & 511) | 256;
    };
    const bits = (v: number, n: number) => { for (let i = n - 1; i >= 0; i--) bit(Math.floor(v / 2 ** i) & 1); };
    if (value === null) { bit(1); bit(0); bits(0, 2); return; }
    const neg = value < 0;
    const v = Math.abs(value);
    bit(neg ? 1 : 0);
    if (v < 4) { bit(0); bits(v, 2); }
    else if (v < 20) { bit(1); bit(0); bits(v - 4, 4); }
    else if (v < 84) { bit(1); bit(1); bit(0); bits(v - 20, 6); }
    else if (v < 340) { bit(1); bit(1); bit(1); bit(0); bits(v - 84, 8); }
    else if (v < 4436) { bit(1); bit(1); bit(1); bit(1); bit(0); bits(v - 340, 12); }
    else { bit(1); bit(1); bit(1); bit(1); bit(1); bits(v - 4436, 32); }
  }
}

/** Symbol ID coder (T.88 Annex A.3). */
export class IdCoder {
  readonly cx: Contexts;
  constructor(readonly codeLen: number) { this.cx = new Contexts(1 << Math.max(1, codeLen + 1)); }
  encode(enc: MQEncoder, id: number): void {
    let prev = 1;
    for (let i = this.codeLen - 1; i >= 0; i--) {
      const d = (id >>> i) & 1;
      enc.encode(this.cx, prev, d);
      prev = (prev << 1) | d;
    }
  }
}

export interface Bitmap {
  width: number;
  height: number;
  /** One byte per pixel, 1 = foreground. */
  data: Uint8Array;
}

/**
 * Encodes a bitmap with generic region template 0 and the default AT pixels, using
 * the given contexts (shared across symbols in a dictionary).
 * Context bits follow the decoder's order: template pixels sorted by row, then column.
 */
export function encodeGeneric(enc: MQEncoder, cx: Contexts, bm: Bitmap, tpgdon: boolean): void {
  const { width: w, height: h, data } = bm;
  // Padded copy: 2 rows on top, 4 columns left and right.
  const pw = w + 8;
  const pad = new Uint8Array(pw * (h + 2));
  for (let y = 0; y < h; y++) pad.set(data.subarray(y * w, y * w + w), (y + 2) * pw + 4);
  let ltp = 0;
  for (let y = 0; y < h; y++) {
    const r0 = (y + 2) * pw + 4;
    const r1 = r0 - pw;
    const r2 = r1 - pw;
    if (tpgdon) {
      let same = 1;
      for (let x = 0; x < w; x++) if (pad[r0 + x] !== pad[r1 + x]) { same = 0; break; }
      // SLTP toggles LTP: encode 1 when the "row equals previous row" state changes.
      const sltp = same ^ ltp;
      enc.encode(cx, 0x9b25, sltp);
      ltp = same;
      if (ltp) continue;
    }
    for (let x = 0; x < w; x++) {
      const p = r0 + x;
      const q1 = r1 + x;
      const q2 = r2 + x;
      // Row y-2: x-2 (A4), x-1, x, x+1, x+2 (A3)
      // Row y-1: x-3 (A2), x-2, x-1, x, x+1, x+2, x+3 (A1)
      // Row y:   x-4, x-3, x-2, x-1
      const ctx =
        (pad[q2 - 2] << 15) | (pad[q2 - 1] << 14) | (pad[q2] << 13) | (pad[q2 + 1] << 12) | (pad[q2 + 2] << 11) |
        (pad[q1 - 3] << 10) | (pad[q1 - 2] << 9) | (pad[q1 - 1] << 8) | (pad[q1] << 7) | (pad[q1 + 1] << 6) | (pad[q1 + 2] << 5) | (pad[q1 + 3] << 4) |
        (pad[p - 4] << 3) | (pad[p - 3] << 2) | (pad[p - 2] << 1) | pad[p - 1];
      enc.encode(cx, ctx, pad[p]);
    }
  }
}

// ---------------------------------------------------------------------------
// Segment syntax
// ---------------------------------------------------------------------------

function u32(v: number): number[] { return [(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff]; }
function u16(v: number): number[] { return [(v >>> 8) & 0xff, v & 0xff]; }

function segment(number: number, type: number, refs: number[], page: number, data: Uint8Array | number[]): Uint8Array {
  const head: number[] = [...u32(number)];
  const pageLarge = page > 255;
  head.push((pageLarge ? 0x40 : 0) | type);
  if (refs.length > 4) throw new Error('Too many referred segments');
  head.push(refs.length << 5);
  for (const r of refs) {
    if (number <= 256) head.push(r & 0xff);
    else if (number <= 65536) head.push(...u16(r));
    else head.push(...u32(r));
  }
  if (pageLarge) head.push(...u32(page)); else head.push(page);
  head.push(...u32(data.length));
  const out = new Uint8Array(head.length + data.length);
  out.set(head);
  out.set(data, head.length);
  return out;
}

function pageInfo(width: number, height: number): number[] {
  // Lossless, default pixel 0, OR combination.
  return [...u32(width), ...u32(height), ...u32(0), ...u32(0), 0x01, 0x00, 0x00];
}

function regionInfo(width: number, height: number, x: number, y: number): number[] {
  return [...u32(width), ...u32(height), ...u32(x), ...u32(y), 0x00];
}

const AT0 = [3, -1, -3, -1, 2, -2, -2, -2].map((v) => v & 0xff);

function concat(parts: Array<Uint8Array | number[]>): Uint8Array {
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** A page coded as one immediate lossless generic region. */
export function encodeGenericPage(bm: Bitmap): Uint8Array {
  const enc = new MQEncoder();
  const cx = new Contexts(65536);
  encodeGeneric(enc, cx, bm, true);
  const data = enc.finish();
  const body = concat([regionInfo(bm.width, bm.height, 0, 0), [0x08], AT0, data]);
  return concat([segment(0, 48, [], 1, pageInfo(bm.width, bm.height)), segment(1, 39, [], 1, body)]);
}

// ---------------------------------------------------------------------------
// Connected components and symbol mode
// ---------------------------------------------------------------------------

interface Component {
  x: number;
  y: number;
  w: number;
  h: number;
  symbol: number;
}

interface SymbolBitmap extends Bitmap { key: string; uses: number }

/** 8-connected component labeling on 1-bit data, returning each component's own pixels. */
export function components(bm: Bitmap, maxSize = 4096): { boxes: Array<{ x: number; y: number; w: number; h: number; pixels: Uint8Array }> } {
  const { width: w, height: h, data } = bm;
  const labels = new Int32Array(w * h);
  const parent: number[] = [0];
  const find = (a: number) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const union = (a: number, b: number) => { a = find(a); b = find(b); if (a !== b) { if (a < b) parent[b] = a; else parent[a] = b; } };
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (!data[row + x]) continue;
      let l = 0;
      const nb = [
        x > 0 ? labels[row + x - 1] : 0,
        y > 0 && x > 0 ? labels[row - w + x - 1] : 0,
        y > 0 ? labels[row - w + x] : 0,
        y > 0 && x + 1 < w ? labels[row - w + x + 1] : 0
      ];
      for (const n of nb) if (n) { if (!l) l = n; else if (n !== l) union(l, n); }
      if (!l) { l = parent.length; parent.push(l); }
      labels[row + x] = l;
    }
  }
  const boxMap = new Map<number, { x0: number; y0: number; x1: number; y1: number }>();
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let l = labels[row + x];
      if (!l) continue;
      l = find(l);
      labels[row + x] = l;
      const b = boxMap.get(l);
      if (!b) boxMap.set(l, { x0: x, y0: y, x1: x, y1: y });
      else { if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y > b.y1) b.y1 = y; }
    }
  }
  const boxes: Array<{ x: number; y: number; w: number; h: number; pixels: Uint8Array }> = [];
  for (const [l, b] of boxMap) {
    const bw = b.x1 - b.x0 + 1;
    const bh = b.y1 - b.y0 + 1;
    // Very large components (frames, big shapes) are split into tiles so symbols stay small.
    for (let ty = 0; ty < bh; ty += maxSize) {
      for (let tx = 0; tx < bw; tx += maxSize) {
        const tw = Math.min(maxSize, bw - tx);
        const th = Math.min(maxSize, bh - ty);
        const px = new Uint8Array(tw * th);
        let any = false;
        for (let y = 0; y < th; y++) {
          const src = (b.y0 + ty + y) * w + b.x0 + tx;
          for (let x = 0; x < tw; x++) if (labels[src + x] === l) { px[y * tw + x] = 1; any = true; }
        }
        if (any) boxes.push({ x: b.x0 + tx, y: b.y0 + ty, w: tw, h: th, pixels: px });
      }
    }
  }
  return { boxes };
}

function keyOf(w: number, h: number, px: Uint8Array): string {
  // Pack bits for a compact, exact key.
  let s = `${w}x${h}:`;
  let acc = 0;
  let n = 0;
  for (let i = 0; i < px.length; i++) {
    acc = (acc << 1) | px[i];
    if (++n === 16) { s += String.fromCharCode(acc); acc = 0; n = 0; }
  }
  if (n) s += String.fromCharCode(acc << (16 - n));
  return s;
}

export interface Jbig2Document {
  /** JBIG2Globals stream data (symbol dictionaries), or null in generic mode. */
  globals: Uint8Array | null;
  /** Per-page JBIG2Decode stream data. */
  pages: Uint8Array[];
}

/**
 * Refinement coding, template 0 with default AT pixels (-1,-1). Context bits follow the
 * decoder: coding pixels (0,-1) (1,-1) (-1,0) (-1,-1), then reference pixels
 * (0,-1) (1,-1) (-1,0) (0,0) (1,0) (-1,1) (0,1) (1,1) (-1,-1), offset by (dx, dy).
 */
export function encodeRefinement(enc: MQEncoder, cx: Contexts, bm: Bitmap, ref: Bitmap, dx: number, dy: number): void {
  const { width: w, height: h, data } = bm;
  const rw = ref.width;
  const rh = ref.height;
  const rd = ref.data;
  const cur = (x: number, y: number) => (y < 0 || x < 0 || x >= w ? 0 : data[y * w + x]);
  const rp = (x: number, y: number) => {
    const xx = x - dx;
    const yy = y - dy;
    return yy < 0 || yy >= rh || xx < 0 || xx >= rw ? 0 : rd[yy * rw + xx];
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ctx =
        (cur(x, y - 1) << 12) | (cur(x + 1, y - 1) << 11) | (cur(x - 1, y) << 10) | (cur(x - 1, y - 1) << 9) |
        (rp(x, y - 1) << 8) | (rp(x + 1, y - 1) << 7) | (rp(x - 1, y) << 6) | (rp(x, y) << 5) | (rp(x + 1, y) << 4) |
        (rp(x - 1, y + 1) << 3) | (rp(x, y + 1) << 2) | (rp(x + 1, y + 1) << 1) | rp(x - 1, y - 1);
      enc.encode(cx, ctx, data[y * w + x]);
    }
  }
}

/** Number of differing pixels when ref is placed at (dx, dy) under bm. */
function xorCount(bm: Bitmap, ref: Bitmap, dx: number, dy: number, limit: number): number {
  let n = 0;
  const { width: w, height: h, data } = bm;
  for (let y = 0; y < h; y++) {
    const yy = y - dy;
    for (let x = 0; x < w; x++) {
      const xx = x - dx;
      const r = yy < 0 || yy >= ref.height || xx < 0 || xx >= ref.width ? 0 : ref.data[yy * ref.width + xx];
      if (r !== data[y * w + x] && ++n > limit) return n;
    }
  }
  // Reference pixels outside the target box are not coded, so they do not count.
  return n;
}

interface Placement { proto: number; dx: number; dy: number }

/**
 * Splits symbols into prototypes (coded on their own) and refined symbols (coded exactly,
 * as differences from a similar prototype). Returns the placement for each refined symbol.
 */
function clusterSymbols(symbols: SymbolBitmap[]): { protos: number[]; refined: Map<number, Placement> } {
  const order = symbols.map((_, i) => i).sort((a, b) => symbols[b].uses - symbols[a].uses);
  const protos: number[] = [];
  const buckets = new Map<string, number[]>();
  const refined = new Map<number, Placement>();
  const ones = symbols.map((s) => s.data.reduce((a, b) => a + b, 0));
  for (const i of order) {
    const s = symbols[i];
    let best: { proto: number; dx: number; dy: number; cost: number } | null = null;
    const limit = Math.max(4, Math.floor(ones[i] * 0.2));
    for (let dh = -2; dh <= 2; dh++) {
      for (let dw = -2; dw <= 2; dw++) {
        const list = buckets.get(`${s.width + dw}x${s.height + dh}`);
        if (!list) continue;
        for (const p of list) {
          if (Math.abs(ones[p] - ones[i]) > limit) continue;
          const ps = symbols[p];
          const cx = Math.round((s.width - ps.width) / 2);
          const cy = Math.round((s.height - ps.height) / 2);
          for (let oy = cy - 1; oy <= cy + 1; oy++) {
            for (let ox = cx - 1; ox <= cx + 1; ox++) {
              const cost = xorCount(s, ps, ox, oy, best ? Math.min(best.cost, limit) : limit);
              if (cost <= limit && (!best || cost < best.cost)) best = { proto: p, dx: ox, dy: oy, cost };
            }
          }
        }
      }
    }
    if (best) {
      refined.set(i, { proto: best.proto, dx: best.dx, dy: best.dy });
    } else {
      protos.push(i);
      const key = `${s.width}x${s.height}`;
      const list = buckets.get(key);
      if (list) list.push(i); else buckets.set(key, [i]);
    }
  }
  return { protos, refined };
}

/** Codes a symbol dictionary. With refine, symbols are refinements of input symbols. */
function symbolDictionary(
  number: number,
  refs: number[],
  list: number[],
  symbols: SymbolBitmap[],
  inputCount: number,
  refine: { placement: Map<number, Placement>; inputId: Map<number, number> } | null
): { segment: Uint8Array; order: number[] } {
  const order = [...list].sort((a, b) => symbols[a].height - symbols[b].height || symbols[a].width - symbols[b].width);
  const enc = new MQEncoder();
  const gb = new Contexts(65536);
  const gr = new Contexts(8192);
  const iadh = new IntCoder();
  const iadw = new IntCoder();
  const iaex = new IntCoder();
  const iaai = new IntCoder();
  const iardx = new IntCoder();
  const iardy = new IntCoder();
  const codeLen = Math.ceil(Math.log2(Math.max(1, inputCount + order.length)));
  const iaid = new IdCoder(codeLen);
  let prevH = 0;
  let i = 0;
  while (i < order.length) {
    const h = symbols[order[i]].height;
    iadh.encode(enc, h - prevH);
    prevH = h;
    let prevW = 0;
    while (i < order.length && symbols[order[i]].height === h) {
      const id = order[i];
      const s = symbols[id];
      iadw.encode(enc, s.width - prevW);
      prevW = s.width;
      if (refine) {
        const pl = refine.placement.get(id)!;
        iaai.encode(enc, 1);
        iaid.encode(enc, refine.inputId.get(pl.proto)!);
        iardx.encode(enc, pl.dx);
        iardy.encode(enc, pl.dy);
        encodeRefinement(enc, gr, s, symbols[pl.proto], pl.dx, pl.dy);
      } else {
        encodeGeneric(enc, gb, s, false);
      }
      i++;
    }
    iadw.encode(enc, null);
  }
  // Export flags: input symbols not exported, all new symbols exported.
  iaex.encode(enc, inputCount);
  iaex.encode(enc, order.length);
  const data = enc.finish();
  const flags = refine ? 0x0002 : 0x0000;
  const head: number[] = [...u16(flags), ...AT0];
  if (refine) head.push(0xff, 0xff, 0xff, 0xff);
  const body = concat([head, u32(order.length), u32(order.length), data]);
  return { segment: segment(number, 0, refs, 0, body), order };
}

/** Encodes pages with shared exact-match symbol dictionaries. */
export function encodeSymbolDocument(pages: Bitmap[], options: { refine?: boolean } = {}): Jbig2Document {
  const symbols: SymbolBitmap[] = [];
  const index = new Map<string, number>();
  const placements: Component[][] = [];
  for (const bm of pages) {
    const list: Component[] = [];
    for (const c of components(bm).boxes) {
      const key = keyOf(c.w, c.h, c.pixels);
      let id = index.get(key);
      if (id === undefined) {
        id = symbols.length;
        symbols.push({ width: c.w, height: c.h, data: c.pixels, key, uses: 0 });
        index.set(key, id);
      }
      symbols[id].uses++;
      list.push({ x: c.x, y: c.y, w: c.w, h: c.h, symbol: id });
    }
    placements.push(list);
  }

  const newId = new Int32Array(symbols.length);
  let globals: Uint8Array;
  let dictRefs: number[];
  let total: number;
  if (options.refine !== false && symbols.length > 1) {
    const { protos, refined } = clusterSymbols(symbols);
    const a = symbolDictionary(0, [], protos, symbols, 0, null);
    a.order.forEach((old, k) => { newId[old] = k; });
    const inputId = new Map<number, number>();
    a.order.forEach((old, k) => inputId.set(old, k));
    const refinedList = [...refined.keys()];
    if (refinedList.length) {
      const b = symbolDictionary(1, [0], refinedList, symbols, a.order.length, { placement: refined, inputId });
      b.order.forEach((old, k) => { newId[old] = a.order.length + k; });
      globals = concat([a.segment, b.segment]);
      dictRefs = [0, 1];
    } else {
      globals = a.segment;
      dictRefs = [0];
    }
    total = symbols.length;
  } else {
    const a = symbolDictionary(0, [], symbols.map((_, i) => i), symbols, 0, null);
    a.order.forEach((old, k) => { newId[old] = k; });
    globals = a.segment;
    dictRefs = [0];
    total = symbols.length;
  }

  const codeLen = Math.max(0, Math.ceil(Math.log2(Math.max(1, total))));
  const first = dictRefs.length;
  const out: Uint8Array[] = [];
  placements.forEach((list, p) => {
    const bm = pages[p];
    let best: Uint8Array | null = null;
    for (const logStrips of [0, 2, 3]) {
      const data = encodeTextRegion(list, newId, symbols, codeLen, logStrips);
      const body = concat([regionInfo(bm.width, bm.height, 0, 0), u16(textFlags(logStrips)), u32(list.length), data]);
      if (!best || body.length < best.length) best = body;
    }
    out.push(concat([segment(first, 48, [], 1, pageInfo(bm.width, bm.height)), segment(first + 1, 6, dictRefs, 1, best!)]));
  });
  return { globals, pages: out };
}

/** Text region flags: arithmetic, no refinement, REFCORNER = BOTTOMLEFT, OR, SBDSOFFSET 0. */
function textFlags(logStrips: number): number {
  return (logStrips & 3) << 2 | (0 << 4);
}

function encodeTextRegion(list: Component[], newId: Int32Array, symbols: SymbolBitmap[], codeLen: number, logStrips: number): Uint8Array {
  const strips = 1 << logStrips;
  const enc = new MQEncoder();
  const iadt = new IntCoder();
  const iafs = new IntCoder();
  const iads = new IntCoder();
  const iait = new IntCoder();
  const iaid = new IdCoder(codeLen);
  // BOTTOMLEFT: T is the bottom row of the symbol, S its left column.
  const items = list.map((c) => ({ s: c.x, t: c.y + c.h - 1, w: c.w, id: newId[c.symbol] }));
  const groups = new Map<number, typeof items>();
  for (const it of items) {
    const st = Math.floor(it.t / strips);
    let g = groups.get(st);
    if (!g) { g = []; groups.set(st, g); }
    g.push(it);
  }
  const keys = [...groups.keys()].sort((a, b) => a - b);
  iadt.encode(enc, 0); // STRIPT starts at 0
  let stripT = 0;
  let firstS = 0;
  for (const k of keys) {
    const g = groups.get(k)!.sort((a, b) => a.s - b.s || a.t - b.t);
    iadt.encode(enc, k - stripT);
    stripT = k;
    iafs.encode(enc, g[0].s - firstS);
    firstS = g[0].s;
    let curS = g[0].s;
    g.forEach((it, idx) => {
      if (idx > 0) iads.encode(enc, it.s - curS);
      curS = it.s;
      if (strips > 1) iait.encode(enc, it.t - k * strips);
      iaid.encode(enc, it.id);
      curS += it.w - 1;
    });
    iads.encode(enc, null);
  }
  void symbols;
  return enc.finish();
}

/** Packs a bitmap to PDF 1-bit rows (MSB first), with 1 = foreground written as sample 0. */
export function bitmapFromSamples(samples: Uint8Array, width: number, height: number, inkIsZero: boolean): Bitmap {
  const rowBytes = Math.ceil(width / 8);
  const data = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const bit = (samples[y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1;
      data[y * width + x] = inkIsZero ? 1 - bit : bit;
    }
  }
  return { width, height, data };
}
