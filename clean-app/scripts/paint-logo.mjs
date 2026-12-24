// Paints the logo in every size the app uses, and the link preview image (og.png).
// Run: node scripts/paint-logo.mjs   (needs Google Chrome)
// The logo is a sheet of paper that stands in long grass, with the moon or sun behind it. Sizes up to
// 96 px use fewer and wider strokes, so the shapes stay clear.
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

// The same picture in four colour schemes. The site's paintings are a pink and yellow dawn, so the logo
// uses night colours to stand out from them. Try one with: node scripts/paint-logo.mjs autumn
const seasons = {
  night: { moon: true, base: '#2b2f66', sky: [['#6a6fb4', '#5c62a8'], ['#474d94', '#525899'], ['#343a7c', '#3d4386'], ['#262a5e', '#2d3269']], sun: ['#fff0c2', '#ffe9ad', '#fff6d8', '#fde3a0'], fold: '#a9a4d6', ink: '#5c62a8', back: ['#123f4d', '#0f3644', '#184c55'], backLit: ['#22626a', '#1c5560'], mid: ['#1f6f6b', '#19605f', '#2a7f72'], midLit: ['#4fa58a', '#3f957f'], front: ['#3c9a7c', '#53ad84', '#2f8a72'], frontLit: ['#a5dba0', '#86cb95'] },
  autumn: { base: '#2f7f86', sky: [['#a9d3c4', '#94c8bf'], ['#6fb0ae', '#7dbab4'], ['#4a959a', '#559fa1'], ['#2f7f86', '#38888e']], sun: ['#fff1cf', '#fde7b6', '#fff8e4', '#fbdfa3'], fold: '#e0a98a', ink: '#2f7f86', back: ['#7d2f1f', '#6b281d', '#8f3a22'], backLit: ['#a84a28', '#9a4025'], mid: ['#c4552a', '#b04a26', '#d0652c'], midLit: ['#e88b3c', '#dd7a34'], front: ['#e5892f', '#efa13a', '#d97828'], frontLit: ['#ffd27a', '#f9c060'] },
  winter: { base: '#3f7fb5', sky: [['#cfe6f2', '#bcdcee'], ['#92c3e2', '#a3cde6'], ['#66a5d1', '#74aed6'], ['#4588be', '#5093c6']], sun: ['#ff8f6b', '#fb7f5c', '#ffa07c', '#f77350'], fold: '#9dbfdc', ink: '#4588be', back: ['#2a5a86', '#234e78', '#336793'], backLit: ['#4d84b0', '#4379a6'], mid: ['#7fb0d3', '#6ca1c8', '#91bddb'], midLit: ['#c4e0f0', '#b3d5ea'], front: ['#e6f2f9', '#d3e8f4', '#f3f9fd'], frontLit: ['#ffffff', '#ffffff'] },
  spring: { base: '#1f6b5a', sky: [['#8fd0a8', '#7cc49c'], ['#55ab86', '#63b490'], ['#34896f', '#3d9378'], ['#1f6b5a', '#277563']], sun: ['#ff9fb8', '#fb8dab', '#ffb2c6', '#f57f9f'], fold: '#e6a5bd', ink: '#34896f', back: ['#12453c', '#0f3b34', '#174f43'], backLit: ['#23685a', '#1d5d50'], mid: ['#a9c93f', '#97b936', '#b8d44e'], midLit: ['#dcec86', '#cfe272'], front: ['#d8e85c', '#c8db4a', '#e4f070'], frontLit: ['#f8fcb8', '#f2f8a2'] }
};
const season = seasons[process.argv[2]] ?? seasons.night;

