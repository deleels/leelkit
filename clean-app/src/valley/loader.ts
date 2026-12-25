export interface SunPlace { x: number; y: number; size: number }

const PATIENCE = 12_000;
export const TURNING = 40;
let screen: HTMLElement | null = typeof document === 'undefined' ? null : document.getElementById('jk-loader');
let ending: Promise<void> | null = null;
let explained = false;
let home: Animation | null = null;
const listening = new AbortController();

export const isLoading = () => screen !== null && !ending;

function remove() {
  listening.abort();
  screen?.remove();
  screen = null;
}

function wither(meadow: Element, duration: number) {
  const plants = [...meadow.children].map((plant) => ({ plant, from: getComputedStyle(plant).rotate, up: plant.getAnimations().some((a) => Number(a.currentTime) > Number(a.effect?.getTiming().delay)) }));
  return Promise.allSettled(plants.map(({ plant, from, up }, i) => {
    if (!up) return plant.remove();
    const bow = parseFloat(from) < 0 ? -13 : 13;
    return plant.animate([
      { translate: '0 0', rotate: from, easing: 'cubic-bezier(.3,0,.5,1)' },
      { translate: '0 -4%', rotate: from, offset: 0.24, easing: 'cubic-bezier(.5,0,.8,.5)' },
      { translate: '0 112%', rotate: `${bow}deg` }
    ], { duration: duration * 1.15, delay: ((i * 7) % 11) * duration * 0.06, fill: 'both' }).finished;
  }));
}

export function dismiss(duration = 260): Promise<void> {
  if (!screen || ending) return ending ?? Promise.resolve();
  screen.style.pointerEvents = 'none';
  const meadow = screen.querySelector('.jk-loader-meadow');
  const sunk = meadow ? wither(meadow, duration) : Promise.resolve();
  const faded = [...screen.children].filter((part) => part !== meadow).map((part) => part.animate({ opacity: [1, 0] }, { duration, easing: 'linear', fill: 'forwards' }).finished);
  const seen = Promise.allSettled(faded);
  ending = seen.then(() => undefined);
  void Promise.all([seen, sunk]).then(remove);
  return ending;
}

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

export function settle(place: SunPlace) {
  const mover = screen?.querySelector<HTMLElement>('.jk-loader-mover');
  if (!mover || ending) return;
  const now = getComputedStyle(mover).transform;
  home?.cancel();
  const box = mover.getBoundingClientRect();
  const [x, y, size] = [place.x - box.x - box.width / 2, place.y - box.y - box.height / 2, place.size / box.width];
  const at = (across: number, up: number, scale: number) => `translate(${x * across}px, ${y * across - up}px) scale(${1 + (size - 1) * scale})`;
  const high = box.height * 0.16;
  home = mover.animate([
    { transform: now, easing: 'cubic-bezier(.4,0,.6,1)' },
    { transform: at(0.02, -high * 0.35, -0.06), offset: 0.2, easing: 'cubic-bezier(.4,0,.35,1)' },
    { transform: at(0.8, high, 1.03), offset: 0.68, easing: 'cubic-bezier(.45,0,.3,1)' },
    { transform: at(1, 0, 1) }
  ], { duration: 1500, fill: 'forwards' });
}

export const arrived = () => home?.finished.catch(() => undefined) ?? Promise.resolve(undefined);

export function follow(degrees: number) {
  const sun = screen?.querySelector('img');
  if (sun) Object.assign(sun.style, { animation: 'none', transform: `rotate(${degrees}deg)` });
}

export function angle(): number {
  const sun = screen?.querySelector('img');
  if (!sun) return 0;
  const { a, b } = new DOMMatrixReadOnly(getComputedStyle(sun).transform);
  return ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
}
