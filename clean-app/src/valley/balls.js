// Smoke and lava of the volcano, worked in rounds of yarn like the crowns of the trees. Each shape is pictured once.
// Dark balls roll out of the crater as smoke. Lava flies as long drops and lands as flat splashes that take the shape of the ground.
import * as THREE from 'three/webgpu';
import { atan, attribute, cos, exp, float, floor, Fn, max, mix, mod, sin, smoothstep, step, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { spring } from './jelly.js';

/** A drop with a round head and a long tail that swings a little */
const drop = (swing, long = 1.42) => (down, a) => {
  const c = Math.cos(down);
  const wide = Math.sin(down) * (c < 0 ? 0.4 * (1 + c) ** 0.55 : 0.4) + 0.035 * Math.sin(down);
  return [Math.cos(a) * wide, Math.sin(a) * wide + Math.min(0, c) * Math.sin(c * 5) * swing, c < 0 ? 0.5 + c * long : 0.5 + c * 0.44];
};
// From the middle outwards. Every splash is worked in one of these.
const HOT = [
  ['egret_gold', 'volcano_glow', 'volcano_glow', 'buffalo_red'], ['volcano_glow', 'volcano_glow', 'buffalo_red', 'buffalo_red'],
  ['egret_gold', 'egret_gold', 'volcano_glow', 'volcano_glow'], ['volcano_glow', 'buffalo_red', 'volcano_dark', 'volcano_dark']
];
const dyed = (k) => (far) => HOT[k][Math.max(0, Math.min(3, Math.floor(far * 4)))];
const whole = (form) => [{ at: [0, 0], size: 1, form }];
const [SMOKES, DROPS] = [3, 3];
const TAILS = [[0.05, 1.42], [-0.1, 1.2], [0.02, 0.8]]; // how much the tail of each drop swings, and how long it is
const FRAME = 1.22; // half the width of a picture, in sizes of what is on it
const [TIP, HEAD] = [0.94 / FRAME, 0.435 / FRAME]; // how far the head of a drop reaches in its picture, and half its width
const HEATS = [0.42, 0.33, 0.5]; // how hot each drop looks
/** Balls that lie deep into each other, like the clouds in the sky */
const heap = (turn, flat) => Array.from({ length: 11 }, (_, i) => {
  const [way, out] = [i * 2.4 + turn, i ? 0.26 + 0.075 * (i % 5) : 0];
  return { at: [Math.cos(way) * out, Math.sin(way) * out * flat], size: i ? 0.42 - 0.045 * (i % 4) : 0.56 };
});
const STEAMS = [2, 6, 7];
const SOOT = 8;
const BRUSHED = 17; // the length of the fuzz on yarn that is brushed out, in pixels of its picture
/** What is on the sheet: its yarn, its pieces, and how it is turned towards the viewer */
export const SHAPES = [
  { yarn: () => 'smoke', pieces: whole(), turned: [0.5, 0, 0] }, { yarn: () => 'smoke', pieces: whole(), turned: [0.85, 0, 1] }, { yarn: () => 'cloud', pieces: heap(0, 0.8), turned: [0, 0, 0], hair: BRUSHED },
  ...TAILS.map(([swing, long], i) => ({ yarn: dyed([0, 1, 2][i]), pieces: whole(drop(swing, long)), turned: [0, Math.PI / 2, 0] })),
  { yarn: () => 'cloud', pieces: heap(1.3, 0.9), turned: [0, 0, 0], hair: BRUSHED }, { yarn: () => 'cloud', pieces: heap(3.9, 0.7), turned: [0, 0, 0], hair: BRUSHED },
  { yarn: () => 'smoke', pieces: heap(2.2, 0.95), turned: [0, 0, 0], hair: BRUSHED }
];
export const COLUMNS = 3;
export const ROWS = Math.ceil(SHAPES.length / COLUMNS);
const GRAVITY = 15;
const SMOKE = 74;
const LAVA = 130;
const NET = 10; // squares along one side of a splash
const ON_LAND = 260; // splashes on the fields. One eruption makes up to 190.
const SPARE = 30; // with fewer free places than this, the oldest splash starts to fade
export const STREAMS = 20; // streams of lava on the mountain
export const SPLATS = 64; // drops that lie on the mountain and have not run off yet
export const SPLASHED = 3; // the most droplets that jump out of one drop
const CROWD = 24; // with more splashes than this on the mountain, they sink in sooner
const JUMPS = 0.08; // when they jump, in seconds after the drop has hit
const GROUND_TOP = 0.02;
const FADES = 0.82; // the share of its life after which a splash on the fields fades
const LUCK = 0.05; // how often an eruption aims at the hut. A drop can also hit it by chance.
const [BURNS, LIES] = [9, 14]; // how long the hut burns, and how long its ashes lie, in seconds

const round = (down, a) => [Math.sin(down) * Math.cos(a), Math.sin(down) * Math.sin(a), Math.cos(down)];

/** The stitches of a shape of about `r` mm. `form` gives the place of a point by its angle from the pole and its turn. */
export function formRounds(R, yarn, pieces) {
  const out = { sP: [], sU: [], sS: [], sN: [], sO: [] };
  for (const { form = round, at, size } of pieces) rounds(out, R * size, yarn, form, form === round ? Math.max(6, Math.round(11 * Math.sqrt(size))) : Math.max(4, Math.round(22 * Math.sqrt(size))), at.map((v) => v * R));
  return Object.entries(out).map(([name, list]) => [name, new Float32Array(list), name === 'sO' ? 1 : 4]);
}
function rounds(out, r, yarn, form, count, [x, y]) {
  const step = Math.PI / count;
  const loop = form === round ? (Math.PI * r) / count : 2.1; // how wide a stitch is, in mm
  const at = (down, a) => new THREE.Vector3(...form(down, a)).multiplyScalar(r);
  for (let j = 0; j < count; j++) {
    const down = (j + 0.5) * step;
    // The stitches are equally wide, also out along an arm.
    const FINE = 240;
    const run = [0];
    const middle = at(down, 0);
    for (let k = 1; k <= FINE; k++) { const p = at(down, (k / FINE) * Math.PI * 2); run.push(run[k - 1] + p.distanceTo(middle)); middle.copy(p); }
    const around = run[FINE];
    const n = Math.max(5, Math.round(around / loop));
    for (let i = 0, k = 1; i < n; i++) {
      const vary = Math.sin(j * 12.9898 + i * 78.233) * 43758.5453;
      const own = vary - Math.floor(vary);
      const goal = (((i + (j % 2) * 0.5 + own * 0.12) / n) % 1) * around;
      if (goal < run[k - 1]) k = 1;
      while (k < FINE && run[k] < goal) k++;
      const a = ((k - 1 + (goal - run[k - 1]) / (run[k] - run[k - 1] || 1)) / FINE) * Math.PI * 2;
      const p = at(down, a);
      const across = at(down, a + 0.004).sub(p).normalize().multiplyScalar((around / n) * 1.08);
      const along = at(Math.max(0.001, down - 0.01), a).sub(p).multiplyScalar(step * 118);
      if (along.length() > loop * 1.7) along.setLength(loop * 1.7);
      const normal = across.clone().cross(along).normalize();
      if (normal.dot(p) < 0) normal.negate();
      out.sP.push(p.x + x, p.y + y, p.z, yarn(p.length() / r + (own - 0.5) * 0.2));
      out.sU.push(...across.toArray(), 0);
      out.sS.push(...along.toArray(), form === round ? 0.45 * own : 0);
      out.sN.push(...normal.toArray(), 0.86 + own * 0.14);
      out.sO.push(0.5);
    }
  }
}
/** The filling under the stitches */
export function formCore(R, pieces) {
  const [points, index] = [[], []];
  for (const { form = round, at, size } of pieces) {
    const g = new THREE.SphereGeometry(1, 40, 16);
    const p = g.attributes.position;
    const first = points.length / 3;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = form(Math.acos(Math.max(-1, Math.min(1, p.getZ(i)))), Math.atan2(p.getY(i), p.getX(i))).map((v) => v * R * size * 0.97);
      points.push(x + at[0] * R, y + at[1] * R, z);
    }
    for (const i of g.index.array) index.push(first + i);
    g.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * The volcano's smoke and lava.
 *
 * @param crater  where they come from
 * @param land    (x, z) => how high the fields are
 * @param water   (x, z) => whether that place is a flooded field
 * @param hill    { at(a, v) => how far away the mountain is, top(a), low(a) } as shares of the distance, once it is pictured
 * @param behind  (world) => 1 where a bank of the fields hides a place
 * @param yarn    (world) => { cloth, knit } the colour of the fields at a place, and how much a stitch stands out there
 * @param lavaOf  (heat, knit) => the colour of lava
 * @param jelly   bends what lies on the fields and on the mountain with them
 */
export function createBalls({ cards, orders, over, crater: mouth, land, water, hill, behind, yarn, lavaOf, jelly, smoke, shown, bulk, eyeHeight, spread }) {
  const { rideOf } = jelly;
  const crater = { x: 0, y: 0, z: 0, wide: 1 }; // where the mouth is while the mountain is pulled
  const picture = texture(new THREE.Texture(), uv());
  const quad = { position: new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3), index: [0, 1, 2, 0, 2, 3] };
  const material = (() => {
    const m = new THREE.MeshBasicNodeMaterial({ ...over, depthTest: false, depthWrite: false });
    const [corner, spot, look, cut] = [attribute('position', 'vec3'), attribute('spot', 'vec4'), attribute('look', 'vec4'), attribute('cut', 'float')];
    const [c, s] = [cos(look.y), sin(look.y)];
    // Lava gets long and thin when it is quick.
    const quick = look.w.max(0);
    const pulled = vec2(corner.x.mul(quick.add(1)), corner.y.div(quick.mul(0.7).add(1)));
    const turned = vec2(pulled.x.mul(c).sub(pulled.y.mul(s)), pulled.x.mul(s).add(pulled.y.mul(c)));
    m.positionNode = spot.xyz.add(vec3(turned.mul(spot.w), 0));
    const at = corner.xy.mul(0.5).add(0.5);
    const cell = vec2(mod(look.x, COLUMNS), floor(look.x.div(COLUMNS)));
    const seen = picture.sample(cell.add(vec2(at.x, float(1).sub(at.y))).div(vec2(COLUMNS, ROWS)).toVarying());
    // The balls roll, and the light stays where it is: warm from below out of the crater, soft from above.
    const light = turned.y.mul(0.24).add(0.96).mul(look.z.oneMinus()).toVarying();
    const glow = vec3(1.25, 0.62, 0.3).mul(look.z).toVarying();
    // The part of a drop that is in its splash already does not show. The edge is as round as the head.
    const inTile = corner.xy.toVarying();
    const out = smoothstep(0, 0.07, cut.toVarying().add(inTile.y.div(HEAD).pow2().oneMinus().mul(0.16)).sub(inTile.x));
    m.colorNode = vec4(seen.rgb.mul(light).add(seen.rgb.mul(glow)), seen.a).mul(shown).mul(look.w.min(0).add(1).toVarying()).mul(out); // below 0 it fades
    return m;
  })();
  const layers = orders.slice(0, 5).map((order, i) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', quad.position);
    g.setIndex(quad.index);
    const most = i ? LAVA + 130 : SMOKE + LAVA;
    for (const name of ['spot', 'look']) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('cut', new THREE.InstancedBufferAttribute(new Float32Array(most), 1).setUsage(THREE.DynamicDrawUsage));
    const mesh = new THREE.Mesh(g, material);
    Object.assign(mesh, { frustumCulled: false, renderOrder: order });
    cards.add(mesh);
    return { g, mesh, n: 0 };
  });
  const puffs = [];
  const lava = [];
  const steam = [];
  const fumes = [];
  const now = uniform(0);

  // A splash is a small net that lies on the fields and takes their shape. It has no picture of its own: it colours the
  // stitches of the field below it. Every one has another outline, and it runs further where the ground is lower.
  const lying = (count, order) => {
    const g = new THREE.BufferGeometry();
    const corners = (NET + 1) ** 2;
    const sizes = { position: 3, uv: 3, mid: 4, kind: 4 }; // `uv` is the place in the splash and how high the ground is there, `mid` where it hit and when, `kind` how long it stays, its number, how fast it runs, and whether it fell in water
    for (const [name, size] of Object.entries(sizes)) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * corners * size), size)); // Dynamic ones are sent to the graphics card whole for every picture.
    g.attributes.mid.array.fill(-999);
    const index = [];
    for (let n = 0; n < count; n++) for (let j = 0; j < NET; j++) for (let i = 0; i < NET; i++) {
      const c = n * corners + j * (NET + 1) + i;
      index.push(c, c + NET + 1, c + 1, c + 1, c + NET + 1, c + NET + 2);
    }
    g.setIndex(index);
    const m = new THREE.MeshBasicNodeMaterial({ ...over, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    const lies = attribute('position', 'vec3');
    const { move, light } = jelly.bend(lies, float(0), jelly.rim(lies));
    // One that is gone shrinks to a point, so none of its pixels are worked out.
    const gone = step(attribute('kind', 'vec4').x, now.sub(attribute('mid', 'vec4').w));
    m.positionNode = mix(lies.add(move), vec3(0, 0, -100), gone);
    const [at, kind, born] = [attribute('uv', 'vec3').toVarying(), attribute('kind', 'vec4').toVarying(), attribute('mid', 'vec4').w.toVarying()];
    const world = lies.toVarying();
    m.colorNode = Fn(() => {
      const age = now.sub(born);
      const { cloth, knit } = yarn(world);
      const n = kind.y;
      const grown = exp(age.mul(kind.z).negate()).mul(0.5).oneMinus().sub(exp(age.mul(-34)).mul(0.5));
      const far = at.xy.length();
      const way = atan(at.y, at.x);
      const waves = sin(way.mul(2).add(n)).mul(0.09).add(sin(way.mul(3).add(n.mul(2.3))).mul(0.08)).add(sin(way.mul(5).add(n.mul(4.1))).mul(0.055)).add(sin(way.mul(8).add(n.mul(7.7))).mul(0.02));
      const edge = waves.add(0.46).mul(grown).sub(far).toVar();
      // What flew off lies beside it.
      for (let i = 0; i < 5; i++) {
        const turn = n.mul(1.7 + i).add(i * 1.257);
        const out = sin(n.mul(3.1 + i * 1.3)).mul(0.13).add(0.7).mul(grown);
        const size = sin(n.mul(5.3 + i * 2.1)).mul(0.035).add(0.06);
        edge.assign(max(edge, size.sub(at.xy.sub(vec2(cos(turn), sin(turn)).mul(out)).length())));
      }
      // It gathers in the low places and stops at a bank.
      edge.subAssign(at.z.clamp(-0.25, 1.5).mul(0.85));
      edge.mulAssign(smoothstep(1, 0.86, max(at.x.abs(), at.y.abs())));
      const inside = edge.add(knit.sub(1).mul(0.07)).mul(16).clamp(0, 1);
      const old = age.div(kind.x);
      const left = smoothstep(1, FADES, old).mul(shown).mul(behind(world).oneMinus());
      const heat = mix(old.mul(-0.95).add(0.86), age.mul(-0.8).add(0.62), kind.w).add(edge.clamp(0, 0.3).mul(0.8)).add(sin(now.mul(1.7).add(far.mul(9)).add(n)).mul(0.06)).toVar();
      const paint = lavaOf(heat.add(knit.sub(1).mul(0.95)).clamp(0, 1.1), knit);
      const stone = mix(vec3(0.17, 0.12, 0.24), vec3(0.36, 0.28, 0.5), knit.sub(0.6).clamp(0, 1)).mul(knit);
      const seen = mix(paint, stone, kind.w.mul(smoothstep(0.45, 0.1, heat)));
      // The yarn beside it catches its light.
      const halo = exp(edge.min(0).mul(13)).mul(heat.clamp(0, 1)).mul(inside.oneMinus()).mul(smoothstep(1, 0.7, far)).mul(0.6);
      return vec4(seen.mul(inside).mul(jelly.tinted(light).toVarying()).add(cloth.mul(vec3(1, 0.36, 0.06)).mul(halo)), inside).mul(left);
    })();
    const mesh = new THREE.Mesh(g, m);
    Object.assign(mesh, { frustumCulled: false, renderOrder: order, visible: false });
    cards.add(mesh);
    let last = -99;
    const places = Array.from({ length: count }, (_, n) => ({ n, from: 0, until: -99, fades: true }));
    const changed = (name, first) => {
      g.attributes[name].addUpdateRange(first * sizes[name], corners * sizes[name]);
      g.attributes[name].needsUpdate = true;
    };
    /** Gives the first free place, so few places have to be drawn, and keeps some free for the next ones. */
    const place = () => {
      const oldest = places.find((p) => p.until <= clock) ?? places.reduce((a, b) => (b.until < a.until ? b : a));
      if (places.filter((p) => p.until <= clock).length <= SPARE) {
        const next = places.filter((p) => !p.fades).reduce((a, b) => (!a || b.from < a.from ? b : a), null);
        if (next) {
          const life = (clock - next.from) / FADES;
          Object.assign(next, { until: next.from + life, fades: true });
          for (let k = next.n * corners; k < (next.n + 1) * corners; k++) g.attributes.kind.setX(k, life);
          changed('kind', next.n * corners);
        }
      }
      return oldest;
    };
    return {
      g, m, mesh,
      /** Lays one down. `spot` gives a place on the ground for a point from -1 to 1 each way, and how high it is there. */
      put({ life, runs, spot, hit, wet = false }) {
        const own = place();
        Object.assign(own, { from: clock, until: clock + life, fades: false });
        const first = own.n * corners;
        const number = Math.random() * 60;
        for (let j = 0; j <= NET; j++) for (let i = 0; i <= NET; i++) {
          const k = first + j * (NET + 1) + i;
          const [s, t] = [(i / NET) * 2 - 1, 1 - (j / NET) * 2];
          const [x, y, z, high] = spot(s, t);
          g.attributes.position.setXYZ(k, x, y, z);
          g.attributes.uv.setXYZ(k, s, t, high);
          g.attributes.mid.setXYZW(k, ...hit, clock);
          g.attributes.kind.setXYZW(k, life, number, runs, wet ? 1 : 0);
        }
        for (const name in sizes) changed(name, first);
        last = Math.max(last, clock + life);
      },
      step() {
        mesh.visible = clock < last;
        if (mesh.visible) g.setDrawRange(0, places.reduce((most, p) => (p.until > clock ? p.n + 1 : most), 0) * NET * NET * 6);
      },
      wipe() { for (const p of places) p.until = -99; g.attributes.mid.array.fill(-999); for (const name in sizes) { g.attributes[name].clearUpdateRanges(); g.attributes[name].needsUpdate = true; } last = -99; }
    };
  };
  const fields = lying(ON_LAND, orders[5]);
  // Lava on the mountain runs down its slope in streams, each in its own strip of the cone. `aside` is where that strip is,
  // from -1 at the left outline to 1 at the right one. `from` and `to` are 0 at the rim and 1 at the foot.
  const flows = Array.from({ length: STREAMS }, () => ({ aside: 0, from: 0, to: 0, goal: 0, wide: 0, age: 99, life: 1, wave: 0, hot: 0.86, wait: 0 }));
  /** `hot` is given for a drop. Its stream waits until the drop has spread. */
  function pour(aside, from, long, wide, hot = 0) {
    const drop = hot > 0;
    // It joins a stream that already runs there.
    const near = flows.find((f) => f.age < f.life * 0.5 && Math.abs(f.aside - aside) < (drop ? 0.1 : 0.07) && from >= f.from - 0.02 && from <= f.to + 0.12);
    if (near) return Object.assign(near, { goal: Math.min(1.1, Math.max(near.goal, from) + long * 0.5), wide: Math.min(0.03, near.wide + wide * 0.12), age: Math.min(near.age, 0.8) });
    const old = flows.reduce((a, b) => (b.age / b.life > a.age / a.life ? b : a));
    // A small one never takes the place of a stream that still runs.
    if (old.age < old.life * (drop ? 1 : 0.7)) return null;
    return Object.assign(old, { aside, from, to: from, goal: Math.min(1.1, from + long), wide, age: 0, life: any(10, 14), wave: any(0, 6.28), hot: hot || 0.86, wait: drop ? 0.16 : 0 });
  }
  const splats = [];
  const smooth = (from, to, v) => { const k = Math.min(1, Math.max(0, (v - from) / (to - from))); return k * k * (3 - 2 * k); };
  /** Half the width of the mountain at a place, as a share of the distance */
  const halfAt = (a, v) => {
    const beyond = a + (a < mouth.x / hill.distance() ? -0.004 : 0.004);
    return (beyond - a) / (hill.cone(beyond, v).aside - hill.cone(a, v).aside);
  };
  const placeAt = (a, v) => { const d = hill.at(a, v); return [a * d, eyeHeight + v * d, -d]; };
  const across = new THREE.Vector3();
  const down = new THREE.Vector3();
  const speed = new THREE.Vector3();
  /**
   * A drop meets the slope. What it brings along the slope makes the splash long, what it brings into the slope makes it
   * round. A few droplets jump on the way it was going, and the rest slumps into a stream.
   */
  function splash(q, time, head) {
    const { aside, down: low, at: [x, y, z] } = q.goal;
    const [a, v] = [x / -z, (y - eyeHeight) / -z];
    const half = halfAt(a, v);
    const [l, r, t, b] = [placeAt(a - 0.012, v), placeAt(a + 0.012, v), placeAt(a, v + 0.012), placeAt(a, v - 0.012)];
    across.fromArray(r).sub(down.fromArray(l));
    down.fromArray(b).sub(speed.fromArray(t));
    const out = across.cross(down).normalize();
    speed.set(q.vx, q.vy, q.vz);
    const fast = speed.length();
    const into = Math.abs(speed.dot(out));
    speed.addScaledVector(out, -speed.dot(out));
    const [a2, v2] = [(x + speed.x * 0.02) / -(z + speed.z * 0.02), (y + speed.y * 0.02 - eyeHeight) / -(z + speed.z * 0.02)];
    const way = Math.atan2(v2 - v, (hill.cone(a2, v2).aside - aside) * half);
    const long = 1 + 0.75 * (1 - into / fast) * Math.min(1, fast / 11);
    const wide = (0.6 * q.size) / -z;
    const hot = HEATS[q.cell - SMOKES];
    const one = {
      aside, low, v, way, half, wide, long, hot, heat: hot, number: any(0, 60), age: 0, sunk: 0, time, head: head.map((far) => far / -z), spread: Object.assign(spring(19, 0.42), { x: 0.4, v: 5 }),
      stream: pour(aside, low, 0.03 + q.size * any(0.08, 0.2), 0.003 + q.size * 0.005, hot + 0.14), cell: q.cell, flown: q.age, many: q.size > 0.9 ? SPLASHED : q.size > 0.45 ? 2 : 0, left: 1, along: 0, wideNow: 0, longNow: 0, x: 0, y: 0
    };
    if (lava.length > LAVA - 25) one.many = 0;
    if (splats.length >= SPLATS) splats.splice(splats.reduce((old, o, i) => (o.age > splats[old].age ? i : old), 0), 1);
    splats.push(one);
  }
  /** The droplets jump off the edge of a splash while it spreads. */
  function scatter({ aside, v, way: ahead, half, wide, long, number, cell, flown, many }) {
    const middle = mouth.x / hill.distance();
    const [c, s] = [Math.cos(ahead), Math.sin(ahead)];
    for (let i = 0; i < many; i++) {
      const { way, out, size, lands } = droplet(number, i);
      const [from, to] = [0.6, out].map((far) => {
        const [p, k] = [Math.cos(way) * far * long * wide, Math.sin(way) * far * wide];
        const high = v + p * s + k * c;
        const there = middle + aside * halfAt(middle + aside * half, high) + p * c - k * s;
        return { ...hill.cone(there, high), at: placeAt(there, high) };
      });
      const [x, y, z] = from.at;
      fly({ x, y, z, cell, age: flown }, { ...to, mountain: true, last: true }, lands - JUMPS, (size * wide * -z * 0.85) / (0.7 * HEAD), true);
    }
  }
  /** Where a droplet comes down beside its splash, in sizes of the splash, and after how many seconds. The shader works it out in the same way. */
  const droplet = (number, i) => ({
    way: (i - 1) * 0.8 + Math.sin(number * (1.7 + i)) * 0.3, out: 1.75 + Math.sin(number * (3.1 + i * 1.3)) * 0.3, size: 0.22 + Math.sin(number * (5.3 + i * 2.1)) * 0.05, lands: 0.34 + i * 0.05
  });
  /** How far a place on the mountain has moved while the mountain is pulled */
  function moved({ aside, at: [x, y, z] }, { x: { x: leanX }, z: { x: leanZ }, long: { x: long }, id, foot, tall }, turned) {
    const [qx, qy, qz] = [x - foot[0], y - foot[1], z - foot[2]];
    const h = Math.min(1.25, Math.max(0, qy / tall));
    const wide = 1 + (1 / Math.sqrt(Math.max(0.5, 1 + long)) - 1) * Math.min(1, h * 3);
    const [slantX, slantZ] = [(leanX * h * 2) / tall, (leanZ * h * 2) / tall];
    const upright = 1 / Math.sqrt(slantX ** 2 + slantZ ** 2 + 1);
    const along = (qx * slantX + qz * slantZ) * wide;
    const less = (along * upright * upright) / (upright + 1);
    const [rx, ry, rz] = rideOf(x, y, z, id);
    // The cloth runs round the front. This is where the piece of cloth is that lay here.
    const round = Math.abs(turned) > 0.0005 && Math.abs(aside) < 1 ? (Math.sqrt(1 + 4 * turned * (turned + aside)) - 1) / (2 * turned) - aside : 0;
    return [
      qx * (wide - 1) - slantX * less + leanX * h * h + rx + round * halfAt(x / -z, (y - eyeHeight) / -z) * -z,
      qy * long - ((leanX ** 2 + leanZ ** 2) * h * h * 0.67) / tall - along * upright + ry,
      qz * (wide - 1) - slantZ * less + leanZ * h * h + rz
    ];
  }

  let [clock, nextPuff, nextSpark, nextFume, heat, worked] = [0, 0, 0, 0, 0, -99];
  let blast = -99;
  const any = (from, to) => from + Math.random() * (to - from);
  const puff = (age = 0) => puffs.push({
    age, life: any(6.5, 8.5), side: any(-1, 1), deep: any(-1, 1), size: any(0.75, 1.15), turn: any(0, 6), roll: any(-0.35, 0.35), cell: Math.random() < 0.5 ? 0 : 1, burst: 0, thick: 0.42 + heat * 0.85
  });
  for (let i = 0; i < 24; i++) puff(i * 0.29);

  /** Throws a drop so that it comes down at `goal` after `time` seconds. */
  function fly(from, goal, time, size, small = false) {
    if (lava.length >= LAVA) return;
    const [x, y, z] = goal.at;
    lava.push({
      ...from, goal, vx: (x - from.x) / time, vy: (y - from.y + 0.5 * GRAVITY * time * time) / time, vz: (z - from.z) / time, left: time,
      size, small, turn: 0, cell: from.cell ?? SMOKES + Math.floor(Math.random() * DROPS), age: from.age ?? 0, into: 0
    });
  }
  /** A place on the mountain. `down` is 0 at the rim and 1 at the foot. */
  function onMountain(aside, down) {
    const middle = mouth.x / hill.distance();
    const a = middle + aside;
    const [top, low] = [hill.top(a), hill.low(a)];
    if (top - low < 0.02) return null;
    const v = top - 0.004 - (top - low - 0.02) * down;
    return { ...hill.cone(a, v), mountain: true, at: placeAt(a, v) };
  }
  /** The hut. It is hit once in a long while. */
  let house = null;
  let burnt = -99;
  function ignite() {
    if (!house || clock - burnt < BURNS + LIES + 8) return;
    burnt = clock;
    const { foot: [x, , z], tall } = house;
    fields.put({ wet: false, life: BURNS + LIES, runs: 0.7, hit: [x, land(x, z), z], spot: (s, t) => {
      const [px, pz] = [x + s * tall * 1.7, z + 0.2 - t * tall * 1.1];
      const high = land(px, pz);
      return [px, high + GROUND_TOP, pz, (high - land(x, z)) / tall];
    } });
  }
  const onHouse = () => ({ at: [house.foot[0], house.foot[1] + house.tall * 0.8, house.foot[2] + 0.4], house: true });
  function onFields(from = null, reach = 0) {
    const z = from ? from.z + any(-1, 1) * reach : -any(9.5, 33);
    const x = from ? from.x + any(-1, 1) * reach : any(-1, 1) * spread * 0.95 * -z;
    if (z > -8.5 || z < -34) return null;
    const { foot, tall } = house ?? { foot: [0, 0, 99], tall: 0 };
    return Math.hypot(x - foot[0], z - foot[2]) < tall * 0.45 ? onHouse() : { at: [x, land(x, z), z] };
  }
  /** Lets lava spill over the rim. `power` is 0 for a trickle, and 1 for a stream to the foot. */
  const spill = (power) => pour(any(-0.62, 0.62), -0.12, 0.12 + (0.1 + power * 0.95) * any(0.6, 1.1), 0.0045 + power * any(0.004, 0.014));
  /** Throws one drop out of the crater: onto the mountain, or far over the fields. */
  function spit(power, wild) {
    const from = { x: crater.x + any(-0.5, 0.5) * crater.wide, y: crater.y - 0.4, z: crater.z };
    const goal = wild ? onFields() : onMountain(any(-1, 1) * (0.035 + power * 0.11) * (spread < 0.4 ? 0.7 : 1), any(0.02, 1) ** (1.6 - power * 0.8) * (0.2 + power * 0.75));
    if (goal) fly(from, goal, wild ? any(1.5, 2.4) : any(0.75, 1) + power * 0.7, wild ? any(0.5, 1.05) : any(0.35, 0.6) + power * any(0.1, 0.8));
  }

  function strike(q) {
    const { goal } = q;
    const big = q.size * (q.small ? 1.3 : 2);
    if (goal.house) return ignite();
    const [x, , z] = goal.at;
    // It runs the way the ground falls, and gets longer the steeper that is.
    const reach = big * 0.5;
    const [fallX, fallZ] = [land(x - reach, z) - land(x + reach, z), land(x, z - reach) - land(x, z + reach)].map((v) => v / (reach * 2));
    const steep = Math.min(1, Math.hypot(fallX, fallZ));
    const way = steep > 0.05 ? Math.atan2(fallZ, fallX) : Math.random() * Math.PI * 2;
    const [c, k] = [Math.cos(way), Math.sin(way)];
    const own = land(x, z);
    const spot = (s, t) => {
      const along = (s * (1 + steep) + steep * 0.6) * big;
      const [px, pz] = [x + along * c - t * big * k, z + along * k + t * big * c];
      const high = land(px, pz);
      return [px, high + GROUND_TOP, pz, (high - own) / big];
    };
    const wet = water(x, z);
    // Water turns it to stone at once, and hisses up as a small cloud.
    if (wet && (!q.small || Math.random() < 0.35)) {
      const aside = any(-0.22, 0.12);
      for (let i = q.small ? 1 : 4; i > 0; i--) {
        if (steam.length < 70) steam.push({
          x: x + any(-0.32, 0.32) * big, y: land(x, z), z, age: -any(0, 0.7) * (i - 1) * 0.5, life: any(1.9, 2.8), size: big * any(0.34, 0.5),
          aside: aside + any(-0.08, 0.08), rise: any(0.4, 0.75), turn: any(-0.3, 0.3), roll: any(-0.25, 0.25), cell: STEAMS[i % 3]
        });
      }
    }
    fields.put({ wet, life: any(9, 14), runs: 2.5, spot, hit: [x, land(x, z) + GROUND_TOP, z] });
    if (q.small || q.size < 0.5) return;
    // Small drops jump out of it and come down beside it.
    for (let i = Math.floor(any(1, 4)); i > 0; i--) {
      const next = onFields({ x: q.x, z: q.z }, big * 1.8);
      if (next) fly({ x: q.x, y: q.y + 0.1, z: q.z }, next, any(0.35, 0.65), q.size * any(0.25, 0.45), true);
    }
  }

  // The hills, the bushes and the animals hide what is behind them.
  const layerAt = (z) => layers[z < -44 ? 1 : z < -30 ? 2 : z < -16 ? 3 : 4];
  function put({ g }, n, x, y, z, size, cell, turn, glow, pull = 0, cut = 9) {
    g.attributes.spot.array.set([x, y, z, size], n * 4);
    g.attributes.look.array.set([cell, turn, glow, pull], n * 4);
    g.attributes.cut.array[n] = cut;
  }

  return {
    picture, lava, puffs, steam, flows, splats,
    /** Starts an eruption. Returns false while one is still going on. */
    erupt() {
      if (clock - blast < 5) return false;
      blast = clock;
      heat = 1;
      if (house && Math.random() < LUCK) this.hitHouse();
      for (let i = 0; i < 6; i++) spill(any(0.6, 1));
      for (let i = 0; i < 40; i++) spit(any(0.4, 1), i % 2 === 0);
      for (let i = 0; i < 26; i++) {
        puff(any(0, 0.4));
        Object.assign(puffs[puffs.length - 1], { burst: any(0.6, 1.5), size: any(1.1, 1.9), thick: 1.15 });
      }
      return true;
    },
    /**
     * Shaking or tapping the mountain. It takes a lot of it: first the smoke gets thicker, then some lava spills over the
     * rim, then more flies further, and at last it goes off. Returns true when it does.
     */
    work(much) {
      if (clock - blast < 5) return false;
      heat = Math.min(1, heat + much);
      worked = clock;
      if (heat >= 1) return this.erupt();
      if (heat > 0.25 && Math.random() < 0.55) spill((heat - 0.25) * any(0.5, 1.1));
      if (heat > 0.42) for (let i = Math.floor(any(0.4, 1) + heat * heat * 5); i > 0; i--) spit((heat - 0.25) * any(0.7, 1.2), heat > 0.72 && Math.random() < 0.3);
      return false;
    },
    /** Throws a large drop at the roof of the hut. */
    hitHouse() {
      fly({ x: crater.x, y: crater.y - 0.4, z: crater.z }, onHouse(), 2.1, 1.3);
    },
    /** `one` is the hut: where it stands and how tall it is. */
    settleHouse(one) { house = one; },
    /** How far the hut is burnt down, from 0 to 1, then to 2 while its ashes blow away, and whether it is time to make it again */
    burning: () => ({ gone: clock - burnt < BURNS + LIES ? Math.min(1, Math.max(0, (clock - burnt) / BURNS)) + Math.min(1, Math.max(0, clock - burnt - BURNS - LIES + 1.5) / 1.4) : 0, anew: clock - burnt > BURNS + LIES && burnt > 0 }),
    rebuilt() { burnt = -99; },
    heat: () => heat,
    fury: () => Math.max(heat * 0.6, Math.exp(-Math.max(0, clock - blast - 1.8) * 0.8) * (clock - blast < 9 ? 1 : 0)),
    since: () => clock - blast,
    /** How many splashes lie on the fields, and how many streams run down the mountain */
    lies: () => [new Set(Array.from({ length: ON_LAND }, (_, i) => i * (NET + 1) ** 2).filter((i) => clock - fields.g.attributes.mid.getW(i) < fields.g.attributes.kind.getX(i))).size, flows.filter((f) => f.age < f.life).length],
    /** The shape of the mountain is new. What lies on the old one goes. */
    settle() {
      fields.wipe();
      for (const f of flows) f.age = 99;
      splats.length = 0;
    },
    step(dt, mountain) {
      clock += dt;
      now.value = clock;
      const [px, py] = rideOf(mouth.x, mouth.y, mountain.foot[2], mountain.id);
      Object.assign(crater, mouth, { x: mouth.x + px + mountain.x.x * 0.9, y: mouth.y + py });
      const erupting = clock - blast < 1.8;
      if (clock - blast > 1.8 && clock - blast < 5) heat = Math.max(0, heat - dt * 0.4);
      else if (clock - worked > 1.4) heat = Math.max(0, heat - dt * 0.08);
      const angry = this.fury();
      if (clock > nextPuff && puffs.length < SMOKE) {
        puff();
        nextPuff = clock + (erupting ? 0.05 : 0.24 - heat * 0.12);
      }
      if (clock > nextSpark && (erupting || (heat > 0.3 && clock - blast > 5))) {
        if (erupting) for (let i = 0; i < 3; i++) spit(any(0.35, 1), Math.random() < 0.35);
        else if (heat < 0.5 || Math.random() < 0.5) spill((heat - 0.25) * any(0.4, 0.9));
        else spit((heat - 0.25) * any(0.5, 1), false);
        nextSpark = clock + (erupting ? 0.05 : any(0.5, 1) / heat - 0.4);
      }
      for (const l of layers) l.n = 0;

      // Smoke rolls up and leans away with the wind. Each ball swells as it climbs, and is wound up small at the top.
      const grown = Math.max(0, 1 + smoke.long.x);
      for (let i = puffs.length - 1; i >= 0; i--) {
        const q = puffs[i];
        q.age += dt * (1 + q.burst * 0.5);
        const k = q.age / q.life;
        if (k >= 1) { puffs.splice(i, 1); continue; }
      }
      puffs.sort((a, b) => b.age / b.life - a.age / a.life);
      for (const q of puffs) {
        const k = q.age / q.life;
        const up = (k ** 0.8) * smoke.tall * (1 + q.burst * 0.35);
        const high = Math.min(1.4, up / smoke.tall);
        const wide = (0.7 + k * 2.9 + q.burst * Math.min(1, q.age) * 2.6) * bulk * q.thick;
        const curl = Math.sin(k * 7.5 - clock * 0.55) * 1.5 * k * bulk;
        const size = q.size * bulk * q.thick * (0.75 + 2.1 * Math.min(1, k * 1.5)) * Math.min(1, q.age * 2.4) * Math.min(1, (1 - k) * 3.6) * Math.min(1, grown);
        put(layers[0], layers[0].n++, crater.x + q.side * wide + curl - k * k * smoke.tall * 0.42 + smoke.x.x * high * high, crater.y - 0.6 + up * grown, crater.z + q.deep * 0.5 + smoke.z.x * high * high,
          size, q.cell, q.turn + q.age * q.roll + smoke.twist.x * high, Math.max(0, 0.55 - k * 3.4) * (0.75 + angry * 0.5));
      }

      const turned = jelly.turned(mountain) * 0.62;
      for (let i = lava.length - 1; i >= 0; i--) {
        const q = lava[i];
        const { goal } = q;
        q.age += dt;
        q.left -= dt;
        const size = q.size * (q.z > -30 ? 0.42 : 0.7) * Math.min(1, q.age * 6 + 0.3) * Math.min(1, grown);
        if (!q.into) q.vy -= GRAVITY * dt;
        q.x += q.vx * dt;
        q.y += q.vy * dt + (q.into ? 0 : 0.5 * GRAVITY * dt * dt);
        q.z += q.vz * dt;
        const quick = Math.min(goal.last ? 0.2 : 0.7, Math.hypot(q.vx, q.vy) * 0.03);
        let [pull, cut, x, y] = [quick, 9, q.x, q.y];
        // Its head is at the ground before its middle is. From then on it goes on into its splash, up to the end of its tail.
        const tip = TIP * size * (1 + quick);
        const tail = ((TAILS[q.cell - SMOKES][1] - 0.5) / FRAME) * size * (1 + quick);
        // Where it comes down, seen from the eye and as far away as the drop is now
        const nearer = q.z / goal.at[2];
        const [aimX, aimY] = [goal.at[0] * nearer, eyeHeight + (goal.at[1] - eyeHeight) * nearer];
        if (!q.into && !goal.mountain && q.left < 0.25) {
          const [sideways, upward] = [q.vx - (goal.at[0] * q.vz) / goal.at[2], q.vy - ((goal.at[1] - eyeHeight) * q.vz) / goal.at[2]];
          const pace = Math.hypot(sideways, upward);
          const [dx, dy] = [sideways / pace, upward / pace];
          const still = (aimX - q.x) * dx + (aimY - q.y) * dy; // how far its middle has to go
          if (q.left <= 0 || still <= tip) {
            strike(q);
            const fast = Math.max(4.5, pace * 0.75);
            Object.assign(q, { x: aimX - dx * still, y: aimY - dy * still, turn: Math.atan2(dy, dx), into: Math.max(0.001, still), reach: still, pull: quick, vx: dx * fast, vy: dy * fast, vz: 0 });
            [x, y] = [q.x, q.y];
          }
        }
        const [toX, toY] = [goal.at[0] - q.x, goal.at[1] - q.y];
        if (!q.into && goal.mountain && q.left < 0.25 && (q.left <= 0 || Math.hypot(toX, toY) <= tip)) {
          const fast = Math.max(4.5, Math.hypot(q.vx, q.vy) * 0.75);
          q.turn = Math.atan2(q.vy - q.vz * 0.12, q.vx);
          if (!goal.last) splash(q, (tip + tail) / fast, [q.x + Math.cos(q.turn) * tip * 0.8 - goal.at[0], q.y + Math.sin(q.turn) * tip * 0.8 - goal.at[1]]);
          q.into = Math.hypot(toX, toY) + 0.001;
          q.pull = quick;
          Object.assign(q, { reach: q.into, vx: (toX / q.into) * fast, vy: (toY / q.into) * fast, vz: 0 });
        }
        if (q.into) {
          q.reach -= q.into === q.reach ? 0 : Math.hypot(q.vx, q.vy) * dt;
          q.reach = Math.min(q.reach, q.into - 0.0001);
          if (q.reach < -tail) { lava.splice(i, 1); continue; }
          pull = q.pull * Math.min(1, Math.max(0, (q.reach + tail) / (tip + tail)));
          cut = q.reach / (size * (1 + pull));
        }
        if (goal.mountain) {
          const [mx, my] = moved(goal, mountain, turned);
          const share = q.into ? 1 : q.age / (q.age + q.left);
          [x, y] = [x + mx * share, y + my * share];
        }
        if (!q.into) q.turn = Math.atan2(q.vy - q.vz * 0.12, q.vx);
        const layer = q.z < -52 && q.vy > 0 && !q.small ? layers[0] : layerAt(q.z);
        if (layer.n * 4 < layer.g.attributes.spot.array.length) put(layer, layer.n++, x, y, q.z, size, q.cell, q.turn, Math.max(0.12, 0.6 - q.age * 0.12), pull, cut);
      }
      for (const f of flows) {
        f.age += dt;
        if (f.age > f.wait) f.to += (f.goal - f.to) * (1 - Math.exp(-dt * 0.9));
      }
      const haste = 1 + Math.max(0, splats.length - CROWD) * 0.06;
      for (let i = splats.length - 1; i >= 0; i--) {
        const q = splats[i];
        q.age += dt;
        q.sunk += dt * (q.age > 0.3 ? haste : 1);
        const { stream } = q;
        if (q.age > JUMPS && q.many && !q.jumped) {
          q.jumped = true;
          scatter(q);
        }
        const life = stream ? 2.6 : 5;
        if (q.sunk > life) { splats.splice(i, 1); continue; }
        // It is as large as what has come in, and wobbles once. Then its yarn sinks down the slope and into the stream.
        q.spread.to = Math.sqrt(0.16 + 0.84 * Math.min(1, q.age / q.time));
        const size = q.spread.step(dt);
        const sinks = smooth(0.25, 1.9, q.sunk);
        const long = Math.sqrt(q.long);
        q.longNow = q.wide * size * long * (1 - 0.4 * sinks);
        q.wideNow = (q.wide * size * (1 - 0.4 * sinks)) / long;
        const ahead = q.wide * size * (q.long - 1) * 0.7 * smooth(0, 0.35, q.age);
        const early = 1 - smooth(0, q.time, q.age);
        q.x = q.head[0] * early + Math.cos(q.way) * ahead + (stream ? ((stream.aside - q.aside) * q.half + (Math.sin(q.low * 17 + stream.wave) * 0.6 + Math.sin(q.low * 41 + stream.wave * 3) * 0.25) * stream.wide) * sinks : 0);
        q.y = q.head[1] * early + Math.sin(q.way) * ahead - q.wide * 1.3 * sinks;
        q.heat = q.hot - (q.age / 12) * (q.hot + 0.09);
        if (stream) q.heat += (stream.hot - (stream.age / stream.life) * (stream.hot + 0.09) - q.heat) * sinks;
        q.left = 1 - smooth(life * 0.4, life, q.sunk);
      }
      // The hut burns in tongues of yarn, and dark smoke goes up from it.
      const fire = clock - burnt;
      if (house && fire < BURNS + 2) {
        const { foot: [x, y, z], tall } = house;
        const strong = Math.min(1, fire * 1.2) * Math.min(1, Math.max(0, (BURNS + 1 - fire) / 3));
        const top = tall * (1 - 0.8 * Math.min(1, Math.max(0, (fire - 3) / 5)));
        if (clock > nextFume && fire < BURNS) {
          nextFume = clock + 0.16;
          fumes.push({ x: x + any(-0.4, 0.4), y: y + top * 0.8, z, age: 0, life: any(2.4, 3.4), size: any(0.35, 0.6), turn: any(0, 6), aside: any(-0.5, 0.1) });
        }
        const layer = layerAt(z + 0.5);
        for (const q of fumes) {
          const k = q.age / q.life;
          put(layer, layer.n++, q.x + q.aside * q.age, q.y + q.age * 1.5, z, q.size * (0.8 + k * 2) * Math.min(1, q.age * 4), SOOT, q.turn + q.age * 0.3, Math.max(0, 0.4 - k), -(k ** 2));
        }
        for (let i = 0; i < 24; i++) {
          const beat = (clock * (1.3 + (i % 4) * 0.22) + i * 0.37) % 1;
          const across = ((i * 0.618) % 1) * 2 - 1;
          const size = strong * tall * (0.2 + ((i * 7) % 5) * 0.045) * Math.sin(Math.PI * Math.min(1, beat * 1.15)) ** 0.7;
          if (size > 0.02) put(layer, layer.n++, x + across * tall * 0.5 * (1 - beat * 0.35) + Math.sin(clock * 5 + i) * 0.05, y + (0.25 + ((i * 0.37) % 1) * 0.7) * top + beat * tall * 0.4, z, size, SMOKES + (i % 3 ? 2 : 0), -Math.PI / 2 + Math.sin(clock * 4 + i * 2) * 0.22, 0.95 - beat * 0.4, 0.35);
        }
      }
      for (let i = fumes.length - 1; i >= 0; i--) if ((fumes[i].age += dt) > fumes[i].life) fumes.splice(i, 1);
      // Steam rises from where lava met the water, swells, and is gone.
      for (let i = steam.length - 1; i >= 0; i--) {
        const q = steam[i];
        q.age += dt;
        if (q.age > q.life) { steam.splice(i, 1); continue; }
        if (q.age < 0) continue;
        const k = q.age / q.life;
        const layer = layerAt(q.z);
        put(layer, layer.n++, q.x + q.aside * q.age * 2, q.y + q.size * 0.5 + q.age * q.rise, q.z, q.size * (0.45 + 1.15 * Math.sqrt(k)) * Math.min(1, q.age * 4), q.cell, q.turn + q.age * q.roll, 0.02, -(k ** 1.4) - 0.12 * (1 - k));
      }
      fields.step();
      for (const { g, mesh, n } of layers) {
        mesh.visible = n > 0;
        g.instanceCount = n;
        for (const name of ['spot', 'look', 'cut']) {
          g.attributes[name].clearUpdateRanges();
          g.attributes[name].addUpdateRange(0, n * g.attributes[name].itemSize);
          g.attributes[name].needsUpdate = true;
        }
      }
    },
    dispose() {
      for (const { g } of layers) g.dispose();
      fields.g.dispose();
      fields.m.dispose();
      material.dispose();
    }
  };
}
