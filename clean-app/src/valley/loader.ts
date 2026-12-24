// The loading screen: a crocheted sun turns on a dawn sky. The markup is in index.html, so it shows before any script
// runs. As soon as the page knows its size, the sun moves to the place it has in the valley and goes on turning there.
// The valley then takes over the same sun at the same angle, so nothing has to fly while the scene starts.

/** Where the sun is in the valley: its middle and the width of its picture, in pixels of the window. */
export interface SunPlace { x: number; y: number; size: number }

const PATIENCE = 12_000;
/** Degrees the sun turns in a second. The same as in index.html. */
export const TURNING = 40;
let screen: HTMLElement | null = typeof document === 'undefined' ? null : document.getElementById('jk-loader');
let ending: Promise<void> | null = null;
let explained = false;
let home: Animation | null = null;
const listening = new AbortController();

/** True while the loading screen covers the page. */
export const isLoading = () => screen !== null && !ending;

function remove() {
  listening.abort();
  screen?.remove();
  screen = null;
}

/** Fades the loading screen out where it is. */
export function dismiss(duration = 260): Promise<void> {
  if (!screen || ending) return ending ?? Promise.resolve();
  screen.style.pointerEvents = 'none';
  ending = screen.animate({ opacity: [1, 0] }, { duration, easing: 'linear', fill: 'forwards' }).finished.then(remove, remove);
  return ending;
}

/** Says what is happening, and lets any press, key or scroll skip it. It also goes away if the valley takes too long. */
export function explain(text: string) {
  if (!screen) return;
  const line = screen.querySelector('p');
  if (line) line.textContent = text;
  if (explained) return;
  explained = true;
  const options = { signal: listening.signal, passive: true };
  for (const type of ['pointerdown', 'keydown', 'wheel', 'dragenter']) window.addEventListener(type, () => void dismiss(), options);
  const timer = setTimeout(() => void dismiss(), PATIENCE);
  listening.signal.addEventListener('abort', () => clearTimeout(timer));
}

/** Moves the sun to its place in the valley. Only `transform` changes, so the browser keeps it smooth on its own. */
export function settle(place: SunPlace) {
  const mover = screen?.querySelector<HTMLElement>('.jk-loader-mover');
  if (!mover || ending) return;
  const now = getComputedStyle(mover).transform;
  home?.cancel();
  const box = mover.getBoundingClientRect();
  const to = `translate(${place.x - box.x - box.width / 2}px, ${place.y - box.y - box.height / 2}px) scale(${place.size / box.width})`;
  home = mover.animate({ transform: [now, to] }, { duration: 1100, easing: 'cubic-bezier(.5,0,.1,1)', fill: 'forwards' });
}

/** Waits until the sun is in its place. */
export const arrived = () => home?.finished.catch(() => undefined) ?? Promise.resolve(undefined);

/** Turns the sun by hand, so it keeps step with the sun of the valley while one fades into the other. */
export function follow(degrees: number) {
  const sun = screen?.querySelector('img');
  if (sun) Object.assign(sun.style, { animation: 'none', transform: `rotate(${degrees}deg)` });
}

/** How far round the sun is, in degrees. */
export function angle(): number {
  const sun = screen?.querySelector('img');
  if (!sun) return 0;
  const { a, b } = new DOMMatrixReadOnly(getComputedStyle(sun).transform);
  return ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
}
