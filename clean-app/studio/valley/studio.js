// The studio works out the valley stitch by stitch and takes its pictures. It runs on the computer of a developer, and
// scripts/bake-valley.mjs keeps what it makes. Visitors only get the pictures.
import * as THREE from 'three/webgpu';
import { formCore, formRounds, SHAPES } from '../../src/valley/balls.js';
import { YARN } from '../../src/valley/colours.js';
import { createMaterials } from '../../src/valley/materials.js';
import { prepare } from '../../src/valley/gather.js';
import { pack } from '../../src/valley/pack.js';
import { createLight, createStitches, EYE_HEIGHT, instanced } from '../../src/valley/stitches.js';
import { apartFrom, ENDS, isInside } from '../../src/valley/bushes.js';
import { eyeRoom, FRONT, HILL_LINE } from '../../src/valley/view.js';
import { takePictures } from './pictures.js';
import { cutAnimals } from './animals.js';

/** The edges of everything a page can show, as shares of the distance, and pixels for one unit of view */
const PAGES = {
  wide: { reach: { side: 0.5814, top: 1.55, bottom: 0.68, split: [0.42, 0.42] }, pixels: 2880 / (0.5814 * 2) },
  tall: { reach: { side: 0.2632, top: 1.5, bottom: 0.81, split: [0.62, 0.62] }, pixels: 760 / (0.2632 * 2) }
};
const QUALITY = { field: 0.88, sparkle: 1 };

