// Builds an 8 by 8 sheet of single crochet stitches as a height map. Each stitch is two plump legs of three-ply cotton
// that leave the row below at one point and open towards the row above. Sizes, lean and bow differ from stitch to stitch.
const N = 1024;
const C = 128;
const LAST = N - 1;
/** How far to look for higher ground round a point, as steps in the sheet */
const ROUND = [[18, 0], [-18, 0], [0, 18], [0, -18], [13, 13], [-13, 13], [13, -13], [-13, -13]];

/** A function on 0 to 1 as a table with straight lines between its values. Much faster than sines and powers. */
const FINE = 4096;
const table = (f) => Float64Array.from({ length: FINE + 2 }, (_, i) => f(i / FINE));
const PLUMP = table((t) => 0.8 + 0.2 * Math.sin(Math.PI * t));
const CURVE = table((t) => 0.42 * Math.sin(Math.PI * (t * 0.86 + 0.1)));
const GAP = table((t) => 0.15 * t ** 2.2);

export function yarnPixels() {
  let sd = 11;
  const R = () => {
    sd = (sd * 1664525 + 1013904223) >>> 0;
    return sd / 4294967296;
  };
  const J = (a) => (R() - 0.5) * 2 * a;
  const h = new Float32Array(N * N);
  const grain = Float64Array.from({ length: 4096 }, () => R() - 0.5);

  function leg(ax, ay, bx, by, r0, bow, lift, ph) {
    const [dx, dy] = [bx - ax, by - ay];
    const L = Math.hypot(dx, dy);
    const [ux, uy] = [dx / L, dy / L];
    const m = r0 * 1.3;
    const [x0, x1, y1] = [Math.floor(Math.min(ax, bx) - m), Math.max(ax, bx) + m, Math.max(ay, by) + m];
    for (let y = Math.floor(Math.min(ay, by) - m); y <= y1; y++) {
      const py = y - ay;
      const row = ((y + N) & LAST) * N;
      for (let x = x0; x <= x1; x++) {
        const px = x - ax;
        const s = px * ux + py * uy;
        const t = Math.max(0, Math.min(1, s / L));
        const d = -px * uy + py * ux - bow * 4 * t * (1 - t);
        const e = (s - t * L) * 1.1;
        // It is never thicker than r0, so most points outside need no sine.
        if (d * d + e * e >= r0 * r0) continue;
        const [n, part] = [Math.floor(t * FINE), t * FINE - Math.floor(t * FINE)];
        const r = r0 * (PLUMP[n] + (PLUMP[n + 1] - PLUMP[n]) * part);
        const q = (d * d + e * e) / (r * r);
        if (q >= 1) continue;
        const i = row + ((x + N) & LAST);
        const crown = r * (Math.sqrt(1 - q) * 0.92 + lift + CURVE[n] + (CURVE[n + 1] - CURVE[n]) * part);
        // The strands only take height away, and the grain adds less than this.
        if (crown + 0.76 <= h[i]) continue;
        const tw = Math.asin(Math.max(-1, Math.min(1, d / r))) + t * 2.3 + ph;
        const gap = (1 - Math.abs(Math.sin(tw * 1.5))) * FINE;
        const g = Math.floor(gap);
        const z = crown - r * (GAP[g] + (GAP[g + 1] - GAP[g]) * (gap - g)) + grain[((Math.round(tw * 46) & 63) * 61 + Math.round(t * 7)) & 4095] * 1.5;
        if (z > h[i]) h[i] = z;
      }
    }
  }
  for (let r = 7; r >= 0; r--) {
    for (let k = 0; k < 8; k++) {
      const x = (k + 0.5) * C + J(2.5);
      const y = (r + 0.5) * C + J(2.5);
      const f = 1 + J(0.045);
      const ln = 5 + J(4);
      for (const g of [-1, 1]) {
        leg(x + g * 8 - ln, y + C * 0.5, x + g * (29 + J(2.5)) + ln, y - C * 0.45, 36 * f * (1 + J(0.04)), -g * (5 + J(3)), g > 0 ? 0.1 : 0, J(2));
      }
    }
  }

  const o = new Uint8Array(N * N * 4);
  let top = 0;
  for (let i = 0; i < h.length; i++) if (h[i] > top) top = h[i];
  const [right, down] = [0, 1].map((k) => Int32Array.from(ROUND, (step) => step[k]));
  const lim = (v) => 128 + 127 * Math.max(-1, Math.min(1, v * 0.62));
  for (let y = 0; y < N; y++) {
    const at = y * N;
    const [up1, down1, up4, down4] = [1, -1, 4, -4].map((k) => ((y + k + N) & LAST) * N);
    for (let x = 0; x < N; x++) {
      const i = (at + x) * 4;
      const own = h[at + x];
      o[i] = lim((h[at + ((x + 1) & LAST)] - h[at + ((x - 1) & LAST)]) * 0.22 + (h[at + ((x + 4) & LAST)] - h[at + ((x - 4) & LAST)]) * 0.075);
      o[i + 1] = lim((h[up1 + x] - h[down1 + x]) * 0.22 + (h[up4 + x] - h[down4 + x]) * 0.075);
      // how sunk this point is beside its surroundings: dark in the holes, light on the crowns
      let s = 0;
      for (let k = 0; k < 8; k++) {
        const over = h[((y + down[k]) & LAST) * N + ((x + right[k]) & LAST)] - own;
        if (over > 0) s += over;
      }
      const u = Math.min(1, own / top / 0.62);
      o[i + 2] = 255 * Math.max(0, 1 - s / 160) * u * u * (3 - 2 * u);
      o[i + 3] = 255;
    }
  }
  return o;
}
