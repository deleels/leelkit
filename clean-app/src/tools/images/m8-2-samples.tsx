import { createPixelBuffer, type PixelBuffer } from '../../engines/image-filters';

function setPixel(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  a = 255
): void {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || xi >= w || yi < 0 || yi >= h) return;
  const idx = (yi * w + xi) * 4;
  data[idx] = r;
  data[idx + 1] = g;
  data[idx + 2] = b;
  data[idx + 3] = a;
}

function fillDisc(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  cx: number,
  cy: number,
  rad: number,
  r: number,
  g: number,
  b: number
): void {
  const rSq = rad * rad;
  for (let y = Math.max(0, Math.floor(cy - rad)); y <= Math.min(h - 1, Math.ceil(cy + rad)); y++) {
    for (let x = Math.max(0, Math.floor(cx - rad)); x <= Math.min(w - 1, Math.ceil(cx + rad)); x++) {
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= rSq) {
        setPixel(data, w, h, x, y, r, g, b);
      }
    }
  }
}

/**
 * Generates deterministic, crisp procedural sample images directly in a PixelBuffer
 * (zero Canvas/DOM dependency so it works identically in browsers and Vitest jsdom).
 */
export function createSamplePixelBuffer(toolId: string, w = 320, h = 220): PixelBuffer {
  const buf = createPixelBuffer(w, h);
  const { data } = buf;

  if (toolId === 'green-screen-remover') {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        setPixel(data, w, h, x, y, 0, 230, 64);
      }
    }
    fillDisc(data, w, h, w * 0.5, h * 0.36, 40, 255, 198, 128);
    for (let y = Math.floor(h * 0.52); y < Math.floor(h * 0.88); y++) {
      for (let x = Math.floor(w * 0.34); x < Math.floor(w * 0.66); x++) {
        setPixel(data, w, h, x, y, 91, 124, 250);
      }
    }
    fillDisc(data, w, h, w * 0.25, h * 0.3, 24, 255, 107, 94);
    return buf;
  }

  if (toolId === 'remove-white-background' || toolId === 'remove-background') {
    const bg: [number, number, number] =
      toolId === 'remove-white-background' ? [255, 255, 255] : [232, 242, 252];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        setPixel(data, w, h, x, y, bg[0], bg[1], bg[2]);
      }
    }
    fillDisc(data, w, h, w * 0.5, h * 0.5, 62, 91, 124, 250);
    fillDisc(data, w, h, w * 0.5, h * 0.5, 38, 255, 216, 77);
    fillDisc(data, w, h, w * 0.5, h * 0.5, 16, 255, 92, 138);
    return buf;
  }

  if (toolId === 'signature-extractor') {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const shade = Math.round(238 - (x / w) * 18 - (y / h) * 12);
        setPixel(data, w, h, x, y, shade, shade - 4, shade - 10);
      }
    }
    for (let t = 0; t <= 900; t++) {
      const u = t / 900;
      const sx = 36 + u * (w - 72) + Math.sin(u * 26) * 8;
      const sy =
        h * 0.52 -
        Math.sin(u * Math.PI * 5.5) * 34 * (1 - u * 0.35) +
        Math.cos(u * 19) * 10;
      fillDisc(data, w, h, sx, sy, 2.3, 18, 38, 92);
    }
    for (let t = 0; t <= 400; t++) {
      const u = t / 400;
      const ux = 48 + u * (w - 96);
      const uy = h * 0.74 - Math.sin(u * Math.PI) * 10;
      fillDisc(data, w, h, ux, uy, 1.8, 18, 38, 92);
    }
    return buf;
  }

  for (let y = 0; y < h; y++) {
    const ty = y / h;
    for (let x = 0; x < w; x++) {
      const tx = x / w;
      let r = Math.round(45 + tx * 90 + (1 - ty) * 65);
      let g = Math.round(125 + (1 - ty) * 95);
      let b = Math.round(215 + ty * 35);

      const hill1 = h * (0.62 + 0.08 * Math.sin(tx * Math.PI * 2.4));
      const hill2 = h * (0.76 + 0.06 * Math.cos(tx * Math.PI * 3.1));
      if (y > hill2) {
        r = 34;
        g = 112;
        b = 88;
      } else if (y > hill1) {
        r = 68;
        g = 166;
        b = 118;
      }
      setPixel(data, w, h, x, y, r, g, b);
    }
  }
  fillDisc(data, w, h, w * 0.76, h * 0.28, 32, 255, 216, 77);
  fillDisc(data, w, h, w * 0.28, h * 0.45, 26, 255, 92, 138);
  for (let y = Math.floor(h * 0.56); y < Math.floor(h * 0.86); y++) {
    for (let x = Math.floor(w * 0.58); x < Math.floor(w * 0.84); x++) {
      const border =
        x < Math.floor(w * 0.58) + 3 ||
        x > Math.floor(w * 0.84) - 4 ||
        y < Math.floor(h * 0.56) + 3 ||
        y > Math.floor(h * 0.86) - 4;
      if (border) setPixel(data, w, h, x, y, 17, 17, 17);
      else setPixel(data, w, h, x, y, 255, 169, 77);
    }
  }
  return buf;
}