async function build(name) {
  const tall = name === 'tall';
  const { reach, pixels } = PAGES[name];
  const say = (text) => { document.title = `${name}: ${text}`; };
  const url = `/studio/valley/${name}.bin`;
  const data = await prepare(url, new AbortController().signal);
  const renderer = new THREE.WebGPURenderer({ antialias: false });
  await renderer.init();
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const materials = createMaterials({ spread: tall ? 0.27 : 0.58, ids: data.ids, heights: data.charts, rows: data.rows, ranges: data.ranges, sun: data.sun, yarn: data.yarn });
  const { scene, root, nodes, parts, joints, buffalo, everything, shapes, blades, group, cloth, keep, part } = createStitches({ data, materials });
  // Clouds keep to the sides, clear of the headline. `share` is a share of the visible width, 0 is the middle.
  const clouds = data.clouds.map(([share, height, distance, size], i) => {
    const g = nodes[`cloud${i}`];
    g.position.set(share * 2 * reach.side * distance, distance, EYE_HEIGHT * 100 + (height - HILL_LINE) * distance);
    g.scale.setScalar(size);
    return { g, share, distance, high: g.position.z, size, i };
  });
  const string = { piece: data.pieces.find(({ node }) => node === 'cloud0'), material: materials.fabric };
  // The data has strings for three of the clouds. The others hang from longer copies of the first one.
  const [knot, stretch] = [26, 1.7]; // where the string starts, in mm above the middle of the cloud
  for (const { g, i } of clouds) {
    if (i < 3 || !string) continue;
    const { index, position: p, ...rest } = string.piece;
    const own = index.filter((_, t) => { const a = t - (t % 3); return [0, 1, 2].some((k) => p[index[a + k] * 3 + 2] > knot); });
    const position = p.map((v, k) => (k % 3 === 2 && v > knot ? knot + (v - knot) * stretch : v));
    // Only its own corners, so that the string is measured without the cloud
    const [numbers, corners] = [new Map(), []];
    const kept = own.map((v) => { if (!numbers.has(v)) { numbers.set(v, corners.length); corners.push(v); } return numbers.get(v); });
    const pick = (values, size) => Float32Array.from({ length: corners.length * size }, (_, k) => values[corners[Math.floor(k / size)] * size + (k % size)]);
    const mesh = cloth({ index: kept, position: pick(position, 3), normal: pick(rest.normal, 3), M: pick(rest.M, 4), K: pick(rest.K, 4) }, string.material);
    g.add(mesh);
    keep(mesh, `cloud${i}`);
  }

  // Smoke and lava of the volcano. They are level with the eye, so they are pictured without slant.
  const pieceOf = (place, stitches, core, yarn, turned = [0, 0, 0]) => {
    const g = group(null, root);
    g.position.set(...place);
    g.rotation.set(...turned);
    const inside = new THREE.Mesh(core, new THREE.MeshLambertNodeMaterial({ color: yarn, fog: false }));
    const meshes = [inside, instanced(shapes.near, stitches, materials.stitch)];
    for (const m of meshes) {
      m.receiveShadow = false;
      g.add(m);
      everything.push(m);
    }
    return meshes;
  };
  const BALL = 30;
  const ballAt = [0, 2000, EYE_HEIGHT * 100];
  const inUnits = ([x, y, z]) => [x / 100, z / 100, y / 100];
  const studioBalls = {
    size: BALL / 100, at: inUnits(ballAt),
    meshes: SHAPES.map(({ yarn, pieces, turned }) => pieceOf(ballAt, formRounds(BALL, (far) => part(yarn(far)), pieces), formCore(BALL, pieces), YARN[yarn(0.6)][1], turned))
  };

  /** Gives every flower meshes of its own, so that it has its own root. Flowers that overlap in the view go on different sheets. */
  function flowerSheets() {
    const whole = parts.flowers;
    const [eye, stem] = ['flower_eye', 'lily'].map((name) => data.ids.indexOf(name));
    const spot = new THREE.Vector3();
    const flowers = [];
    const cloths = whole.filter((m) => m.geometry.attributes.aM).map((mesh) => {
      const { index: { array: index }, attributes: { position, aK } } = mesh.geometry;
      const lead = Array.from({ length: position.count }, (_, i) => i);
      const find = (i) => {
        while (lead[i] !== i) i = lead[i] = lead[lead[i]];
        return i;
      };
      for (let t = 0; t < index.length; t += 3) for (const k of [1, 2]) lead[find(index[t])] = find(index[t + k]);
      const found = new Map();
      const at = Array.from({ length: position.count }, (_, i) => spot.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).toArray());
      at.forEach((v, i) => {
        const one = found.get(find(i)) ?? { sum: [0, 0, 0], n: 0, corners: [], yarn: aK.getX(i) };
        found.set(find(i), one);
        one.corners.push(i);
        one.n++;
        v.forEach((value, k) => { one.sum[k] += value; });
      });
      const pieces = [...found.values()].map((one) => ({ ...one, middle: one.sum.map((v) => v / one.n) }));
      flowers.push(...pieces.filter(({ yarn }) => yarn === eye).map(({ middle }) => ({ middle, l: 9, r: -9, t: -9, b: 9, petals: 0 })));
      return { mesh, index, at, pieces };
    });
    const nearest = (list, v, place) => list.reduce((best, one) => {
      const far = place(one).reduce((n, value, k) => n + (value - v[k]) ** 2, 0);
      return far < best.far ? { one, far } : best;
    }, { far: Infinity }).one;
    // A flower is one eye, one stem behind and below it, and the five petals nearest to it.
    const pairs = cloths.flatMap(({ pieces }) => pieces.flatMap((piece) => flowers.map((flower) => {
      const aim = piece.yarn === stem ? [0.02, -0.19, -0.1] : [0, 0, 0];
      return { piece, flower, far: Math.hypot(...piece.middle.map((v, k) => v - flower.middle[k] - aim[k])) };
    }))).sort((a, b) => a.far - b.far);
    for (const { piece, flower } of pairs) {
      if (piece.flower || (piece.yarn === stem ? flower.stem : piece.yarn !== eye && flower.petals === 5)) continue;
      piece.flower = flower;
      if (piece.yarn === stem) flower.stem = piece;
      else if (piece.yarn !== eye) flower.petals++;
    }
    for (const { piece, flower } of pairs) piece.flower ??= flower;
    if (flowers.some((one) => !one.stem)) throw new Error('A flower has no stem');
    const known = [];
    for (const cloth of cloths) {
      cloth.owner = [];
      for (const { corners, flower: own } of cloth.pieces) {
        for (const i of corners) {
          cloth.owner[i] = own;
          const [x, y, z] = cloth.at[i];
          known.push({ at: cloth.at[i], own });
          const [a, v] = [x / -z, (y - EYE_HEIGHT) / -z];
          Object.assign(own, { l: Math.min(own.l, a), r: Math.max(own.r, a), t: Math.max(own.t, v), b: Math.min(own.b, v) });
        }
      }
    }
    // Two flowers that grow through each other are one plant, and stay on one sheet.
    const room = 0.006;
    const woven = (one, other) => Math.hypot(...one.middle.map((v, k) => v - other.middle[k])) < 0.3;
    for (const [i, a] of flowers.entries()) {
      const before = flowers.slice(0, i);
      const twin = before.find((b) => woven(a, b));
      const near = [a, ...before.filter((b) => woven(a, b))];
      const taken = new Set(before.filter((b) => !woven(a, b) && near.some((n) => n.l < b.r + room && b.l < n.r + room && n.b < b.t + room && b.b < n.t + room)).map((b) => b.sheet));
      a.sheet = 0;
      while (taken.has(a.sheet)) a.sheet++;
      if (twin && twin.sheet !== a.sheet) for (const one of near) one.sheet = a.sheet;
    }
    const sheets = 1 + Math.max(...flowers.map((one) => one.sheet));
    const pick = ({ array, itemSize }, wanted) => {
      const out = new array.constructor(wanted.length * itemSize);
      wanted.forEach((i, k) => { for (let c = 0; c < itemSize; c++) out[k * itemSize + c] = array[i * itemSize + c]; });
      return out;
    };
    const put = (own, mesh, sheet) => {
      Object.assign(own, { receiveShadow: mesh.receiveShadow, castShadow: mesh.castShadow, renderOrder: mesh.renderOrder });
      mesh.parent.add(own);
      keep(own, `flowers${sheet}`);
    };
    for (let sheet = 0; sheet < sheets; sheet++) {
      for (const { mesh, index, owner } of cloths) {
        const numbers = new Map();
        const kept = Array.from(index).filter((_, t) => owner[index[t]].sheet === sheet).map((v) => numbers.get(v) ?? (numbers.set(v, numbers.size), numbers.size - 1));
        const { position, normal, aM, aK } = mesh.geometry.attributes;
        const [P, N, M, K] = [position, normal, aM, aK].map((values) => pick(values, [...numbers.keys()]));
        put(cloth({ index: new Uint32Array(kept), position: P, normal: N, M, K }, mesh.material), mesh, sheet);
      }
    }
    for (const mesh of whole.filter((m) => !m.geometry.attributes.aM)) {
      const { attributes } = mesh.geometry;
      const place = attributes.sP ?? attributes.hP;
      const owner = Array.from({ length: mesh.geometry.instanceCount }, (_, i) => nearest(known, spot.fromBufferAttribute(place, i).applyMatrix4(mesh.matrixWorld).toArray(), (one) => one.at).own);
      for (let sheet = 0; sheet < sheets; sheet++) {
        const wanted = [...owner.keys()].filter((i) => owner[i].sheet === sheet);
        const own = instanced({ position: attributes.position, index: mesh.geometry.index }, Object.entries(attributes).filter(([name]) => name !== 'position').map(([name, values]) => [name, pick(values, wanted), values.itemSize]), mesh.material);
        put(own, mesh, sheet);
      }
    }
    for (const mesh of whole) {
      mesh.removeFromParent();
      everything.splice(everything.indexOf(mesh), 1);
    }
    delete parts.flowers;
    scene.updateMatrixWorld();
    say(`${flowers.length} flowers on ${sheets} sheets`);
    return cloths.flatMap(({ at, pieces }) => pieces.filter(({ yarn }) => yarn === stem).map(({ corners }) => corners.map((i) => at[i]).reduce((a, b) => (b[1] < a[1] ? b : a))));
  }

  scene.updateMatrixWorld();
  const [sunX, sunY, sunZ, sunRadius] = data.sun;
  const disc = nodes.sun.localToWorld(new THREE.Vector3(sunX, sunY, sunZ));
  const sunAt = [disc.x / -disc.z, (disc.y - EYE_HEIGHT) / -disc.z];
  materials.haze(scene, sunAt);
  const light = createLight(scene, tall ? 9 : 19);
  scene.updateMatrixWorld();

  const stems = flowerSheets();
  const ground = parts.land;
  const wholeGround = ground.filter((m) => !m.geometry.attributes.hP);
  // The bottom of a far layer hides behind nearer ones, so it is left out. Shares of the distance, 0 is eye level.
  const FLOOR = { sky: -0.05, sun: -0.05, range_far: -0.06, range: -0.105, volcano: -0.115, foothills: -0.125 };
  const away = (g) => -g.getWorldPosition(new THREE.Vector3()).z;
  const [BUFFALO, EGRET] = ['buffalo', 'egret'];
  const stood = buffalo.getWorldPosition(new THREE.Vector3());
  const scale = data.base[0] * 0.01; // the size of one mm of the animals
  const hoof = stood.y + 2 * scale; // where its feet are
  const perch = joints.egret.g.getWorldPosition(new THREE.Vector3());
  const things = [
    { name: EGRET, foot: perch.toArray(), tall: 72 * scale, stiff: 1.3, speed: 8, id: 1 },
    { name: BUFFALO, foot: [stood.x, hoof, stood.z], tall: 72 * scale, stiff: 2.4, speed: 9, id: 2 }
  ];
  /** What a piece leans with: its foot, and its height. A cloud hangs from the top of its string. */
  const bodyOf = (name, meshes, distance) => {
    if (!/^(tree|hut|cloud)/.test(name)) return undefined;
    const box = new THREE.Box3();
    for (const m of meshes) if (m.geometry.attributes.aM) box.expandByObject(m);
    const middle = box.getCenter(new THREE.Vector3());
    const cloud = name.startsWith('cloud');
    const tall = box.max.y - box.min.y;
    return { name, foot: [middle.x, cloud ? box.max.y : box.min.y, cloud ? -distance : middle.z], tall: cloud ? -tall : tall, stiff: name === 'hut' ? 4 : cloud ? 3 : 1, speed: name === 'hut' ? 11 : cloud ? 2.4 : tall > 2.5 ? 5 : 7 };
  };
  const ANIMALS = [...Object.keys(joints), 'horns'];
  const layers = Object.keys(parts).filter((name) => name !== 'land' && name !== 'sun' && !ANIMALS.includes(name)).map((name) => {
    const solid = /^(tree|hut|flowers|plants)/.test(name);
    const cloud = name.startsWith('cloud');
    const distance = away(nodes[name] ?? (name.startsWith('grove') ? nodes.grove : nodes.land));
    return {
      name, meshes: parts[name], distance, room: solid && !/^(flowers|plants)/.test(name) || cloud, solid, many: name.startsWith('flowers'), blades: blades[name], floor: FLOOR[name], knot: cloud ? knot : 0,
      kind: /^(grove|plants)/.exec(name)?.[1], body: bodyOf(name, parts[name], distance), node: cloud ? nodes[name] : null, turner: nodes[name],
      // A pull can bring in what is just outside the page.
      beyond: name === 'volcano' ? 0.035 : name.startsWith('grove') ? 0.03 : 0,
      // Banks hide the foot of a tree.
      behind: solid || name.startsWith('grove') ? wholeGround : undefined
    };
  }).sort((a, b) => b.distance - a.distance);
  // Nearer hills hide the lower part of the ones behind them.
  const hills = layers.filter((l) => /^(range|volcano|foothills)/.test(l.name));
  for (const l of layers) {
    if (l.name !== 'sky' && !hills.includes(l)) continue;
    l.hiddenBy = hills.filter((h) => h.distance < l.distance);
  }

  /** How high the fields are at a place */
  let corners = null;
  function heightAt(x, z) {
    let top = -9;
    corners ??= new Map();
    const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
    for (const { geometry, matrixWorld } of wholeGround) {
      const { position: p, aM } = geometry.attributes;
      if (!aM) continue;
      let seen = corners.get(geometry);
      if (!seen) {
        corners.set(geometry, (seen = new Float32Array(p.count * 3)));
        for (let i = 0; i < p.count; i++) a.fromBufferAttribute(p, i).applyMatrix4(matrixWorld).toArray(seen, i * 3);
      }
      const index = geometry.index.array;
      for (let t = 0; t < index.length; t += 3) {
        [a, b, c].forEach((v, k) => v.fromArray(seen, index[t + k] * 3));
        const whole = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
        const u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / whole;
        const v = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / whole;
        if (u >= 0 && v >= 0 && u + v <= 1) top = Math.max(top, a.y + u * (b.y - a.y) + v * (c.y - a.y));
      }
    }
    return top;
  }
  // The height of the fields on a fine net, for whatever lands on them
  const LAND = { x: -24, z: -44, step: 0.16, w: 300, h: 240 };
  const lands = (() => {
    const map = new Float32Array(LAND.w * LAND.h).fill(-9);
    const wet = new Uint8Array(LAND.w * LAND.h);
    const water = part('water');
    const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
    for (const { geometry, matrixWorld } of wholeGround) {
      const { position: p, aM, aK } = geometry.attributes;
      if (!aM) continue;
      const seen = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        a.fromBufferAttribute(p, i).applyMatrix4(matrixWorld);
        seen.set([(a.x - LAND.x) / LAND.step, a.y, (a.z - LAND.z) / LAND.step], i * 3);
      }
      const index = geometry.index.array;
      for (let t = 0; t < index.length; t += 3) {
        [a, b, c].forEach((v, k) => v.fromArray(seen, index[t + k] * 3));
        const whole = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
        if (Math.abs(whole) < 1e-9) continue;
        const [l, r] = [Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))), Math.min(LAND.w - 1, Math.floor(Math.max(a.x, b.x, c.x)))];
        const [n, m] = [Math.max(0, Math.ceil(Math.min(a.z, b.z, c.z))), Math.min(LAND.h - 1, Math.floor(Math.max(a.z, b.z, c.z)))];
        for (let z = n; z <= m; z++) for (let x = l; x <= r; x++) {
          const u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / whole;
          const v = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / whole;
          if (u < -0.01 || v < -0.01 || u + v > 1.01) continue;
          const [k, high] = [z * LAND.w + x, a.y + u * (b.y - a.y) + v * (c.y - a.y)];
          if (high > map[k]) [map[k], wet[k]] = [high, aK.getX(index[t]) === water ? 1 : 0];
        }
      }
    }
    for (let i = 0; i < map.length; i++) if (map[i] < -8) map[i] = 0;
    return { map, wet };
  })();
  // The tuft in front of the buffalo's nose
  const tuftAt = [stood.x + 54 * scale, 0, stood.z + 0.1];
  tuftAt[1] = heightAt(tuftAt[0], tuftAt[2]) - 0.03;
  const tuft = {
    at: tuftAt,
    blades: Array.from({ length: 13 }, (_, i) => {
      const side = (i / 12) * 2 - 1;
      return { x: tuftAt[0] + side * 0.3, y: tuftAt[1], z: tuftAt[2] + ((i * 7) % 5) * 0.03, tall: 0.3 + (1 - side * side) * 0.2 + ((i * 5) % 4) * 0.03, lean: side * 0.2 };
    })
  };

  /** The sides and the lower and upper end of a piece in the view, as shares of the distance */
  const sidesOf = (name, distance, middle = 0) => {
    const box = new THREE.Box3();
    for (const m of parts[name]) if (m.geometry.attributes.aM) box.expandByObject(m);
    return { l: (box.min.x - middle) / distance, r: (box.max.x - middle) / distance, low: (box.min.y - EYE_HEIGHT) / distance, top: (box.max.y - EYE_HEIGHT) / distance };
  };
  const plume = (() => {
    const { distance } = layers.find((l) => l.name === 'volcano');
    const { top } = sidesOf('volcano', distance);
    const [spot, high] = [new THREE.Vector3(), []];
    for (const { geometry: { attributes: { position, aM } }, matrixWorld } of parts.volcano) for (let i = 0; aM && i < position.count; i++) {
      spot.fromBufferAttribute(position, i).applyMatrix4(matrixWorld);
      if ((spot.y - EYE_HEIGHT) / distance > top - 0.01) high.push(spot.x / distance);
    }
    const middle = high.reduce((a, b) => a + b, 0) / high.length;
    const size = tall ? 0.58 : 1;
    return { l: middle - 0.13 * size, r: middle + 0.055 * size, top: top + 0.17 * size };
  })();
  for (const c of clouds) c.sides = sidesOf(`cloud${c.i}`, c.distance / 100, c.g.position.x / 100);

  const taken = await takePictures({
    renderer, studio: scene, materials, layers, land: ground, everything, eyeHeight: EYE_HEIGHT, sunAt, spread: tall ? 0.3 : 0.58, tuft, balled: studioBalls,
    shadow: light.shadow, herdAt: away(buffalo), reach, sway: [...eyeRoom(tall), 32], near: tall ? FRONT : 13.3, pixels, things, onStep: say
  });
  for (const { x, d, foot, ground: level } of Object.values(blades).flat()) {
    const over = level / 100 - heightAt(x / 100, -d / 100);
    if (foot - level > 0.1 || over > 0.12 || over < -0.2) throw new Error(`A blade of grass at ${x}, ${d} is not rooted in the ground`);
  }
  for (const { name, foot: [x, y, z] } of taken.nets.jelly) {
    if (/^(flower|plant):/.test(name) && y - heightAt(x, z) > 0.05) throw new Error(`${name} stands ${(y - heightAt(x, z)).toFixed(3)} above the ground`);
  }
  const roots = taken.nets.jelly.filter(({ name }) => name.startsWith('flower:')).map(({ foot }) => foot);
  for (const [x, y, z] of stems) {
    const far = Math.min(...roots.map((foot) => Math.max(Math.abs(foot[0] - x), Math.abs(foot[1] - y), Math.abs(foot[2] - z) * 0.5)));
    if (far > 0.2) throw new Error(`A flower stem at ${x.toFixed(2)}, ${z.toFixed(2)} is ${far.toFixed(2)} away from the root it is pulled by`);
  }
  // The cloth of the ground that can hide the feet of the buffalo
  const banks = (() => {
    const out = [];
    const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
    const [l, r, t] = [stood.x - 60 * scale, stood.x + 90 * scale, hoof + 30 * scale];
    for (const { geometry, matrixWorld } of wholeGround) {
      const { position: p, aM } = geometry.attributes;
      if (!aM) continue;
      const index = geometry.index.array;
      for (let i = 0; i < index.length; i += 3) {
        const corners = [a, b, c].map((v, k) => v.fromBufferAttribute(p, index[i + k]).applyMatrix4(matrixWorld));
        const at = corners.map((v) => v.x * (stood.z / v.z));
        if (Math.max(...at) < l || Math.min(...at) > r || corners.every((v) => v.z < stood.z - 1.2 || v.z > stood.z * 0.45 || v.y > t)) continue;
        for (const v of corners) out.push(...v.toArray());
      }
    }
    return new Float32Array(out);
  })();
  const nets = {
    ...taken.nets, banks, sunAt, sun: { at: disc.toArray(), radius: sunRadius * nodes.sun.getWorldScale(new THREE.Vector3()).x },
    clouds: clouds.map(({ share, distance, high, size, sides }) => ({ share, distance, high, size, sides })), plume, tuftAt,
    lands: { ...LAND, high: lands.map, wet: lands.wet }
  };
  say('packing');
  const files = {};
  for (const [key, { width, height, data: own }] of Object.entries(taken.pictures)) {
    const plain = new Uint8ClampedArray(own.length);
    for (let i = 0; i < own.length; i += 4) {
      if (key === 'sparkle') {
        // When a stitch of water sparkles, in 16 steps. Everything else is black.
        plain.set(own[i + 1] > 127 ? [own[i] & 0xf0, 255, 0, 255] : [0, 0, 0, 255], i);
        continue;
      }
      const a = own[i + 3];
      if (!a) continue;
      for (let k = 0; k < 3; k++) plain[i + k] = Math.round((own[i + k] * 255) / a);
      plain[i + 3] = a;
    }
    const canvas = new OffscreenCanvas(width, height);
    canvas.getContext('2d').putImageData(new ImageData(plain, width, height), 0, 0);
    files[`${name}.${key}.webp`] = await canvas.convertToBlob({ type: 'image/webp', quality: QUALITY[key] ?? 0.9 });
  }
  files[`${name}.nets.bin`] = new Blob([await pack(nets)]);
  files[`${name}.animals.bin`] = new Blob([await cutAnimals(await (await fetch(url)).arrayBuffer())]);
  renderer.dispose();
  say('done');
  return files;
}

