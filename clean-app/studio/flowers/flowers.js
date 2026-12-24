import * as THREE from 'three/webgpu';
import { createMaterials } from '../../src/valley/materials.js';
import { yarnPixels } from '../../src/valley/yarn.js';
import { grow } from './garden.js';
import { FLOWERS, GREENS } from './names.js';
import { dice } from './shapes.js';
import { IDS } from './yarns.js';

const COLUMNS = 6;
const CELL = [212, 308];
const FINE = 4;
const HIGH = 76;
const HAIRS = 9;
const STEP = 17;
const EMPTY = 3; // pixels around a picture, so its neighbour never shows when it is drawn smaller
const HALO = [[2, 0.26], [0.9, 0.4]]; // how far the finest hairs reach in pixels, and how dense they are
const names = [...FLOWERS, ...GREENS];

const across = [-0.5, -0.27, 0, 0.27, 0.5];
const STITCH = (() => {
  const [points, index] = [[], []];
  [[-0.56, 0.12, 0.6], [-0.2, 0.88, 0.86], [0.2, 1, 1], [0.54, 0.42, 1.04]].forEach(([y, z, w], j) => across.forEach((x, i) => {
    points.push(x * w * 1.03, y + (i % 2 ? 0 : -0.04), z * [0.02, 0.94, 0.7, 0.94, 0.02][i]);
    if (!i || !j) return;
    const c = j * 5 + i;
    index.push(c - 6, c - 5, c, c - 6, c, c - 1);
  }));
  return { position: new THREE.Float32BufferAttribute(points, 3), index };
})();
const FIBRE = { position: new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 0.5, 0, 1, 0.5, 0, 0, 1, 0], 3), index: [0, 1, 2, 2, 1, 3, 2, 3, 4] };

function instanced(shape, attributes, material) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', shape.position);
  g.setIndex(shape.index);
  for (const [name, values, size] of attributes) g.setAttribute(name, new THREE.InstancedBufferAttribute(values, size));
  g.instanceCount = attributes[0][1].length / attributes[0][2];
  const mesh = new THREE.Mesh(g, material);
  Object.assign(mesh, { frustumCulled: false, receiveShadow: true });
  return mesh;
}

/** Darkens the stitches that others press against, as wool does where two pieces are sewn together. */
function nestle(P, N) {
  const count = P.length / 4;
  const [reach, cells] = [5.5, new Map()];
  const key = (x, y, z) => `${x},${y},${z}`;
  const cell = (i) => [0, 1, 2].map((k) => Math.floor(P[i * 4 + k] / reach));
  for (let i = 0; i < count; i++) {
    const k = key(...cell(i));
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(i);
  }
  for (let i = 0; i < count; i++) {
    const [a, b, c] = cell(i);
    let covered = 0;
    for (let x = a - 1; x <= a + 1; x++) for (let y = b - 1; y <= b + 1; y++) for (let z = c - 1; z <= c + 1; z++) for (const j of cells.get(key(x, y, z)) ?? []) {
      const [dx, dy, dz] = [0, 1, 2].map((k) => P[j * 4 + k] - P[i * 4 + k]);
      const far = Math.hypot(dx, dy, dz);
      if (far < 0.4 || far > reach) continue;
      const over = (dx * N[i * 4] + dy * N[i * 4 + 1] + dz * N[i * 4 + 2]) / far;
      if (over > 0.18) covered += (over - 0.18) * (1 - far / reach) ** 1.2;
    }
    N[i * 4 + 3] *= 0.16 + 0.84 * Math.exp(-covered * 0.24);
  }
}

function fuzz(any, { sP, sN, sU, sS }) {
  const [hP, hN, hD, hC] = [[], [], [], []];
  for (let i = 0; i < sP.length; i += 4) for (let k = 0; k < HAIRS; k++) {
    const [s, t, way] = [any(-0.5, 0.5), any(-0.5, 0.5), any(0, Math.PI * 2)];
    const long = any(0.5, 1) ** 2 * 1.5;
    const u = new THREE.Vector3(...sU.subarray(i, i + 3));
    const v = new THREE.Vector3(...sS.subarray(i, i + 3));
    const n = new THREE.Vector3(...sN.subarray(i, i + 3));
    const root = new THREE.Vector3(...sP.subarray(i, i + 3)).addScaledVector(u, s).addScaledVector(v, t).addScaledVector(n, u.length() * 0.26);
    const aim = u.normalize().multiplyScalar(Math.cos(way)).addScaledVector(v.normalize(), Math.sin(way)).normalize().multiplyScalar(long);
    hP.push(...root.toArray(), sP[i + 3]);
    hN.push(...n.toArray());
    hD.push(...aim.toArray());
    hC.push(any(0.92, 1.12), sN[i + 3], 0, 0);
  }
  return [['hP', hP, 4], ['hN', hN, 3], ['hD', hD, 3], ['hC', hC, 4]].map(([name, list, size]) => [name, new Float32Array(list), size]);
}

