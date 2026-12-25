// The neck of the buffalo when its head is pulled far away. It is a tube of the same cloth as the body. Its first row
// is the row of the body behind the front legs, so the rows of the body run on into the neck.
import * as THREE from 'three/webgpu';
import { attribute, cross, float, int, mix, smoothstep, uniform, uniformArray, varying, vec3 } from 'three/tsl';

/** Where the neck begins, in mm of the body: how far forwards, how high the middle is, how wide, and how far along its rows */
export const SHOULDER = { x: 14, z: 41.5, wide: 25.4, along: 61.8 };
const ROW = 2.945;
const THROAT = 17; // half the width of the neck while it lies straight
const LONGEST = 330;
const BONES = 32;
const AROUND = 40;
const smooth = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

/** `high` is the height of a row in mm. The rows of the neck: those of the body up to the shoulder, then fewer stitches in each until it is a neck. */
export function neckRows(rows, chart, high) {
  const own = rows.slice(chart * 128, (chart + 1) * 128);
  const first = Math.floor(SHOULDER.along / high);
  for (let i = first + 1; i < 128; i++) own[i] = Math.max(12, Math.round(rows[chart * 128 + first] * (widthAt((i - first) * high) / SHOULDER.wide)));
  return own;
}
/** Half the width at `s` mm from the shoulder, on a neck that gets as slim as `slim`. `full` is how long it stays as wide as the chest. */
function widthAt(s, slim = 15.5, full = 1.2) {
  return SHOULDER.wide + (slim - SHOULDER.wide) * smooth(s / 74) ** full;
}
const SKULL = 18.4; // half the width of a long neck where it goes into the head, which is wider
const HEAD = 18.6; // a little less than half the width of the back of the head, so a short neck runs into it without a step

/**
 * @param materials  gives the three materials of yarn that bends
 * @param chart      the number of the neck's rows
 * @param part       (name) => the number of a yarn
 * @param high       the height of a row of the body, in mm
 * @param shapes     { stitch, fibre } the shape of one stitch and of one hair
 * @param woolly     the share of the hairs to draw, from 0 to 1
 * @param strands    { long: [], bright: [] } how long the fuzz on the body is, and its brightness
 */
