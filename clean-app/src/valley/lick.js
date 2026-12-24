// After its head was tapped until it popped three times, the buffalo has had enough. It turns to the viewer, comes
// closer bit by bit until its face fills the window, licks the glass in every direction, and goes home.
import * as THREE from 'three/webgpu';
import { cross, float, int, mix, uniformArray, vec3 } from 'three/tsl';

/** The row numbers of the tongue: how many stitches each of its rows has */
const [LONG, HALF, THICK, ROW] = [64, 9.5, 2.6, 2.9]; // in mm
const BONES = 20;
const AROUND = 32;
const halfAt = (s) => HALF * (s > LONG - 11 ? Math.sqrt(Math.max(0.0001, 1 - ((s - LONG + 11) / 11) ** 2)) : 0.82 + 0.18 * Math.min(1, s / 30));
export const tongueRows = () => Array.from({ length: 128 }, () => 16);
export const TONGUE = { name: 'tongue', high: ROW, range: [0, LONG] };

export const ease = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
/** A value that rests at each [second, value] and moves softly to the next one */
export const track = (...keys) => (t) => {
  const i = keys.findIndex(([at]) => t < at);
  if (i === 0) return keys[0][1];
  if (i < 0) return keys[keys.length - 1][1];
  const [[a, from], [b, to]] = [keys[i - 1], keys[i]];
  return from + (to - from) * ease((t - a) / (b - a));
};

/** Cloth over a net of `n` by `m` corners. `place` gives a corner, and `row` how far along the rows it is in mm. */
export const cloth = (n, m, place, { yarn, rows, row }) => {
  const [position, M, K, index] = [[], [], [], []];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    position.push(...place(i / n, j / m));
    M.push(1, j / m, row(i / n), rows);
    K.push(yarn, 0, 0, 0);
    if (i === n || j === m) continue;
    const a = i * (m + 1) + j;
    index.push(a, a + 1, a + m + 1, a + 1, a + m + 2, a + m + 1);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, values, size] of [['position', position, 3], ['aM', M, 4], ['aK', K, 4]]) g.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
};

