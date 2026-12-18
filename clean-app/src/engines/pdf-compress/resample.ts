import type { RasterImage } from './codecs';

// Pixel resampling shared by the engine and the codec workers.

/** For each output index: its first source index, and its weights in a shared flat array. */
function boxWeights(src: number, dst: number): { start: Int32Array; offset: Int32Array; weights: Float64Array } {
  const r = src / dst;
  const start = new Int32Array(dst);
  const offset = new Int32Array(dst + 1);
  const weights = new Float64Array(src + 2 * dst);
  let o = 0;
  for (let i = 0; i < dst; i++) {
    const lo = i * r;
    const hi = Math.min(src, (i + 1) * r);
    const first = Math.floor(lo);
    const end = Math.min(src, Math.ceil(hi - 1e-9));
    start[i] = first;
    offset[i] = o;
    for (let k = first; k < end; k++) weights[o++] = (Math.min(hi, k + 1) - Math.max(lo, k)) / r;
  }
  offset[dst] = o;
  return { start, offset, weights };
}

/**
 * Area-average downscale for any channel count. Each output pixel is the mean of the
 * source area it covers, with fractional coverage at its edges. Rows stream through, so
 * memory stays near one output image.
 */
export function downscale(img: RasterImage, dw: number, dh: number): RasterImage {
  const { width: sw, height: sh, channels: c, data } = img;
  if (dw >= sw && dh >= sh) return img;
  dw = Math.min(dw, sw);
  dh = Math.min(dh, sh);
  const { start: xs, offset: xo, weights: xw } = boxWeights(sw, dw);
  const { start: ys, offset: yo, weights: yw } = boxWeights(sh, dh);
  const out = new Uint8Array(dw * dh * c);
  const rowLen = dw * c;
  // Horizontally resampled source rows; adjacent output rows share at most one, so a tiny cache suffices.
  let cachedIndex = -1;
  let cached = new Float64Array(rowLen);
  let spare = new Float64Array(rowLen);
  const hrow = (yy: number): Float64Array => {
    if (yy === cachedIndex) return cached;
    const row = spare;
    const base = yy * sw * c;
    // One loop per layout: this is the hottest code for high-resolution scans.
    if (c === 3) {
      for (let x = 0; x < dw; x++) {
        let r = 0, g = 0, b = 0;
        let p = base + xs[x] * 3;
        for (let j = xo[x], e = xo[x + 1]; j < e; j++, p += 3) { const w = xw[j]; r += data[p] * w; g += data[p + 1] * w; b += data[p + 2] * w; }
        const o = x * 3;
        row[o] = r; row[o + 1] = g; row[o + 2] = b;
      }
    } else {
      for (let x = 0; x < dw; x++) {
        for (let k = 0; k < c; k++) {
          let sum = 0;
          let p = base + xs[x] * c + k;
          for (let j = xo[x], e = xo[x + 1]; j < e; j++, p += c) sum += data[p] * xw[j];
          row[x * c + k] = sum;
        }
      }
    }
    spare = cached;
    cached = row;
    cachedIndex = yy;
    return row;
  };
  const acc = new Float64Array(rowLen);
  for (let y = 0; y < dh; y++) {
    acc.fill(0);
    for (let j = yo[y]; j < yo[y + 1]; j++) {
      const row = hrow(ys[y] + j - yo[y]);
      const w = yw[j];
      for (let i = 0; i < rowLen; i++) acc[i] += row[i] * w;
    }
    const o = y * rowLen;
    for (let i = 0; i < rowLen; i++) out[o + i] = acc[i] + 0.5; // the typed array truncates, which rounds
  }
  return { data: out, width: dw, height: dh, channels: c };
}

export function toGray(img: RasterImage): RasterImage {
  if (img.channels === 1) return img;
  const n = img.width * img.height;
  const g = new Uint8Array(n);
  const d = img.data;
  if (img.channels === 3) for (let p = 0; p < n; p++) g[p] = Math.round(0.299 * d[p * 3] + 0.587 * d[p * 3 + 1] + 0.114 * d[p * 3 + 2]);
  else for (let p = 0; p < n; p++) {
    const k = d[p * 4 + 3];
    const r = 255 - Math.min(255, d[p * 4] + k), gg = 255 - Math.min(255, d[p * 4 + 1] + k), b = 255 - Math.min(255, d[p * 4 + 2] + k);
    g[p] = Math.round(0.299 * r + 0.587 * gg + 0.114 * b);
  }
  return { data: g, width: img.width, height: img.height, channels: 1 };
}
