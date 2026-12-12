// Baseline JPEG encoder for any number of components (1 to 4), with optimized Huffman
// tables. Used for CMYK images, which mozjpeg's WASM build cannot take as input.
// Components are encoded as given: no colour transform. The caller chooses the Adobe
// APP14 transform code so the output follows the same convention as the source image.

const ZIGZAG = new Int32Array([
  0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28,
  35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63
]);

const STD_LUMA = [
  16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62,
  18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99
];

/** IJG quality scaling of a base table, in natural (row-major) order. */
export function scaledTable(base: number[], quality: number): Int32Array {
  const q = Math.max(1, Math.min(100, Math.round(quality)));
  const scale = q < 50 ? Math.floor(5000 / q) : 200 - q * 2;
  const t = new Int32Array(64);
  for (let i = 0; i < 64; i++) t[i] = Math.max(1, Math.min(255, Math.floor((base[i] * scale + 50) / 100)));
  return t;
}

const COS = (() => {
  const c = new Float64Array(64);
  for (let x = 0; x < 8; x++) for (let u = 0; u < 8; u++) c[x * 8 + u] = Math.cos(((2 * x + 1) * u * Math.PI) / 16) * (u === 0 ? Math.SQRT1_2 : 1);
  return c;
})();

/** Forward DCT and quantization of one 8x8 block (level-shifted samples) into zigzag order. */
function fdctQuant(block: Float64Array, qt: Int32Array, out: Int16Array, o: number, tmp: Float64Array): void {
  // Rows
  for (let y = 0; y < 8; y++) {
    for (let u = 0; u < 8; u++) {
      let s = 0;
      for (let x = 0; x < 8; x++) s += block[y * 8 + x] * COS[x * 8 + u];
      tmp[y * 8 + u] = s / 2;
    }
  }
  // Columns
  for (let u = 0; u < 8; u++) {
    for (let v = 0; v < 8; v++) {
      let s = 0;
      for (let y = 0; y < 8; y++) s += tmp[y * 8 + u] * COS[y * 8 + v];
      const coef = s / 2;
      const idx = v * 8 + u;
      const r = coef / qt[idx];
      // Dead-zone rounding for AC coefficients: values just above .5 cost more bits than they return.
      const a = Math.abs(r);
      const q = idx === 0 ? Math.round(r) : Math.floor(a + 0.5 - DEADZONE) * Math.sign(r);
      out[o + ZIGZAG_INV[idx]] = q;
    }
  }
}

let DEADZONE = 0.15;
export function setDeadzone(v: number) { DEADZONE = v; }

const ZIGZAG_INV = (() => {
  const inv = new Int32Array(64);
  for (let i = 0; i < 64; i++) inv[ZIGZAG[i]] = i;
  return inv;
})();

function bitLength(v: number): number {
  v = Math.abs(v);
  let n = 0;
  while (v) { n++; v >>= 1; }
  return n;
}

/** Optimal JPEG Huffman code lengths (ITU T.81 Annex K.2), limited to 16 bits. */
function buildTable(freq: Int32Array): { bits: number[]; vals: number[]; code: Int32Array; size: Int32Array } {
  const f = Array.from(freq);
  f[256] = 1; // reserve one code point so no code is all ones
  const codesize = new Array(257).fill(0);
  const others = new Array(257).fill(-1);
  for (;;) {
    let c1 = -1;
    let v = 1e18;
    for (let i = 0; i <= 256; i++) if (f[i] && f[i] <= v) { v = f[i]; c1 = i; }
    let c2 = -1;
    v = 1e18;
    for (let i = 0; i <= 256; i++) if (f[i] && f[i] <= v && i !== c1) { v = f[i]; c2 = i; }
    if (c2 < 0) break;
    f[c1] += f[c2];
    f[c2] = 0;
    codesize[c1]++;
    while (others[c1] >= 0) { c1 = others[c1]; codesize[c1]++; }
    others[c1] = c2;
    codesize[c2]++;
    while (others[c2] >= 0) { c2 = others[c2]; codesize[c2]++; }
  }
  const bits = new Array(33).fill(0);
  for (let i = 0; i <= 256; i++) if (codesize[i]) bits[codesize[i]]++;
  for (let i = 32; i > 16; i--) {
    while (bits[i] > 0) {
      let j = i - 2;
      while (bits[j] === 0) j--;
      bits[i] -= 2;
      bits[i - 1]++;
      bits[j + 1] += 2;
      bits[j]--;
    }
  }
  let i = 16;
  while (bits[i] === 0) i--;
  bits[i]--; // remove the reserved code point
  const vals: number[] = [];
  for (let len = 1; len <= 32; len++) for (let s = 0; s <= 255; s++) if (codesize[s] === len) vals.push(s);
  const outBits = bits.slice(1, 17);
  // Canonical codes
  const code = new Int32Array(256);
  const size = new Int32Array(256);
  let k = 0;
  let c = 0;
  for (let len = 1; len <= 16; len++) {
    for (let n = 0; n < outBits[len - 1]; n++) { code[vals[k]] = c; size[vals[k]] = len; c++; k++; }
    c <<= 1;
  }
  return { bits: outBits, vals, code, size };
}

