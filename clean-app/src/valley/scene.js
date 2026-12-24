// The crocheted valley on the home page. All sizes in the data are in mm, with z up.
import * as THREE from 'three/webgpu';
import { attribute, cos, float, sin, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { createMaterials } from './materials.js';
import { createJelly, spring } from './jelly.js';
import { createStills, MAKING } from './stills.js';
import { createTilt } from './tilt.js';
import { fitView, HILL_LINE } from './view.js';
import sunPicture from '../assets/valley/sun.webp';

const rootTurn = -Math.PI / 2;
/** How high the viewer's eyes are above the nearest field. One unit is 100 mm. */
const EYE_HEIGHT = 4.5;
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const pulse = (t, up, hold, down) => ease(t / up) * (1 - ease((t - up - hold) / down));

/** One single crochet stitch: narrow at the foot, wide at the top. Far ones use fewer corners. */
function stitchShape(far) {
  const across = far ? [-0.5, 0, 0.5] : [-0.5, -0.27, 0, 0.27, 0.5];
  const bulge = far ? [0.02, 0.95, 0.02] : [0.02, 0.94, 0.7, 0.94, 0.02];
  const along = [[-0.56, 0.12, 0.6], [-0.2, 0.88, 0.86], [0.2, 1, 1], [0.54, 0.42, 1.04]];
  const m = across.length;
  const points = [];
  const index = [];
  along.forEach(([y, z, w], j) => across.forEach((x, i) => {
    points.push(x * w * 1.03, y + (i % 2 ? 0 : -0.04), z * bulge[i]);
    if (!i || !j) return;
    const c = j * m + i;
    index.push(c - m - 1, c - m, c, c - m - 1, c, c - 1);
  }));
  return { position: new THREE.Float32BufferAttribute(points, 3), index };
}

function instanced(shape, attributes, material) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', shape.position);
  g.setIndex(shape.index);
  for (const [name, values, size] of attributes) g.setAttribute(name, new THREE.InstancedBufferAttribute(values, size));
  g.instanceCount = attributes[0][1].length / attributes[0][2];
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return mesh;
}

const FIBRE = {
  position: new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 0.5, 0, 1, 0.5, 0, 0, 1, 0], 3),
  index: [0, 1, 2, 2, 1, 3, 2, 3, 4]
};

/** Runs the worker once. Leaving the page stops it. */
function prepare(url, signal) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./prepare.worker.js', import.meta.url), { type: 'module' });
    const finish = (settle, value) => {
      worker.terminate();
      settle(value);
    };
    worker.onmessage = ({ data }) => (data.ready ? finish(resolve, data.ready) : finish(reject, new Error(data.error)));
    worker.onerror = () => finish(reject, new Error('The valley worker did not start'));
    signal.addEventListener('abort', () => finish(reject, signal.reason), { once: true });
    worker.postMessage(new URL(url, document.baseURI).href);
  });
}

/** Lets the page answer clicks and scrolling between two pieces of work. */
const breathe = () => new Promise((resolve) => { setTimeout(resolve); });

/** Waits for the next frame, so the loading screen gets its turn on the graphics card. Hidden pages have no frames. */
const frame = () => new Promise((resolve) => {
  const timer = setTimeout(resolve, 100);
  requestAnimationFrame(() => { clearTimeout(timer); setTimeout(resolve); });
});

/**
 * Draws the valley on a canvas and keeps it moving.
 *
 * @param stage     the element the pointer moves over. It holds the canvas and the page's own controls.
 * @param tall      true for the upright valley made for phones
 * @param covered   how many pixels at the top and bottom of the canvas other things cover
 * @param onSlow    called once if this device cannot keep up
 */
export async function createValley(options) {
  const undo = [];
  const clear = () => { while (undo.length) undo.pop()(); };
  try {
    const valley = await makeValley(options, (step) => undo.push(step));
    return { ...valley, destroy: clear };
  } catch (error) {
    clear();
    throw error;
  }
}