async function photograph() {
  const renderer = new THREE.WebGPURenderer({ antialias: true, alpha: true });
  await renderer.init();
  const [width, height] = CELL.map((v) => v * FINE);
  renderer.setSize(width, height, false);
  renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const materials = createMaterials({ spread: 0.58, ids: IDS, heights: [2], rows: new Uint16Array(128).fill(20), ranges: IDS.map(() => [0, 80]), sun: [0, 0, 0, 1], yarn: yarnPixels() });
  const camera = new THREE.OrthographicCamera((-HIGH * CELL[0]) / CELL[1] / 200, (HIGH * CELL[0]) / CELL[1] / 200, HIGH / 200, -HIGH / 200, 0.1, 20);
  camera.position.set(0, HIGH / 200 + 0.5, 5);
  camera.lookAt(0, HIGH / 200, 0);

  const sheet = document.createElement('canvas');
  [sheet.width, sheet.height] = [COLUMNS * CELL[0], Math.ceil(names.length / COLUMNS) * CELL[1]];
  const paper = sheet.getContext('2d');
  paper.imageSmoothingQuality = 'high';

  for (const [i, name] of names.entries()) {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#ffe3d8', '#7a52a4', 1.75));
    const front = new THREE.DirectionalLight('#ffdccf', 0.8);
    front.position.set(-3, 3, 6);
    const sun = new THREE.DirectionalLight('#ffc274', 3.3);
    sun.position.set(-2.6, 4.4, 1.9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -0.6, right: 0.6, top: 0.7, bottom: -0.7, near: 1, far: 9 });
    Object.assign(sun.shadow, { normalBias: 0.012, bias: -0.0008, radius: 4 });
    scene.add(front, sun);
    const root = new THREE.Group();
    root.scale.setScalar(0.01);
    scene.add(root);
    const pieces = grow(name, i);
    const all = Object.fromEntries(['sP', 'sU', 'sS', 'sN', 'sO'].map((key) => [key, Float32Array.from(pieces.flatMap(({ stitches }) => [...stitches[key]]))]));
    nestle(all.sP, all.sN);
    root.add(instanced(STITCH, Object.entries(all).map(([key, values]) => [key, values, key === 'sO' ? 1 : 4]), materials.stitch));
    root.add(instanced(FIBRE, fuzz(dice(5 + i), all), materials.fibre));
    for (const { core, colour } of pieces) {
      const mesh = new THREE.Mesh(core, new THREE.MeshLambertNodeMaterial({ color: new THREE.Color(colour).multiplyScalar(0.6) }));
      Object.assign(mesh, { castShadow: true, receiveShadow: true });
      root.add(mesh);
    }
    renderer.render(scene, camera);
    await renderer.backend.device?.queue.onSubmittedWorkDone();
    renderer.render(scene, camera);
    const half = new OffscreenCanvas(width / 2, height / 2);
    const middle = half.getContext('2d');
    middle.imageSmoothingQuality = 'high';
    middle.drawImage(renderer.domElement, 0, 0, width / 2, height / 2);
    const place = [(i % COLUMNS) * CELL[0], Math.floor(i / COLUMNS) * CELL[1], ...CELL];
    paper.save();
    paper.beginPath();
    paper.rect(place[0] + EMPTY, place[1] + EMPTY, CELL[0] - EMPTY * 2, CELL[1] - EMPTY * 2);
    paper.clip();
    for (const [reach, dense] of HALO) {
      Object.assign(paper, { filter: `blur(${reach}px) brightness(1.5)`, globalAlpha: dense });
      paper.drawImage(half, ...place);
    }
    Object.assign(paper, { filter: 'none', globalAlpha: 1 });
    paper.drawImage(half, ...place);
    paper.restore();
    scene.traverse((o) => o.geometry?.dispose());
  }
  // Fewer steps of opacity make a much smaller file.
  const print = paper.getImageData(0, 0, sheet.width, sheet.height);
  for (let i = 3; i < print.data.length; i += 4) print.data[i] = Math.round(print.data[i] / STEP) * STEP;
  paper.putImageData(print, 0, 0);
  document.body.append(sheet);
  return sheet;
}

window.flowers = photograph();
