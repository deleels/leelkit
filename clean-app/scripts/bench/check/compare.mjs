const CAP = 99;
const CELL = 16;
const WINDOW = 8;

const toPsnr = (squares, samples) => squares === 0 ? CAP : Math.min(CAP, 10 * Math.log10((255 * 255 * samples) / squares));

function worstRegion(cells, across, down, width, height) {
  let worst = CAP;
  for (let y = 0; y < Math.max(1, down - 1); y++) {
    for (let x = 0; x < Math.max(1, across - 1); x++) {
      let squares = 0;
      for (const cy of [y, y + 1]) for (const cx of [x, x + 1]) if (cy < down && cx < across) squares += cells[cy * across + cx];
      const w = Math.min(width, (x + 2) * CELL) - x * CELL;
      const h = Math.min(height, (y + 2) * CELL) - y * CELL;
      worst = Math.min(worst, toPsnr(squares, w * h * 3));
    }
  }
  return worst;
}

function luma({ data, width, height }) {
  const out = new Float32Array(width * height);
  for (let i = 0; i < out.length; i++) out[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
  return out;
}

function structure(a, b) {
  const { width, height } = a;
  if (width < WINDOW || height < WINDOW) return 1;
  const [p, q] = [luma(a), luma(b)];
  const n = WINDOW * WINDOW;
  let total = 0;
  let windows = 0;
  for (let top = 0; top + WINDOW <= height; top += 4) {
    for (let left = 0; left + WINDOW <= width; left += 4) {
      let sp = 0, sq = 0, spp = 0, sqq = 0, spq = 0;
      for (let y = top; y < top + WINDOW; y++) {
        for (let i = y * width + left; i < y * width + left + WINDOW; i++) {
          const u = p[i], v = q[i];
          sp += u; sq += v; spp += u * u; sqq += v * v; spq += u * v;
        }
      }
      const mp = sp / n, mq = sq / n;
      const c1 = 6.5025, c2 = 58.5225;
      total += ((2 * mp * mq + c1) * (2 * (spq / n - mp * mq) + c2)) / ((mp * mp + mq * mq + c1) * (spp / n - mp * mp + sqq / n - mq * mq + c2));
      windows++;
    }
  }
  return total / windows;
}

export function isBlank({ data }) {
  const first = new Uint32Array(data.buffer, data.byteOffset, data.length / 4);
  return first.every((pixel) => pixel === first[0]);
}

export function comparePictures(a, b) {
  if (a.width !== b.width || a.height !== b.height) return { psnr: 0, ssim: 0, region: 0 };
  if (Buffer.compare(a.data, b.data) === 0) return { psnr: CAP, ssim: 1, region: CAP };
  const across = Math.ceil(a.width / CELL);
  const down = Math.ceil(a.height / CELL);
  const cells = new Float64Array(across * down);
  let squares = 0;
  for (let y = 0; y < a.height; y++) {
    const row = Math.floor(y / CELL) * across;
    for (let x = 0; x < a.width; x++) {
      const i = (y * a.width + x) * 4;
      const r = a.data[i] - b.data[i], g = a.data[i + 1] - b.data[i + 1], bl = a.data[i + 2] - b.data[i + 2];
      const square = r * r + g * g + bl * bl;
      cells[row + (x >> 4)] += square;
      squares += square;
    }
  }
  return { psnr: toPsnr(squares, a.width * a.height * 3), ssim: structure(a, b), region: worstRegion(cells, across, down, a.width, a.height) };
}
