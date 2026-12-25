// The bushes at the back: which stitch belongs to which bush, stitches for the places another bush hid, and their leaves.

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const crossed = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Where a line from `middle` comes out of some triangles, and which way the cloth faces there */
export function outermost(faces, middle, way) {
  let best = null;
  for (const [a, b, c] of faces) {
    const [one, two, from] = [minus(b, a), minus(c, a), minus(middle, a)];
    const p = crossed(way, two);
    const whole = dot(one, p);
    if (Math.abs(whole) < 1e-9) continue;
    const u = dot(from, p) / whole;
    const q = crossed(from, one);
    const v = dot(way, q) / whole;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const far = dot(two, q) / whole;
    if (far <= 0 || (best && far <= best.far)) continue;
    const face = crossed(one, two);
    const long = Math.hypot(...face) * Math.sign(dot(face, way));
    best = { far, at: middle.map((m, k) => m + way[k] * far), up: face.map((n) => n / long) };
  }
  return best;
}
/** How far a place is from the nearest of some triangles */
export function apartFrom(faces, at) {
  let best = 1e9;
  for (const [a, b, c] of faces) {
    const sides = [[a, b], [b, c], [c, a]];
    const face = crossed(minus(b, a), minus(c, a));
    const long = Math.hypot(...face);
    if (long && sides.every(([from, to]) => dot(crossed(minus(to, from), minus(at, from)), face) >= 0)) {
      best = Math.min(best, Math.abs(dot(minus(at, a), face)) / long);
      continue;
    }
    for (const [from, to] of sides) {
      const [side, own] = [minus(to, from), minus(at, from)];
      const k = Math.max(0, Math.min(1, dot(own, side) / (dot(side, side) || 1)));
      best = Math.min(best, Math.hypot(...own.map((v, i) => v - side[i] * k)));
    }
  }
  return best;
}
/** Whether a place is inside one of the closed pieces that some triangles make: how often a line upwards comes out of them, less how often it goes in */
export function isInside(faces, [x, y, z]) {
  let out = 0;
  for (const [a, b, c] of faces) {
    if (Math.max(a[2], b[2], c[2]) < z || Math.min(a[0], b[0], c[0]) > x || Math.max(a[0], b[0], c[0]) < x || Math.min(a[1], b[1], c[1]) > y || Math.max(a[1], b[1], c[1]) < y) continue;
    const whole = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(whole) < 1e-9) continue;
    const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / whole;
    const v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / whole;
    if (u < 0 || v < 0 || u + v > 1 || a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]) < z) continue;
    out += Math.sign(whole);
  }
  return out !== 0;
}
/** Turns `v` the way that takes the direction `from` to `to` */
function turnTo([x, y, z], from, to) {
  const long = Math.hypot(...from);
  const [a, v] = [[...from].map((n) => n / long), [x, y, z]];
  const axis = crossed(a, to);
  const share = 1 / Math.max(0.05, 1 + dot(a, to));
  const side = crossed(axis, v);
  return crossed(axis, side).map((n, k) => v[k] + side[k] + n * share);
}

/**
 * The pattern has no stitches where one bush hid another. Bushes can be pulled aside, so those places are filled in
 * with stitches from the same side of a bush of about the same size. Each one lies on the cloth of its own bush.
 */