/** `later` takes the steps that give everything back. They run when the visitor leaves, also if that is during the work. */
async function makeValley({ canvas, stage, url, tall, covered, onSlow, signal }, later) {
  const host = canvas.parentElement;
  const preparing = prepare(url, signal);
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false });
  later(() => renderer.dispose());
  // What reaches the canvas is in screen colours already. That saves a full-size copy of every frame.
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(new THREE.Color().setRGB(0.98, 0.76, 0.64, THREE.LinearSRGBColorSpace), 1); // only seen while the valley is crocheted again
  // The graphics card starts up while the worker unpacks the stitches.
  const [data] = await Promise.all([preparing, renderer.init()]);
  signal.throwIfAborted();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const materials = createMaterials({ spread: tall ? 0.27 : 0.58, ids: data.ids, heights: data.charts, rows: data.rows, ranges: data.ranges, sun: data.sun, yarn: data.yarn });
  later(() => materials.dispose());
  const jelly = createJelly({ eyeHeight: EYE_HEIGHT });

  // The real stitches. They are only drawn while their pictures are taken. Groups in it move by themselves.
  const scene = new THREE.Scene();
  scene.matrixWorldAutoUpdate = false;
  later(() => scene.traverse((o) => o.geometry?.dispose()));
  const root = new THREE.Group();
  root.rotation.x = rootTurn;
  root.scale.setScalar(0.01);
  scene.add(root);
  const group = (matrix, parent = root) => {
    const g = new THREE.Group();
    if (matrix) g.applyMatrix4(new THREE.Matrix4().fromArray(matrix));
    parent.add(g);
    return g;
  };
  const joints = {};
  for (const [name, j] of Object.entries(data.joints)) {
    const g = new THREE.Group();
    g.position.set(...j.o);
    joints[name] = { g, axis: new THREE.Vector3(...j.a).normalize(), rest: j };
  }
  const buffalo = group(data.base);
  for (const { g, rest } of Object.values(joints)) (rest.up ? joints[rest.up].g : buffalo).add(g);
  const turn = (name, degrees) =>
    joints[name].g.quaternion.setFromAxisAngle(joints[name].axis, (degrees * Math.PI) / 180);
  for (const name in joints) turn(name, joints[name].rest.r);
  const rest = new THREE.Group();
  root.add(rest);
  const smoke = group(null, group(data.smoke, rest));
  const nodes = { smoke };
  for (const [name, matrix] of Object.entries(data.nodes)) nodes[name] = group(matrix, rest);
  // Clouds keep to the sides, clear of the headline. `share` is a share of the visible width, 0 is the middle.
  const clouds = data.clouds.map(([share, height, distance, size], i) => {
    const g = (nodes[`cloud${i}`] = group(null, rest));
    g.position.set(0, distance, EYE_HEIGHT * 100 + (height - HILL_LINE) * distance);
    g.scale.setScalar(size);
    return { g, share, distance, x: 0, i };
  });
  data.trees.forEach((matrix, i) => { nodes[`tree${i + 1}`] = group(matrix, rest); });

  // Fabric and fuzz
  const everything = [];
  const parts = {};
  // Keeps every mesh under the node it belongs to.
  const keep = (mesh, node, kind, sheet) => {
    everything.push(mesh);
    (parts[sheet === undefined ? kind ?? node : `${kind}${sheet}`] ??= []).push(mesh);
  };
  const cloth = ({ index, position, normal, M, K }, material) => {
    const g = new THREE.BufferGeometry();
    for (const [name, values, size] of [['position', position, 3], ['normal', normal, 3], ['aM', M, 4], ['aK', K, 4]]) {
      g.setAttribute(name, new THREE.BufferAttribute(values, size));
    }
    g.setIndex(new THREE.BufferAttribute(index, 1));
    return new THREE.Mesh(g, material);
  };
  const blades = {};
  let string = null;
  for (const piece of data.pieces) {
    const { node, kind, sheet, fibres } = piece;
    const parent = nodes[node] ?? joints[node].g;
    const mesh = cloth(piece, node === 'sky' ? materials.air : materials.fabric);
    parent.add(mesh);
    mesh.receiveShadow = true;
    mesh.castShadow = !/cloud|smoke|sky|sun|range|foothills|volcano|grove/.test(node);
    keep(mesh, node, kind, sheet);
    if (node === 'cloud0') string = { piece, material: mesh.material };
    if (piece.blades) blades[`${kind}${sheet}`] = piece.blades;
    if (!fibres) continue;
    const fuzz = instanced(FIBRE, fibres, materials.fibre);
    parent.add(fuzz);
    keep(fuzz, node, kind, sheet);
  }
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
  const shapes = { near: stitchShape(false), far: stitchShape(true) };
  for (const { node, kind, sheet, far, arrays } of data.stitches) {
    const mesh = instanced(far ? shapes.far : shapes.near, arrays, materials.stitch);
    mesh.renderOrder = -1;
    (nodes[node] ?? joints[node].g).add(mesh);
    keep(mesh, node, kind, sheet);
  }

  // Eyes with a bright glint, and nostrils
  const bead = (who, hex, x, y, z, radius) => {
    const material = new THREE.MeshLambertNodeMaterial({ color: hex, emissive: hex, emissiveIntensity: hex === '#ffffff' ? 0.6 : 0.08 });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 14), material);
    ball.position.set(x, y, z);
    joints[who].g.add(ball);
    keep(ball, who);
  };
  const out = ([x, y, z, a, b, c], d) => [x + a * d, y + b * d, z + c * d];
  data.face.egret.forEach((e) => {
    bead('ehead', '#ffc21f', ...out(e, 0.35), 1.75);
    bead('ehead', '#1b1420', ...out(e, 0.95), 1.41);
    const [x, y, z] = out(e, 2.15);
    bead('ehead', '#ffffff', x + 0.35, y, z + 0.6, 0.45);
  });
  data.face.eyes.forEach((e) => {
    bead('head', '#fff0d8', ...out(e, 0.1), 3.5);
    bead('head', '#1b1420', ...out(e, 1.5), 2.9);
    const [x, y, z] = out(e, 3.9);
    bead('head', '#ffffff', x + 0.9, y, z + 1.1, 0.85);
  });
  data.face.nose.forEach((e) => bead('head', '#7a3f55', ...out(e, 0.9), 1.3));
  // Light and sky
  scene.updateMatrixWorld();
  const [sunX, sunY, sunZ, sunRadius] = data.sun;
  const disc = nodes.sun.localToWorld(new THREE.Vector3(sunX, sunY, sunZ));
  const discRadius = sunRadius * nodes.sun.getWorldScale(new THREE.Vector3()).x;
  const sunAt = [disc.x / -disc.z, (disc.y - EYE_HEIGHT) / -disc.z];
  materials.haze(scene, sunAt);
  scene.add(new THREE.HemisphereLight('#ffd3cf', '#6b4a9c', 1.45));
  // The sun is low and behind the hills, so long shadows fall towards the viewer. A weaker light in front keeps faces readable.
  const front = new THREE.DirectionalLight('#ffd9d0', 0.95);
  front.position.set(-6, 7, 8);
  scene.add(front);
  const sun = new THREE.DirectionalLight('#ffb765', 4.4);
  sun.target.position.set(0, 0, -19);
  sun.position.set(-10, 10, -34);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const across = tall ? 9 : 19;
  Object.assign(sun.shadow.camera, { left: -across, right: across, top: 11, bottom: -11, near: 1, far: 45 });
  Object.assign(sun.shadow, { normalBias: 0.05, bias: -0.0006, radius: 3, autoUpdate: false });
  scene.add(sun, sun.target);

  // The eye moves with the pointer. Things at FOCUS keep their place on the page, nearer things slide past them.
  const FOCUS = 32;
  const reach = tall ? 0.8 : 1.5;
  const eye = { x: 0, y: 0 };
  let held = false; // keeps the eye in the middle
  // The edges of the view, as shares of the distance. The horizon is 0.
  const view = { side: 0.58, top: 0.36, bottom: 0.27 };
  const edges = () => {
    const [x, y] = [eye.x / FOCUS, eye.y / FOCUS];
    return { l: -view.side - x, r: view.side - x, t: view.top - y, b: -view.bottom - y };
  };
  const camera = new THREE.PerspectiveCamera();
  camera.updateProjectionMatrix = function () {
    const { l, r, t, b } = edges();
    Object.assign(this, { near: 1, far: 260 });
    this.projectionMatrix.makePerspective(l, r, t, b, 1, 260, this.coordinateSystem, this.reversedDepth);
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  };

  // Everything is pictured once. Nearer layers come later and cover the ones before.
  const ground = parts.land;
  const wholeGround = ground.filter((m) => !m.geometry.attributes.hP);
  // The bottom of a far layer hides behind nearer ones, so it is left out. Shares of the distance, 0 is eye level.
  const FLOOR = { sky: -0.05, sun: -0.05, range_far: -0.06, range: -0.105, volcano: -0.115, foothills: -0.125 };
  // The pieces of the animals, from far to near
  const HERD = ['fl', 'hl', 'tail', 'body', 'fr', 'hr', 'head', 'horns', 'wl', 'egret', 'ehead', 'wr'];
  const away = (g) => -g.getWorldPosition(new THREE.Vector3()).z;
  // How much of a piece follows its own joint. The part that is sewn on stays with the piece it hangs from.
  const SEWN = {
    head: ['body', (x, y, z) => Math.max(smooth(-12, 10, x), smooth(12, 21, z), smooth(-20, -27, y))], tail: ['body', (x) => smooth(2, -8, x)], ehead: ['egret', (x, y, z) => smooth(-4, 12, z)],
    ...Object.fromEntries(['fl', 'fr', 'hl', 'hr'].map((leg) => [leg, ['body', (x, y, z) => smooth(4, -12, z)]]))
  };
  const smooth = (from, to, x) => ease((x - from) / (to - from));
  const [BUFFALO, EGRET] = ['buffalo', 'egret'];
  const stood = buffalo.getWorldPosition(new THREE.Vector3());
  const hoof = stood.y + 2 * data.base[0] * 0.01; // where its feet are
  const scale = data.base[0] * 0.01; // the size of one mm of the animals
  const perch = joints.egret.g.getWorldPosition(new THREE.Vector3());
  /** What a piece leans with: its foot, and its height. A cloud hangs from the top of its string. */
  const bodyOf = (name, meshes, distance) => {
    if (/^(egret|ehead|wl|wr)$/.test(name)) return { name: EGRET, foot: [perch.x, perch.y, perch.z], tall: 72 * scale, stiff: 1.3, speed: 8 };
    if (HERD.includes(name)) return { name: BUFFALO, foot: [stood.x, hoof, stood.z], tall: 72 * scale, stiff: 2.4, speed: 9 };
    if (!/^(tree|hut|cloud|smoke)/.test(name)) return undefined;
    const box = new THREE.Box3();
    for (const m of meshes) if (m.geometry.attributes.aM) box.expandByObject(m);
    const middle = box.getCenter(new THREE.Vector3());
    const cloud = /^(cloud|smoke)/.test(name);
    const tall = box.max.y - box.min.y;
    return { name, foot: [middle.x, cloud ? box.max.y : box.min.y, cloud ? -distance : middle.z], tall: cloud ? -tall : tall, stiff: name === 'hut' ? 4 : cloud ? 3 : 1, speed: name === 'hut' ? 11 : cloud ? 2.4 : tall > 2.5 ? 5 : 7 };
  };
  const layers = Object.keys(parts).filter((name) => name !== 'land' && name !== 'sun').map((name) => {
    const herd = HERD.includes(name);
    const solid = herd || /^(tree|hut|flowers|plants)/.test(name);
    const moves = herd || /^(tree|hut)/.test(name) || name === 'smoke' || name.startsWith('cloud');
    const distance = away(herd ? buffalo : nodes[name] ?? (name.startsWith('grove') ? nodes.grove : nodes.land));
    const sewn = SEWN[name];
    const joint = joints[name === 'horns' ? 'head' : name];
    const back = herd && joint.g.matrixWorld.clone().invert();
    const spot = new THREE.Vector3();
    return {
      name, meshes: parts[name], distance, room: moves, herd, solid, many: name === 'flowers', blades: blades[name], floor: FLOOR[name], knot: name.startsWith('cloud') ? knot : 0,
      kind: /^(grove|plants)/.exec(name)?.[1], body: bodyOf(name, parts[name], distance),
      node: herd ? joint.g : name === 'smoke' || name.startsWith('cloud') ? nodes[name] : null,
      from: sewn?.[0], sewn: sewn && ((x, y, z) => sewn[1](...spot.set(x, y, z).applyMatrix4(back).toArray())),
      // Banks hide the foot of a tree, and the rim of the volcano hides the first puff of smoke.
      behind: solid || name.startsWith('grove') ? wholeGround : name === 'smoke' ? parts.volcano.slice(0, 1) : undefined
    };
  }).sort((a, b) => b.distance - a.distance || HERD.indexOf(a.name) - HERD.indexOf(b.name));
  // Nearer hills hide the lower part of the ones behind them.
  const hills = layers.filter((l) => /^(range|volcano|foothills)/.test(l.name));
  for (const l of layers) {
    if (l.name !== 'sky' && !hills.includes(l)) continue;
    l.hiddenBy = hills.filter((h) => h.distance < l.distance);
  }

  /** How high the fields are at a place */
  function heightAt(x, z) {
    let top = -9;
    const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
    for (const { geometry, matrixWorld } of wholeGround) {
      const { position: p, aM } = geometry.attributes;
      if (!aM) continue;
      const seen = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) a.fromBufferAttribute(p, i).applyMatrix4(matrixWorld).toArray(seen, i * 3);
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
  const plume = sidesOf('smoke', layers.find((l) => l.name === 'smoke').distance);
  for (const c of clouds) c.sides = sidesOf(`cloud${c.i}`, c.distance / 100);
  /** Where a cloud hangs, as a share of the distance. It keeps clear of the smoke, on the side with more room. */
  function hangAt({ share, sides }, side) {
    const at = share * 2 * side;
    const room = 0.035;
    if (sides.low > plume.top || at + sides.r + room < plume.l || at + sides.l - room > plume.r) return at;
    const left = plume.l - room - sides.r;
    return left > -side ? left : plume.r + room - sides.l;
  }

  /** Puts everything that moves where it stands in the pictures. */
  function stand() {
    for (const c of clouds) c.g.position.x = c.x;
    smoke.scale.setScalar(1);
    smoke.rotation.y = 0;
    for (const name in joints) {
      turn(name, joints[name].rest.r);
      joints[name].g.position.set(...joints[name].rest.o);
    }
    scene.updateMatrixWorld();
  }
  const stills = createStills({ renderer, studio: scene, materials, jelly, layers, land: ground, everything, eyeHeight: EYE_HEIGHT, sunAt, spread: tall ? 0.3 : 0.58, stand, tuft });
  later(() => stills.dispose());
  let taking = false;
  let stale = true; // the pictures no longer fit the page
  let calmAt = 0; // when to take them
  let next = null; // the view they are for

  async function takePictures() {
    let from = performance.now();
    const pause = async () => {
      if (performance.now() - from < 8) return;
      await frame();
      signal.throwIfAborted();
      from = performance.now();
    };
    taking = true;
    stale = false; // A change of size while this runs makes them stale again.
    const wanted = next;
    for (const c of clouds) {
      c.x = hangAt(c, wanted.view.side) * c.distance;
      layers.find((l) => l.name === `cloud${c.i}`).body.foot[0] = c.x / 100;
    }
    sun.shadow.needsUpdate = true;
    // The new pictures also reach what the page shows now, so the view can glide from there.
    const old = shownNow() ?? wanted.view;
    const reaching = Object.fromEntries(SIDES.map((k) => [k, Math.max(wanted.view[k], Math.min(old[k], wanted.view[k] * 1.4))]));
    const show = await stills.take({ view: reaching, sway: [reach, 0.6, FOCUS], pixels: (wanted.width / 2 / wanted.view.side) * sharp, pause });
    show();
    // The view glides from what the page shows now to its new place.
    const was = shownNow();
    page = wanted;
    renderer.setPixelRatio(ratio);
    renderer.setSize(page.width, page.height, false);
    pictured = reaching;
    if (was && SIDES.every((k) => was[k] <= reaching[k] + 0.01)) Object.assign(glide, { from: was, at: clock() });
    else Object.assign(view, page.view);
    taking = false;
    sample = { frames: 0, time: 0, slow: 0 };
  }

  const sharp = Math.min(window.devicePixelRatio || 1, 1.5); // of the pictures
  let ratio = sharp; // of the canvas, which drops if frames are late
  let box = host.getBoundingClientRect();
  let page = null; // { width, height, view } the pictures on show are for
  let fitted = '';
  const glide = { from: null, at: 0 };
  const SIDES = ['side', 'top', 'bottom'];
  let pictured = null; // the view that the pictures on show reach
  /** The part of the old view that the canvas shows at its new size. It is cut to fill, from the top. */
  function shownNow() {
    if (!page || !next) return null;
    const grow = Math.max(next.width / page.width, next.height / page.height);
    const [w, h] = [next.width / grow / page.width, next.height / grow / page.height];
    const from = { side: view.side * w, top: view.top, bottom: (view.top + view.bottom) * h - view.top };
    return from;
  }
  function resize() {
    box = host.getBoundingClientRect();
    const { width, height } = box;
    if (!width || !height) return;
    // The same pictures do for any sharpness of the canvas.
    if (page && renderer.getPixelRatio() !== ratio) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(page.width, page.height, false);
    }
    const cover = covered();
    const now = [width, height, cover.top, cover.bottom].map((v) => Math.round(v)).join();
    if (now === fitted) return;
    // The first pictures are taken at once, later ones when the page has stopped changing size.
    calmAt = fitted ? performance.now() / 1000 + 0.6 : 0;
    fitted = now;
    next = { width, height, view: fitView({ width, height, ...cover, tall }) };
    stale = true;
    if (!page || taking || SIDES.some((k) => next.view[k] > pictured[k] + 0.01)) return;
    // The pictures on show reach far enough, so the view can glide there at once. Sharper ones follow.
    Object.assign(glide, { from: shownNow(), at: performance.now() / 1000 });
    page = next;
    calmAt += 0.3;
    renderer.setSize(width, height, false);
    draw();
  }
  resize();

  // Touch
  const clock = () => performance.now() / 1000;
  const pointer = { x: 0, y: 0, at: -9 };
  const played = { graze: -9, flap: -9 };
  const swish = spring(6, 0.35);
  const locate = (e) => {
    box = host.getBoundingClientRect();
    pointer.x = ((e.clientX - box.left) / box.width) * 2 - 1;
    pointer.y = 1 - ((e.clientY - box.top) / box.height) * 2;
  };
  /** The direction the pointer looks in, as shares of the distance. */
  const aim = () => {
    const { l, r, t, b } = edges();
    return [l + ((pointer.x + 1) / 2) * (r - l), b + ((pointer.y + 1) / 2) * (t - b)];
  };
  /** Where the pointer meets the fields, or null above them. */
  const field = ([a, v]) => {
    const d = v < -0.05 ? (EYE_HEIGHT + eye.y - 0.15) / -v : 99;
    return d < 34 ? { x: eye.x + a * d, y: 0.15, z: -d, d } : null;
  };
  const look = { x: 0, y: 0, from: null, stay: false };
  const limit = (v) => Math.max(-1, Math.min(1, v));
  // Joints that a press can turn, in degrees
  const limbs = Object.fromEntries(['head', 'ehead', 'tail', 'fl', 'fr', 'hl', 'hr'].map((name) => [name, spring(11, 0.2)]));
  let part = null; // the one that is held
  /** What a press in this direction reaches: a thing, or else the ground. Neither of them in the sky. */
  function under([a, v]) {
    const grass = field([a, v]);
    const hit = stills.find(a, v, eye) ?? touchSun([a, v]);
    return { hit: hit && grass && grass.d < hit.distance - 0.7 ? null : hit, grass };
  }
  const listening = new AbortController();
  later(() => listening.abort());
  const on = (target, type, handler) => target.addEventListener(type, handler, { passive: true, signal: listening.signal });
  on(window, 'pointermove', (e) => {
    locate(e);
    if (Math.abs(pointer.y) <= 1) pointer.at = clock();
    if (look.from) {
      look.x = limit(look.from[2] - ((e.clientX - look.from[0]) / box.width) * 2.4);
      look.y = limit(look.from[3] + ((e.clientY - look.from[1]) / box.height) * 2.4);
      return;
    }
    const hand = jelly.held();
    if (!hand) return;
    const [a, v] = aim();
    const [x, y] = [eye.x - a * hand.z, EYE_HEIGHT + eye.y - v * hand.z];
    jelly.drag(x, y);
    // A held head, leg or tail also turns in its joint.
    if (part) limbs[part].to = Math.max(-26, Math.min(26, (/^(head|ehead)$/.test(part) ? y - hand.y : hand.x - x) * (part === 'tail' ? -30 : 34)));
  });
  on(stage, 'pointerdown', (e) => {
    if (e.button || e.target.closest('button, a, input, .jk-drop-sheet')) return;
    locate(e);
    const [a, v] = aim();
    const { hit, grass } = under([a, v]);
    if (!hit && !grass) {
      // The sky is out of reach. A drag there looks around.
      look.from = [e.clientX, e.clientY, look.x, look.y];
      return;
    }
    // On the ground, the spot under the pointer stays put while the view would move with the pointer.
    if (!hit) return jelly.press(null, grass, { x: 0, y: 1, z: 0 }, grass.d);
    const { one, distance } = hit;
    const name = hit.name === 'horns' ? 'head' : hit.name;
    jelly.press(one, { x: eye.x + a * distance, y: EYE_HEIGHT + eye.y + v * distance, z: -distance }, { x: 0, y: 0.2, z: 0.98 }, distance);
    if (one.name === EGRET) played.flap = clock();
    if (name in limbs) {
      part = name;
      limbs[part].v += part === 'head' ? -120 : 160;
    }
    // A poke in the side makes the egret jump.
    if (name === 'body') played.flap = clock() + 0.12;
    if (name === 'head') played.graze = clock() + 0.5;
  });
  const letGo = () => {
    jelly.release();
    if (part) limbs[part].to = 0;
    part = null;
    look.from = null;
  };
  for (const type of ['pointerup', 'pointercancel', 'blur']) on(window, type, letGo);
  on(document.documentElement, 'pointerleave', letGo);
  const tilt = createTilt(stage, listening.signal);
  const steady = { x: spring(9, 1), y: spring(9, 1) }; // follows the phone without shaking

  const DRIFTING = 3;
  const BITES = [1.4, 2.05, 2.7]; // seconds after the head starts to go down
  const born = clock();
  let before = born;
  let worked = -99; // when the valley was started again
  let made = new Set(); // the things that stand already
  const spin = { angle: 0, speed: DRIFTING, until: 0, follow: null }; // the sun: degrees, and degrees a second
  let sample = { frames: 0, time: 0, slow: 0 };

  /** Lowers the sharpness when frames are late, and gives up if that is not enough. */
  let watchSpeed = (dt) => {
    sample.frames++;
    sample.time += dt;
    if (sample.frames < 45) return;
    const rate = sample.frames / sample.time;
    sample = { frames: 0, time: 0, slow: rate < 48 ? sample.slow + 1 : 0 };
    if (sample.slow < 2) return;
    if (ratio > 0.75) {
      ratio = Math.max(0.75, ratio - 0.25);
      resize();
      sample.slow = 0;
    } else if (rate < 18 && sample.slow >= 4) {
      stop();
      onSlow();
    }
  };

  function draw() {
    if (!page) return;
    const now = clock();
    const gap = now - before;
    const dt = Math.min(0.05, gap);
    before = now;
    const t = now - born;
    const follow = 1 - Math.exp(-dt * 4);
    jelly.time.value = t;
    const age = now - worked;
    stills.build.value = age < MAKING ? age : 99;
    stills.backdrop.visible = age < MAKING;
    if (age < MAKING + 1) grow(age);
    if (glide.from) {
      const k = ease((now - glide.at) / 0.7);
      for (const side of ['side', 'top', 'bottom']) view[side] = glide.from[side] + (page.view[side] - glide.from[side]) * k;
      if (k === 1) glide.from = null;
    }

    const idle = now - pointer.at > 4;
    if (held) eye.x = eye.y = 0;
    else {
      const turned = tilt.read();
      const hand = turned || look.stay || look.from || idle ? [0, 0] : [pointer.x, limit(pointer.y)];
      if (!look.from && !look.stay) for (const k of ['x', 'y']) look[k] *= Math.exp(-dt * 2.5);
      const drift = turned ? 0 : idle && !look.from ? 1 : 0;
      const x = (turned ? steady.x.step(((steady.x.to = turned.x), dt)) : 0) + hand[0] + look.x + Math.sin(t * 0.35) * 0.4 * drift;
      const y = (turned ? steady.y.step(((steady.y.to = turned.y), dt)) : 0) + hand[1] + look.y + Math.sin(t * 0.27) * 0.25 * drift;
      const quick = turned || look.from ? 1 - Math.exp(-dt * 16) : follow;
      eye.x += (limit(x) * reach - eye.x) * quick;
      eye.y += (limit(y) * 0.6 - eye.y) * quick;
    }
    camera.position.set(eye.x, EYE_HEIGHT + eye.y, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    jelly.step(dt);
    for (const name in limbs) limbs[name].step(dt);
    const { x: leanX, z: leanZ, long } = jelly.things.get(BUFFALO);
    // Buffalo: puts its nose in the tuft, tears off a mouthful, and lifts its head to chew
    const since = Math.min((t % 15) - 4, now - played.graze > 7 ? 99 : now - played.graze) > 0 && now - played.graze < 7 ? now - played.graze : (t % 15) - 4;
    const graze = pulse(since, 1.1, 2, 1.1);
    const tear = BITES.reduce((n, at) => n + pulse(since - at, 0.1, 0.06, 0.3), 0);
    const chewing = since > 3.2 && since < 7;
    turn('head', -10 + Math.sin(t * 0.8) * 2.2 - 42 * graze + tear * 9 + (graze > 0.9 ? Math.sin(t * 9) * 2.2 : 0) + (chewing ? Math.sin(t * 11) * 1.3 : 0) + limbs.head.x);
    joints.head.g.position.set(joints.head.rest.o[0] + 7 * graze - tear * 4, 0, joints.head.rest.o[2] - 11 * graze);
    const grass = jelly.things.get('tuft');
    if (grass && age > MAKING) {
      // Every bite takes some blades. They grow back out of the ground, one after the other.
      const bitten = BITES.reduce((n, at) => n + ease((since - at) / 0.12), 0) / BITES.length;
      stills.grass.value = since < 0 ? 1 : Math.max(1 - bitten, ease((since - 4.6) / 5));
      if (tear > 0.5) grass.x.v -= 0.06;
    }
    turn('tail', Math.sin(t * 2.1) * 24 * (0.55 + 0.45 * Math.sin(t * 0.4)) + limbs.tail.x);
    for (const leg of ['fl', 'fr', 'hl', 'hr']) turn(leg, joints[leg].rest.r + limbs[leg].x);
    // Egret: flaps now and then, or when pressed. It stands on the buffalo, so it goes where that goes.
    const poked = now - played.flap;
    const flap = Math.max(pulse(poked, 0.35, 1.1, 0.6), pulse((t % 23) - 17, 0.35, 1, 0.6), flying);
    const wing = flap * (96 + 44 * Math.sin(t * 13));
    turn('wl', wing);
    turn('wr', -wing);
    turn('ehead', Math.sin(t * 1.3) * 5 - 16 * pulse((t % 7) - 5, 0.25, 0.1, 0.3) + limbs.ehead.x);
    turn('egret', 20 + 10 * Math.sin(t * 0.5));
    const up = ((perch.y - hoof) / (72 * scale)) ** 2;
    const [ex, ey, ez] = joints.egret.rest.o;
    const [rx, ry, rz] = jelly.rideOf(perch.x, hoof, perch.z);
    joints.egret.g.position.set(
      ex + (leanX.x * up + rx) / scale - flying * 90, ey - (leanZ.x * up + rz) / scale,
      ez + ry / scale + (long.x * (perch.y - hoof) - (leanX.x ** 2 + leanZ.x ** 2) * up * 0.67 / (72 * scale)) / scale + flap * 1.5 + pulse(poked, 0.16, 0.1, 0.4) * 9 + flying * 60
    );
    const hop = pulse(now - hopped, 0.1, 0.02, 0.22);
    joints.body.g.position.z = joints.body.rest.o[2] + hop * 3;

    smoke.scale.setScalar(1 + Math.sin(t * 0.9) * 0.02);
    smoke.rotation.y = Math.sin(t * 0.6) * 0.03;
    for (const c of clouds) c.g.position.x = c.x + Math.sin(t * 0.07 + c.i + 1) * c.distance * (tall ? 0.008 : 0.016);
    turnSun(now, dt);

    const over = now - pointer.at < 0.6 && field(aim());
    if (over) jelly.brush.at.value.lerp(over, 1 - Math.exp(-dt * 14));
    swish.to = over ? 1 : 0;
    jelly.brush.force.value = swish.step(dt);

    if (stale && !taking && now > calmAt) {
      // The old pictures stay up while the new ones are taken. Leaving the page stops it.
      takePictures().catch((error) => {
        if (!signal.aborted) throw error;
      });
    }
    scene.updateMatrixWorld();
    stills.follow();
    renderer.render(stills.cards, camera);
    if (gap < 0.5 && !taking && age > MAKING) watchSpeed(gap);
  }

  /** Lets things come up out of the ground when their turn comes, far ones first. The animals are last. */
  let flying = 0; // 1 while the egret is still on its way
  let hopped = -9;
  function grow(age) {
    for (const one of jelly.things.values()) {
      if (made.has(one)) continue;
      const far = Math.max(0, 1 + one.foot[2] / 60);
      const at = one.name === EGRET ? 0 : one.name === BUFFALO ? 3.1 : one.tall < 0 ? 0.5 + (one.id % 5) * 0.12 : 1.3 + far * 1.9 + (one.id % 7) * 0.05;
      if (one.name === EGRET || age < at) continue;
      made.add(one);
      jelly.grow(one);
      if (one.name === BUFFALO) jelly.shake(one.foot[0], one.foot[2], 0.5);
    }
    const bird = jelly.things.get(EGRET);
    flying = made.has(bird) && age > 4.5 ? 0 : 1 - ease((age - 3.3) / 1.1);
    if (age > 3.3 && !made.has(bird)) {
      made.add(bird);
      jelly.grow(bird);
    }
    if (age > MAKING) flying = 0;
  }
  function begin() {
    worked = clock();
    made = new Set();
    jelly.bury();
  }

  // The sun turns by itself all day. When the loading screen goes, it is at the same angle as the sun there.
  const face = await new THREE.TextureLoader().loadAsync(sunPicture);
  signal.throwIfAborted();
  const SUN = discRadius * 2.66; // its width with all its rays
  const sunThing = jelly.thing('sun', { foot: [disc.x, disc.y - SUN / 2, disc.z], tall: SUN, stiff: 1.6, speed: 4 });
  const sunTurn = uniform(0);
  const spinning = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 20, 20), (() => {
    const m = new THREE.MeshBasicNodeMaterial({
      fog: false, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor
    });
    const p = attribute('position', 'vec3');
    const [c, k] = [cos(sunTurn), sin(sunTurn)];
    const flat = vec2(p.x.mul(c).add(p.y.mul(k)), p.y.mul(c).sub(p.x.mul(k)));
    const slope = vec3(flat.mul(1.1), 1).normalize();
    const { place, light } = jelly.shape(vec3(flat.mul(SUN), 0).add(vec3(...disc.toArray())), float(sunThing.id), vec4(...sunThing.foot, 1 / SUN), slope);
    const stands = place.toVar();
    const dent = jelly.bend(stands, float(sunThing.id), float(1));
    m.positionNode = stands.add(dent.move);
    const seen = texture(face, uv());
    m.colorNode = vec4(seen.rgb.mul(seen.a).mul(jelly.tinted(dent.light.add(light)).toVarying()), seen.a);
    return m;
  })());
  Object.assign(spinning, { renderOrder: -105, frustumCulled: false });
  stills.cards.add(spinning);
  function turnSun(now, dt) {
    const goal = now < spin.until ? spin.speed : DRIFTING;
    spin.speed += (goal - spin.speed) * (1 - Math.exp(-dt * 1.6));
    spin.angle = (spin.angle + spin.speed * dt) % 360;
    sunTurn.value = (spin.angle * Math.PI) / 180;
    spin.follow?.(spin.angle);
  }
  function touchSun([a, v]) {
    const [x, y] = [(eye.x - disc.x) / -disc.z + a, (EYE_HEIGHT + eye.y - disc.y) / -disc.z + v];
    return Math.hypot(x, y) * -disc.z < SUN * 0.43 ? { one: sunThing, name: 'sun', distance: -disc.z } : null;
  }

  later(() => renderer.setAnimationLoop(null));
  function start() {
    before = clock();
    renderer.setAnimationLoop(draw);
  }
  function stop() {
    renderer.setAnimationLoop(null);
  }
  // Build the shaders in the background before the first frame.
  await breathe();
  camera.updateProjectionMatrix();
  const proof = new THREE.RenderTarget(8, 8, { samples: 4, type: THREE.HalfFloatType });
  renderer.setRenderTarget(proof);
  await renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  proof.dispose();
  await breathe();
  await takePictures();
  await renderer.compileAsync(stills.cards, camera);
  await breathe();

  if (import.meta.env.DEV) {
    window.__valley = {
      draw,
      renderer, stop, start, stills, layers, jelly, eye, joints,
      hold(on) { held = on; },
      heightAt, view,
      /** The name of the thing at a place in the window, 'ground', or 'sky' */
      at(clientX, clientY) {
        const was = { ...pointer };
        locate({ clientX, clientY });
        const { hit, grass } = under(aim());
        Object.assign(pointer, was);
        return hit ? hit.one.name : grass ? 'ground' : 'sky';
      },
      eating: () => (clock() - born) % 15 > 3.9 && (clock() - born) % 15 < 4.3, arriving: () => clock() - worked < MAKING + 1, api: () => api, clock,
      sharpness(r) { ratio = r; watchSpeed = () => {}; resize(); },
      /** Milliseconds for one frame, with the graphics card emptied before and after. */
      async cost(n = 40) {
        stop();
        const done = () => renderer.backend.device.queue.onSubmittedWorkDone();
        for (let i = 0; i < 3; i++) draw();
        await done();
        const from = performance.now();
        for (let i = 0; i < n; i++) draw();
        await done();
        return (performance.now() - from) / n;
      }
    };
  }

  const api = {
    draw,
    start,
    stop,
    resize,
    /**
     * Makes the valley, stitch by stitch, behind the sun of the loading screen. Call it when `angle` degrees is where
     * that sun is now, turning `speed` degrees a second. The canvas then shows just what the loading screen shows.
     */
    arrive({ angle, speed, top, whole, follow }) {
      const { page: paper } = stills;
      paper.top.value = top;
      paper.height.value = box.height;
      paper.whole.value = whole;
      begin();
      Object.assign(spin, { angle, speed, until: clock() + 0.45, follow });
      start();
    },
    /** Lets a drag on the sky turn the view and stay there. */
    explore(on) {
      look.stay = on;
    },
    /** Resolves when the graphics card has caught up and frames come on time. */
    async settled() {
      let [last, good] = [performance.now(), 0];
      for (let i = 0; i < 40 && good < 4; i++) {
        draw();
        await frame();
        const now = performance.now();
        good = now - last < 24 ? good + 1 : 0;
        last = now;
      }
    },
    /** Keeps the view still and straight ahead. */
    hold(on) {
      held = on;
      if (!on) spin.follow = null;
    },
    /** Takes everything away and crochets it again, stitch by stitch. */
    remake() { begin(); }
  };
  return api;
}