const SLANT = 0.5; // how far its eyelids turn, in radians
const LEAVES = 19.9; // when it goes home
const DONE = 17.75; // when its tongue comes off the glass
export const LICK = { opens: 2.3, closes: LEAVES + 0.15, leaves: LEAVES, ends: LEAVES + 1.5 };
const ROUND = [16.05, 17.6]; // the round sweep
const round = (t) => ease((t - ROUND[0]) / (ROUND[1] - ROUND[0])) * Math.PI * 2.5;
// Places of the tip on the glass, from -1 to 1: slowly up, over one diagonal, over the other one, to and fro, and round
const across = track([12.3, 0], [12.85, -0.85], [13.75, 0.95], [14.2, 0.85], [14.9, -0.95], [15.15, -1], [15.55, 1], [15.65, 1], [16.05, -1]);
const high = track([10.8, -1], [12.1, 1], [12.3, 1], [12.85, -1], [13.75, 0.95], [14.2, -1], [14.9, 0.95], [15.15, -0.1], [15.55, 0.1], [16.05, 0]);
const STORY = {
  turn: track([1.1, 0], [1.9, 1], [LEAVES, 1], [LEAVES + 0.7, 0]),
  near: track([2.6, 0], [3.7, 0.2], [4.3, 0.2], [5.4, 0.45], [6, 0.45], [7.1, 0.74], [7.5, 0.74], [8.8, 0.88], [10.2, 0.88], [10.75, 1], [LEAVES, 1], [LEAVES + 0.95, 0]),
  roll: track([2.8, 0], [3.5, 15], [4.6, 15], [5.4, -14], [6.6, -14], [7.4, 0], [9.2, 0], [9.7, 7], [10.2, 0], [18.3, 0], [18.8, 11], [19.5, 11], [LEAVES, 0]),
  drool: track([6.2, 0], [8.8, 1], [10.3, 1], [10.7, 0], [17.9, 0], [18.5, 1], [LEAVES - 0.4, 1], [LEAVES, 0]),
  nod: track([4.3, 0], [4.6, -7], [5, 0], [6, 0], [6.3, -9], [6.7, -3], [7.5, -6], [9, -12], [LEAVES, -12], [LEAVES + 0.7, 0]),
  lid: track([1.9, 0], [2, 1], [2.12, 0], [2.24, 1], [2.38, 0], [3.4, 0], [3.8, 0.34], [5.6, 0.34], [5.8, 0], [7.3, 0], [7.4, 1], [7.55, 0], [8.9, 0], [9.3, 0], [11.2, 0], [11.9, 0.34], [12.3, 0.34], [12.42, 1], [12.6, 0], [15, 0], [17.7, 0], [18.2, 1], [19.4, 1], [19.65, 0]),
  wide: track([5.6, 0], [6, 0.55], [7.6, 0.55], [8.8, 0.8], [14, 0.8], [15.1, 1], [19.1, 1], [LEAVES, 0]),
  crossed: track([8.4, 0], [9.2, 1], [18, 1], [18.2, 0]),
  lifts: track([8.8, 0], [9.4, 1], [17.9, 1], [19.8, 0]),
  tongue: track([9.1, 0], [9.9, 0.42], [10.3, 0.42], [10.8, 1], [DONE, 1], [18.3, 0]),
  // It lifts its tongue off the glass on the way to the next lick.
  press: track([10.3, 0], [10.8, 1], [12.2, 1], [12.45, 0.55], [12.6, 0.55], [12.85, 1], [13.75, 1], [13.95, 0.55], [14, 0.55], [14.2, 1], [DONE, 1], [18, 0]),
  // The head goes down, so that the nose is under the tip of the tongue wherever that is.
  low: track([10, 0], [10.8, 1], [DONE, 1], [18.5, 0]),
  across: (t) => (t < ROUND[0] ? across(t) : -Math.cos(round(t)) * ease((18.3 - t) / 0.5)),
  high: (t) => (t < ROUND[0] ? high(t) : Math.sin(round(t)) * 0.95 * ease((18.1 - t) / 0.4))
};

/**
 * @param materials  gives the three materials of yarn that bends
 * @param joint      the head of the buffalo
 * @param scene      where the tongue lies. Its places are in units of the valley, not of the buffalo.
 * @param scale      the size of 1 mm of the buffalo
 * @param chart      the number of the tongue's rows
 * @param part       (name) => the number of a yarn
 * @param lidChart   the number of the rows of the head
 * @param eyes       [{ at, out, white, pupil, glint }] the eyes, with their three beads
 * @param nose       the two nostrils
 */
