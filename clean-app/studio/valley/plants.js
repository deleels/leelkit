// Flowers and trees as things made of pieces: stem, leaves, petals, or the balls of a crown. Each piece is pictured alone,
// also where a nearer one hides it. So the pieces can slide past each other when the plant turns, and nothing is missing.
import * as THREE from 'three/webgpu';
import { dice } from '../flowers/shapes.js';
import { fuzz, nestle } from '../flowers/wool.js';
import { IDS } from '../flowers/yarns.js';
import { CAST } from '../../src/valley/view.js';
import { FIBRE, instanced } from '../../src/valley/stitches.js';
import { grown } from './blooms.js';

export { IDS };
const PAD = 0.0042; // room for the fuzz, as a share of the distance
const CROWN = 0.0075;
/** The points of a net across and down, by what it carries */
const NETS = { stem: [3, 9], trunk: [4, 8], leaf: [4, 4], flat: [8, 8], eye: [5, 5], round: [8, 8] };

const cornersOf = (mesh) => {
  const { attributes: { position }, index } = mesh.geometry;
  const spot = new THREE.Vector3();
  const at = Array.from({ length: position.count }, (_, i) => spot.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).toArray());
  return { at, index: Array.from(index.array) };
};
const boundsOf = (at) => [Math.min, Math.max].map((pick) => [0, 1, 2].map((k) => at.reduce((v, p) => pick(v, p[k]), pick === Math.min ? 1e9 : -1e9)));

/** Works out where a piece is seen, and the net that carries its picture. `solids` are lists of corners and triangles. */
function pieceOf({ role, solids, meshes, joint, eyeHeight, pad = PAD }) {
  const seen = (p) => [p[0] / -p[2], (p[1] - eyeHeight) / -p[2]];
  const all = solids.flatMap(({ at }) => at);
  const box = { l: 9, r: -9, t: -9, b: 9 };
  for (const p of all) {
    const [a, v] = seen(p);
    Object.assign(box, { l: Math.min(box.l, a), r: Math.max(box.r, a), t: Math.max(box.t, v), b: Math.min(box.b, v) });
  }
  Object.assign(box, { l: box.l - pad, r: box.r + pad, t: box.t + pad, b: box.b - pad });
  const [low, high] = boundsOf(all);
  const middle = low.map((v, k) => (v + high[k]) / 2);
  const [n, m] = NETS[role];
  const place = (i, j) => [box.l + ((box.r - box.l) * i) / (n - 1), box.t - ((box.t - box.b) * j) / (m - 1)];
  const net = { nx: n - 1, ny: m - 1 };
  const spot = (u, v) => Math.round(v * (m - 1)) * n + Math.round(u * (n - 1));
  if (role === 'round') {
    const half = low.map((v, k) => (high[k] - v) / 2);
    const slope = Array.from({ length: n * m }, (_, k) => {
      const [a, v] = place(k % n, Math.floor(k / n));
      const [x, y] = [(a * -middle[2] - middle[0]) / half[0], (v * -middle[2] + eyeHeight - middle[1]) / half[1]];
      return [x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))];
    });
    Object.assign(net, {
      at: (u, v) => [...place(u * (n - 1), v * (m - 1)), -middle[2] - slope[spot(u, v)][2] * half[2]],
      slope: (u, v) => slope[spot(u, v)]
    });
    return { role, meshes, box, net, all, solids, middle, ball: [...(joint ?? middle), (half[0] + Math.min(half[0], half[1])) / 2], d: -middle[2] };
  }
  // The distance of the nearest cloth at every point of the net
  const deep = new Float32Array(n * m).fill(1e9);
  const tops = solids.map(({ at }) => at.map((p) => [...seen(p), -p[2]]));
  solids.forEach(({ index }, s) => {
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => tops[s][index[t + k]]);
      const whole = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      if (!whole) continue;
      for (let k = 0; k < n * m; k++) {
        const [x, y] = place(k % n, Math.floor(k / n));
        const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / whole;
        const v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / whole;
        if (u < 0 || v < 0 || u + v > 1) continue;
        deep[k] = Math.min(deep[k], a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]));
      }
    }
  });
  // Beside the cloth the net goes on as deep as the nearest cloth is.
  const flatten = Array.from(deep, (d, k) => {
    if (d < 1e8) return d;
    const [x, y] = place(k % n, Math.floor(k / n));
    let [best, found] = [1e9, -middle[2]];
    for (const list of tops) for (const p of list) {
      const far = (p[0] - x) ** 2 + (p[1] - y) ** 2;
      if (far < best) [best, found] = [far, p[2]];
    }
    return found;
  });
  const near = (i, j) => flatten[Math.max(0, Math.min(m - 1, j)) * n + Math.max(0, Math.min(n - 1, i))];
  Object.assign(net, {
    at: (u, v) => [...place(u * (n - 1), v * (m - 1)), flatten[spot(u, v)]],
    slope(u, v) {
      const [i, j] = [Math.round(u * (n - 1)), Math.round(v * (m - 1))];
      const [dx, dy] = [((box.r - box.l) / (n - 1)) * -middle[2] * 2, ((box.t - box.b) / (m - 1)) * -middle[2] * 2];
      return new THREE.Vector3((near(i + 1, j) - near(i - 1, j)) / dx, (near(i, j - 1) - near(i, j + 1)) / dy, 1).normalize().toArray();
    }
  });
  return { role, meshes, box, net, all, solids, middle, ball: joint && role !== 'stem' ? [...joint, -1] : [0, 0, 0, 0], d: -middle[2] };
}

