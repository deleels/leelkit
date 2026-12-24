import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import tallPoster from '../assets/valley/tall.webp';
import widePoster from '../assets/valley/wide.webp';
import { useT } from '../i18n';
import { isTall, keepStill, take } from './fetch';
import { angle, arrived, dismiss, explain, follow, isLoading, settle, TURNING } from './loader';
import type { Valley as Engine } from './scene';
import { sunPlace } from './view';

const OPENING = { duration: 520, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'both' } as const;

interface Part {
  left: number;
  top: number;
  right: number;
  bottom: number;
  /** The middle and the top of the picture, and the size of one of its pixels, all in window pixels */
  x: number;
  head: number;
  pixel: number;
}

/** What the window shows of the valley now, also halfway through an animation. */
function shownPart(box: HTMLElement, canvas: HTMLCanvasElement | null): Part {
  const outer = box.getBoundingClientRect();
  const inner = canvas?.getBoundingClientRect() ?? outer;
  const cut = /^inset\((.*)\)$/.exec(getComputedStyle(box).clipPath)?.[1].split(' ').map(parseFloat) ?? [0];
  const [top, right = top, bottom = top, left = right] = cut;
  return {
    left: outer.left + left, top: outer.top + top, right: outer.right - right, bottom: outer.bottom - bottom,
    x: (inner.left + inner.right) / 2,
    head: inner.top,
    pixel: canvas ? Math.max(inner.width / canvas.width, inner.height / canvas.height) : 1
  };
}
const clip = (box: Part, part: Part) =>
  `inset(${part.top - box.top}px ${box.right - part.right}px ${box.bottom - part.bottom}px ${part.left - box.left}px)`;
const fit = (box: Part, part: Part) =>
  `translate(${part.x - box.x}px, ${part.head - box.head}px) scale(${part.pixel / box.pixel})`;

/**
 * The home page landscape at dawn, crocheted. A picture of it is always underneath. The moving
 * scene loads after the page is ready and fades in over the picture. Upright screens get a taller
 * valley of their own.
 */
