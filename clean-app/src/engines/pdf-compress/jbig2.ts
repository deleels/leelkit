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

/**
 * QE flattened for the coder's inner loop. A state is index * 2 + mps, so one lookup gives
 * the next state for either symbol: NEXT[state * 2] after an MPS, NEXT[state * 2 + 1] after an LPS.
 */
const QE_VALUE = new Int32Array(QE.length * 2);
const NEXT = new Uint8Array(QE.length * 4);
QE.forEach(([qe, nmps, nlps, sw], i) => {
  for (let mps = 0; mps < 2; mps++) {
    const st = i * 2 + mps;
    QE_VALUE[st] = qe;
    NEXT[st * 2] = nmps * 2 + mps;
    NEXT[st * 2 + 1] = nlps * 2 + (sw ? 1 - mps : mps);
  }
});

/** Adaptive contexts, one state (index * 2 + mps) per context. */
export class Contexts {
  readonly s: Uint8Array;
  constructor(size: number) { this.s = new Uint8Array(size); }
}

/** MQ arithmetic encoder (T.88 Annex E). The C register never exceeds 28 bits, so int32 math is exact. */
export class MQEncoder {
  private a = 0x8000;
  private c = 0;
  private ct = 12;
  private out = new Uint8Array(1024); // out[0] is the dummy byte before the stream
  private n = 1;

  encode(cx: Contexts, i: number, d: number): void {
    const s = cx.s;
    const st = s[i];
    const qe = QE_VALUE[st];
    let a = this.a - qe;
    if (d === (st & 1)) {
      if (a & 0x8000) { this.c += qe; this.a = a; return; }
      if (a < qe) a = qe; else this.c += qe;
      s[i] = NEXT[st * 2];
    } else {
      if (a < qe) this.c += qe; else a = qe;
      s[i] = NEXT[st * 2 + 1];
    }
    do {
      a <<= 1;
      this.c <<= 1;
      if (--this.ct === 0) this.byteOut();
    } while ((a & 0x8000) === 0);
    this.a = a;
  }

  private byteOut(): void {
    if (this.n + 1 >= this.out.length) { const grown = new Uint8Array(this.out.length * 2); grown.set(this.out); this.out = grown; }
    const out = this.out;
    if (out[this.n - 1] !== 0xff && this.c >= 0x8000000) {
      out[this.n - 1]++;
      this.c &= 0x7ffffff;
    }
    if (out[this.n - 1] === 0xff) {
      out[this.n++] = this.c >>> 20;
      this.c &= 0xfffff;
      this.ct = 7;
    } else {
      out[this.n++] = this.c >>> 19;
      this.c &= 0x7ffff;
      this.ct = 8;
    }
  }