/** Puts the flowers on the fields. Returns [{ name, body, pieces }]. */
export function plantFlowers({ list, data, root, materials, shapes, everything, eyeHeight, heightAt }) {
  const first = data.ids.indexOf(IDS[0]);
  return list.map((flower) => {
    const { x, d, stitch, seed, kind, lean } = flower;
    const ground = heightAt(x / 100, -d / 100);
    const g = new THREE.Group();
    g.position.set(x, d, ground * 100 - stitch * 1.2);
    g.rotation.set(Math.PI / 2, 0, lean);
    g.scale.setScalar(stitch);
    root.add(g);
    g.updateWorldMatrix(true, true);
    const parts = grown(flower);
    const whole = Object.fromEntries(['sP', 'sN'].map((key) => [key, Float32Array.from(parts.flatMap(({ made }) => made.flatMap(({ stitches }) => [...stitches[key]])))]));
    nestle(whole.sP, whole.sN);
    let from = 0;
    const pieces = parts.map(({ role, made, joint }, k) => {
      const all = Object.fromEntries(['sP', 'sU', 'sS', 'sN', 'sO'].map((key) => [key, Float32Array.from(made.flatMap(({ stitches }) => [...stitches[key]]))]));
      all.sN.set(whole.sN.subarray(from, from + all.sN.length));
      from += all.sN.length;
      for (let i = 3; i < all.sP.length; i += 4) all.sP[i] += first;
      const meshes = [
        instanced(shapes.near, Object.entries(all).map(([key, values]) => [key, values, key === 'sO' ? 1 : 4]), materials.stitch),
        instanced(FIBRE, fuzz(dice(seed + k), all), materials.fibre)
      ];
      const solids = made.map(({ core, colour }) => {
        const mesh = new THREE.Mesh(core, new THREE.MeshLambertNodeMaterial({ color: new THREE.Color(colour).multiplyScalar(0.6) }));
        mesh.castShadow = mesh.receiveShadow = true;
        meshes.push(mesh);
        return mesh;
      });
      for (const mesh of meshes) {
        g.add(mesh);
        everything.push(mesh);
      }
      g.updateWorldMatrix(true, true);
      return pieceOf({ role, meshes, solids: solids.map(cornersOf), eyeHeight, joint: joint && g.localToWorld(new THREE.Vector3(...joint)).toArray() });
    });
    const foot = [x / 100, ground, -d / 100];
    const top = Math.max(...pieces.flatMap(({ all }) => all.map((p) => p[1])));
    const name = `flower:${Math.round(foot[0] * 10)}:${Math.round(-foot[2] * 10)}`;
    for (const piece of pieces) piece.of = name;
    return { name, kind, pieces, d: d / 100, thick: stitch * 0.03, hair: 0.045, body: { name, foot, tall: top - ground, speed: 8, turns: 1.25 } };
  });
}