class Bits {
  private buf: number[] = [];
  private acc = 0;
  private n = 0;
  put(code: number, len: number): void {
    for (let i = len - 1; i >= 0; i--) {
      this.acc = (this.acc << 1) | ((code >>> i) & 1);
      if (++this.n === 8) {
        this.buf.push(this.acc);
        if (this.acc === 0xff) this.buf.push(0);
        this.acc = 0;
        this.n = 0;
      }
    }
  }
  finish(): number[] {
    if (this.n) { const b = (this.acc << (8 - this.n)) | ((1 << (8 - this.n)) - 1); this.buf.push(b); if (b === 0xff) this.buf.push(0); }
    return this.buf;
  }
}

const STD_CHROMA = [
  17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, 99, 99, 99, 99, 99, 99,
  99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99, 99
];

export interface PlanarImage {
  width: number;
  height: number;
  planes: Uint8Array[];
}

export interface PlanarJpegOptions {
  quality: number;
  /** Adobe APP14 transform code to write (0 = none/CMYK, 1 = YCbCr, 2 = YCCK), or null for no APP14 marker. */
  adobeTransform: number | null;
  /**
   * Per component: sampling factor (1 or 2, same both ways) and table class (0 luma, 1 chroma).
   * A component with factor 1 while another has 2 must be given at half size (ceil).
   * Defaults to full resolution and luma tables for every component.
   */
  components?: Array<{ sampling: 1 | 2; table: 0 | 1 }>;
}

export function encodePlanarJpeg(image: PlanarImage, options: PlanarJpegOptions): Uint8Array {
  const { width, height, planes } = image;
  const nc = planes.length;
  const comps = options.components ?? planes.map(() => ({ sampling: 1 as const, table: 0 as const }));
  const qts = [scaledTable(STD_LUMA, options.quality), scaledTable(STD_CHROMA, options.quality)];
  const hmax = Math.max(...comps.map((c) => c.sampling));
  const mcuW = Math.ceil(width / (8 * hmax));
  const mcuH = Math.ceil(height / (8 * hmax));
  // Plane geometry per component.
  const geo = comps.map((c, i) => {
    const pw = hmax === c.sampling ? width : Math.ceil(width / 2);
    const ph = hmax === c.sampling ? height : Math.ceil(height / 2);
    const bw = mcuW * c.sampling;
    const bh = mcuH * c.sampling;
    if (planes[i].length < pw * ph) throw new Error('Plane size does not match sampling');
    return { pw, ph, bw, bh };
  });
  // Pass 1: transform every block.
  const coefs: Int16Array[] = geo.map((g) => new Int16Array(g.bw * g.bh * 64));
  const block = new Float64Array(64);
  const tmp = new Float64Array(64);
  for (let c = 0; c < nc; c++) {
    const p = planes[c];
    const { pw, ph, bw, bh } = geo[c];
    const qt = qts[comps[c].table];
    const out = coefs[c];
    for (let by = 0; by < bh; by++) {
      for (let bx = 0; bx < bw; bx++) {
        for (let y = 0; y < 8; y++) {
          const sy = Math.min(ph - 1, by * 8 + y);
          for (let x = 0; x < 8; x++) {
            const sx = Math.min(pw - 1, bx * 8 + x);
            block[y * 8 + x] = p[sy * pw + sx] - 128;
          }
        }
        fdctQuant(block, qt, out, (by * bw + bx) * 64, tmp);
      }
    }
  }
  const tables = Math.max(...comps.map((c) => c.table)) + 1;
  const dcFreq = Array.from({ length: tables }, () => new Int32Array(257));
  const acFreq = Array.from({ length: tables }, () => new Int32Array(257));
  type Emit = (t: number, dcSym: number, dcVal: number, dcLen: number, ac: Array<[number, number, number]>) => void;
  const walk = (emit: Emit) => {
    const pred = new Int32Array(nc);
    for (let my = 0; my < mcuH; my++) {
      for (let mx = 0; mx < mcuW; mx++) {
        for (let c = 0; c < nc; c++) {
          const s = comps[c].sampling;
          const { bw } = geo[c];
          const z = coefs[c];
          for (let v = 0; v < s; v++) {
            for (let h = 0; h < s; h++) {
              const base = ((my * s + v) * bw + mx * s + h) * 64;
              const diff = z[base] - pred[c];
              pred[c] = z[base];
              const dl = bitLength(diff);
              const ac: Array<[number, number, number]> = [];
              let run = 0;
              for (let k = 1; k < 64; k++) {
                const val = z[base + k];
                if (val === 0) { run++; continue; }
                while (run > 15) { ac.push([0xf0, 0, 0]); run -= 16; }
                const l = bitLength(val);
                ac.push([(run << 4) | l, val, l]);
                run = 0;
              }
              if (run > 0) ac.push([0x00, 0, 0]);
              emit(comps[c].table, dl, diff, dl, ac);
            }
          }
        }
      }
    }
  };
  walk((t, dcSym, _v, _l, ac) => { dcFreq[t][dcSym]++; for (const [sym] of ac) acFreq[t][sym]++; });
  const dc = dcFreq.map(buildTable);
  const ac = acFreq.map(buildTable);

  const bits = new Bits();
  walk((t, dcSym, dcVal, dcLen, acs) => {
    bits.put(dc[t].code[dcSym], dc[t].size[dcSym]);
    if (dcLen) bits.put(dcVal < 0 ? dcVal + (1 << dcLen) - 1 : dcVal, dcLen);
    for (const [sym, v, l] of acs) {
      bits.put(ac[t].code[sym], ac[t].size[sym]);
      if (l) bits.put(v < 0 ? v + (1 << l) - 1 : v, l);
    }
  });
  const scan = bits.finish();

  const out: number[] = [0xff, 0xd8];
  if (options.adobeTransform !== null) {
    out.push(0xff, 0xee, 0x00, 0x0e, 0x41, 0x64, 0x6f, 0x62, 0x65, 0x00, 0x64, 0x00, 0x00, 0x00, 0x00, options.adobeTransform);
  }
  for (let t = 0; t < tables; t++) {
    out.push(0xff, 0xdb, 0x00, 67, t);
    for (let i = 0; i < 64; i++) out.push(qts[t][ZIGZAG[i]]);
  }
  out.push(0xff, 0xc0, 0x00, 8 + nc * 3, 8, (height >> 8) & 0xff, height & 0xff, (width >> 8) & 0xff, width & 0xff, nc);
  for (let c = 0; c < nc; c++) out.push(c + 1, (comps[c].sampling << 4) | comps[c].sampling, comps[c].table);
  const dht = (cls: number, id: number, t: { bits: number[]; vals: number[] }) => {
    const len = 2 + 1 + 16 + t.vals.length;
    out.push(0xff, 0xc4, (len >> 8) & 0xff, len & 0xff, (cls << 4) | id, ...t.bits, ...t.vals);
  };
  for (let t = 0; t < tables; t++) { dht(0, t, dc[t]); dht(1, t, ac[t]); }
  out.push(0xff, 0xda, 0x00, 6 + nc * 2, nc);
  for (let c = 0; c < nc; c++) out.push(c + 1, (comps[c].table << 4) | comps[c].table);
  out.push(0x00, 0x3f, 0x00);
  const result = new Uint8Array(out.length + scan.length + 2);
  result.set(out);
  result.set(scan, out.length);
  result[result.length - 2] = 0xff;
  result[result.length - 1] = 0xd9;
  return result;
}

