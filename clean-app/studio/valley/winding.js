// The cloth of the mountain that is hidden at rest. It is pictured from both sides and laid beside the picture at rest, so
// that the page can turn the mountain without changing from one picture to another.
import * as THREE from 'three/webgpu';
import { EDGE, seamOf, SOFT, TURN, turning } from '../../src/valley/turning.js';

const LIT = [20, 6]; // how finely the light on the cone is measured, round it and up it

/** The round cone that fits the cloth of the mountain best */
export function coneFrom(meshes, node, eyeHeight) {
  const points = meshes.filter((m) => m.geometry.attributes.aM).flatMap((m) => Array.from({ length: m.geometry.attributes.position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(m.geometry.attributes.position, i)));
  const top = Math.max(...points.map((p) => p.z));
  const low = points.filter((p) => p.z < top * 0.7).map((p) => [p.z, Math.hypot(p.x, p.y)]);
  let best = null;
  for (let rise = top * 0.8; rise < top * 1.1; rise += top * 0.005) {
    const shape = low.map(([z, r]) => [0.86 * (1 - z / rise) ** 1.55 + 0.14 * (1 - (0.05 * z) / rise), r]);
    const wide = shape.reduce((n, [s, r]) => n + s * r, 0) / shape.reduce((n, [s]) => n + s * s, 0);
    const off = Math.sqrt(shape.reduce((n, [s, r]) => n + ((s * wide) / r - 1) ** 2, 0) / shape.length);
    if (!best || off < best.off) best = { off, rise, wide };
  }
  if (best.off > 0.1) throw new Error(`The mountain is not round: ${best.off.toFixed(2)}`);
  const middle = node.getWorldPosition(new THREE.Vector3());
  const scale = node.getWorldScale(new THREE.Vector3()).x;
  return { x: middle.x, y: middle.y - eyeHeight, z: middle.z, rise: best.rise * scale, wide: best.wide * scale };
}

/** How far the page looks into the picture of each side of the mountain: the right end of the left one, and the left end of the right one. `f` is the part of the view at rest. */
export function reachOf(cone, f) {
  const { seen, cloth, front } = turning(cone);
  const reach = [-9, 9];
  for (let high = 0.02; high <= 1; high += 0.02) for (let far = 0.02; far <= TURN + 0.001; far += 0.02) {
    const y = cone.y + cone.rise * high;
    const angle = seamOf(far) + SOFT + TURN;
    reach[0] = Math.max(reach[0], seen(front + angle, y)[0]);
    reach[1] = Math.min(reach[1], seen(front - angle, y)[0]);
    // Where the page cuts the mountain off, the cloth beyond its edge comes from the side too.
    const from = cloth(f.l + EDGE[1], y / -cone.z)[0];
    if (from > front - 1.4) reach[0] = Math.max(reach[0], seen(from + TURN, y)[0]);
  }
  return reach;
}

/** The number of the nearest pixel that is `full`, for every pixel. Goes over the picture twice, from both ends. */
function nearestIn(width, height, full) {
  const from = Int32Array.from({ length: width * height }, (_, k) => (full(k) ? k : -1));
  const far = (k, i, j) => (from[k] < 0 ? 1e9 : (from[k] % width - i) ** 2 + (Math.floor(from[k] / width) - j) ** 2);
  for (const way of [1, -1]) for (let n = 0; n < width * height; n++) {
    const k = way > 0 ? n : width * height - 1 - n;
    const [i, j] = [k % width, Math.floor(k / width)];
    for (const [a, b] of [[-way, 0], [-1, -way], [0, -way], [1, -way]]) {
      const [x, y] = [i + a, j + b];
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      if (far(y * width + x, i, j) < far(k, i, j)) from[k] = from[y * width + x];
    }
    // The row is also read the other way, for cloth on the far side.
    if ((way > 0 ? i : width - 1 - i) === width - 1) for (let m = 0; m < width; m++) {
      const x = way > 0 ? width - 1 - m : m;
      const next = x + way;
      if (next < 0 || next >= width) continue;
      if (far(j * width + next, x, j) < far(j * width + x, x, j)) from[j * width + x] = from[j * width + next];
    }
  }
  return from;
}
const copyTo = (out, data, to, from) => out.set(data.subarray(from * 4, from * 4 + 4), to * 4);

/** Gives the empty pixels of a picture the colour of the nearest cloth. */
export function closed({ width, height, data }) {
  const out = data.slice();
  nearestIn(width, height, (k) => data[k * 4 + 3] > 250).forEach((from, k) => { if (from >= 0 && from !== k) copyTo(out, data, k, from); });
  return { width, height, data: out };
}

/** Closes the narrow holes at the edge of the cloth, up to `size` pixels wide, where the sky would show between two stitches. */
export function mended({ width, height, data }, size) {
  const spread = (full, by) => {
    const from = nearestIn(width, height, full);
    return (k) => from[k] >= 0 && (from[k] % width - k % width) ** 2 + (Math.floor(from[k] / width) - Math.floor(k / width)) ** 2 <= by * by;
  };
  const cloth = (k) => data[k * 4 + 3] > 128;
  const near = spread(cloth, size / 2);
  const open = spread((k) => !near(k), size / 2);
  const from = nearestIn(width, height, (k) => data[k * 4 + 3] > 250);
  const out = data.slice();
  for (let k = 0; k < width * height; k++) if (!cloth(k) && !open(k)) copyTo(out, data, k, from[k]);
  return { width, height, data: out };
}

/**
 * How much light falls on each part of the cone. A piece of cloth is seen in two pictures in different places, and what
 * differs is the light. `shots` are { data, width, height, turned }, all of the part `f` of the view.
 */
export function lightOn(cone, shots, f, lowest) {
  const { seen } = turning(cone);
  const [n, m] = LIT;
  const span = 3.2;
  const patch = ({ width, height, data }, a, v) => {
    const [x, y] = [((a - f.l) / (f.r - f.l)) * width, ((f.t - v) / (f.t - f.b)) * height];
    const reach = Math.max(4, Math.round(height * 0.025));
    if (x < reach || y < reach || x > width - reach - 1 || y > height - reach - 1) return null;
    const sum = [0, 0, 0];
    let count = 0;
    for (let j = -reach; j <= reach; j += 2) for (let i = -reach; i <= reach; i += 2) {
      const k = ((Math.round(y) + j) * width + Math.round(x) + i) * 4;
      if (data[k + 3] < 250) return null;
      for (let c = 0; c < 3; c++) sum[c] += data[k + c];
      count++;
    }
    return sum.map((s) => Math.log(s / count + 2));
  };
  const cells = (angle, high) => {
    const [x, y] = [Math.max(0, Math.min(n - 1.001, (angle / span + 0.5) * n - 0.5)), Math.max(0, Math.min(m - 1.001, high * m - 0.5))];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    return [[j * n + i, (1 - x + i) * (1 - y + j)], [j * n + i + 1, (x - i) * (1 - y + j)], [(j + 1) * n + i, (1 - x + i) * (y - j)], [(j + 1) * n + i + 1, (x - i) * (y - j)]];
  };
  const pairs = [];
  const [rest, ...others] = shots;
  for (const other of others) for (let angle = -1.35; angle <= 1.35; angle += 0.05) for (let high = 0.02; high < 0.86; high += 0.025) {
    if (Math.abs(angle + other.turned) > 1.35) continue;
    const y = cone.y + high * cone.rise;
    const [p, q] = [seen(angle, y), seen(angle + other.turned, y)];
    if (p[1] < lowest(p[0]) || q[1] < lowest(q[0])) continue;
    const [one, two] = [patch(rest, ...p), patch(other, ...q)];
    if (one && two) pairs.push({ here: cells(angle, high), there: cells(angle + other.turned, high), by: two.map((v, c) => v - one[c]) });
  }
  if (pairs.length < 200) throw new Error('The two sides of the mountain do not meet');
  const light = new Float32Array(n * m * 3);
  for (let c = 0; c < 3; c++) {
    // Conjugate gradients on: what the pictures say, and that light changes evenly from place to place
    const rows = pairs.map(({ here, there, by }) => ({ terms: [...there, ...here.map(([k, w]) => [k, -w])], by: by[c], weight: 1 }));
    const smooth = Math.sqrt(pairs.length / (n * m)) * 0.7;
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i;
      if (i > 0 && i < n - 1) rows.push({ terms: [[k - 1, 1], [k, -2], [k + 1, 1]], by: 0, weight: smooth * 2 });
      if (j > 0 && j < m - 1) rows.push({ terms: [[k - n, 1], [k, -2], [k + n, 1]], by: 0, weight: smooth });
      rows.push({ terms: [[k, 1]], by: 0, weight: 0.05 });
    }
    const times = (x) => {
      const out = new Float64Array(n * m);
      for (const { terms, weight } of rows) {
        const v = terms.reduce((sum, [k, w]) => sum + x[k] * w, 0) * weight * weight;
        for (const [k, w] of terms) out[k] += v * w;
      }
      return out;
    };
    const x = new Float64Array(n * m);
    const r = new Float64Array(n * m);
    for (const { terms, by, weight } of rows) for (const [k, w] of terms) r[k] += w * by * weight * weight;
    const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
    let p = r.slice();
    let size = dot(r, r);
    for (let step = 0; step < 400 && size > 1e-10; step++) {
      const q = times(p);
      const by = size / dot(p, q);
      for (let i = 0; i < x.length; i++) { x[i] += by * p[i]; r[i] -= by * q[i]; }
      const next = dot(r, r);
      p = r.map((v, i) => v + (next / size) * p[i]);
      size = next;
    }
    for (let i = 0; i < x.length; i++) light[i * 3 + c] = Math.exp(x[i]);
  }
  return { light, lit: LIT };
}

export { TURN };