/** How far the foot of every leaf of the bushes is above the cloth of its bush, and how far its tip stands out, both in lengths of the leaf. Below 0 is inside the bush. */
async function leaves(name) {
  const { pieces, stitches } = await prepare(`/studio/valley/${name}.bin`, new AbortController().signal);
  const faces = new Map(pieces.filter((q) => q.node === 'grove').map(({ sheet, position, index }) => [sheet, Array.from({ length: index.length / 3 }, (_, t) => [0, 1, 2].map((k) => [...position.subarray(index[t * 3 + k] * 3, index[t * 3 + k] * 3 + 3)]))]));
  /** The triangles that come near a place, or lie above it */
  const near = (all, [x, y, z], room) => all.filter((q) => q.some((c) => c[2] > z - room) && [x, y].every((v, k) => Math.min(q[0][k], q[1][k], q[2][k]) < v + room && Math.max(q[0][k], q[1][k], q[2][k]) > v - room));
  return stitches.filter((q) => q.node === 'grove').flatMap(({ sheet, arrays }) => {
    const { sP, sS } = Object.fromEntries(arrays);
    return Array.from({ length: sP.length / 4 }, (_, i) => {
      const along = [...sS.subarray(i * 4, i * 4 + 3)];
      const long = Math.hypot(...along);
      const [foot, tip] = [ENDS.foot, ENDS.tip].map((share) => {
        const at = along.map((n, k) => sP[i * 4 + k] + n * share);
        const own = near(faces.get(sheet), at, long);
        return (isInside(own, at) ? -1 : 1) * Math.min(1, apartFrom(own, at) / long);
      });
      return { foot, tip };
    });
  });
}

window.studio = { build, leaves };
