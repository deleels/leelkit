import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createLiving, type Living } from './living';
import { paintPicture } from './painter';
import { createPlanes } from './planes';
import { SCENES, coverCrop, loadImage, prefersStill, type SceneName } from './scenes';

const PLANES = [
  { x: 0.8, y: 0.09, size: 96 },
  { x: 0.92, y: 0.4, size: 52 },
  { x: 0.06, y: 0.13, size: 50 }
];

// Each picture paints itself once per visit. After that it is there at once.
const seen = new Set<string>();
const SEEN_KEY = 'tb_painted';
try {
  (sessionStorage.getItem(SEEN_KEY) ?? '').split(',').forEach((name) => seen.add(name));
} catch {
  // Storage is blocked. The list lasts until the page closes.
}
function remember(name: string, painted: boolean) {
  if (painted) seen.add(name);
  else seen.delete(name);
  try {
    sessionStorage.setItem(SEEN_KEY, [...seen].filter(Boolean).join(','));
  } catch {
    // Storage is blocked. The list lasts until the page closes.
  }
}

/** Runs `work` when the page has nothing better to do, and within two seconds. */
function whenCalm(work: () => void): number {
  return 'requestIdleCallback' in window ? window.requestIdleCallback(work, { timeout: 2000 }) : (globalThis as unknown as Window).setTimeout(work, 300);
}

export interface PaintingProps {
  name: SceneName;
  /** Which part shows when the picture is taller than its box: 0 is the top, 1 the bottom. */
  focusY?: number;
  /** Keeps the paint moving and lets the pointer push it. */
  living?: boolean;
  planes?: boolean;
  /** Milliseconds the first painting takes. */
  duration?: number;
  /** Changes when the visitor asks for a repaint. `from` is where the paint spreads from. */
  repaint?: { count: number; from?: [number, number] };
}

/**
 * A painting that paints itself the first time it is on screen. A plain image is always
 * underneath. It is all that shows with reduced motion, or without a canvas.
 */
