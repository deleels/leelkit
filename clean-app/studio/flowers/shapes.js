import * as THREE from 'three/webgpu';
import { formCore, formRounds } from '../../src/valley/balls.js';
import { IDS, YARNS } from './yarns.js';

const ROWS = 22;
const PLUMP = 1.14; // stitches press against each other
const FILLED = 0.42; // how far the filling reaches into the stitches, in mm
const { cos, sin, PI, max, min, abs } = Math;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function dice(seed) {
  let state = seed;
  return (from = 0, to = 1) => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return from + (state / 4294967296) * (to - from);
  };
}

/** Stuffs a shape that is worked in `rows` rounds. `form` gives a point of it in mm. `sunk` pulls in the stitches along the rim of a flat one. */
export function worked(form, rows, yarn, sunk = 0) {
  const size = (rows / ROWS) ** 2;
  const pieces = [{ at: [0, 0], size, form }];
  const list = formRounds(1 / size, (far) => IDS.indexOf(yarn(far)), pieces);
  const core = formCore(1 / size, pieces);
  const stitches = Object.fromEntries(list);
  for (let i = 0; i < stitches.sP.length; i += 4) for (let k = 0; k < 3; k++) {
    stitches.sP[i + k] -= stitches.sN[i + k] * sunk * (1 - abs(stitches.sN[i + 2]));
    stitches.sU[i + k] *= PLUMP;
    stitches.sS[i + k] *= PLUMP;
  }
  const { position, normal } = core.attributes;
  for (let i = 0; i < position.count; i++) position.setXYZ(i, ...[0, 1, 2].map((k) => position.getComponent(i, k) + normal.getComponent(i, k) * FILLED));
  return [{ stitches, core, colour: YARNS[yarn(rows)][0] }];
}

/** Bends pieces. `bend` moves a point. */
export function bent(pieces, bend) {
  const at = (x, y, z) => bend(V(x, y, z));
  return pieces.map(({ stitches, core, colour }) => {
    const own = Object.fromEntries(Object.entries(stitches).map(([name, values]) => [name, values.slice()]));
    for (let i = 0; i < own.sP.length; i += 4) {
      const p = own.sP.subarray(i, i + 3);
      const middle = at(...p);
      const turned = (name) => {
        const v = V(...own[name].subarray(i, i + 3));
        const e = 0.05 / max(0.05, v.length());
        return at(p[0] + v.x * e, p[1] + v.y * e, p[2] + v.z * e).sub(middle).divideScalar(e);
      };
      const [across, along, normal] = ['sU', 'sS', 'sN'].map(turned);
      const out = across.clone().cross(along).normalize();
      if (out.dot(normal) < 0) {
        out.negate();
        across.negate();
      }
      own.sP.set(middle.toArray(), i);
      own.sU.set(across.toArray(), i);
      own.sS.set(along.toArray(), i);
      own.sN.set(out.toArray(), i);
    }
    const inside = core.clone();
    const { position } = inside.attributes;
    for (let i = 0; i < position.count; i++) position.setXYZ(i, ...at(position.getX(i), position.getY(i), position.getZ(i)).toArray());
    inside.computeVertexNormals();
    return { stitches: own, core: inside, colour };
  });
}

export const moved = (pieces, [x, y, z], [a, b, c] = [0, 0, 0], size = 1) => {
  const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(a, b, c, 'ZYX')), V(size, size, size));
  return bent(pieces, (p) => p.applyMatrix4(m));
};

/** A stuffed petal or leaf from the foot at 0 to its tip. `full` is where it is widest, `sharp` how pointed its tip is. */
export function petal({ long, wide, thick = 1.5, full = 0.62, sharp = 0.5, notch = 0, yarn }) {
  const top = (y) => (y < full ? sin((y / full) * PI * 0.5) ** 0.8 : max(0, cos(((y - full) / (1 - full)) * PI * 0.5)) ** sharp);
  const form = (down, a) => {
    const y = (1 + cos(down)) / 2;
    const w = max(0.05, top(y)) * (sin(down) > 0.02 ? 1 : 0.1);
    return [cos(a) * w * wide * 0.5, y * long - notch * (y ** 6) * max(0, 1 - (abs(cos(a) * w) / 0.42) ** 2), sin(a) * thick * min(1, w * 1.5)];
  };
  return worked(form, max(4, Math.round(long / 1.9)), (far) => yarn(far / long), 0.62);
}

/** A cord along `path`, which gives a point for a share from 0 to 1. */
export function cord({ long, thick, thin = thick, path, yarn }) {
  const straight = worked((down, a) => {
    const y = (1 + cos(down)) / 2;
    const r = (thick + (thin - thick) * y) * min(1, sin(down) * 3.2);
    return [cos(a) * r, y * long, sin(a) * r];
  }, Math.round(long / 1.9), (far) => yarn(far / long));
  return bent(straight, (p) => {
    const t = max(0, p.y / long);
    const middle = V(...path(t));
    const way = V(...path(t + 0.01)).sub(V(...path(max(0, t - 0.01)))).normalize();
    const side = way.clone().cross(V(0, 0, 1)).normalize();
    const front = side.clone().cross(way);
    return middle.addScaledVector(side, p.x).addScaledVector(front, p.z);
  });
}

export const ball = ({ wide, high = wide, rows, yarn }) => worked((down, a) => [sin(down) * cos(a) * wide, sin(down) * sin(a) * wide, cos(down) * high], rows, (far) => yarn(far / wide));
