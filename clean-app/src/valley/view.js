// Where the valley sits on the page. The loading screen needs this before the scene is ready.

/** The hills stand on a line this far below eye level, as a share of the distance. */
export const HILL_LINE = 0.06;
/** Where the sun is, and its width with all its rays, as shares of the distance */
const SUN = { wide: { x: 0, y: 0.022, size: 0.3405 }, tall: { x: 0.035, y: 0.04, size: 0.3325 } };

/** How far away the ground ends in front of the viewer */
export const FRONT = 5.5;
/** How far the eye can move to each side, and up or down, in units of the valley. The pictures are made with this much room. */
export const eyeRoom = (tall) => (tall ? [1.6, 1.1] : [1.5, 0.6]);
/** How far the pictures reach to each side of the middle, as a share of the distance */
export const widest = (tall) => 0.5 / (tall ? 1.9 : 0.86);

/** The edges of the view, as shares of the distance. `top` and `bottom` are pixels that other things cover. */
export function fitView({ width, height, top, bottom, tall }) {
  // The foot of the hills sits between the text and the drop sheet, with most of that space given to the fields.
  const free = Math.max(height * 0.3, height - top - bottom);
  const horizon = top + free * (tall ? 0.33 : 0.42);
  // Wide enough to fill the page, and never so wide that the near end of the fields shows.
  const zoom = Math.max(width / 2 / widest(tall), 1.5 * free, (height - horizon) / (tall ? 0.75 : 0.62));
  return { side: width / 2 / zoom, top: horizon / zoom - HILL_LINE, bottom: (height - horizon) / zoom + HILL_LINE };
}

/**
 * How the valley is seen when the loading screen goes: its sun is in the middle of the page. In the tall valley the sun is
 * beside the middle, so the view starts a little to the side, and close enough that no edge of the pictures shows. All in
 * pixels of the picture on the page: the size of one unit of the view, the middle, the eye level, and the sun.
 */
export function arrival(page) {
  const { width, tall } = page;
  const view = fitView(page);
  const { x, y, size } = SUN[tall ? 'tall' : 'wide'];
  const rest = width / 2 / view.side;
  const pixels = Math.max(rest, width / 2 / (widest(tall) - Math.abs(x)));
  const sun = { x: width / 2, y: (view.top - y) * rest, size: size * pixels };
  return { pixels, x: width / 2 - x * pixels, y: sun.y + y * pixels, sun };
}

/** How far to the side and towards the viewer the shadow of something falls that is one unit high */
export const CAST = [1, 1.5];
