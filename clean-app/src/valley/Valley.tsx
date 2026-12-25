import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import tallPoster from '../assets/valley/tall.webp';
import widePoster from '../assets/valley/wide.webp';
import { useT } from '../i18n';
import { isTall, keepStill, take } from './fetch';
import { angle, arrived, dismiss, explain, follow, isLoading, settle, TURNING } from './loader';
import type { Valley as Engine } from './scene';
import { arrival } from './view';

/** How far the torn edge reaches below the window and beside it, in pixels. The same as in tokens.css. */
const EDGE = { below: 40, beside: 24 };

/** Where the page starts on the screen. An address bar that hides moves it. A page that is zoomed in does not know. */
function pageOnScreen(): [number, number] {
  const edge = (window.outerWidth - window.innerWidth) / 2;
  const full = Math.abs(window.innerWidth / window.innerHeight - window.screen.width / window.screen.height) < 0.005;
  if (full || edge < 0 || edge > 20) return [0, 0];
  return [window.screenX + edge, window.screenY + window.outerHeight - window.innerHeight - edge];
}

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
  const refit = useRef<() => void>(() => undefined);
  const [tall, setTall] = useState(isTall);

  useEffect(() => {
    const box = boxRef.current!;
    if (keepStill()) return void dismiss();
    const stage = box.closest<HTMLElement>('.jk-scene') ?? box;
    // While the valley opens and closes, its torn lower edge slides along with this and the canvas in it stays in place.
    // So nothing has to be painted again on the way.
    const curtain = document.createElement('div');
    curtain.className = 'jk-curtain';
    const canvas = document.createElement('canvas');
    canvas.style.opacity = '0';
    curtain.append(canvas);
    box.append(curtain);
    // `down` is how far the edge is above its lowest place. Measuring the page here would hold up every picture.
    const hang = (down: number, aside: number) => {
      const across = Math.max(-EDGE.beside, Math.min(EDGE.beside, aside));
      curtain.style.transform = `translate(${across}px, ${down}px)`;
      canvas.style.transform = `translate(${EDGE.beside - across}px, ${-down}px)`;
    };
    const unhang = () => {
      curtain.style.transform = '';
      canvas.style.transform = '';
    };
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
    const resized = new ResizeObserver(() => refit.current());
    const giveUp = () => {
      void dismiss();
      canvas.style.opacity = '0';
      delete stage.dataset.live;
    };
    // How much of a picture the text and the drop sheet cover
    const covered = (picture: DOMRect) => {
      const text = stage.querySelector('.jk-lede')?.getBoundingClientRect().bottom ?? picture.top;
      const sheet = stage.querySelector('.jk-drop-sheet')?.getBoundingClientRect().top ?? picture.bottom;
      return { top: Math.max(0, text - picture.top), bottom: Math.max(28, picture.bottom - sheet) };
    };
    const aimAt = (own: DOMRect) => {
      const state = stage.dataset.explore;
      if (state === 'open') {
        // Nothing covers it, so the whole valley fits, with more sky than field to spare.
        const spare = own.height - Math.min(own.height * 0.94, ((tall ? 1.9 : 0.86) * own.width) / 1.5);
        return { left: 0, top: 0, width: own.width, height: own.height, over: { top: spare * 0.6, bottom: spare * 0.4 }, cut: own.height + EDGE.below, glides: true, whole: true };
      }
      // On its way back the canvas still fills the window, and the picture moves to its place on the page.
      if (state) delete stage.dataset.explore;
      const picture = box.getBoundingClientRect();
      const over = covered(picture);
      if (state) stage.dataset.explore = state;
      const { width, height } = picture;
      return { left: picture.left - own.left, top: picture.top - own.top, width, height, over, cut: picture.bottom - own.top, glides: true, whole: false };
    };
    const onMove = ({ cut, aside, high, moving }: { cut: number; aside: number; high: number; moving: boolean }) => {
      if (!stage.dataset.explore) return;
      if (moving) {
        if (stage.dataset.moving === undefined) stage.dataset.moving = '';
        hang(Math.min(0, cut - high - EDGE.below), aside);
        return;
      }
      delete stage.dataset.moving;
      unhang();
      if (stage.dataset.explore !== 'closing') return;
      const before = box.getBoundingClientRect();
      delete stage.dataset.explore;
      const after = box.getBoundingClientRect();
      valley?.resize([before.left - after.left, before.top - after.top]);
    };

    // Where the sun of the valley is in the window when the loading screen goes
    const sun = () => {
      const picture = box.getBoundingClientRect();
      const { left, top, width, height } = picture;
      const { sun: place } = arrival({ width, height, ...covered(picture), tall });
      return { x: left + place.x, y: top + place.y, size: place.size };
    };

    const begin = async () => {
      try {
        // Where the sun of the loading screen was sent. The text above the valley can still change its height.
        let sent = sun();
        if (isLoading()) settle(sent);
        const { engine: made, parts, release } = take(tall, leaving.signal);
        const making = made.then(({ createValley }) => createValley({
          canvas, stage, tall, aimAt, onMove, onSlow: giveUp, onVisit: setVisited, signal: leaving.signal, ...parts
        }));
        // three.js does not turn off a device that it was given. The renderer needs it until the valley is gone.
        turnOff = () => void making.then((own) => own.destroy(), () => undefined).finally(release);
        valley = await making;
        if (leaving.signal.aborted) return;
        engine.current = valley;
        valley.explore(exploring.current);
        // The first frames are drawn out of sight, until they come on time.
        valley.hold(true);
        await valley.settled();
        await arrived();
        if (leaving.signal.aborted) return;
        for (let i = 0; i < 4 && isLoading(); i++) {
          const now = sun();
          if (Math.hypot(now.x - sent.x, now.y - sent.y, now.size - sent.size) < 0.5) break;
          sent = now;
          settle(now);
          await arrived();
        }
        if (leaving.signal.aborted) return;
        if (isLoading()) {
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
      curtain.remove();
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

  // The valley opens from its place on the page to the whole window, and closes back into it. The canvas fills the window at
  // once, and the picture in it starts where it was on the screen. A change of the window on the way only gives it a new goal.
  const wanted = useRef(explore);
  const stood = useRef<[number, number]>([0, 0]);
  useLayoutEffect(() => {
    const box = boxRef.current!;
    const stage = box.closest<HTMLElement>('.jk-scene') ?? box;
    const spot = (): [number, number] => {
      const [x, y] = pageOnScreen();
      const { left, top } = box.getBoundingClientRect();
      return [x + left, y + top];
    };
    refit.current = () => {
      const now = spot();
      const [x, y] = stage.dataset.explore ? [stood.current[0] - now[0], stood.current[1] - now[1]] : [0, 0];
      stood.current = now;
      engine.current?.resize([x, y]);
    };
    if (wanted.current === explore) return;
    wanted.current = explore;
    exploring.current = explore;
    engine.current?.explore(explore);
    if (!stage.dataset.explore) {
      if (!explore) return;
      stood.current = spot();
      document.documentElement.style.setProperty('--bar', `${window.innerWidth - document.documentElement.clientWidth}px`);
      stage.dataset.moving = '';
    }
    stage.dataset.explore = explore ? 'open' : 'closing';
    if (engine.current) refit.current();
    else if (!explore) delete stage.dataset.explore;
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
