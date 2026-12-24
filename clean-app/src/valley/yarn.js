// Builds an 8 by 8 sheet of single crochet stitches as a height map. Each stitch is two plump legs of three-ply cotton
// that leave the row below at one point and open towards the row above. Sizes, lean and bow differ from stitch to stitch.
const N = 1024,
  C = 128;
export function yarnPixels() {
  let sd = 11;
  const R = () => {
      sd = (sd * 1664525 + 1013904223) >>> 0;
      return sd / 4294967296;
    },
    J = (a) => (R() - 0.5) * 2 * a,
    h = new Float32Array(N * N),
    grain = [...Array(4096)].map(() => R() - 0.5);
  const leg = (ax, ay, bx, by, r0, bow, lift, ph) => {
    const dx = bx - ax,
      dy = by - ay,
      L = Math.hypot(dx, dy),
      ux = dx / L,
      uy = dy / L,
      m = r0 * 1.3;
    for (let y = Math.floor(Math.min(ay, by) - m); y <= Math.max(ay, by) + m; y++)
      for (let x = Math.floor(Math.min(ax, bx) - m); x <= Math.max(ax, bx) + m; x++) {
        const px = x - ax,
          py = y - ay,
          s = px * ux + py * uy,
          t = Math.max(0, Math.min(1, s / L)),
          c = bow * 4 * t * (1 - t),
          d = -px * uy + py * ux - c,
          e = s - t * L,
          r = r0 * (0.8 + 0.2 * Math.sin(Math.PI * t)),
          q = Math.hypot(d, e * 1.1) / r;
        if (q >= 1) continue;
        const th = Math.asin(Math.max(-1, Math.min(1, d / r))),
          tw = th * 1.0 + t * 2.3 + ph,
          ply = Math.abs(Math.sin(tw * 1.5)),
          fib = grain[((Math.round(tw * 46) & 63) * 61 + Math.round(t * 7)) & 4095],
          z =
            r * (Math.sqrt(1 - q * q) * 0.92 + lift + 0.42 * Math.sin(Math.PI * (t * 0.86 + 0.1))) -
            r * 0.15 * (1 - ply) ** 2.2 +
            fib * 1.5,
          i = ((y + N) & (N - 1)) * N + ((x + N) & (N - 1));
        if (z > h[i]) h[i] = z;
      }
  };
  for (let r = 7; r >= 0; r--)
    for (let k = 0; k < 8; k++) {
      const x = (k + 0.5) * C + J(2.5),
        y = (r + 0.5) * C + J(2.5),
        f = 1 + J(0.045),
        ln = 5 + J(4);
      for (const g of [-1, 1])
        leg(
          x + g * 8 - ln,
          y + C * 0.5,
          x + g * (29 + J(2.5)) + ln,
          y - C * 0.45,
          36 * f * (1 + J(0.04)),
          -g * (5 + J(3)),
          g > 0 ? 0.1 : 0,
          J(2)
        );
    }
  const o = new Uint8Array(N * N * 4),
    g = (a, b) => h[((b + N) & (N - 1)) * N + ((a + N) & (N - 1))];
  let top = 0;
  for (const v of h) top = Math.max(top, v);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4,
        sx = (g(x + 1, y) - g(x - 1, y)) * 0.22 + (g(x + 4, y) - g(x - 4, y)) * 0.075,
        sy = (g(x, y + 1) - g(x, y - 1)) * 0.22 + (g(x, y + 4) - g(x, y - 4)) * 0.075,
        lim = (v) => 128 + 127 * Math.max(-1, Math.min(1, v * 0.62));
      // how sunk this point is beside its surroundings: dark in the holes, light on the crowns
      let s = 0;
      for (const [a, b] of [
        [18, 0],
        [-18, 0],
        [0, 18],
        [0, -18],
        [13, 13],
        [-13, 13],
        [13, -13],
        [-13, -13]
      ])
        s += Math.max(0, g(x + a, y + b) - g(x, y));
      o[i] = lim(sx);
      o[i + 1] = lim(sy);
      const u = Math.min(1, g(x, y) / top / 0.62);
      o[i + 2] = 255 * Math.max(0, 1 - s / 8 / 20) * u * u * (3 - 2 * u);
      o[i + 3] = 255;
    }
  return o;
}