/** Takes a tree apart into its trunk and the balls of its crown. */
export function splitTree({ name, meshes, ids, cloth, body, everything, eyeHeight }) {
  const [skin] = meshes.filter((m) => m.geometry.attributes.aM);
  const { at, index } = cornersOf(skin);
  const { position, normal, aM, aK } = skin.geometry.attributes;
  const lead = at.map((_, i) => i);
  const find = (i) => {
    while (lead[i] !== i) i = lead[i] = lead[lead[i]];
    return i;
  };
  for (let t = 0; t < index.length; t += 3) for (const k of [1, 2]) lead[find(index[t])] = find(index[t + k]);
  const wood = (yarn) => !/_leaves$/.test(ids[yarn]);
  const groups = new Map();
  at.forEach((_, i) => {
    const key = wood(aK.getX(i)) ? -1 : find(i);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(i);
  });
  const up = new THREE.Matrix3().getNormalMatrix(skin.matrixWorld);
  const facing = at.map((_, i) => new THREE.Vector3().fromBufferAttribute(normal, i).applyMatrix3(up).normalize().toArray());
  const parts = [...groups].map(([key, corners]) => ({ trunk: key === -1, corners, meshes: [] }));
  const owner = [];
  parts.forEach((part) => part.corners.forEach((i) => { owner[i] = part; }));
  const pick = ({ array, itemSize }, wanted) => {
    const out = new array.constructor(wanted.length * itemSize);
    wanted.forEach((i, k) => { for (let c = 0; c < itemSize; c++) out[k * itemSize + c] = array[i * itemSize + c]; });
    return out;
  };
  const put = (part, own, mesh) => {
    Object.assign(own, { receiveShadow: mesh.receiveShadow, castShadow: mesh.castShadow, renderOrder: mesh.renderOrder });
    mesh.parent.add(own);
    everything.push(own);
    part.meshes.push(own);
  };
  for (const part of parts) {
    const numbers = new Map(part.corners.map((i, k) => [i, k]));
    part.index = index.filter((_, t) => owner[index[t]] === part).map((i) => numbers.get(i));
    const [P, N, M, K] = [position, normal, aM, aK].map((values) => pick(values, part.corners));
    put(part, cloth({ index: new Uint32Array(part.index), position: P, normal: N, M, K }, skin.material), skin);
  }
  for (const mesh of meshes) {
    if (mesh === skin) continue;
    const { attributes } = mesh.geometry;
    const [place, face] = attributes.sP ? [attributes.sP, attributes.sN] : [attributes.hP, attributes.hN];
    const [spot, way] = [new THREE.Vector3(), new THREE.Vector3()];
    // A stitch belongs to the cloth that is near and faces the same way.
    const mine = Array.from({ length: mesh.geometry.instanceCount }, (_, i) => {
      spot.fromBufferAttribute(place, i).applyMatrix4(mesh.matrixWorld);
      way.fromBufferAttribute(face, i).applyMatrix3(up).normalize();
      const trunk = wood(place.getW(i));
      let [best, own] = [1e9, null];
      for (let k = 0; k < at.length; k++) {
        if (owner[k].trunk !== trunk) continue;
        const [p, n] = [at[k], facing[k]];
        const far = (p[0] - spot.x) ** 2 + (p[1] - spot.y) ** 2 + (p[2] - spot.z) ** 2 + 0.03 * (1 - n[0] * way.x - n[1] * way.y - n[2] * way.z);
        if (far < best) [best, own] = [far, owner[k]];
      }
      return own;
    });
    for (const part of parts) {
      const wanted = mine.flatMap((own, i) => (own === part ? [i] : []));
      if (!wanted.length) continue;
      const own = Object.fromEntries(Object.entries(attributes).filter(([key]) => key !== 'position').map(([key, values]) => [key, pick(values, wanted)]));
      // Two balls are dark where they touch. They come apart when the tree turns, so that place is only a little darker.
      const [shade, step, at] = own.sN ? [own.sN, 4, 3] : [own.hC, 4, 1];
      if (!part.trunk) for (let i = at; i < shade.length; i += step) shade[i] = Math.max(shade[i], 0.45 + 0.55 * shade[i]);
      put(part, instanced({ position: attributes.position, index: mesh.geometry.index }, Object.entries(own).map(([key, values]) => [key, values, attributes[key].itemSize]), mesh.material), mesh);
    }
  }
  for (const mesh of meshes) {
    mesh.removeFromParent();
    everything.splice(everything.indexOf(mesh), 1);
  }
  const pieces = parts.map((part) => {
    const solids = [{ at: part.corners.map((i) => at[i]), index: part.index }];
    return { ...pieceOf({ role: part.trunk ? 'trunk' : 'round', meshes: part.meshes, solids, eyeHeight, pad: part.trunk ? PAD : CROWN }), trunk: part.trunk };
  }).sort((a, b) => b.d - a.d);
  const [low, high] = boundsOf(parts.find((part) => part.trunk).corners.map((i) => at[i]));
  for (const piece of pieces) piece.of = name;
  return { name, pieces, d: -body.foot[2], hair: 0.085, tree: true, body: { ...body, foot: [(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2], turns: 1.5 } };
}

/** Which flowers touch another plant, a stone or grass, and which hide a part of another flower from the front. */
export function clashes(flowers, others, stitch = 0.03) {
  const found = [];
  const CELL = 0.0012;
  const cells = (pieces) => {
    const out = new Set();
    for (const { all } of pieces) for (const p of all) out.add(Math.round(p[0] / -p[2] / CELL) * 65536 + Math.round(p[1] / -p[2] / CELL));
    return out;
  };
  const cloud = (pieces) => pieces.flatMap(({ all }) => all);
  const touch = (a, b) => {
    const [[low, high], [from, to]] = [boundsOf(a), boundsOf(b)];
    if (low.some((v, k) => v > to[k] + stitch || from[k] > high[k] + stitch)) return false;
    const near = b.filter((p) => p.every((v, k) => v > low[k] - stitch && v < high[k] + stitch));
    return a.some((p) => near.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < stitch));
  };
  const own = flowers.map((flower) => ({ flower, cloud: cloud(flower.pieces), head: cells(flower.pieces.filter(({ role }) => role !== 'stem' && role !== 'leaf')), whole: cells(flower.pieces) }));
  let pairs = 0;
  own.forEach((a, i) => {
    for (const b of own.slice(i + 1)) {
      pairs++;
      if (touch(a.cloud, b.cloud)) found.push(`${a.flower.name} touches ${b.flower.name}`);
      const hides = [...a.head].some((c) => b.whole.has(c)) || [...b.head].some((c) => a.whole.has(c));
      if (hides && Math.abs(a.flower.d - b.flower.d) < 1.2) found.push(`${a.flower.name} covers ${b.flower.name}`);
    }
    for (const other of others) {
      pairs++;
      if (touch(a.cloud, other.all)) found.push(`${a.flower.name} touches ${other.name}`);
    }
  });
  return { pairs, found };
}

