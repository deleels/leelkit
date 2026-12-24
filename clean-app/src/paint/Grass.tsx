import { useEffect, useRef } from 'react';
import { prefersStill } from './scenes';

interface Blade { x: number; h: number; w: number; lean: number; bend: number; speed: number; color: string; flower: string | null }

// Back to front. The last colour is the footer's own colour, so the grass grows out of it.
const ROWS = [
  { colors: ['#7fae9b', '#95bba0', '#6fa294'], height: 1, gap: 9 },
  { colors: ['#3f7f74', '#4c8c78', '#2f6d67'], height: 0.78, gap: 6 },
  { colors: ['#173f43', '#1d4a4a', '#143a3f'], height: 0.52, gap: 4.5 }
];
const FLOWERS = ['#fbb829', '#fcf1e4', '#f08a5d'];

/** Painted grass that sways in the wind and bends away from the pointer. */
export function Grass() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let blades: Blade[] = [];
    let W = 0;
    let H = 0;
    let frame = 0;
    let visible = false;
    let pointer: { x: number; y: number; vx: number } | null = null;

    const draw = (now: number) => {
      ctx.clearRect(0, 0, W, H);
      const t = now / 1000;
      for (const b of blades) {
        let push = 0;
        if (pointer) {
          const d = b.x - pointer.x;
          const near = Math.exp(-(d * d) / 5200) * Math.max(0, Math.min(1, (pointer.y + 40) / 70));
          push = near * ((d < 0 ? -1 : 1) * 40 + pointer.vx * 1.6);
        }
        b.speed = (b.speed + (push - b.bend) * 0.07) * 0.84;
        b.bend += b.speed;
        // One gust travels across the row, and each blade also trembles a little.
        const wind = Math.sin(t * 0.9 - b.x * 0.006) * 9 + Math.sin(t * 2.3 + b.x * 0.11) * 2.2;
        const tip = b.x + b.lean + wind * (b.h / 90) + b.bend;
        const top = H - b.h + Math.min(b.h * 0.5, Math.abs(b.bend + wind) * 0.28);
        const mid = b.x + (tip - b.x) * 0.28;
        const half = H - b.h * 0.55;
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.moveTo(b.x - b.w, H + 1);
        ctx.quadraticCurveTo(mid - b.w * 0.8, half, tip, top);
        ctx.quadraticCurveTo(mid + b.w * 0.8, half, b.x + b.w, H + 1);
        ctx.fill();
        if (b.flower) {
          ctx.fillStyle = b.flower;
          for (let i = 0; i < 5; i++) {
            ctx.beginPath();
            ctx.ellipse(tip + Math.cos(i * 1.257) * 3.4, top + Math.sin(i * 1.257) * 3.4, 3, 2.2, i * 1.257, 0, 7);
            ctx.fill();
          }
          ctx.fillStyle = '#8a4a2a';
          ctx.beginPath();
          ctx.arc(tip, top, 1.8, 0, 7);
          ctx.fill();
        }
      }
      if (pointer) pointer.vx *= 0.9;
    };
    const tick = (now: number) => {
      draw(now);
      frame = requestAnimationFrame(tick);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      if (visible && !document.hidden && !prefersStill()) frame = requestAnimationFrame(tick);
    };
    const size = () => {
      if (canvas.clientWidth === W) return;
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      const density = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = W * density;
      canvas.height = H * density;
      ctx.scale(density, density);
      blades = ROWS.flatMap((row, r) => Array.from({ length: Math.ceil(W / row.gap) }, (_, i) => {
        const x = (i + Math.random()) * row.gap;
        const hill = 0.72 + 0.2 * Math.sin(x / 150 + r * 2) + 0.08 * Math.sin(x / 47);
        const flower = r > 0 && Math.random() < 0.028;
        return {
          x,
          h: H * 0.86 * row.height * hill * (flower ? 1.12 : 0.55 + Math.random() * 0.45),
          w: flower ? 1.2 : 2 + Math.random() * 2.6,
          lean: (Math.random() - 0.5) * 26,
          bend: 0,
          speed: 0,
          color: row.colors[i % 3],
          flower: flower ? FLOWERS[i % 3] : null
        };
      }));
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
    size();
    watch.observe(canvas);
    resized.observe(canvas);
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    document.addEventListener('visibilitychange', run);
    return () => {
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
