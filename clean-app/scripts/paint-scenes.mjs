// Paints the scenes, the chart strokes, the paper texture and the torn edges in src/assets/art.
// Run: node scripts/paint-scenes.mjs   (needs Google Chrome)
// Each scene is drawn flat, then painted over with brush strokes that follow the shape of
// each region. A second canvas records paint height, which is lit from the top left.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../src/assets/art/', import.meta.url));
mkdirSync(out, { recursive: true });

function paintInPage({ W, H, P, seed, quality }) {
  let s = seed;
  const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c.getContext('2d', { willReadFrequently: true }); };
  const noise = (x, k) => Math.sin(x * 1.7 + k) * 0.5 + Math.sin(x * 3.9 + k * 2.3) * 0.28 + Math.sin(x * 9.1 + k * 5.1) * 0.12;
  const base = mk(), ids = mk();
  const both = (draw, color, id) => { base.fillStyle = color; draw(base); base.fill(); ids.fillStyle = `rgb(${id},0,0)`; draw(ids); ids.fill(); };
  const hz = H * P.horizon, sx = W * P.sun[0], sy = H * P.sun[1], sr = H * P.sun[2];

  // Sky, with light spreading from the sun, and long clouds.
  let g = base.createLinearGradient(0, 0, 0, hz); P.sky.forEach((c, i) => g.addColorStop(i / (P.sky.length - 1), c));
  base.fillStyle = g; base.fillRect(0, 0, W, H); ids.fillStyle = 'rgb(10,0,0)'; ids.fillRect(0, 0, W, H);
  g = base.createRadialGradient(sx, sy, sr * 0.6, sx, sy, H * 0.75); g.addColorStop(0, P.glow); g.addColorStop(1, P.glow.slice(0, 7) + '00');
  base.fillStyle = g; base.fillRect(0, 0, W, hz * 1.1);
  for (let i = 0; i < 26; i++) { const cx = R() * W, cy = R() * hz * 0.8, rw = W * (0.05 + R() * 0.14); base.fillStyle = P.cloud[i % P.cloud.length] + '66'; base.beginPath(); base.ellipse(cx, cy, rw, H * (0.008 + R() * 0.02), 0, 0, 7); base.fill(); }
  both((c) => { c.beginPath(); c.arc(sx, sy, sr, 0, 7); }, P.sunColor, 20);

  const ridge = (y0, amp, k, f, color, id) => both((c) => { c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 6) c.lineTo(x, y0 + noise((x / W) * f, k) * amp); c.lineTo(W, H); }, color, id);
  ridge(hz - H * 0.07, H * 0.05, 3 + seed, 5, P.far, 30);

  // The volcano: two concave slopes and a broken crater.
  const vx = W * P.volcano[0], vt = H * P.volcano[1], vw = W * P.volcano[2], cr = W * 0.028;
  const slope = (d) => vt + (hz + H * 0.03 - vt) * (1 - Math.pow(Math.max(0, 1 - d), 2.1));
  const vol = (c) => { c.beginPath(); c.moveTo(vx - vw, hz + H * 0.05); for (let i = 60; i >= 0; i--) c.lineTo(vx - cr - (i / 60) * (vw - cr), slope(i / 60)); c.lineTo(vx - cr * 0.3, vt + H * 0.018); c.lineTo(vx + cr * 0.4, vt + H * 0.012); for (let i = 0; i <= 60; i++) c.lineTo(vx + cr + (i / 60) * (vw - cr), slope(i / 60)); c.lineTo(vx + vw, hz + H * 0.05); };
  g = base.createLinearGradient(vx - vw * 0.6, 0, vx + vw * 0.6, 0); const lit = sx > vx; g.addColorStop(lit ? 1 : 0, P.volcanoLit); g.addColorStop(0.5, P.volcanoMid); g.addColorStop(lit ? 0 : 1, P.volcanoDark);
  both(vol, g, 40);
  base.save(); vol(base); base.clip();
  for (let i = 0; i < 46; i++) { const a = (R() - 0.5) * 2; base.strokeStyle = (R() < 0.5 ? P.volcanoDark : P.volcanoLit) + '88'; base.lineWidth = 2 + R() * H * 0.008; base.beginPath(); base.moveTo(vx + a * cr, vt + H * 0.01); base.quadraticCurveTo(vx + a * vw * 0.22, vt + (hz - vt) * 0.55, vx + a * vw * 0.75, hz); base.stroke(); }
  g = base.createLinearGradient(0, vt + (hz - vt) * 0.55, 0, hz); g.addColorStop(0, P.mist + '00'); g.addColorStop(1, P.mist + 'cc'); base.fillStyle = g; base.fillRect(0, 0, W, H); base.restore();
  for (let i = 0; i < 16; i++) { base.fillStyle = P.cloud[0] + '77'; base.beginPath(); base.ellipse(vx + i * H * 0.017 + (R() - 0.5) * 12, vt - i * H * 0.011, H * (0.012 + i * 0.0028), H * (0.009 + i * 0.0014), 0, 0, 7); base.fill(); }

  ridge(hz + H * 0.0, H * 0.045, 8 + seed, 7, P.hill, 31);
  ridge(hz + H * 0.05, H * 0.04, 15 + seed, 11, P.trees, 32);
  for (let i = 0; i < 150; i++) { const x = R() * W, y = hz + H * 0.045 + noise((x / W) * 11, 15 + seed) * H * 0.04; base.fillStyle = [P.trees, P.treesLit, P.hill][i % 3]; base.beginPath(); base.ellipse(x, y, H * (0.008 + R() * 0.016), H * (0.01 + R() * 0.018), 0, 0, 7); base.fill(); }

  // Rice terraces: flooded paddies that reflect the sky, each with a green bank.
  const rows = 9, top = hz + H * 0.09;
  const ty = (i, x) => { const t = i / rows; const y = top + (H * 1.04 - top) * Math.pow(t, 1.55); return y + noise((x / W) * (4.2 - t * 1.6) + i * 0.55, seed + 2) * H * (0.018 + t * 0.06) + Math.pow((x / W - 0.52) * 2, 2) * -H * 0.05 * (1 - t * 0.4); };
  for (let i = 0; i < rows; i++) {
    const band = (off) => (c) => { c.beginPath(); c.moveTo(0, H + 9); for (let x = 0; x <= W; x += 6) c.lineTo(x, ty(i, x) + off); c.lineTo(W, H + 9); };
    const t = i / rows;
    both(band(0), P.bank[i % P.bank.length], 50 + i);
    const w0 = H * (0.009 + t * 0.022);
    g = base.createLinearGradient(0, 0, W, 0); const wt = P.water; wt.forEach((c, k) => g.addColorStop(k / (wt.length - 1), c));
    both(band(w0), i % 4 === 2 ? P.field[(i >> 1) % P.field.length] : g, 60 + i);
    if (i % 4 === 2 || i > rows - 3) for (let k = 0; k < 260; k++) { const x = R() * W, y = ty(i, x) + w0 + R() * H * 0.07 * (0.4 + t); base.strokeStyle = [P.sprout, P.bank[0], P.bank[1]][k % 3]; base.lineWidth = 1.5 + t * 3; base.beginPath(); base.moveTo(x, y); base.lineTo(x + (R() - 0.5) * 5, y - H * (0.008 + t * 0.022)); base.stroke(); }
  }
  // A light path on the water below the sun.
  base.globalCompositeOperation = 'soft-light'; g = base.createRadialGradient(sx, hz + H * 0.2, 0, sx, hz + H * 0.2, W * 0.3); g.addColorStop(0, '#fff2b8'); g.addColorStop(1, '#fff2b800'); base.fillStyle = g; base.fillRect(0, hz, W, H); base.globalCompositeOperation = 'source-over';

  const B = base.getImageData(0, 0, W, H).data, I = ids.getImageData(0, 0, W, H).data;
  const angle = (x, y) => {
    const id = I[((y | 0) * W + (x | 0)) * 4];
    if (id === 20) return Math.atan2(y - sy, x - sx) + 1.57;
    if (id === 10) { const d = Math.hypot(x - sx, y - sy), m = Math.min(1, (H * 0.42) / d); let a = Math.atan2(y - sy, x - sx) + 1.57; if (Math.cos(a) < 0) a += 3.1416; if (a > 3.1416) a -= 6.2832; return a * m * m + noise(x / 170 + y / 240, 4) * 0.5 * (1 - m * m); }
    if (id === 40) { const side = x < vx ? -1 : 1; const d = Math.abs(x - vx) / vw; return side * (1.15 - d * 0.85) + noise(y / 40, x / 90) * 0.25; }
    if (id >= 50) { const i = (id - 50) % 10; return Math.atan2(ty(i, x + 12) - ty(i, x - 12), 24) + noise(x / 60, y / 40) * 0.1; }
    return noise(x / 90, id) * 0.5;
  };

  const col = mk(), hgt = mk();
  col.drawImage(base.canvas, 0, 0); hgt.fillStyle = '#808080'; hgt.fillRect(0, 0, W, H);
  col.lineCap = hgt.lineCap = 'round';
  const u = H / 900;
  for (const [size, len, cover] of [[34, 100, 2.2], [17, 58, 2.4], [8, 30, 2.6], [4.5, 17, 1.6]]) {
    const n = (W * H * cover * quality) / (size * u * len * u);
    for (let k = 0; k < n; k++) {
      let x = R() * W, y = R() * H;
      const px = ((y | 0) * W + (x | 0)) * 4, id = I[px];
      if (size > 30 && id !== 10) continue;
      if (size < 5 && id === 10 && R() < 0.8) continue;
      const j = (R() - 0.5) * (size > 10 ? 26 : 18), warm = (R() - 0.5) * 12;
      const r = B[px] + j + warm, gr = B[px + 1] + j, b = B[px + 2] + j - warm;
      const pts = [[x, y]], L = len * u * (0.6 + R() * 0.8);
      for (let q = 0; q < 4; q++) { if (x < 0 || y < 0 || x >= W || y >= H) break; if (q && I[((y | 0) * W + (x | 0)) * 4] !== id) break; const a = angle(x, y); x += (Math.cos(a) * L) / 4; y += (Math.sin(a) * L) / 4; pts.push([x, y]); }
      if (pts.length < 3) continue;
      const a = Math.atan2(y - pts[0][1], x - pts[0][0]), nx = -Math.sin(a), ny = Math.cos(a), sw = size * u, br = Math.max(3, Math.round(sw / 2.6));
      for (let q = 0; q < br; q++) {
        const o = (q / (br - 1) - 0.5) * sw, dl = (R() - 0.5) * 17, h = 70 + R() * 130 + (q === 0 || q === br - 1 ? 45 : 0), e = R() * L * 0.16;
        const line = (c) => { c.beginPath(); pts.forEach(([X, Y], z) => c[z ? 'lineTo' : 'moveTo'](X + nx * o + (z ? 0 : Math.cos(a) * e), Y + ny * o + (z ? 0 : Math.sin(a) * e))); c.stroke(); };
        col.lineWidth = hgt.lineWidth = (sw / br) * 1.35; col.strokeStyle = `rgba(${r + dl},${gr + dl},${b + dl},.86)`; line(col);
        hgt.strokeStyle = `rgba(${h},${h},${h},.8)`; line(hgt);
      }
    }
  }

  // Paper planes, folded from one sheet each: a lit wing, a shaded wing and the keel.
  for (const [fx, fy, size, rot, flip] of P.planes) {
    for (const c of [col, hgt]) {
      c.save(); c.translate(fx * W, fy * H); c.rotate(rot); c.scale(size * H * (flip ? -1 : 1), size * H);
      const tri = (p, f, hh) => { c.fillStyle = c === col ? f : hh; c.beginPath(); p.forEach(([X, Y], i) => c[i ? 'lineTo' : 'moveTo'](X, Y)); c.closePath(); c.fill(); };
      tri([[1, -0.1], [-0.95, -0.62], [-0.5, 0.0]], '#fffaf0', '#a8a8a8'); tri([[1, -0.1], [-0.5, 0.0], [-0.42, 0.5]], P.planeShade, '#8a8a8a'); tri([[1, -0.1], [-0.42, 0.06], [-0.16, 0.62]], '#fff3df', '#b0b0b0');
      c.restore();
    }
  }

  const C = col.getImageData(0, 0, W, H), D = C.data, G = hgt.getImageData(0, 0, W, H).data;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = (y * W + x) * 4, l = (G[i - 4] - G[i + 4] + G[i - W * 4] - G[i + W * 4]) * -0.085;
    D[i] += l; D[i + 1] += l; D[i + 2] += l * 0.9;
  }
  col.putImageData(C, 0, 0);
  return col.canvas.toDataURL('image/webp', 0.8);
}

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