  finish(): Uint8Array {
    // SETBITS
    const tempc = this.c + this.a;
    this.c |= 0xffff;
    if (this.c >= tempc) this.c -= 0x8000;
    this.c <<= this.ct;
    this.byteOut();
    this.c <<= this.ct;
    this.byteOut();
    const tail = this.out[this.n - 1] !== 0xff ? [0xff, 0xac] : [0xac];
    const res = new Uint8Array(this.n - 1 + tail.length);
    res.set(this.out.subarray(1, this.n));
    res.set(tail, this.n - 1);
    return res;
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
  runs?: Runs;
}

/**
 * Colour changes of every row: foreground starts and ends in turn, left to right. A page is
 * mostly white, so walking its runs is far cheaper than walking its pixels.
 */
export interface Runs {
  /** Row y uses pos[rows[y]] up to pos[rows[y + 1]]. Always an even count. */
  rows: Int32Array;
  pos: Int32Array;
}

class RunWriter {
  readonly rows: Int32Array;
  pos = new Int32Array(8192);
  n = 0;
  constructor(height: number) { this.rows = new Int32Array(height + 1); }
  reserve(extra: number): void {
    if (this.n + extra <= this.pos.length) return;
    const grown = new Int32Array(Math.max(this.pos.length * 2, this.n + extra));
    grown.set(this.pos);
    this.pos = grown;
  }
  endRow(y: number, width: number): void {
    if ((this.n - this.rows[y]) & 1) this.pos[this.n++] = width;
    this.rows[y + 1] = this.n;
  }
}

export function runsOf(bm: Bitmap): Runs {
  if (bm.runs) return bm.runs;
  const { width: w, height: h, data } = bm;
  const out = new RunWriter(h);
  for (let y = 0; y < h; y++) {
    out.reserve(w + 2);
    let prev = 0;
    for (let x = 0, o = y * w; x < w; x++) if (data[o + x] !== prev) { prev ^= 1; out.pos[out.n++] = x; }
    out.endRow(y, w);
  }
  return (bm.runs = { rows: out.rows, pos: out.pos });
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
    // Each row's part of the context slides left one pixel at a time:
    //   row y-2: x-2 (A4) to x+2 (A3), row y-1: x-3 (A2) to x+3 (A1), row y: x-4 to x-1.
    let c2 = (pad[r2] << 2) | (pad[r2 + 1] << 1);
    let c1 = (pad[r1] << 3) | (pad[r1 + 1] << 2) | (pad[r1 + 2] << 1);
    let c0 = 0;
    for (let x = 0; x < w; x++) {
      c2 = (c2 & 31) | pad[r2 + x + 2];
      c1 = (c1 & 127) | pad[r1 + x + 3];
      const bit = pad[r0 + x];
      enc.encode(cx, (c2 << 11) | (c1 << 4) | c0, bit);
      c2 = (c2 << 1) & 31;
      c1 = (c1 << 1) & 127;
      c0 = ((c0 << 1) | bit) & 15;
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
  const { height: h } = bm;
  const { rows, pos } = runsOf(bm);
  // Runs are labelled, not pixels. Run r covers pos[2r] up to pos[2r + 1].
  const total = rows[h] >> 1;
  const parent = new Int32Array(total);
  const find = (a: number) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  for (let y = 0; y < h; y++) {
    let u = y > 0 ? rows[y - 1] >> 1 : 0;
    const uEnd = y > 0 ? rows[y] >> 1 : 0;
    for (let r = rows[y] >> 1, e = rows[y + 1] >> 1; r < e; r++) {
      parent[r] = r;
      const from = pos[r * 2], to = pos[r * 2 + 1];
      // 8-connected: runs of the row above that overlap [from - 1, to + 1).
      while (u < uEnd && pos[u * 2 + 1] < from) u++;
      for (let k = u; k < uEnd && pos[k * 2] <= to; k++) {
        const a = find(k), b = find(r);
        if (a < b) parent[b] = a; else parent[a] = b;
      }
    }
  }
  // The root is the component's first run, so components come out in scan order.
  const x0 = new Int32Array(total), y0 = new Int32Array(total), x1 = new Int32Array(total), y1 = new Int32Array(total);
  const slot = new Int32Array(total);
  const roots: number[] = [];
  const boxes: Array<{ x: number; y: number; w: number; h: number; pixels: Uint8Array }> = [];
  for (let y = 0; y < h; y++) {
    for (let r = rows[y] >> 1, e = rows[y + 1] >> 1; r < e; r++) {
      const l = (parent[r] = find(r));
      const from = pos[r * 2], to = pos[r * 2 + 1] - 1;
      if (l === r) { roots.push(l); x0[l] = from; y0[l] = y; x1[l] = to; y1[l] = y; continue; }
      if (from < x0[l]) x0[l] = from;
      if (to > x1[l]) x1[l] = to;
      y1[l] = y;
    }
  }
  // Very large components (frames, big shapes) are split into tiles so symbols stay small.
  const tiles: Array<(typeof boxes)[number] & { any: boolean }> = [];
  for (const l of roots) {
    const bw = x1[l] - x0[l] + 1;
    const bh = y1[l] - y0[l] + 1;
    slot[l] = tiles.length;
    for (let ty = 0; ty < bh; ty += maxSize) for (let tx = 0; tx < bw; tx += maxSize) {
      const tw = Math.min(maxSize, bw - tx);
      const th = Math.min(maxSize, bh - ty);
      tiles.push({ x: x0[l] + tx, y: y0[l] + ty, w: tw, h: th, pixels: new Uint8Array(tw * th), any: false });
    }
  }
  for (let y = 0; y < h; y++) {
    for (let r = rows[y] >> 1, e = rows[y + 1] >> 1; r < e; r++) {
      const l = parent[r];
      const across = Math.ceil((x1[l] - x0[l] + 1) / maxSize);
      const down = Math.floor((y - y0[l]) / maxSize);
      for (let x = pos[r * 2]; x < pos[r * 2 + 1];) {
        const i = Math.floor((x - x0[l]) / maxSize);
        const t = tiles[slot[l] + down * across + i];
        const to = Math.min(pos[r * 2 + 1], t.x + t.w);
        const o = (y - t.y) * t.w - t.x;
        t.pixels.fill(1, o + x, o + to);
        t.any = true;
        x = to;
      }
    }
  }
  for (const { any, ...box } of tiles) if (any) boxes.push(box);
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
  // Padded copies: the symbol, and the reference moved to the symbol's coordinates.
  const pw = w + 2;
  const cur = new Uint8Array(pw * (h + 2));
  const rp = new Uint8Array(pw * (h + 2));
  for (let y = 0; y < h; y++) cur.set(data.subarray(y * w, y * w + w), (y + 1) * pw + 1);
  for (let y = -1; y <= h; y++) {
    const yy = y - dy;
    if (yy < 0 || yy >= ref.height) continue;
    const from = Math.max(-1, dx), to = Math.min(w + 1, ref.width + dx);
    if (to > from) rp.set(ref.data.subarray(yy * ref.width + from - dx, yy * ref.width + to - dx), (y + 1) * pw + 1 + from);
  }
  for (let y = 0; y < h; y++) {
    const r = (y + 1) * pw + 1;
    for (let x = 0; x < w; x++) {
      const p = r + x, u = p - pw, d = p + pw;
      const ctx =
        (cur[u] << 12) | (cur[u + 1] << 11) | (cur[p - 1] << 10) | (cur[u - 1] << 9) |
        (rp[u] << 8) | (rp[u + 1] << 7) | (rp[p - 1] << 6) | (rp[p] << 5) | (rp[p + 1] << 4) |
        (rp[d - 1] << 3) | (rp[d] << 2) | (rp[d + 1] << 1) | rp[u - 1];
      enc.encode(cx, ctx, cur[p]);
    }
  }
}

/** Number of differing pixels when ref is placed at (dx, dy) under bm. Stops once above limit. */
function xorCount(bm: Bitmap, ref: Bitmap, dx: number, dy: number, limit: number): number {
  let n = 0;
  const { width: w, height: h, data } = bm;
  const { width: rw, height: rh, data: rd } = ref;
  const from = Math.max(0, dx), to = Math.min(w, rw + dx);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    const yy = y - dy;
    if (yy < 0 || yy >= rh) { for (let x = 0; x < w; x++) n += data[o + x]; } else {
      const ro = yy * rw - dx;
      for (let x = 0; x < from; x++) n += data[o + x];
      for (let x = from; x < to; x++) n += data[o + x] ^ rd[ro + x];
      for (let x = to; x < w; x++) n += data[o + x];
    }
    if (n > limit) return n;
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

/** Reads PDF 1-bit rows (MSB first). Pixels are unpacked on first use, because most coders need only the runs. */
export function bitmapFromSamples(samples: Uint8Array, width: number, height: number, inkIsZero: boolean): Bitmap {
  const rowBytes = Math.ceil(width / 8);
  const flip = inkIsZero ? 0xff : 0;
  const out = new RunWriter(height);
  for (let y = 0; y < height; y++) {
    out.reserve(width + 2);
    const { pos } = out;
    const row = y * rowBytes;
    let n = out.n;
    let last = 0; // the previous pixel
    for (let i = 0; i < rowBytes; i++) {
      const b = samples[row + i] ^ flip;
      // A set bit marks a pixel that differs from the one before it.
      let diff = b ^ ((last << 7) | (b >> 1));
      last = b & 1;
      while (diff) {
        const k = Math.clz32(diff) - 24;
        const x = i * 8 + k;
        if (x < width) pos[n++] = x;
        diff &= ~(0x80 >> k);
      }
    }
    out.n = n;
    out.endRow(y, width);
  }
  const runs: Runs = { rows: out.rows, pos: out.pos };
  let data: Uint8Array | null = null;
  return {
    width, height, runs,
    get data() {
      if (!data) {
        data = new Uint8Array(width * height);
        for (let y = 0; y < height; y++) for (let k = runs.rows[y]; k < runs.rows[y + 1]; k += 2) data.fill(1, y * width + runs.pos[k], y * width + runs.pos[k + 1]);
      }
      return data;
    }
  };
}
