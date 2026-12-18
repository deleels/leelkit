import type { RasterImage } from './codecs';

// Pixel resampling shared by the engine and the codec workers.

/** For each output index, the source indices it covers and the exact share of each. */
function boxWeights(src: number, dst: number): Array<{ start: number; weights: Float64Array }> {
  const r = src / dst;
  const out = [];
  for (let i = 0; i < dst; i++) {
    const lo = i * r;
    const hi = Math.min(src, (i + 1) * r);
    const start = Math.floor(lo);
    const end = Math.min(src, Math.ceil(hi - 1e-9));
    const weights = new Float64Array(Math.max(1, end - start));
    for (let k = start; k < end; k++) weights[k - start] = (Math.min(hi, k + 1) - Math.max(lo, k)) / r;
    out.push({ start, weights });
  }
  return out;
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
  const xw = boxWeights(sw, dw);
  const yw = boxWeights(sh, dh);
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
    for (let x = 0; x < dw; x++) {
      const { start, weights } = xw[x];
      for (let k = 0; k < c; k++) {
        let sum = 0;
        for (let j = 0; j < weights.length; j++) sum += data[base + (start + j) * c + k] * weights[j];
        row[x * c + k] = sum;
      }
    }
    spare = cached;
    cached = row;
    cachedIndex = yy;
    return row;
  };
  const acc = new Float64Array(rowLen);
  for (let y = 0; y < dh; y++) {
    const { start, weights } = yw[y];
    acc.fill(0);
    for (let j = 0; j < weights.length; j++) {
      const row = hrow(start + j);
      const w = weights[j];
      for (let i = 0; i < rowLen; i++) acc[i] += row[i] * w;
    }
    const o = y * rowLen;
    for (let i = 0; i < rowLen; i++) out[o + i] = Math.min(255, Math.round(acc[i]));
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