/** The soft shadows of the flowers, which lie on the ground as cards of their own. They share one small picture. */
export function shadesOf(flowers, levelAt, eyeHeight) {
  const SIZE = 64;
  const data = new Uint8Array(SIZE * SIZE * 4);
  const soft = (v) => Math.max(0, Math.min(1, v)) ** 2 * (3 - 2 * Math.max(0, Math.min(1, v)));
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const [x, y] = [((i + 0.5) / SIZE) * 2 - 1, 1 - (j + 0.5) / SIZE];
    const head = soft((1 - Math.hypot(x / 0.92, (y - 0.7) / 0.29)) * 1.7);
    const stem = soft((1 - Math.abs(x) / 0.26) * 1.4) * soft((0.75 - y) * 8) * soft((y - 0.02) * 12);
    const low = soft((1 - Math.hypot(x / 0.75, (y - 0.13) / 0.12)) * 1.6);
    const a = Math.max(head * 0.42, stem * 0.36, low * 0.42);
    data.set([0.17, 0.09, 0.22, 1].map((v) => Math.round(v * a * 255)), (j * SIZE + i) * 4);
  }
  const shades = flowers.map(({ body, pieces }) => {
    const all = pieces.filter(({ role }) => role !== 'leaf').flatMap((piece) => piece.all);
    const half = Math.max(...all.map((p) => Math.abs(p[0] - body.foot[0]))) * 1.15;
    const [x, y, z] = body.foot;
    const point = (u, v) => [x + (u * 2 - 1) * half, y + (1 - v) * body.tall * 1.08 - body.tall * 0.08, z];
    // What a bank hides from the viewer lies behind its edge, so the card never folds over itself.
    const ROWS = 12;
    const lies = [0, 1, 2, 3].map((k) => {
      let edge = 9;
      return Array.from({ length: ROWS + 1 }, (_, j) => {
        const [a, b] = point(k / 3, 1 - j / ROWS);
        const [px, pz] = [a + (b - y) * CAST[0], z + (b - y) * CAST[1]];
        edge = Math.min(edge, (levelAt(px, pz, y) + 0.015 - eyeHeight) / -pz);
        return [px, eyeHeight + edge * -pz, pz];
      }).reverse();
    });
    return {
      body,
      net: {
        nx: 3, ny: ROWS, at: (u, v) => [u, 1 - v, 1], slope: () => [0, 0, 1],
        shift: (u, v) => lies[Math.round(u * 3)][Math.round(v * ROWS)]
      },
      ball: (u, v) => [...point(u, v), 0]
    };
  });
  return { name: 'shades', meshes: [], distance: 40, solid: true, shades, picture: { width: SIZE, height: SIZE, data } };
}
