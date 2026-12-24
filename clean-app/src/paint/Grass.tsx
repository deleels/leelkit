import { useEffect, useRef } from 'react';
import sheet from '../assets/valley/flowers.webp';
import { loadImage, prefersStill } from './scenes';

interface Plant { x: number; h: number; row: number; kind: number; turned: number; lean: number; bend: number; speed: number }

// The sheet has six pictures in a row: eight flowers, then a tuft, a reed, a fern and a dock. Each stands on the lower edge of its cell.
const CELL = { columns: 6, rows: 2, aspect: 212 / 308 };
const FLOWERS = [0, 1, 2, 3, 4, 5, 6, 7];
const TALLEST = 172;
const SOIL = '#143a3f';
// Back to front. `gap` is the room between two plants in pixels. `shade` is how much of the footer's colour the top and the foot of a plant have, so the meadow grows out of it.
const ROWS = [
  { kinds: [9, 10, 9, 8], tall: [96, 150], gap: 46, shade: [0.16, 0.9] },
  { kinds: FLOWERS, tall: [104, 168], gap: 62, shade: [0, 0.85] },
  { kinds: [8, 9, 8, 11, 8, 10], tall: [66, 112], gap: 29, shade: [0.1, 1] },
  { kinds: FLOWERS, tall: [70, 104], gap: 170, shade: [0, 1] },
  { kinds: [8, 8, 11, 8], tall: [44, 78], gap: 19, shade: [0.46, 1.25] }
];

/** The sheet at the size it is drawn, once for every row, with the foot of each plant in the shade. */
function shaded(image: HTMLImageElement, height: number) {
  const width = Math.round(height * CELL.aspect);
  return ROWS.map(({ shade: [top, foot] }) => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [width * CELL.columns, height * CELL.rows];
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'source-atop';
    for (let row = 0; row < CELL.rows; row++) {
      const soil = ctx.createLinearGradient(0, row * height, 0, (row + 1) * height);
      const mix = (share: number) => `${SOIL}${Math.round(Math.min(1, share) * 255).toString(16).padStart(2, '0')}`;
      soil.addColorStop(0, mix(top));
      soil.addColorStop(0.55, mix(top));
      soil.addColorStop(1, mix(foot));
      ctx.fillStyle = soil;
      ctx.fillRect(0, row * height, canvas.width, height);
    }
    return canvas;
  });
}

function planted(width: number, height: number): Plant[] {
  const small = Math.min(1, 0.74 + width / 4600) * (height / 190);
  const plants: Plant[] = [];
  ROWS.forEach(({ kinds, tall: [low, high], gap }, row) => {
    for (let i = 0; i <= width / (gap * small); i++) {
      const x = (i + (Math.random() - 0.5) * 1.1) * gap * small;
      // Two flowers of one kind never stand beside each other.
      const near = new Set(plants.filter((p) => FLOWERS.includes(p.kind) && Math.abs(p.x - x) < 130 * small).map((p) => p.kind));
      const free = kinds.filter((kind) => !near.has(kind));
      const kind = free[Math.floor(Math.random() * free.length)];
      const hill = 0.8 + 0.16 * Math.sin(x / 170 + row * 1.7) + 0.06 * Math.sin(x / 53);
      plants.push({
        x, row, kind, h: (low + (high - low) * Math.random()) * hill * small,
        turned: Math.random() < 0.5 ? -1 : 1, lean: (Math.random() - 0.5) * 0.2, bend: 0, speed: 0
      });
    }
  });
  return plants;
}

/** Crocheted flowers and grass that sway in the wind and bend away from the pointer. */
export function Grass() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let image: HTMLImageElement | null = null;
    let sheets: HTMLCanvasElement[] = [];
    let plants: Plant[] = [];
    let density = 1;
    let W = 0;
    let H = 0;
    let frame = 0;
    let visible = false;
    let pointer: { x: number; y: number; vx: number } | null = null;

    const draw = (now: number) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const t = now / 1000;
      for (const p of plants) {
        let push = 0;
        if (pointer) {
          const d = p.x - pointer.x;
          const near = Math.exp(-(d * d) / 5200) * Math.max(0, Math.min(1, (pointer.y + 40) / 70));
          push = near * ((d < 0 ? -1 : 1) * 0.36 + pointer.vx * 0.014);
        }
        p.speed = (p.speed + (push - p.bend) * 0.07) * 0.84;
        p.bend += p.speed;
        // One gust travels across the row, and each plant also trembles a little.
        const wind = Math.sin(t * 0.9 - p.x * 0.006) * 0.05 + Math.sin(t * 2.3 + p.x * 0.11) * 0.012;
        const turn = p.lean + wind * (0.5 + p.h / TALLEST) + p.bend;
        const [c, s] = [Math.cos(turn) * density, Math.sin(turn) * density];
        const picture = sheets[p.row];
        const [cw, ch] = [picture.width / CELL.columns, picture.height / CELL.rows];
        const w = p.h * CELL.aspect;
        ctx.setTransform(c * p.turned, s * p.turned, -s, c, p.x * density, (H + 5) * density);
        ctx.drawImage(picture, (p.kind % CELL.columns) * cw, Math.floor(p.kind / CELL.columns) * ch, cw, ch, -w / 2, -p.h, w, p.h);
      }
      if (pointer) pointer.vx *= 0.9;
    };
    const tick = (now: number) => {
      draw(now);
      frame = requestAnimationFrame(tick);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      if (image && visible && !document.hidden && !prefersStill()) frame = requestAnimationFrame(tick);
    };
    const size = () => {
      if (!image || canvas.clientWidth === W) return;
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      density = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = W * density;
      canvas.height = H * density;
      sheets = shaded(image, Math.round(TALLEST * density));
      plants = planted(W, H);
      draw(0);
    };
    const move = (e: PointerEvent) => {
      if (!visible) return;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      pointer = y < -40 || y > H + 60 ? null : { x, y, vx: Math.max(-30, Math.min(30, x - (pointer?.x ?? x))) };
    };
    const leave = () => { pointer = null; };
    const watch = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; run(); });
    const resized = new ResizeObserver(size);
    let left = false;
    void loadImage(sheet).then((loaded) => {
      if (left) return;
      image = loaded;
      size();
      run();
    }, () => undefined);
    watch.observe(canvas);
    resized.observe(canvas);
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    document.addEventListener('visibilitychange', run);
    return () => {
      left = true;
      cancelAnimationFrame(frame);
      watch.disconnect();
      resized.disconnect();
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
      document.removeEventListener('visibilitychange', run);
    };
  }, []);

  return <canvas ref={ref} className="jk-grass" aria-hidden="true" />;
}