/**
 * Re-encodes CMYK-style samples as YCCK (Adobe transform 2): the inverted first three
 * stored samples go through the JPEG RGB to YCbCr transform, so a decoder (libjpeg, pdf.js)
 * gives the same stored samples back, and the two chroma planes are sampled at half resolution.
 */
export function encodeYcck(width: number, height: number, interleaved: Uint8Array, quality: number, subsample = true): Uint8Array {
  const n = width * height;
  const Y = new Uint8Array(n);
  const K = new Uint8Array(n);
  const sh = subsample ? 1 : 0;
  const cw = subsample ? Math.ceil(width / 2) : width;
  const ch = subsample ? Math.ceil(height / 2) : height;
  const cbSum = new Float64Array(cw * ch);
  const crSum = new Float64Array(cw * ch);
  const cnt = new Uint8Array(cw * ch);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      // Decoders turn YCC into R, G, B and output 255 - R, 255 - G, 255 - B as the first three samples.
      const r = 255 - interleaved[p * 4], g = 255 - interleaved[p * 4 + 1], b = 255 - interleaved[p * 4 + 2];
      Y[p] = Math.max(0, Math.min(255, Math.round(0.299 * r + 0.587 * g + 0.114 * b)));
      const q = (y >> sh) * cw + (x >> sh);
      cbSum[q] += -0.168736 * r - 0.331264 * g + 0.5 * b + 128;
      crSum[q] += 0.5 * r - 0.418688 * g - 0.081312 * b + 128;
      cnt[q]++;
      K[p] = interleaved[p * 4 + 3];
    }
  }
  const Cb = new Uint8Array(cw * ch);
  const Cr = new Uint8Array(cw * ch);
  for (let q = 0; q < cw * ch; q++) {
    Cb[q] = Math.max(0, Math.min(255, Math.round(cbSum[q] / cnt[q])));
    Cr[q] = Math.max(0, Math.min(255, Math.round(crSum[q] / cnt[q])));
  }
  return encodePlanarJpeg({ width, height, planes: [Y, Cb, Cr, K] }, {
    quality,
    adobeTransform: 2,
    components: subsample
      ? [{ sampling: 2, table: 0 }, { sampling: 1, table: 1 }, { sampling: 1, table: 1 }, { sampling: 2, table: 0 }]
      : [{ sampling: 1, table: 0 }, { sampling: 1, table: 1 }, { sampling: 1, table: 1 }, { sampling: 1, table: 0 }]
  });
}