export function createNeck({ materials, chart, part, strands, shapes, high, woolly = 1 }) {
  const bones = uniformArray(Array.from({ length: (BONES + 1) * 3 }, () => new THREE.Vector4(0, 0, 0, 1)), 'vec4');
  const reach = uniformArray([1, 1], 'float'); // how long it is, and how much longer its stitches are
  const at = (s) => {
    const k = s.mul(reach.element(1)).div(reach.element(0)).clamp(0, 1).mul(BONES);
    const i = k.floor().min(BONES - 1);
    const get = (n) => mix(bones.element(int(i.mul(3).add(n + 0.5))), bones.element(int(i.mul(3).add(n + 3.5))), k.sub(i)).toVar();
    return [get(0), get(1), get(2)];
  };
  const point = (p) => {
    const [middle, up, side] = at(p.x);
    return middle.xyz.add(up.xyz.mul(p.z.mul(middle.w))).add(side.xyz.mul(p.y.mul(middle.w)));
  };
  const turn = (d, p) => {
    const [, up, side] = at(p.x);
    return cross(side.xyz, up.xyz).mul(d.x).add(up.xyz.mul(d.z)).add(side.xyz.mul(d.y)).normalize().mul(d.length().max(float(0.0001)));
  };
  const own = materials.bent({ point, turn });
  // The lower side of the head is dark. A long neck gets as dark on its way there, so no line shows where they meet.
  const dusk = uniform(0);
  for (const [material, name] of [[own.fabric, 'position'], [own.stitch, 'sP'], [own.fibre, 'hP']]) {
    const p = attribute(name, name === 'position' ? 'vec3' : 'vec4');
    const near = smoothstep(46, 12, reach.element(0).sub(p.x.mul(reach.element(1))));
    const under = p.z.div(THROAT).mul(-0.5).add(0.5).clamp(0, 1);
    material.colorNode = material.colorNode.mul(varying(mix(vec3(1), vec3(0.86, 0.84, 0.9), near.mul(under.mul(0.75).add(0.25)).mul(dusk))));
  }

  // The coat is dark at the belly and light on the back, in patches with ragged edges, as on the body.
  const COAT = ['p1', 'p1', 'p2', 'p2', 'p3', 'p3', 'p4', 'p4'].map((n) => part(`buffalo_${n}`));
  const wave = (s, m) => Math.sin(s * 0.11 + Math.sin(m * 12.566) * 1.8) * 0.6 + Math.sin(s * 0.047 - m * 6.283 + 2) * 0.5 + Math.sin(s * 0.27 + m * 18.85) * 0.55;
  const coat = (s, m, own) => COAT[Math.max(0, Math.min(7, Math.round((1 - Math.cos(m * Math.PI * 2)) * 2.75 + 0.4 + wave(s, m) * 0.95 + (own - 0.5) * 1.9)))];
  const chance = (i, j) => { const v = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return v - Math.floor(v); };
  // One patch is one stitch of the body high, and two or three wide.
  const patch = (i, j) => {
    const row = Math.floor((SHOULDER.along % high + i * ROW) / high);
    const side = Math.floor(j / 3 + chance(row, 7));
    return coat(row * high, ((side + 0.5) * 3) / AROUND, chance(row, side));
  };
  /** `m` runs from 0 at the belly, over the far side and the back, to 1. */
  const spot = (s, m) => [s, Math.sin(m * Math.PI * 2) * THROAT, -Math.cos(m * Math.PI * 2) * THROAT];

  const [position, normal, M, K, index] = [[], [], [], [], []];
  const count = Math.ceil(LONGEST / ROW);
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < AROUND; j++) {
      const id = patch(i, j);
      const n = position.length / 3;
      for (const [di, dj] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
        const [s, m] = [(i + di) * ROW, (j + dj) / AROUND];
        const p = spot(s, m);
        position.push(...p);
        normal.push(0, p[1] / THROAT, p[2] / THROAT);
        M.push(1, m, SHOULDER.along + s, chart);
        K.push(id, 0, 0, 0);
      }
      index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  }
  const cloth = new THREE.BufferGeometry();
  for (const [name, values, size] of [['position', position, 3], ['normal', normal, 3], ['aM', M, 4], ['aK', K, 4]]) cloth.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  cloth.setIndex(index);
  const skin = new THREE.Mesh(cloth, own.fabric);

  // The raised stitches of the body go on over the neck, a little fewer in each row of the shoulder.
  const loops = [[], [], [], []];
  const tail = []; // how many stitches there are up to each row
  const LOOP = 4.1;
  for (let i = 0; i * LOOP < LONGEST; i++) {
    const s = (i + 0.5) * LOOP;
    const wide = widthAt(s);
    const n = Math.round((Math.PI * 2 * wide) / 3.25);
    for (let j = 0; j < n; j++) {
      const own = chance(i + 3, j);
      const m = ((j + (i % 2) * 0.5 + own * 0.16) / n) % 1;
      if (m > 0.12 && m < 0.4) continue; // the far side
      const p = spot(s + (chance(j, i) - 0.5) * 0.5, m);
      const [ny, nz] = [p[1] / THROAT, p[2] / THROAT];
      const across = 3.35 + own * 0.35;
      const askew = (chance(j + 9, i) - 0.5) * 0.6;
      loops[0].push(...p, patch(Math.floor(s / ROW), Math.min(AROUND - 1, Math.floor(m * AROUND))));
      loops[1].push(-askew, -nz * across, ny * across, 0);
      loops[2].push(LOOP * 1.14, -nz * askew, ny * askew, 0);
      loops[3].push(0, ny, nz, 0.93 + own * 0.07);
    }
    tail.push(loops[0].length / 4);
  }
  const knots = new THREE.InstancedBufferGeometry();
  knots.setAttribute('position', shapes.stitch.position);
  knots.setIndex(shapes.stitch.index);
  ['sP', 'sU', 'sS', 'sN'].forEach((name, k) => knots.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(loops[k]), 4)));
  knots.instanceCount = tail[tail.length - 1];
  const raised = new THREE.Mesh(knots, own.stitch);

  // As much fuzz as on the body, on the side that can be seen. It is sorted, so a short neck draws only its own.
  const hair = [[], [], [], []];
  const dense = 2.2 * THROAT * Math.PI * 1.24;
  const total = Math.round(LONGEST * dense * woolly);
  for (let k = 0; k < total; k++) {
    const s = ((k + Math.random()) / total) * LONGEST;
    const m = 0.44 + Math.random() * 0.62;
    const p = spot(s, m);
    const [ny, nz] = [p[1] / THROAT, p[2] / THROAT];
    const like = Math.floor(Math.random() * strands.long.length);
    const way = Math.random() * Math.PI * 2;
    const long = strands.long[like];
    hair[0].push(...p, patch(Math.floor(s / ROW), Math.floor((((m % 1) + 1) % 1) * AROUND)));
    hair[1].push(0, ny, nz);
    hair[2].push(Math.cos(way) * long, -nz * Math.sin(way) * long, ny * Math.sin(way) * long);
    hair[3].push(strands.bright[like], 1, 0, 0);
  }
  const fuzz = new THREE.InstancedBufferGeometry();
  fuzz.setAttribute('position', shapes.fibre.position);
  fuzz.setIndex(shapes.fibre.index);
  ['hP', 'hN', 'hD', 'hC'].forEach((name, k) => fuzz.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(hair[k]), k % 3 ? 3 : 4)));
  fuzz.instanceCount = total;
  const wool = new THREE.Mesh(fuzz, own.fibre);
  for (const m of [skin, raised, wool]) m.frustumCulled = false;

  const [a, b] = [new THREE.Vector3(), new THREE.Vector3()];
  let apart = 0;
  let tight = 1e9;
  let roll = 0;
  const flank = new THREE.Vector3();
  const [ways, sides] = [0, 1].map(() => Array.from({ length: BONES + 1 }, () => new THREE.Vector3()));
  const FINE = 80;
  const fine = Array.from({ length: FINE + 1 }, () => new THREE.Vector3());
  const spine = Array.from({ length: BONES + 1 }, () => new THREE.Vector3());
  return {
    meshes: [skin, raised, wool], spine,
    /** The radius of its tightest bend, in mm */
    tightest: () => tight,
    /** How far the head is from the body, from 0 to 1 */
    apart: () => apart,
    roll: () => roll,
    /** How long it is, and how many mm of cloth are in it */
    size: () => ({ long: reach.array[0], cloth: reach.array[0] / reach.array[1] }),
    /**
     * Lays the neck along a curve through four points, in mm of the body.
     *
     * @param hard   0 to 1, how hard it is pulled. It gets thinner and its stitches longer.
     * @param crown  which way the top of the head faces. The neck turns round itself to meet it.
     * @param dt     seconds since the last picture. The neck takes time to turn round itself.
     */
    lay(points, { hard, crown, dt }) {
      const [p0, p1, p2, p3] = points;
      const runs = [0];
      for (let i = 0; i <= FINE; i++) {
        const t = i / FINE;
        fine[i].copy(p0).multiplyScalar((1 - t) ** 3).addScaledVector(p1, 3 * t * (1 - t) ** 2).addScaledVector(p2, 3 * t * t * (1 - t)).addScaledVector(p3, t ** 3);
        if (i) runs[i] = runs[i - 1] + fine[i].distanceTo(fine[i - 1]);
      }
      const long = runs[FINE];
      // The bones are equally far apart, so no row is longer than the next one.
      for (let i = 0, k = 1; i <= BONES; i++) {
        const at = (i / BONES) * long;
        while (k < FINE && runs[k] < at) k++;
        spine[i].lerpVectors(fine[k - 1], fine[k], Math.min(1, (at - runs[k - 1]) / (runs[k] - runs[k - 1] || 1)));
      }
      const loose = Math.max(1 + 0.35 * hard, long / LONGEST);
      tight = 1e9;
      for (let i = 4; i <= BONES - 4; i++) {
        const bent = a.subVectors(spine[i + 2], spine[i]).angleTo(b.subVectors(spine[i], spine[i - 2]));
        tight = Math.min(tight, (long / BONES) * 2 / Math.max(bent, 1e-6));
      }
      const grown = smooth((long - 34) / 70);
      dusk.value = grown;
      // The rings follow the bend without turning round the neck, from the shoulder on. So no way of bending makes them jump.
      flank.set(0, 1, 0);
      for (let i = 0; i <= BONES; i++) {
        const run = (i / BONES) * long;
        // The first ring lies in the body, so it faces forwards. Further on, the rings face along the neck.
        a.subVectors(spine[Math.min(BONES, i + 1)], spine[Math.max(0, i - 1)]).normalize();
        a.lerp(b.set(1, 0, 0), 1 - smooth(run / Math.min(60 - 26 * grown, long * 0.6))).normalize();
        flank.addScaledVector(a, -a.dot(flank)).normalize();
        ways[i].copy(a);
        sides[i].copy(flank);
      }
      // How far the top of the neck is from the top of the head where they meet. It goes on from where it was.
      const top = b.crossVectors(ways[BONES], sides[BONES]);
      const open = Math.hypot(crown.dot(sides[BONES]), crown.dot(top));
      const found = Math.atan2(-crown.dot(sides[BONES]), crown.dot(top));
      if (open > 0.15) {
        // It turns the short way, but never winds up by more than a little over half a turn.
        let goal = roll + ((((found - roll + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
        if (Math.abs(goal) > 3.9) goal -= Math.sign(goal) * Math.PI * 2;
        const step = (goal - roll) * Math.min(1, open * 1.5) * (1 - Math.exp(-dt * 14));
        roll += Math.max(-18 * dt, Math.min(18 * dt, step));
      }
      for (let i = 0; i <= BONES; i++) {
        const run = (i / BONES) * long;
        const slim = HEAD + (12.4 - HEAD) * grown - 2.6 * hard * Math.sin((Math.PI * run) / long) ** 2;
        const left = long - run;
        const thin = widthAt(run * Math.max(1, 74 / Math.max(20, long * 0.9)), slim, 1.6 - 0.4 * grown);
        const wide = thin + Math.max(0, SKULL - thin) * smooth((30 - left) / 20) * smooth((left + 6) / 14) * grown;
        bones.array[i * 3].set(...spine[i].toArray(), wide / THROAT);
        const side = sides[i];
        const up = ways[i].clone().cross(side);
        const turned = roll * smooth((run / long - 0.15) / 0.8);
        const [c, k] = [Math.cos(turned), Math.sin(turned)];
        const flat = side.clone();
        side.multiplyScalar(c).addScaledVector(up, k);
        bones.array[i * 3 + 2].set(side.x, side.y, side.z, 0);
        up.multiplyScalar(c).addScaledVector(flat, -k);
        bones.array[i * 3 + 1].set(up.x, up.y, up.z, 0);
      }
      reach.array[0] = long;
      apart = grown;
      reach.array[1] = loose;
      const share = Math.min(1, long / loose / LONGEST);
      fuzz.instanceCount = Math.ceil(total * share);
      knots.instanceCount = tail[Math.min(tail.length - 1, Math.floor(long / loose / LOOP))];
      cloth.setDrawRange(0, Math.min(count, Math.ceil(long / loose / ROW)) * AROUND * 6);
    }
  };
}