export function createLick({ materials, joint, scene, scale, chart, part, lidChart, eyes, nose }) {
  const bones = uniformArray(Array.from({ length: (BONES + 1) * 3 }, () => new THREE.Vector4(0, 0, 0, 1)), 'vec4');
  const at = (s) => {
    const k = s.div(LONG).clamp(0, 1).mul(BONES);
    const i = k.floor().min(BONES - 1);
    const get = (n) => mix(bones.element(int(i.mul(3).add(n + 0.5))), bones.element(int(i.mul(3).add(n + 3.5))), k.sub(i)).toVar();
    return [get(0), get(1), get(2)];
  };
  const own = materials.bent({
    point: (p) => { const [middle, up, side] = at(p.x); return middle.xyz.add(up.xyz.mul(p.z)).add(side.xyz.mul(p.y)); },
    turn: (d, p) => {
      const [, up, side] = at(p.x);
      const [u, v] = [up.xyz.normalize(), side.xyz.normalize()];
      return cross(v, u).mul(d.x).add(u.mul(d.z)).add(v.mul(d.y)).normalize().mul(d.length().max(float(0.0001)));
    }
  });

  // The tongue is a flat tube with a round tip and a groove along the middle.
  const tongue = new THREE.Mesh(cloth(44, AROUND, (u, v) => {
    const s = u * LONG;
    const half = halfAt(s);
    const [c, k] = [Math.cos(v * Math.PI * 2), Math.sin(v * Math.PI * 2)];
    const y = Math.sign(c) * Math.abs(c) ** 0.75 * half;
    const thick = THICK * Math.min(1, half / 5);
    return [s, y, Math.sign(k) * Math.abs(k) ** 0.8 * thick - Math.sign(k) * 1.1 * Math.exp(-((y / 1.7) ** 2)) * Math.min(1, half / 6)];
  }, { yarn: part(TONGUE.name), rows: chart, row: (u) => u * LONG }), own.fabric);
  scene.add(tongue);

  // An eyelid is half a ball that turns over the eye from behind.
  const dome = cloth(12, 28, (u, v) => {
    const [a, b] = [u * Math.PI * 0.5, -v * Math.PI * 2];
    return [Math.cos(a), Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b)];
  }, { yarn: part('buffalo_p2'), rows: lidChart, row: (u) => u * 9 });
  const lids = eyes.map(() => {
    const lid = new THREE.Mesh(dome, materials.fabric);
    joint.add(lid);
    return lid;
  });

  const meshes = [tongue, ...lids];
  for (const m of meshes) m.frustumCulled = false;
  const rest = eyes.map(({ white, pupil, glint }) => [white, pupil, glint].map((m) => m.position.clone()));
  own.fabric.emissiveNode = own.fabric.emissiveNode.add(own.fabric.colorNode.mul(vec3(0.42, 0.24, 0.31)));
  const [forward, toUp, way, spin, one] = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
  const [side, along, up, before, flat] = [0, 1, 2, 3, 4].map(() => new THREE.Vector3());
  let since = 99;
  return {
    meshes,
    /** What the story asks for at `t` seconds */
    at: (t) => Object.fromEntries(Object.entries(STORY).map(([name, value]) => [name, value(t)])),
    /** Moves the face. The head must be in its place already. */
    show(t, { eye, eyeHeight, glass, middle, half }) {
      since = t;
      const now = this.at(t);
      const aspect = middle.wide / half;
      // Places on the glass are in halves of the window's height from its middle, with y up.
      const seen = (v) => [((v.x - eye.x) / -v.z - middle.x) / half, ((v.y - eyeHeight - eye.y) / -v.z - middle.y) / half];
      const on = ([x, y], behind = 0) => new THREE.Vector3(eye.x + (middle.x + x * half) * glass, eyeHeight + eye.y + (middle.y + y * half) * glass, -glass - behind);
      const width = (HALF * 0.96 * scale) / (glass * half);
      const reach = Math.max(aspect * 0.5, aspect - width * 0.4);
      const spot = (when) => [STORY.across(when) * reach, 0.24 + STORY.high(when) * 0.7];

      // The head goes along with the tongue, a moment later, and leans into it.
      const late = spot(t - 0.09);
      const lips = joint.localToWorld(new THREE.Vector3(37, 0, -5));
      const mouthAt = seen(lips);
      const centre = joint.getWorldPosition(new THREE.Vector3());
      centre.x += late[0] * 0.42 * now.low * half * -centre.z;
      // It lifts its head until the tongue can be seen.
      centre.y += Math.max(0, -0.4 - mouthAt[1]) * now.lifts * (1 - now.low) * half * -lips.z;
      centre.y += (Math.min(mouthAt[1], -0.58 + 0.34 * (late[1] - 0.24)) - mouthAt[1]) * now.low * half * -centre.z;
      joint.position.copy(joint.parent.worldToLocal(centre));
      const aside = STORY.across(t - 0.09) * now.low;
      joint.quaternion.multiply(spin.setFromAxisAngle(toUp, aside * 0.16)).multiply(spin.setFromAxisAngle(forward, aside * 0.3));
      joint.updateMatrixWorld(true);

      eyes.forEach(({ at: spot, out, white, pupil, glint }, i) => {
        const inward = -Math.sign(spot.y);
        // It looks at the viewer, and at its own tongue once that is out.
        way.copy(out).lerp(one.set(1, inward * 0.26 * now.crossed * (1 - 0.6 * Math.abs(aside)) + 0.55 * aside, now.crossed * (0.1 + 0.45 * now.high * now.press)).normalize(), ease((t - 1.2) / 0.6) * ease((LEAVES + 0.5 - t) / 0.5)).normalize();
        const large = 1 + 0.75 * now.wide;
        white.scale.setScalar(large);
        // Its eyes come forwards and up a little, or its own nose would hide them.
        white.position.copy(rest[i][0]).add(one.set(2.5, inward * 1.5, 4.5).multiplyScalar(now.wide));
        const small = 1 + 0.42 * now.wide;
        pupil.scale.setScalar(small);
        const ball = 3.5 * large;
        pupil.position.copy(white.position).addScaledVector(way, 1.4 + (ball - 3.5) * 1.05);
        glint.scale.setScalar(now.lid > 0.7 ? 0.001 : 1 + 0.5 * now.wide);
        glint.position.copy(pupil.position).addScaledVector(way, 2.4 * small).add(one.set(0.3, 0.9, 1.1));
        // Its lids hang lower at the outside. Lower at the nose they would look angry.
        const lid = lids[i];
        const shut = Math.PI * (1 - 0.93 * now.lid);
        side.crossVectors(toUp, out).normalize();
        spin.setFromAxisAngle(side, -shut);
        lid.position.copy(white.position);
        along.copy(out).applyQuaternion(spin);
        lid.quaternion.setFromUnitVectors(forward, along).premultiply(spin.setFromAxisAngle(forward, inward * SLANT * (1 - now.lid)));
        lid.scale.setScalar(now.lid > 0.01 ? ball + 1.5 + 1.6 * now.wide : 0.001);
      });
      const sniff = 1 - now.wide * (0.42 - 0.12 * Math.sin(t * 7));
      for (const m of nose) m.scale.setScalar(sniff);

      // The tongue comes out under the nose and lies on the glass. Its tip goes ahead, and the rest is drawn after it.
      const out = now.tongue;
      const point = (x, z) => joint.localToWorld(new THREE.Vector3(x, 0, z));
      const flap = Math.sin(t * 5) * 1.5;
      const loose = [point(24, -10.5), point(27 + 5 * out, -13.5), point(28 + 14 * out, -14 - 3 * out + flap * out), point(28 + 19 * out, -14 - 16 * out + flap * out), point(28 + 21 * out, -14 - 32 * out + flap * out)];
      const root = seen(loose[1]);
      const tip = spot(t);
      const old = spot(t - 0.08);
      // The tip points away from the mouth, and it is dragged a little behind its own way.
      const from = [tip[0] - root[0], Math.max(0.3, tip[1] - root[1])];
      const far = Math.hypot(...from);
      const angle = Math.atan2(...from);
      const drags = Math.tanh(((tip[0] - old[0]) * from[1] - (tip[1] - old[1]) * from[0]) / far / 0.35) * 0.42;
      const [body, end] = [angle + drags * 0.25, angle - drags].map((a) => [Math.sin(a), Math.cos(a)]);
      const lies = Math.max(width * 0.9, Math.min(0.95, 2.6 * width, far * 0.8));
      const bend = [tip[0] - end[0] * lies * 0.45, tip[1] - end[1] * lies * 0.45];
      const start = [bend[0] - body[0] * lies * 0.55, bend[1] - body[1] * lies * 0.55];

      const skin = THICK * 0.7 * scale; // The face of the tongue touches the glass, not its middle.
      const held = [loose[0], loose[1], on(start, skin + 0.035 * glass), on(bend, skin), on(tip, skin)];
      const path = new THREE.CatmullRomCurve3(loose.map((p, i) => p.clone().lerp(held[i], now.press)), false, 'centripetal');
      // What does not fit between the mouth and the glass stays in the mouth, so the stitches keep their length.
      const long = path.getLength();
      const spare = Math.max(0, Math.min(24 * scale, LONG * scale * 0.8 * Math.min(1, out * 1.6) - long)) / long;
      const back = path.getTangentAt(0).multiplyScalar(-long);
      const spine = Array.from({ length: BONES + 1 }, (_, i) => {
        const u = (i / BONES) * (1 + spare) - spare;
        return u < 0 ? path.getPointAt(0).addScaledVector(back, -u) : path.getPointAt(Math.min(1, u));
      });
      const ways = spine.map((_, i) => new THREE.Vector3().subVectors(spine[Math.min(BONES, i + 1)], spine[Math.max(0, i - 1)]).normalize());
      // Its sides are carried along the bends without turning, and then it turns until it lies flat on the glass.
      side.set(1, 0, 0);
      const sides = ways.map((d, i) => {
        if (i) side.applyQuaternion(spin.setFromUnitVectors(ways[i - 1], d));
        return side.addScaledVector(d, -side.dot(d)).normalize().clone();
      });
      flat.set(end[1], -end[0], 0).addScaledVector(ways[BONES], -flat.dot(ways[BONES])).normalize();
      const twist = Math.atan2(before.crossVectors(sides[BONES], flat).dot(ways[BONES]), sides[BONES].dot(flat)) * now.press;
      const grown = scale * Math.min(1, out * 3);
      for (let i = 0; i <= BONES; i++) {
        along.copy(ways[i]);
        side.copy(sides[i]).applyAxisAngle(along, twist * ease((i / BONES - 0.15) / 0.5));
        up.crossVectors(along, side).normalize();
        const near = ease((i / BONES - 0.35) / 0.4) * now.press;
        bones.array[i * 3].set(...spine[i].toArray(), 1);
        bones.array[i * 3 + 1].set(...up.multiplyScalar(grown * (1 - 0.3 * near)).toArray(), 0);
        bones.array[i * 3 + 2].set(...side.multiplyScalar(grown * (1 - 0.04 * near)).toArray(), 0);
      }

      const hangs = (place, much) => {
        const [x, y] = seen(place);
        return { x, y, much, mm: scale / (-place.z * half) };
      };
      return {
        pressed: now.press > 0.9 && t < DONE,
        width,
        // The part of the tongue that lies on the glass
        lies: [start, bend, [tip[0] - end[0] * width * 0.95, tip[1] - end[1] * width * 0.95]],
        drool: [
          ...[-7, 7].map((y) => hangs(joint.localToWorld(new THREE.Vector3(34, y, -9)), now.drool)),
          hangs(spine[BONES], now.drool * ease((out - 0.2) * 5) * (1 - now.press))
        ],
        // One string holds on to the glass when the tongue is gone, until it snaps.
        string: t > 18.05 && t < 19.35 ? { mouth: seen(joint.localToWorld(new THREE.Vector3(37, 0, -8))), glass: [0.05 * aspect, 0.3] } : null
      };
    },
    /** Gives the face back as it was. */
    rest() {
      eyes.forEach(({ white, pupil, glint }, i) => [white, pupil, glint].forEach((m, k) => {
        m.position.copy(rest[i][k]);
        m.scale.setScalar(1);
      }));
      for (const m of nose) m.scale.setScalar(1);
    },
    since: () => since,
    dispose() {
      for (const m of meshes) m.geometry.dispose();
      Object.values(own).forEach((m) => m.dispose());
    }
  };
}
