import { useEffect, useRef, useState } from 'react';
import tallData from '../assets/valley/tall.bin?url';
import tallPoster from '../assets/valley/tall.webp';
import wideData from '../assets/valley/wide.bin?url';
import widePoster from '../assets/valley/wide.webp';
import { prefersStill } from '../paint/scenes';
import type { Valley as Engine } from './scene';

/** True when the 3D scene would be too much to ask of this device or connection. */
function keepStill(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return prefersStill() || nav.connection?.saveData === true || (nav.deviceMemory ?? 8) < 4;
}

/**
 * The home page landscape at dawn, crocheted. A picture of it is always underneath. The moving
 * scene loads after the page is ready and fades in over the picture. Upright screens get a taller
 * valley of their own.
 */
export function Valley({ remakes = 0 }: { remakes?: number }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const [tall, setTall] = useState(() => window.innerWidth < 700 && window.innerHeight > window.innerWidth);

  useEffect(() => {
    const box = boxRef.current!;
    if (keepStill()) return;
    const stage = box.closest<HTMLElement>('.jk-scene') ?? box;
    const canvas = document.createElement('canvas');
    canvas.style.opacity = '0';
    box.append(canvas);
    const leaving = new AbortController();
    let valley: Engine | null = null;
    let visible = true;

    const run = () => {
      if (visible && !document.hidden) valley?.start();
      else valley?.stop();
    };
    const watch = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      run();
    });
    const resized = new ResizeObserver(() => valley?.resize());
    const giveUp = () => {
      canvas.style.opacity = '0';
    };
    // How much of the picture the text and the drop sheet cover.
    const covered = () => {
      const picture = box.getBoundingClientRect();
      const text = stage.querySelector('.jk-lede')?.getBoundingClientRect().bottom ?? picture.top;
      const sheet = stage.querySelector('.jk-drop-sheet')?.getBoundingClientRect().top ?? picture.bottom;
      return { top: Math.max(0, text - picture.top), bottom: Math.max(28, picture.bottom - sheet) };
    };

    const begin = async () => {
      try {
        const { createValley } = await import('./scene.js');
        if (leaving.signal.aborted) return;
        valley = await createValley({
          canvas, stage, tall, covered, onSlow: giveUp, signal: leaving.signal, url: tall ? tallData : wideData
        });
        if (leaving.signal.aborted) return valley.destroy();
        engine.current = valley;
        valley.draw();
        watch.observe(box);
        resized.observe(box);
        document.addEventListener('visibilitychange', run, { signal: leaving.signal });
        run();
        requestAnimationFrame(() => {
          canvas.style.opacity = '1';
        });
      } catch (error) {
        if (import.meta.env.DEV && !leaving.signal.aborted) console.error(error);
        // No graphics card, no connection, or the visitor left. The picture stays.
        giveUp();
      }
    };
    // Let the page settle first, so the buttons work before the scene starts to load.
    const timer = window.setTimeout(() => void begin(), 300);

    return () => {
      window.clearTimeout(timer);
      leaving.abort();
      watch.disconnect();
      resized.disconnect();
      engine.current = null;
      valley?.destroy();
      canvas.remove();
    };
  }, [tall]);

  // Turning a phone changes which valley fits.
  useEffect(() => {
    const check = () => setTall(window.innerWidth < 700 && window.innerHeight > window.innerWidth);
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const seen = useRef(remakes);
  useEffect(() => {
    if (seen.current !== remakes) engine.current?.remake();
    seen.current = remakes;
  }, [remakes]);

  return (
    <div ref={boxRef} className="jk-painting jk-valley" aria-hidden="true">
      <img src={tall ? tallPoster : widePoster} alt="" />
    </div>
  );
}
