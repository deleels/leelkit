import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import tallPoster from '../assets/valley/tall.webp';
import widePoster from '../assets/valley/wide.webp';
import { useT } from '../i18n';
import { isTall, keepStill, take } from './fetch';
import { angle, arrived, dismiss, explain, follow, isLoading, settle, TURNING } from './loader';
import type { Valley as Engine } from './scene';
import { arrival } from './view';

const EDGE = { below: 40, beside: 24 };

function pageOnScreen(): [number, number] {
  const edge = (window.outerWidth - window.innerWidth) / 2;
  const full = Math.abs(window.innerWidth / window.innerHeight - window.screen.width / window.screen.height) < 0.005;
  if (full || edge < 0 || edge > 20) return [0, 0];
  return [window.screenX + edge, window.screenY + window.outerHeight - window.innerHeight - edge];
}

export function Valley({ hidden = false, remakes = 0, explore: playing = false }: { hidden?: boolean; remakes?: number; explore?: boolean }) {
  const { t } = useT();
  const boxRef = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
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
    const curtain = document.createElement('div');
    curtain.className = 'jk-curtain';
    const canvas = document.createElement('canvas');
    canvas.style.opacity = '0';
    curtain.append(canvas);
    box.append(curtain);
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
    const covered = (picture: DOMRect) => {
      const text = stage.querySelector('.jk-lede')?.getBoundingClientRect().bottom ?? picture.top;
      const sheet = stage.querySelector('.jk-drop-sheet')?.getBoundingClientRect().top ?? picture.bottom;
      return { top: Math.max(0, text - picture.top), bottom: Math.max(28, picture.bottom - sheet) };
    };
    const aimAt = (own: DOMRect) => {
      const state = stage.dataset.explore;
      if (state === 'open') {
        const spare = own.height - Math.min(own.height * 0.94, ((tall ? 1.9 : 0.86) * own.width) / 1.5);
        return { left: 0, top: 0, width: own.width, height: own.height, over: { top: spare * 0.6, bottom: spare * 0.4 }, cut: own.height + EDGE.below, glides: true, whole: true };
      }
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

    const sun = () => {
      const picture = box.getBoundingClientRect();
      const { left, top, width, height } = picture;
      const { sun: place } = arrival({ width, height, ...covered(picture), tall });
      return { x: left + place.x, y: top + place.y, size: place.size };
    };

    const begin = async () => {
      try {
        let sent = sun();
        if (isLoading()) settle(sent);
        const { engine: made, parts, release } = take(tall, leaving.signal);
        const making = made.then(({ createValley }) => createValley({
          canvas, stage, tall, aimAt, onMove, onSlow: giveUp, onVisit: setVisited, signal: leaving.signal, ...parts
        }));
        turnOff = () => void making.then((own) => own.destroy(), () => undefined).finally(release);
        valley = await making;
        if (leaving.signal.aborted) return;
        engine.current = valley;
        valley.explore(exploring.current);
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
          valley.arrive({ angle: angle(), speed: TURNING, top: box.getBoundingClientRect().top, whole: window.innerHeight, follow });
          document.documentElement.dataset.arriving = '';
          window.setTimeout(() => delete document.documentElement.dataset.arriving, 2200);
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
        giveUp();
        turnOff();
      }
    };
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

  useEffect(() => {
    const check = () => setTall(isTall());
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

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