export function Painting({ name, focusY = 0, living = false, planes = false, duration = 1700, repaint }: PaintingProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const wetRef = useRef<HTMLCanvasElement>(null);
  const planesRef = useRef<HTMLDivElement>(null);
  const engine = useRef<Living | null>(null);
  // The picture on the wall. A repaint keeps the old one until the new one is finished.
  const [shown, setShown] = useState(name);
  const [covered, setCovered] = useState(false);
  // The picture asked for last. The graphics may start later than that.
  const wanted = useRef(name);
  wanted.current = name;
  const repaints = repaint?.count ?? 0;
  const handled = useRef(repaints);

  useLayoutEffect(() => {
    if (!prefersStill() && !seen.has(name)) setCovered(true);
    // Only the first render decides if the paper covers the picture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Paint.
  useEffect(() => {
    const box = boxRef.current!;
    const canvas = wetRef.current!;
    const again = handled.current !== repaints;
    handled.current = repaints;
    const settle = () => {
      setShown(name);
      setCovered(false);
      canvas.style.opacity = '0';
    };
    if (prefersStill()) return settle();
    if (!again && seen.has(name)) return settle();
    remember(name, true);
    let done = false;

    let stop = () => undefined as void;
    let gone = false;
    const begin = async () => {
      const scene = SCENES[name];
      try {
        const [art, regions] = await Promise.all([loadImage(scene.art), loadImage(scene.regions)]);
        if (gone) return;
        const density = Math.min(1.5, window.devicePixelRatio || 1);
        canvas.width = Math.round(box.clientWidth * density);
        canvas.height = Math.round(box.clientHeight * density);
        canvas.style.transition = 'none';
        canvas.style.opacity = '1';
        stop = paintPicture({
          canvas, art, regions, scene, duration: again && repaint?.from ? 2600 : duration,
          crop: coverCrop(scene.aspect, box.clientWidth, box.clientHeight, focusY),
          start: again && repaint?.from ? 'over' : 'sketch',
          from: again ? repaint?.from : undefined,
          dark: name === 'night',
          onDone: () => {
            done = true;
            engine.current?.setPicture(art, regions, scene);
            setShown(name);
            setCovered(false);
            canvas.style.transition = 'opacity 900ms ease';
            canvas.style.opacity = '0';
          }
        });
      } catch {
        settle();
      }
    };
    const watch = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      watch.disconnect();
      void begin();
    }, { threshold: 0.2 });
    watch.observe(box);
    return () => {
      gone = true;
      watch.disconnect();
      stop();
      // The visitor left before it was finished, so it paints again next time.
      if (!done) remember(name, false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, repaints]);

  // Move.
  useEffect(() => {
    if ((!living && !planes) || prefersStill()) return;
    const box = boxRef.current!;
    const canvas = liveRef.current;
    let live: Living | null = null;
    const flock = planes && planesRef.current ? createPlanes(planesRef.current) : null;
    let frame = 0;
    let visible = false;
    let rect = box.getBoundingClientRect();
    const size = () => {
      rect = box.getBoundingClientRect();
      const density = Math.min(1.5, window.devicePixelRatio || 1);
      live?.resize(Math.round(rect.width * density), Math.round(rect.height * density), coverCrop(SCENES[name].aspect, rect.width, rect.height, focusY));
    };
    size();
    let gone = false;
    let waiting = 0;
    // Starting the graphics blocks the page for a moment, so it waits until the painting is on screen and the page is calm.
    const wake = () => {
      if (!living || !canvas || waiting) return;
      waiting = whenCalm(() => {
        if (gone) return;
        live = createLiving(canvas);
        if (!live) return;
        engine.current = live;
        size();
        void fill(live);
      });
    };
    const fill = async (live: Living) => {
      const picture = wanted.current;
      const scene = SCENES[picture];
      try {
        const [art, regions] = await Promise.all([loadImage(scene.art), loadImage(scene.regions)]);
        if (gone) return;
        if (picture !== wanted.current) return void fill(live);
        live.setPicture(art, regions, scene);
        live.draw(performance.now());
        canvas!.style.opacity = '1';
      } catch {
        // The still picture stays.
      }
    };
    const tick = (now: number) => {
      live?.draw(now);
      flock?.draw(now);
      frame = requestAnimationFrame(tick);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      if (visible && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const watch = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); run(); });
    const resized = new ResizeObserver(size);
    const move = (e: PointerEvent) => {
      if (!visible) return;
      rect = box.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;
      if (y > 1.05) { live?.leave(); flock?.leave(); return; }
      live?.point(x, y);
      flock?.point(x, y);
    };
    const leave = () => { live?.leave(); flock?.leave(); };
    watch.observe(box);
    resized.observe(box);
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    document.addEventListener('visibilitychange', run);
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      watch.disconnect();
      resized.disconnect();
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
      document.removeEventListener('visibilitychange', run);
      engine.current = null;
      // React also runs this on a canvas that stays, in development. That one keeps its context.
      if (canvas && !canvas.isConnected) live?.destroy();
    };
    // A repaint swaps the picture through engine.current, so `name` does not restart the motion.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [living, planes, focusY]);

  return (
    <div ref={boxRef} className="jk-painting" data-covered={covered || undefined} aria-hidden="true">
      <img src={SCENES[shown].art} alt="" style={{ objectPosition: `50% ${focusY * 100}%` }} />
      {living && <canvas ref={liveRef} style={{ opacity: 0 }} />}
      <canvas ref={wetRef} />
      {planes && (
        <div ref={planesRef} className="jk-planes">
          {PLANES.map((p) => (
            <span key={p.x} data-x={p.x} data-y={p.y} data-size={p.size} style={{ width: p.size, transform: 'translate(-200px, 0)', insetInlineStart: 0 }}>
              <svg viewBox="-1 -0.7 2 1.4"><path fill="#fffaf0" d="M1-.1-.95-.62-.5 0z" /><path fill="#c9a9b4" d="M1-.1-.5 0-.42.5z" /><path fill="#fff3df" d="M1-.1-.42.06-.16.62z" /></svg>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
