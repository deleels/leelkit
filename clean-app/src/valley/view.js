export const HILL_LINE = 0.06;
const SUN = { wide: { x: 0, y: 0.022, size: 0.3405 }, tall: { x: 0.035, y: 0.04, size: 0.3325 } };

export const FRONT = 5.5;
export const eyeRoom = (tall) => (tall ? [1.6, 1.1] : [1.5, 0.6]);
export const widest = (tall) => 0.5 / (tall ? 1.9 : 0.86);

export function fitView({ width, height, top, bottom, tall }) {
  const free = Math.max(height * 0.3, height - top - bottom);
  const horizon = top + free * (tall ? 0.33 : 0.42);
  const zoom = Math.max(width / 2 / widest(tall), 1.5 * free, (height - horizon) / (tall ? 0.75 : 0.62));
  return { side: width / 2 / zoom, top: horizon / zoom - HILL_LINE, bottom: (height - horizon) / zoom + HILL_LINE };
}

export function arrival(page) {
  const { width, tall } = page;
  const view = fitView(page);
  const { x, y, size } = SUN[tall ? 'tall' : 'wide'];
  const rest = width / 2 / view.side;
  const pixels = Math.max(rest, width / 2 / (widest(tall) - Math.abs(x)));
  const sun = { x: width / 2, y: (view.top - y) * rest, size: size * pixels };
  return { pixels, x: width / 2 - x * pixels, y: sun.y + y * pixels, sun };
}

export const CAST = [1, 1.5];
