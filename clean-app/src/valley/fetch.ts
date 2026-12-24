import { prefersStill } from '../paint/scenes';
import { gather } from './gather.js';

const made = import.meta.glob<string>('../assets/valley/*.*.{webp,bin}', { query: '?url', import: 'default', eager: true });
const PARTS = { animals: 'bin', nets: 'bin', things: 'webp', scenery: 'webp', field: 'webp', sparkle: 'webp', balls: 'webp' } as const;
/** The addresses of the pictures of one valley */
const filesOf = (name: 'wide' | 'tall') =>
  Object.fromEntries(Object.entries(PARTS).map(([part, kind]) => [part, made[`../assets/valley/${name}.${part}.${kind}`]])) as Record<keyof typeof PARTS, string>;

export const isTall = () => window.innerWidth < 700 && window.innerHeight > window.innerWidth;

/** True when the 3D scene would be too much to ask of this device or connection. */
export function keepStill(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return prefersStill() || nav.connection?.saveData === true || (nav.deviceMemory ?? 8) < 4;
}

/** Loads the scene, and beside it all it is made of. `release` turns the graphics device off, also if it is still on its way. */
export const take = (tall: boolean, signal: AbortSignal) => {
  const left = new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
  const engine = Promise.race([import('./scene.js'), left]);
  engine.catch(() => undefined);
  const parts = gather(filesOf(tall ? 'tall' : 'wide'), signal);
  return { engine, parts, release: () => parts.card.then((device) => device?.destroy()) };
};
