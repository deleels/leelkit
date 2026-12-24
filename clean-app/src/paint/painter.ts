import type { Crop, SceneArt } from './scenes';

interface Stroke { x: number; y: number; size: number; length: number; order: number }
interface Wet { lines: Float32Array[]; colors: string[]; width: number; at: number }

const SEGMENTS = 8;
// Broad strokes block the picture in, then smaller ones add the detail.
const PASSES = [
  { size: 44, length: 150, cover: 2.6 },
  { size: 21, length: 74, cover: 2.1 },
  { size: 10, length: 36, cover: 1.7 }
];

export interface PaintOptions {
  canvas: HTMLCanvasElement;
  art: HTMLImageElement;
  regions: HTMLImageElement;
  scene: SceneArt;
  crop: Crop;
  /** 'sketch' starts from a pencil drawing on paper. 'over' paints on top of the current picture. */
  start: 'sketch' | 'over';
  /** Where the paint spreads from, in shares of the canvas. Without it the sky comes first, then the land. */
  from?: [number, number];
  duration: number;
  /** Starts from dark paper and a light pencil, so light text over it stays readable. */
  dark?: boolean;
  onDone: () => void;
}

/** Paints a picture stroke by stroke on a canvas. Returns a function that stops it. */
export function paintPicture({ canvas, art, regions, scene, crop, start, from, duration, dark, onDone }: PaintOptions): () => void {
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext('2d')!;
  const scale = Math.max(0.55, Math.min(1.5, Math.sqrt(W * H) / 950));

  // Small copies of the picture and of its regions, to read colours and directions from.
  const sw = Math.max(1, Math.round(W / 3));
  const sh = Math.max(1, Math.round(H / 3));
  const read = (image: HTMLImageElement) => {
    const c = document.createElement('canvas');
    c.width = sw;
    c.height = sh;
    const x = c.getContext('2d', { willReadFrequently: true })!;
    x.drawImage(image, crop.x * image.naturalWidth, crop.y * image.naturalHeight, crop.w * image.naturalWidth, crop.h * image.naturalHeight, 0, 0, sw, sh);
    return x.getImageData(0, 0, sw, sh).data;
  };
  const color = read(art);
  const region = read(regions);
  const at = (x: number, y: number) => (Math.min(sh - 1, Math.max(0, (y / 3) | 0)) * sw + Math.min(sw - 1, Math.max(0, (x / 3) | 0))) * 4;

  const px = (u: number) => ((u - crop.x) / crop.w) * W;
  const py = (v: number) => ((v - crop.y) / crop.h) * H;
  const sun = [px(scene.sun[0]), py(scene.sun[1])];
  const crater = [px(scene.crater[0]), py(scene.crater[1])];

  const angle = (x: number, y: number) => {
    const i = at(x, y);
    if (region[i] > 128) return Math.atan2(y - sun[1], x - sun[0]) + Math.PI / 2 + Math.sin(x / 90 + y / 70) * 0.18;
    if (region[i + 1] > 128) return Math.sin(x / 130 + y / 45) * 0.22;
    const dx = x - crater[0];
    return Math.abs(dx) < W * 0.14 ? Math.atan2(y - crater[1] + 20, dx) : Math.sin(x / 80) * 0.3;
  };

  if (start === 'sketch') {
    ctx.fillStyle = dark ? '#262a4a' : '#fbefe2';
    ctx.fillRect(0, 0, W, H);
    // Pencil lines where the brightness changes.
    const c = document.createElement('canvas');
    c.width = sw;
    c.height = sh;
    const x = c.getContext('2d')!;
    const pencil = x.createImageData(sw, sh);
    const edge = (i: number, j: number) => Math.abs(region[i] - region[j]) + Math.abs(region[i + 1] - region[j + 1]) + Math.abs(region[i + 2] - region[j + 2]);
    const tone = (i: number, j: number) => Math.abs(color[i] - color[j]) + Math.abs(color[i + 1] - color[j + 1]) + Math.abs(color[i + 2] - color[j + 2]);
    for (let y = 1; y < sh - 1; y++) for (let q = 1; q < sw - 1; q++) {
      const i = (y * sw + q) * 4;
      const outline = edge(i, i + 4) + edge(i, i + sw * 4) > 90 ? 120 : 0;
      const detail = region[i] > 128 ? 0 : Math.max(0, tone(i, i + 4) + tone(i, i + sw * 4) - 60) * 0.55;
      pencil.data.set(dark ? [214, 205, 226] : [72, 52, 74], i);
      pencil.data[i + 3] = Math.min(150, outline + detail) * (0.65 + Math.random() * 0.35);
    }
    x.putImageData(pencil, 0, 0);
    ctx.drawImage(c, 0, 0, W, H);
  } else {
    ctx.clearRect(0, 0, W, H);
  }

  const strokes: Stroke[] = [];
  const reach = Math.hypot(W, H);
  PASSES.forEach((pass, index) => {
    const size = pass.size * scale;
    const length = pass.length * scale;
    const count = (W * H * pass.cover) / (size * length);
    for (let i = 0; i < count; i++) {
      const x = Math.random() * W;
      const y = Math.random() * H;
      const k = at(x, y);
      let place: number;
      if (from) place = Math.hypot(x - from[0] * W, y - from[1] * H) / reach;
      else if (region[k] > 128) place = (0.5 * Math.hypot(x - sun[0], y - sun[1])) / reach;
      else place = 0.34 + 0.4 * (y / H);
      strokes.push({ x, y, size, length, order: index * (from ? 0.22 : 0.42) + place + Math.random() * 0.12 });
    }
  });
  strokes.sort((a, b) => a.order - b.order);

  const load = (stroke: Stroke): Wet => {
    const bristles = Math.max(3, Math.min(9, Math.round(stroke.size / 4)));
    const i = at(stroke.x, stroke.y);
    const shade = (Math.random() - 0.5) * 20;
    const length = stroke.length * (0.7 + Math.random() * 0.6);
    const lines: Float32Array[] = [];
    const colors: string[] = [];
    const path = new Float32Array((SEGMENTS + 1) * 2);
    let x = stroke.x;
    let y = stroke.y;
    let a = angle(x, y);
    const nx = -Math.sin(a);
    const ny = Math.cos(a);
    for (let s = 0; s <= SEGMENTS; s++) {
      path[s * 2] = x;
      path[s * 2 + 1] = y;
      const j = at(x, y);
      // A stroke stops at the edge of its region, so the volcano does not run into the sky.
      if (Math.abs(region[j] - region[i]) + Math.abs(region[j + 2] - region[i + 2]) < 128) {
        a = angle(x, y);
        x += (Math.cos(a) * length) / SEGMENTS;
        y += (Math.sin(a) * length) / SEGMENTS;
      }
    }
    for (let b = 0; b < bristles; b++) {
      const o = (b / (bristles - 1) - 0.5) * stroke.size;
      const line = new Float32Array(path.length);
      for (let s = 0; s < path.length; s += 2) {
        line[s] = path[s] + nx * o;
        line[s + 1] = path[s + 1] + ny * o;
      }
      const l = shade + (Math.random() - 0.5) * 26;
      lines.push(line);
      colors.push(`rgb(${color[i] + l},${color[i + 1] + l},${color[i + 2] + l})`);
    }
    return { lines, colors, width: (stroke.size / bristles) * 1.5, at: 0 };
  };

  let wet: Wet[] = [];
  let next = 0;
  let began = 0;
  let frame = 0;
  ctx.lineCap = 'round';
  const step = (now: number) => {
    began ||= now;
    const t = Math.min(1, (now - began) / duration);
    // Few strokes at first, so the eye can follow them, and many at the end.
    const due = Math.floor(strokes.length * (0.12 * t + 0.88 * t * t * t));
    while (next < due) wet.push(load(strokes[next++]));
    for (const w of wet) {
      const to = Math.min(SEGMENTS, w.at + 2);
      ctx.lineWidth = w.width;
      w.lines.forEach((line, b) => {
        ctx.strokeStyle = w.colors[b];
        ctx.beginPath();
        ctx.moveTo(line[w.at * 2], line[w.at * 2 + 1]);
        for (let s = w.at + 1; s <= to; s++) ctx.lineTo(line[s * 2], line[s * 2 + 1]);
        ctx.stroke();
      });
      w.at = to;
    }
    wet = wet.filter((w) => w.at < SEGMENTS);
    if (t < 1 || wet.length > 0) frame = requestAnimationFrame(step);
    else onDone();
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}