const planes = [[0.8, 0.09, 0.06, -0.22, 0], [0.92, 0.42, 0.036, -0.1, 0], [0.075, 0.2, 0.034, -0.3, 0]];
const scenes = {
  dawn: { W: 2000, H: 1060, seed: 5, P: { horizon: 0.6, sun: [0.5, 0.36, 0.2], sky: ['#ec9aa6', '#f5b3a4', '#fbd0a0', '#fdeab0'], glow: '#fff3b4', cloud: ['#fbd3c4', '#f7b9b4', '#fff0c4'], sunColor: '#fbb21f', far: '#b9a0bd', volcano: [0.12, 0.4, 0.24], volcanoLit: '#c493a8', volcanoMid: '#8f7ba6', volcanoDark: '#665b8c', mist: '#f3c6b8', hill: '#7f8fa0', trees: '#2f5a52', treesLit: '#6d8d58', bank: ['#3f7a4c', '#5d9450', '#2f6549'], water: ['#e9a8b0', '#f6c5ae', '#f9dca8', '#fbe6a6'], field: ['#9dbb58', '#c3cc62'], sprout: '#b9cf62', planeShade: '#c9a9b4', planes } },
  pdf: { W: 2000, H: 560, seed: 9, P: { horizon: 0.74, sun: [0.5, 0.4, 0.33], sky: ['#e58a80', '#f0a48c', '#f8c79a', '#fbe0ac'], glow: '#ffeab0', cloud: ['#f9c3ad', '#efa196', '#fde3b6'], sunColor: '#fbb21f', far: '#c08f9c', volcano: [0.13, 0.36, 0.22], volcanoLit: '#c98a90', volcanoMid: '#99708f', volcanoDark: '#6d5379', mist: '#f3bfa8', hill: '#8e7f8d', trees: '#4d5a58', treesLit: '#8b8d5c', bank: ['#5b7a4c', '#7a9450', '#476549'], water: ['#eaa39a', '#f3b99f', '#f9d4a2', '#fbe0a6'], field: ['#b8b458', '#c9b762'], sprout: '#c6c662', planeShade: '#d0a49c', planes: [[0.76, 0.34, 0.1, -0.2, 0], [0.89, 0.24, 0.055, -0.12, 0]] } },
  images: { W: 2000, H: 560, seed: 14, P: { horizon: 0.74, sun: [0.5, 0.4, 0.33], sky: ['#7fb4c9', '#a3cbd2', '#cfe2d4', '#f3efcb'], glow: '#fff8d6', cloud: ['#e4f0ea', '#bcd9dd', '#fffbe6'], sunColor: '#fcc236', far: '#9db9c4', volcano: [0.9, 0.36, 0.2], volcanoLit: '#9fb7b4', volcanoMid: '#6f93a3', volcanoDark: '#4a6d85', mist: '#d8e6dc', hill: '#6f978f', trees: '#2c5f55', treesLit: '#7ba05c', bank: ['#3f7f58', '#69a158', '#2f6853'], water: ['#9cc7d2', '#b5d5d6', '#d5e6d3', '#f0eec4'], field: ['#a9c35c', '#c9d169'], sprout: '#c3d468', planeShade: '#aac4cb', planes: [[0.23, 0.38, 0.1, -0.16, 0], [0.11, 0.24, 0.055, -0.26, 0]] } }
};

/** A torn edge as a mask: paper above, nothing below. */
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
  ...Object.entries(scenes).filter(([k]) => !only || k === only).map(async ([name, scene]) => {
    const page = await browser.newPage(); save(`${name}.webp`, await page.evaluate(paintInPage, { ...scene, quality: 1 }));
  }),
  ...Object.entries(strokes).filter(([k]) => !only || k === only).map(async ([name, stroke]) => {
    const page = await browser.newPage(); save(`${name}.webp`, await page.evaluate(strokeInPage, stroke));
  }),
  ...(only ? [] : [(async () => { const page = await browser.newPage(); save('paper.webp', await page.evaluate(paperInPage, { N: 720 })); })()])
]);
await browser.close();
writeFileSync(out + 'torn-a.svg', torn(4242, 16, 0.42));
writeFileSync(out + 'torn-b.svg', torn(991, 30, 0.5));
