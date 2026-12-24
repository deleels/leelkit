// Puts painted pictures into the app: node scripts/import-paintings.mjs <folder with dawn.png, night.png ...>
// Gemini painted the current ones. For each picture this writes the WebP, a small map of its
// regions, and the centre of the sun and the crater. src/paint moves each region its own way.
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const ART = new URL('../src/assets/art/', import.meta.url);
const folder = process.argv[2];
if (!folder) throw new Error('Give the folder that holds the pictures.');

// Points in pixels of a 1344 x 756 picture. The skyline is a rough line. The script moves it to
// the strongest edge nearby. `fields` is the line where the land starts to ripple.
const seasons = {
  sun: [672, 259, 146], crater: [165, 300],
  sky: [[0, 370], [60, 335], [125, 300], [200, 303], [250, 345], [310, 380], [370, 370], [430, 358], [480, 370], [530, 385], [590, 385], [640, 378], [700, 385], [780, 380], [820, 383], [870, 400], [960, 407], [1030, 415], [1100, 400], [1170, 383], [1230, 376], [1344, 377]],
  fields: [[0, 490], [250, 500], [700, 503], [1344, 490]]
};
const PICTURES = {
  dawn: seasons,
  night: { ...seasons, sun: [1190, 126, 60], crescent: true },
  autumn: seasons,
  winter: seasons,
  pdf: {
    sun: [672, 306, 125], crater: [178, 288],
    sky: [[0, 417], [135, 292], [225, 290], [285, 352], [370, 415], [510, 408], [675, 396], [840, 392], [950, 386], [1050, 392], [1170, 404], [1250, 408], [1344, 400]],
    fields: [[0, 490], [450, 512], [900, 505], [1344, 480]]
  },
  images: {
    sun: [672, 313, 125], crater: [1212, 308],
    sky: [[0, 417], [180, 410], [360, 427], [510, 432], [630, 426], [810, 420], [960, 412], [1072, 412], [1170, 308], [1252, 308], [1344, 402]],
    fields: [[0, 520], [1344, 498]]
  }
};
const EDGE = 12; // The outer pixels show the edge of the canvas.

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
const shapes = {};
for (const [name, P] of Object.entries(PICTURES)) {
  const source = `data:image/png;base64,${readFileSync(`${folder}/${name}.png`).toString('base64')}`;
  const out = await page.evaluate(async ([source, P, EDGE]) => {
    const image = new Image();
    image.src = source;
    await image.decode();
    const W = 1344 - 2 * EDGE;
    const H = 756 - 2 * EDGE;
    const k = image.width / 1344;
    const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
    const art = make(W * k, H * k);
    art.getContext('2d').drawImage(image, -EDGE * k, -EDGE * k);
    const small = make(W, H);
    const s = small.getContext('2d');
    s.drawImage(art, 0, 0, W, H);
    const px = s.getImageData(0, 0, W, H).data;
    const line = (points, x) => {
      const i = Math.max(1, points.findIndex((p) => p[0] >= x + EDGE));
      const [a, b] = [points[i - 1], points[i]];
      return a[1] + ((b[1] - a[1]) * (x + EDGE - a[0])) / (b[0] - a[0]) - EDGE;
    };
    const mean = (x, y) => {
      const m = [0, 0, 0];
      for (let q = -1; q <= 1; q++) for (let r = 0; r < 4; r++) {
        const i = ((y + r) * W + Math.min(W - 1, Math.max(0, x + q))) * 4;
        for (let c = 0; c < 3; c++) m[c] += px[i + c] / 12;
      }
      return m;
    };
    const raw = Array.from({ length: W }, (_, x) => {
      const guess = Math.round(line(P.sky, x));
      let best = guess;
      let score = 0;
      for (let y = guess - 16; y <= guess + 16; y++) {
        const [a, b] = [mean(x, y - 4), mean(x, y)];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * (1 - Math.abs(y - guess) / 40);
        if (d > score) [score, best] = [d, y];
      }
      return best;
    });
    const skyline = raw.map((_, x) => raw.slice(Math.max(0, x - 11), x + 12).sort((a, b) => a - b)[Math.floor((Math.min(W, x + 12) - Math.max(0, x - 11)) / 2)]);
    const map = make(W, H);
    const m = map.getContext('2d');
    const data = m.createImageData(W, H);
    const [sx, sy, sr] = [P.sun[0] - EDGE, P.sun[1] - EDGE, P.sun[2]];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const sky = y < skyline[x];
      const lit = !P.crescent || px[i] > 140;
      data.data[i] = sky ? 255 : 0;
      data.data[i + 1] = y > line(P.fields, x) ? 255 : 0;
      data.data[i + 2] = sky && lit && Math.hypot(x - sx, y - sy) < sr ? 255 : 0;
      data.data[i + 3] = 255;
    }
    m.putImageData(data, 0, 0);
    const regions = make(660, Math.round((660 * H) / W));
    regions.getContext('2d').drawImage(map, 0, 0, regions.width, regions.height);
    return {
      art: art.toDataURL('image/webp', 0.86),
      regions: regions.toDataURL('image/webp', 0.9),
      shape: { aspect: W / H, sun: [sx / W, sy / H, sr / H], crater: [(P.crater[0] - EDGE) / W, (P.crater[1] - EDGE) / H] }
    };
  }, [source, P, EDGE]);
  for (const [file, url] of [[`${name}.webp`, out.art], [`${name}-regions.webp`, out.regions]]) {
    const bytes = Buffer.from(url.split(',')[1], 'base64');
    writeFileSync(new URL(file, ART), bytes);
    console.log(file, Math.round(bytes.length / 1024), 'KB');
  }
  shapes[name] = out.shape;
}
await browser.close();
writeFileSync(new URL('scenes.json', ART), `${JSON.stringify(shapes, null, 2)}\n`);
