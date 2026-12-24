// Paints the chart strokes, the paper texture and the torn edges in src/assets/art.
// Run: node scripts/paint-paper.mjs   (needs Google Chrome)
// The scenes are Gemini's. scripts/import-paintings.mjs puts those in.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../src/assets/art/', import.meta.url));
mkdirSync(out, { recursive: true });


/** Neutral paper with raised strokes. It tiles, and CSS multiplies it over any colour. */
function paperInPage({ N }) {
  let s = 77; const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#808080'; x.fillRect(0, 0, N, N); x.lineCap = 'round';
  const T = (Math.PI * 2) / N;
  for (let k = 0; k < 900; k++) {
    let X = R() * N, Y = R() * N; const pts = [], L = 70 + R() * 130, w = 14 + R() * 20;
    for (let q = 0; q < 14; q++) { pts.push([X, Y]); const a = Math.sin(X * T * 2 + 1) * 1.1 + Math.cos(Y * T * 2) * 1.2 + Math.sin((X + Y) * T) * 0.8; X += (Math.cos(a) * L) / 14; Y += (Math.sin(a) * L) / 14; }
    for (let b = 0; b < 9; b++) { const o = (b / 8 - 0.5) * w, h = b === 0 ? 205 : b === 8 ? 60 : 118 + R() * 24; x.strokeStyle = `rgba(${h},${h},${h},.75)`; x.lineWidth = (w / 9) * 1.5;
      for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { x.beginPath(); pts.forEach(([a, d], i) => x[i ? 'lineTo' : 'moveTo'](a + dx + o * 0.5, d + dy + o)); x.stroke(); } }
  }
  const G = x.getImageData(0, 0, N, N), src = new Uint8ClampedArray(G.data), at = (a, b) => src[(((b + N) % N) * N + ((a + N) % N)) * 4];
  for (let y = 0; y < N; y++) for (let a = 0; a < N; a++) { const l = (at(a + 1, y) - at(a - 1, y) + at(a, y + 1) - at(a, y - 1)) * 0.07, v = 247 + Math.max(-17, Math.min(8, l)), i = (y * N + a) * 4; G.data[i] = G.data[i + 1] = G.data[i + 2] = v; }
  x.putImageData(G, 0, 0); return c.toDataURL('image/webp', 0.72);
}

/** One loaded brush stroke for the size chart: straight at the left end, dry and ragged at the right. */
function strokeInPage({ W, H, colors, seed }) {
  let s = seed; const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.lineCap = 'round'; return x; };
  const col = mk(), hgt = mk(); hgt.fillStyle = '#808080'; hgt.fillRect(0, 0, W, H);
  const lines = 46;
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < lines; i++) {
    const t = i / (lines - 1), y = H * (0.1 + t * 0.8) + (R() - 0.5) * 3, edge = Math.abs(t - 0.5) * 2, h = 60 + R() * 150;
    let x = -20; const end = W - 6 - R() * R() * 150 - edge * edge * 34;
    while (x < end) {
      const to = Math.min(end, x + 120 + R() * 420), c = colors[(R() * colors.length) | 0];
      for (const [ctx, style] of [[col, c], [hgt, `rgba(${h},${h},${h},.8)`]]) {
        ctx.strokeStyle = style; ctx.globalAlpha = pass ? 0.75 : 1; ctx.lineWidth = (H * 0.8 / lines) * (1.2 + R()); ctx.beginPath(); ctx.moveTo(x, y);
        ctx.bezierCurveTo(x + (to - x) / 3, y + Math.sin(x / 210) * 3, x + ((to - x) * 2) / 3, y + Math.sin(to / 210) * 3, to, y); ctx.stroke();
      }
      if (to >= end) break;
      x = to - 14;
    }
  }
  const C = col.getImageData(0, 0, W, H), D = C.data, G = hgt.getImageData(0, 0, W, H).data;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = (y * W + x) * 4, l = (G[i - 4] - G[i + 4] + G[i - W * 4] - G[i + W * 4]) * -0.13; D[i] += l; D[i + 1] += l; D[i + 2] += l; }
  col.putImageData(C, 0, 0); return col.canvas.toDataURL('image/webp', 0.8);
}
const strokes = {
  'stroke-before': { W: 1800, H: 128, seed: 31, colors: ['#8f7ba6', '#7d6a99', '#a58bb0', '#665b8c', '#c493a8'] },
  'stroke-after': { W: 1800, H: 128, seed: 47, colors: ['#fbb21f', '#f59f1c', '#fdc64a', '#f28c28', '#fbb829'] }
};

function torn(seed, height, rough) {
  let s = seed; const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const n = 150, y = []; let v = 0.5;
  for (let i = 0; i <= n; i++) { v += (R() - 0.5) * rough; v += (0.5 - v) * 0.12; y.push(Math.min(0.96, Math.max(0.1, v + (R() < 0.05 ? 0.2 : 0)))); }
  for (let i = 0; i < 8; i++) y[n - 7 + i] = y[n - 7 + i] * (1 - i / 7) + y[0] * (i / 7);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${height}" viewBox="0 0 1200 ${height}" preserveAspectRatio="none"><path d="M0 0H1200V${(y[n] * height).toFixed(1)}${y.map((q, i) => `L${1200 - i * 8} ${(y[n - i] * height).toFixed(1)}`).join('')}Z"/></svg>`;
}

const only = process.argv[2];
const save = (name, url) => { const b = Buffer.from(url.split(',')[1], 'base64'); writeFileSync(out + name, b); console.log(name, (b.length / 1024).toFixed(0) + ' KB'); };
const browser = await chromium.launch({ channel: 'chrome' });
await Promise.all([
  ...Object.entries(strokes).filter(([k]) => !only || k === only).map(async ([name, stroke]) => {
    const page = await browser.newPage(); save(`${name}.webp`, await page.evaluate(strokeInPage, stroke));
  }),
  ...(only ? [] : [(async () => { const page = await browser.newPage(); save('paper.webp', await page.evaluate(paperInPage, { N: 720 })); })()])
]);
await browser.close();
writeFileSync(out + 'torn-a.svg', torn(4242, 16, 0.42));
writeFileSync(out + 'torn-b.svg', torn(991, 30, 0.5));