export function fillBushes(group, { balls, ballAt, size, origin }) {
  const place = group.arrays[0][1];
  const wide = (q) => q.high[0] - q.low[0];
  const [across, along, normals] = ['sU', 'sS', 'sN'].map((name) => group.arrays.find(([other]) => other === name)[1]);
  const middleOf = (q) => [0, 1, 2].map((k) => ((q.low[k] + q.high[k]) / 2 - origin[k]) / size);
  const own = new Map(balls.map((q) => [q, []]));
  for (let i = 0; i < place.length / 4; i++) {
    const spot = [0, 1, 2].map((k) => place[i * 4 + k]);
    const q = ballAt(...spot);
    // One that stands off the cloth goes down onto it, and lies along it.
    const on = outermost(q.faces, middleOf(q), minus(spot, middleOf(q)));
    if (on && on.far < 1) {
      place.set(on.at, i * 4);
      const from = [...normals.subarray(i * 4, i * 4 + 3)];
      for (const list of [across, along, normals]) list.set(turnTo(list.subarray(i * 4, i * 4 + 3), from, on.up), i * 4);
    }
    // A stitch is flat, so a long one would stick out of a small ball.
    const most = (wide(q) / size) * 0.31;
    for (const list of [across, along]) {
      const long = Math.hypot(...list.subarray(i * 4, i * 4 + 3));
      if (long > most) for (let k = 0; k < 3; k++) list[i * 4 + k] *= most / long;
    }
    own.get(q).push({ i, at: spot.map((v, k) => ((v * size + origin[k]) * 2 - q.low[k] - q.high[k]) / (q.high[k] - q.low[k])) });
  }
  const full = balls.map((q) => ({ q, dense: own.get(q).length / wide(q) ** 2 })).sort((a, b) => b.dense - a.dense).slice(0, 40).map(({ q }) => q);
  const added = [];
  for (const q of balls) {
    const taken = own.get(q).map(({ at }) => at);
    const apart = 34 / wide(q);
    for (const donor of [...full].sort((a, b) => Math.abs(Math.log(wide(a) / wide(q))) - Math.abs(Math.log(wide(b) / wide(q))))) {
      if (donor === q) continue;
      for (const { i, at } of own.get(donor)) {
        if (at[1] > 0.45 || taken.some((o) => Math.hypot(o[0] - at[0], o[1] - at[1], o[2] - at[2]) < apart)) continue;
        taken.push(at);
        const on = outermost(q.faces, middleOf(q), at.map((v, k) => v * (q.high[k] - q.low[k])));
        // A stitch from a larger bush would stick out of a small one.
        if (on) added.push({ i, less: Math.min(1, wide(q) / wide(donor)), q, part: q.part, ...on });
      }
    }
  }
  const bush = new Map([...own].flatMap(([q, all]) => all.map(({ i }) => [i, q])));
  added.forEach(({ q }, j) => bush.set(place.length / 4 + j, q));
  const sheets = Array.from({ length: bush.size }, (_, i) => bush.get(i).sheet);
  const arrays = group.arrays.map(([name, values, n]) => {
    const all = new Float32Array(values.length + added.length * n);
    all.set(values);
    added.forEach(({ i, at, up, less, part }, j) => {
      const was = [...values.subarray(i * n, i * n + n)];
      const long = /s[US]/.test(name) ? less : 1;
      const turned = /s[USN]/.test(name) ? [...turnTo(was, normals.subarray(i * 4, i * 4 + 3), up).map((v) => v * long), was[3]] : was;
      all.set(name === 'sP' ? [...at, part] : turned, values.length + j * n);
    });
    return [name, all, n];
  });
  raiseLeaves(Object.fromEntries(arrays), bush, middleOf);
  return { ...group, sheets, arrays };
}

/** Where the two ends of a stitch are, in lengths of it from its middle: the wide one, which is the foot of a leaf, and the narrow tip */
export const ENDS = { foot: 0.54, tip: -0.56 };
const STANDS = 0.22; // the share of the leaves that stand out
/**
 * Makes leaves of the stitches of the bushes. They lie at different angles, and some stand out with their tip. The foot
 * of those is set into the cloth, so a leaf never comes off its bush. The far side of a leaf is not drawn, so its tip
 * always points a little away from the viewer.
 */
function raiseLeaves({ sP, sU, sS, sN }, bush, middleOf) {
  for (let i = 0; i < sP.length / 4; i++) {
    const read = (list) => [...list.subarray(i * 4, i * 4 + 3)];
    const [at, up] = [read(sP), read(sN)];
    let [across, along] = [read(sU), read(sS)];
    const chance = (k) => { const v = Math.sin(at[0] * 12.9898 + at[1] * 78.233 + at[2] * 37.719 + k) * 43758.5453; return v - Math.floor(v); };
    const roll = (v, angle) => { const side = crossed(up, v); return v.map((n, k) => n * Math.cos(angle) + side[k] * Math.sin(angle)); };
    const stands = chance(1) < STANDS && up[1] < 0.3 && up[2] > -0.3;
    const turn = (chance(2) - 0.5) * (stands ? 1.6 : 0.7);
    [across, along] = [roll(across, turn), roll(along, turn)];
    if (stands) {
      // The tip points against the way the stitch was worked.
      if (along[1] > 0) [across, along] = [across, along].map((v) => v.map((n) => -n));
      const long = Math.hypot(...along);
      const lift = 0.45 + chance(3) * 0.45;
      const [c, k] = [Math.cos(lift), Math.sin(lift)];
      const longer = 1.05 + chance(4) * 0.25;
      const risen = along.map((n, j) => (n * c - up[j] * long * k) * longer);
      sN.set(up.map((n, j) => n * c + (along[j] / long) * k), i * 4);
      sP.set(at.map((n, j) => n - up[j] * long * 0.14 - risen[j] * ENDS.foot), i * 4);
      along = risen;
      across = across.map((n) => n * 0.85);
    }
    sU.set(across, i * 4);
    sS.set(along, i * 4);
    // A foot that is still above the cloth goes down into it.
    const { faces } = bush.get(i);
    const middle = middleOf(bush.get(i));
    for (let turn = 0; turn < 8; turn++) {
      const foot = along.map((n, j) => sP[i * 4 + j] + n * ENDS.foot);
      if (isInside(faces, foot)) break;
      const down = apartFrom(faces, foot) + Math.hypot(...along) * 0.04;
      // Beside a hollow the way down misses the cloth. The middle of the bush never does.
      const to = minus(middle, foot);
      const way = turn < 2 ? up.map((n) => -n) : to.map((n) => n / Math.hypot(...to));
      for (let j = 0; j < 3; j++) sP[i * 4 + j] += way[j] * down;
    }
  }
}
