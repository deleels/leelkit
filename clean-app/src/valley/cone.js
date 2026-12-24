// The shape of the volcano, worked out from the line its top makes against the sky.

/** How finely the tops of the hills are measured, from the left to the right of the view */
export const COLUMNS = 512;

/** Where the crater is, as shares of the distance: its middle, its rim, and how wide it is */
export function craterOf(tops) {
  const top = Math.max(...tops);
  const on = [...tops.keys()].filter((i) => tops[i] > top - 0.012);
  const [l, r] = [on[0], on[on.length - 1]];
  return { x: (l + r) / COLUMNS - 1, v: Math.min(...tops.slice(l, r + 1)) - 0.012, wide: (r - l) / COLUMNS };
}

/** Whatever runs down the volcano keeps its share of the width, from -1 at the left outline to 1 at the right. `foot` is how low its picture reaches. */
export function coneOf(tops, foot, crater) {
  const middle = Math.round(((crater + 1) / 2) * COLUMNS);
  const rim = Math.max(...tops);
  const LEVELS = 128;
  const sides = [-1, 1].map((way) => Array.from({ length: LEVELS }, (_, n) => {
    const v = rim - ((rim - foot) * n) / (LEVELS - 1);
    // The highest point on this side is the rim. From there the outline goes down.
    let c = middle;
    for (let k = middle; k > 0 && k < COLUMNS - 1 && Math.abs(k - middle) < COLUMNS * 0.12; k += way) if (tops[k] > tops[c]) c = k;
    while (c > 0 && c < COLUMNS - 1 && tops[c] >= v) c += way;
    return Math.max(0.012, Math.abs(c - middle) * (2 / COLUMNS));
  }));
  const half = (v, a) => {
    const k = Math.max(0, Math.min(LEVELS - 1.001, ((rim - v) / (rim - foot)) * (LEVELS - 1)));
    const side = sides[a < crater ? 0 : 1];
    return side[Math.floor(k)] + (side[Math.floor(k) + 1] - side[Math.floor(k)]) * (k % 1);
  };
  return { half, cone: (a, v) => ({ aside: (a - crater) / half(v, a), down: (rim - v) / (rim - foot) }) };
}