export function Valley({ hidden = false, remakes = 0, explore: playing = false }: { hidden?: boolean; remakes?: number; explore?: boolean }) {
  const { t } = useT();
  const boxRef = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  // The buffalo comes to the window by itself and needs all of it, as when the visitor plays.
  const [visited, setVisited] = useState(false);
  const explore = playing || visited;
  const exploring = useRef(explore);
  const away = useRef(hidden);
  const update = useRef<() => void>(() => undefined);
  const [tall, setTall] = useState(isTall);

  useEffect(() => {
    const box = boxRef.current!;
    if (keepStill()) return void dismiss();
    const stage = box.closest<HTMLElement>('.jk-scene') ?? box;
    const canvas = document.createElement('canvas');
    canvas.style.opacity = '0';
    box.append(canvas);
    const leaving = new AbortController();
    let valley: Engine | null = null;
    let turnOff = () => {};
    let visible = true;
    let ready = false;

    const run = () => {
      if (!ready) return;
      if (visible && !away.current && !document.hidden) valley?.start();
      else valley?.stop();
    };
    update.current = run;
    const watch = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      run();
    });
    const resized = new ResizeObserver(() => valley?.resize());
    const giveUp = () => {
      void dismiss();
      canvas.style.opacity = '0';
      delete stage.dataset.live;
    };
    // How much of the picture the text and the drop sheet cover.
    const covered = () => {
      const picture = box.getBoundingClientRect();
      if (exploring.current) {
        // Nothing covers it, so the whole valley fits, with more sky than field to spare.
        const spare = picture.height - Math.min(picture.height * 0.94, ((tall ? 1.9 : 0.86) * picture.width) / 1.5);
        return { top: spare * 0.6, bottom: spare * 0.4 };
      }
      const text = stage.querySelector('.jk-lede')?.getBoundingClientRect().bottom ?? picture.top;
      const sheet = stage.querySelector('.jk-drop-sheet')?.getBoundingClientRect().top ?? picture.bottom;
      return { top: Math.max(0, text - picture.top), bottom: Math.max(28, picture.bottom - sheet) };
    };

    // Where the sun of the valley is in the window
    const sun = () => {
      const { left, top, width, height } = box.getBoundingClientRect();
      const place = sunPlace({ width, height, ...covered(), tall });
      return { x: left + place.x, y: top + place.y, size: place.size };
    };

    const begin = async () => {
      try {
        if (isLoading()) settle(sun());
        const { engine: made, parts, release } = take(tall, leaving.signal);
        const making = made.then(({ createValley }) => createValley({
          canvas, stage, tall, covered, onSlow: giveUp, onVisit: setVisited, signal: leaving.signal, ...parts
        }));
        // three.js does not turn off a device that it was given. The renderer needs it until the valley is gone.
        turnOff = () => void making.then((own) => own.destroy(), () => undefined).finally(release);
        valley = await making;
        if (leaving.signal.aborted) return;
        engine.current = valley;
        valley.explore(exploring.current);
        const before = sun();
        // The first frames are drawn out of sight, until they come on time.
        valley.hold(true);
        await valley.settled();
        await arrived();
        if (leaving.signal.aborted) return;
        if (isLoading()) {
          const now = sun();
          if (Math.hypot(now.x - before.x, now.y - before.y) > 1) {
            settle(now);
            await arrived();
          }
          canvas.style.transition = 'none';
          canvas.style.opacity = '1';
          // The canvas shows the same sky and the same sun, so the loading screen can go without being missed.
          valley.arrive({ angle: angle(), speed: TURNING, top: box.getBoundingClientRect().top, whole: window.innerHeight, follow });
          document.documentElement.dataset.arriving = '';
          window.setTimeout(() => delete document.documentElement.dataset.arriving, 2200);
          // The view stays still until the other sun is gone.
          const own = valley;
          void dismiss(480).then(() => own.hold(false));
        } else valley.hold(false);
        ready = true;
        stage.dataset.live = '';
        watch.observe(box);
        resized.observe(box);
        document.addEventListener('visibilitychange', run, { signal: leaving.signal });
        run();
        requestAnimationFrame(() => {
          canvas.style.transition = '';
          canvas.style.opacity = '1';
        });
      } catch (error) {
        if (import.meta.env.DEV && !leaving.signal.aborted) console.error(error);
        // No graphics card, no connection, or the visitor left. The picture stays.
        giveUp();
        turnOff();
      }
    };
    // Let the page settle first, so the buttons work before the scene starts to load.
    const timer = window.setTimeout(() => void begin(), isLoading() ? 50 : 300);

    return () => {
      window.clearTimeout(timer);
      leaving.abort();
      watch.disconnect();
      resized.disconnect();
      engine.current = null;
      delete stage.dataset.live;
      turnOff();
      canvas.remove();
    };
  }, [tall]);

  const waiting = t('home.loading');
  useEffect(() => explain(waiting), [waiting]);

  // Turning a phone changes which valley fits.
  useEffect(() => {
    const check = () => setTall(isTall());
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // The valley opens from its place on the page to the whole window, and closes back into it.
  const opening = useRef<Animation[]>([]);
  const wanted = useRef(explore);
  useLayoutEffect(() => {
    if (wanted.current === explore) return;
    wanted.current = explore;
    const box = boxRef.current!;
    const stage = box.closest<HTMLElement>('.jk-scene') ?? box;
    const canvas = box.querySelector('canvas');
    const shown = shownPart(box, canvas);
    for (const animation of opening.current) animation.cancel();
    if (explore) stage.dataset.explore = 'open';
    else delete stage.dataset.explore;
    // While it moves, the canvas is as large as its whole picture, so no part of that is cut off.
    const size = (part: Part) => canvas && Object.assign(canvas.style, {
      inset: '0 auto auto 50%', width: `${canvas.width * part.pixel}px`, height: `${canvas.height * part.pixel}px`, marginLeft: `${(-canvas.width * part.pixel) / 2}px`
    });
    const whole = () => canvas && Object.assign(canvas.style, { inset: '', width: '', height: '', marginLeft: '' });
    whole();
    const place = shownPart(box, canvas);
    if (!explore) stage.dataset.explore = 'closing';
    const here = shownPart(box, canvas);
    size(here);
    const [from, to] = explore ? [shown, here] : [shown, place];
    opening.current = [box.animate({ clipPath: [clip(here, from), clip(here, to)] }, OPENING)];
    if (canvas) opening.current.push(canvas.animate({ transform: [fit(here, from), fit(here, to)], transformOrigin: ['50% 0', '50% 0'] }, OPENING));
    const done = () => {
      for (const animation of opening.current) animation.cancel();
      opening.current = [];
      whole();
      if (explore) return;
      delete stage.dataset.explore;
      exploring.current = false;
      engine.current?.resize();
    };
    opening.current[0].onfinish = done;
    if (explore) {
      exploring.current = true;
      engine.current?.resize();
    }
    engine.current?.explore(explore);
  }, [explore]);

  useEffect(() => {
    away.current = hidden;
    if (hidden) setVisited(false);
    update.current();
  }, [hidden]);

  const seen = useRef(remakes);
  useEffect(() => {
    if (seen.current !== remakes) engine.current?.remake();
    seen.current = remakes;
  }, [remakes]);

  return (
    <div ref={boxRef} className="jk-painting jk-valley" aria-hidden="true" style={hidden ? { visibility: 'hidden' } : undefined}>
      <img src={tall ? tallPoster : widePoster} alt="" fetchPriority="low" />
    </div>
  );
}