function logoInPage({ size, bold, P }) {
  let s = 11; const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'); x.scale(2, 2); x.lineCap = 'round';
  const pick = (a) => a[(R() * a.length) | 0];
  x.beginPath(); x.roundRect(0, 0, 512, 512, 116); x.clip();
  const sun = P.moon ? (bold ? [402, 128, 92] : [398, 130, 84]) : bold ? [352, 168, 132] : [350, 172, 118];

  // Sky: strokes that turn around the sun.
  x.fillStyle = P.base; x.fillRect(0, 0, 512, 512);
  const sky = P.sky;
  for (let i = 0; i < 1500; i++) {
    const a = R() * 6.283, r = P.moon ? 6 + R() * 590 : sun[2] + R() * 480, span = (26 + R() * 50) / r;
    x.strokeStyle = pick(sky[Math.min(3, Math.max(0, ((r - sun[2]) / 85 + (R() - 0.5)) | 0))]);
    x.lineWidth = 7 + R() * 9; x.beginPath(); x.arc(sun[0], sun[1], r, a, a + span); x.stroke();
  }
  if (P.moon) {
    const glow = x.createRadialGradient(sun[0], sun[1], sun[2] * 0.7, sun[0], sun[1], sun[2] * 2.1);
    glow.addColorStop(0, 'rgba(176,170,232,.5)'); glow.addColorStop(1, 'rgba(176,170,232,0)');
    x.fillStyle = glow; x.fillRect(0, 0, 512, 512);
    // Stars, painted as short crossed strokes.
    x.strokeStyle = '#fff3cd';
    for (const [X, Y, L] of bold ? [[74, 92, 15], [262, 52, 12]] : [[62, 128, 10], [128, 58, 13], [262, 52, 9], [452, 262, 10], [44, 236, 7]]) {
      x.lineWidth = L * 0.55; x.beginPath(); x.moveTo(X - L, Y); x.lineTo(X + L, Y); x.moveTo(X, Y - L); x.lineTo(X, Y + L); x.stroke();
    }
    // Everything painted next stays inside a crescent that opens to the right, like a C.
    x.save(); x.beginPath(); x.arc(sun[0], sun[1], sun[2], 0, 7); x.clip();
    x.beginPath(); x.rect(0, 0, 512, 512); x.arc(sun[0] + sun[2] * 0.46, sun[1] - sun[2] * 0.16, sun[2] * 0.8, 0, 7); x.clip('evenodd');
  }
  x.fillStyle = P.sun[0]; x.beginPath(); x.arc(sun[0], sun[1], sun[2], 0, 7); x.fill();
  for (let i = 0; i < 260; i++) {
    const a = R() * 6.283, r = R() * (sun[2] - 4);
    x.strokeStyle = pick(P.sun); x.lineWidth = 6 + R() * 5;
    x.beginPath(); x.arc(sun[0], sun[1], r, a, a + 0.4 + R() * 0.5); x.stroke();
  }

  if (P.moon) {
    if (!bold) for (const [X, Y, r] of [[-0.68, -0.18, 0.13], [-0.5, 0.36, 0.17], [-0.05, 0.78, 0.1], [-0.42, -0.62, 0.08], [-0.78, 0.2, 0.06]]) {
      const cx = sun[0] + X * sun[2], cy = sun[1] + Y * sun[2];
      x.fillStyle = '#e3c583'; x.beginPath(); x.arc(cx, cy, r * sun[2], 0, 7); x.fill();
      x.strokeStyle = '#fffaea'; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, r * sun[2] + 1, 0.2, 2.2); x.stroke();
    }
    x.restore();
  }

  // A tapered blade of grass with a lit side.
  const blade = (px, py, h, lean, w, color, light) => {
    const tx = px + lean, ty = py - h, mx = px + lean * 0.25, my = py - h * 0.6;
    x.fillStyle = color; x.beginPath(); x.moveTo(px - w, py); x.quadraticCurveTo(mx - w * 0.8, my, tx, ty); x.quadraticCurveTo(mx + w * 0.8, my, px + w, py); x.fill();
    x.strokeStyle = light; x.lineWidth = Math.max(1.5, w * 0.34); x.beginPath(); x.moveTo(px + w * 0.25, py); x.quadraticCurveTo(mx + w * 0.3, my, tx, ty + h * 0.12); x.stroke();
  };
  const row = (n, py, h, w, colors, lights) => {
    for (let i = 0; i < n; i++) { const t = (i + R() * 0.9) / n; blade(t * 560 - 24, py, h * (0.66 + R() * 0.5), (R() - 0.42) * h * 0.55, w * (0.75 + R() * 0.5), pick(colors), pick(lights)); }
  };
  row(bold ? 9 : 26, 520, 235, bold ? 26 : 13, P.back, P.backLit);

  // The sheet of paper, with a folded corner.
  x.save(); x.translate(222, 268); x.rotate(-0.13);
  const w = bold ? 122 : 108, h = bold ? 172 : 156, f = bold ? 74 : 62;
  const sheet = () => { x.beginPath(); x.moveTo(-w, -h); x.lineTo(w - f, -h); x.lineTo(w, -h + f); x.lineTo(w, h); x.lineTo(-w, h); x.closePath(); };
  x.shadowColor = 'rgba(48,31,45,.45)'; x.shadowBlur = 34; x.shadowOffsetY = 12; x.fillStyle = '#fffaf0'; sheet(); x.fill(); x.shadowColor = 'transparent';
  x.save(); sheet(); x.clip();
  if (!bold) for (let i = 0; i < 150; i++) { const X = -w + R() * 2 * w, Y = -h + R() * 2 * h; x.strokeStyle = pick(['#fffdf6', '#fdf1df', '#fff6e8', '#f7e6d6']); x.lineWidth = 8 + R() * 8; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + 40 + R() * 40, Y - 4 + R() * 8); x.stroke(); }
  x.restore();
  x.fillStyle = P.fold; x.beginPath(); x.moveTo(w - f, -h); x.lineTo(w - f, -h + f); x.lineTo(w, -h + f); x.closePath(); x.fill();
  if (!bold) { x.strokeStyle = P.ink; x.lineWidth = 15; for (const [Y, L] of [[-52, 0.62], [-10, 0.74]]) { x.beginPath(); x.moveTo(-w + 38, Y); x.quadraticCurveTo(0, Y - 5, -w + 38 + L * 2 * (w - 38), Y); x.stroke(); } }
  x.restore();

  row(bold ? 8 : 24, 524, 178, bold ? 30 : 14, P.mid, P.midLit);
  row(bold ? 7 : 22, 530, 112, bold ? 32 : 15, P.front, P.frontLit);

  const o = document.createElement('canvas'); o.width = o.height = size; const q = o.getContext('2d'); q.imageSmoothingQuality = 'high';
  let src = c; // Halve in steps, which keeps small sizes sharp.
  while (src.width / 2 >= size * 1.01) { const m = document.createElement('canvas'); m.width = m.height = src.width / 2; const k = m.getContext('2d'); k.imageSmoothingQuality = 'high'; k.drawImage(src, 0, 0, m.width, m.width); src = m; }
  q.drawImage(src, 0, 0, size, size);
  return o.toDataURL('image/png').split(',')[1];
}

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
const png = {};
for (const size of [16, 32, 48, 96, 128, 192, 512]) png[size] = Buffer.from(await page.evaluate(logoInPage, { size, bold: size <= 96, P: season }), 'base64');
for (const size of [16, 32, 48, 128]) writeFileSync(`${root}public/icons/${size}.png`, png[size]);
writeFileSync(`${root}src/assets/art/logo.png`, png[96]);
writeFileSync(`${root}public/logo.png`, png[512]);
writeFileSync(`${root}public/icon.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192"><image width="192" height="192" href="data:image/png;base64,${png[192].toString('base64')}"/></svg>\n`);

// favicon.ico: a directory of PNG images.
const sizes = [16, 32, 48], head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let offset = head.length;
sizes.forEach((size, i) => {
  const at = 6 + 16 * i;
  head[at] = head[at + 1] = size; head.writeUInt16LE(1, at + 4); head.writeUInt16LE(32, at + 6);
  head.writeUInt32LE(png[size].length, at + 8); head.writeUInt32LE(offset, at + 12); offset += png[size].length;
});
writeFileSync(`${root}public/favicon.ico`, Buffer.concat([head, ...sizes.map((size) => png[size])]));

// Link preview.
const data = (path, type) => `data:${type};base64,${readFileSync(root + path).toString('base64')}`;
await page.setContent(`<style>@font-face{font-family:S;font-weight:400 900;src:url(${data('node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2', 'font/woff2')})}
body{margin:0;width:1200px;height:630px;font-family:S;color:#301f2d;text-align:center;background:url(${data('src/assets/art/dawn.webp', 'image/webp')}) 50% 20%/cover}
img{width:230px;margin-top:34px;filter:drop-shadow(0 12px 22px rgb(48 31 45/.4))}h1{font-size:118px;font-weight:800;letter-spacing:-.045em;line-height:1;margin:0;padding:66px 0 14px}p{font-size:32px;font-weight:600;margin:0}</style>
<h1>Your files stay put.</h1><p>LeelKit: PDF and image tools that run in your browser</p><img src="data:image/png;base64,${png[512].toString('base64')}">`);
await page.evaluate(() => document.fonts.ready);
writeFileSync(`${root}public/og.png`, await page.screenshot());
await browser.close();
