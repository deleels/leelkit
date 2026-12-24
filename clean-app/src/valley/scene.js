// The crocheted valley on the home page. All sizes in the data are in mm, with z up.
import * as THREE from 'three/webgpu';
import { createMaterials } from './materials.js';
import { createCloseup, HERD } from './closeup.js';
import { createStills } from './stills.js';

const rootTurn = -Math.PI / 2;
/** How high the viewer's eyes are above the nearest field. One unit is 100 mm. */
const EYE_HEIGHT = 4.5;
/** The hills stand on a line this far below eye level, as a share of the distance. */
const HILL_LINE = 0.06;
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const pulse = (t, up, hold, down) => ease(t / up) * (1 - ease((t - up - hold) / down));

/** A weight on a spring. `speed` is how fast it swings, `damping` how soon it settles. */
function spring(speed, damping) {
  return {
    x: 0, v: 0, to: 0,
    step(dt) {
      const n = Math.max(1, Math.ceil(dt / 0.008));
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        this.v += ((this.to - this.x) * speed * speed - 2 * damping * speed * this.v) * h;
        this.x += this.v * h;
      }
      return this.x;
    }
  };
}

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

/** Puts the same list of numbers from many pieces end to end. */
function joined(lists) {
  const all = new lists[0].constructor(lists.reduce((n, l) => n + l.length, 0));
  let at = 0;
  for (const l of lists) {
    all.set(l, at);
    at += l.length;
  }
  return all;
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

/**
 * Draws the valley on a canvas and keeps it moving.
 *
 * @param stage     the element the pointer moves over. It holds the canvas and the page's own controls.
 * @param tall      true for the upright valley made for phones
 * @param covered   how many pixels at the top and bottom of the canvas other things cover
 * @param onSlow    called once if this device cannot keep up
 */
export async function createValley({ canvas, stage, url, tall, covered, onSlow, signal }) {
  const data = await prepare(url, signal);
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false });
  // What reaches the canvas is in screen colours already. That saves a full-size copy of every frame.
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  await renderer.init();
  if (signal.aborted) {
    renderer.dispose();
    throw new DOMException('Left the page', 'AbortError');
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const materials = createMaterials({ spread: tall ? 0.27 : 0.58, ids: data.ids, heights: data.charts, rows: data.rows, ranges: data.ranges, sun: data.sun, yarn: data.yarn, joints: Object.keys(data.joints).length });
  const { build, time, press, brush } = materials.uniforms;

  // Groups that move by themselves
  const scene = new THREE.Scene();
  scene.matrixWorldAutoUpdate = false; // Two renders make one frame, and one update is enough for both.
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
    // Everything that keeps still. It leaves the scene while its pictures are up.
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
  const trees = data.trees.map((matrix, i) => ({
    g: (nodes[`tree${i + 1}`] = group(null, group(matrix, rest))),
    x: spring(5 + (i % 4) * 1.3, 0.09), y: spring(5.4 + (i % 3) * 1.4, 0.09), squash: spring(15, 0.13), i
  }));

  // Fabric and fuzz
  const touchable = [];
  const everything = [];
  const parts = {};
  // Keeps every mesh under the node it belongs to. Animals are never pictured.
  const keep = (mesh, node, kind, sheet) => {
    everything.push(mesh);
    (parts[kind === 'plants' ? `plants${sheet}` : kind ?? node] ??= []).push(mesh);
  };
  const cloth = ({ index, position, normal, M, K, joint }, material) => {
    const g = new THREE.BufferGeometry();
    for (const [name, values, size] of [['position', position, 3], ['normal', normal, 3], ['aM', M, 4], ['aK', K, 4], ['aJ', joint, 1]]) {
      if (values) g.setAttribute(name, new THREE.BufferAttribute(values, size));
    }
    g.setIndex(new THREE.BufferAttribute(index, 1));
    return new THREE.Mesh(g, material);
  };
  const blades = {};
  const herd = []; // the pieces of the animals, only used to find what the pointer is on
  const { live } = materials;
  for (const piece of data.pieces) {
    const { node, kind, sheet, fibres } = piece;
    const still = nodes[node];
    const mesh = cloth(piece, node === 'sky' ? materials.air : materials.fabric);
    mesh.userData.who = still ? node : /^(egret|ehead|wl|wr)$/.test(node) ? 'egret' : 'buffalo';
    if (node !== 'sky') touchable.push(mesh);
    (still ?? joints[node].g).add(mesh);
    if (!still) {
      mesh.visible = mesh.matrixAutoUpdate = false;
      herd.push(mesh);
      continue;
    }
    mesh.receiveShadow = true;
    mesh.castShadow = !/cloud|smoke|sky|sun|range|foothills|volcano|grove/.test(node);
    keep(mesh, node, kind, sheet);
    if (piece.blades) blades[`plants${sheet}`] = piece.blades;
    if (!fibres) continue;
    const fuzz = instanced(FIBRE, fibres, materials.fibre);
    still.add(fuzz);
    keep(fuzz, node, kind, sheet);
  }
  const shapes = { near: stitchShape(false), far: stitchShape(true) };
  for (const { node, kind, sheet, far, arrays } of data.stitches) {
    if (!nodes[node]) continue;
    const mesh = instanced(far ? shapes.far : shapes.near, arrays, materials.stitch);
    mesh.renderOrder = -1;
    nodes[node].add(mesh);
    keep(mesh, node, kind, sheet);
  }

  // The animals: one mesh each for cloth, stitches, fibres and beads. Every corner knows which joint it hangs on.
  const order = Object.keys(joints);
  const number = (node, count) => new Float32Array(count).fill(order.indexOf(node));
  const alive = (mesh) => {
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    scene.add(mesh);
    keep(mesh, 'animals');
    return mesh;
  };
  const body = data.pieces.filter((p) => !nodes[p.node]);
  const starts = [];
  body.reduce((n, p, i) => (starts[i] = n) + p.position.length / 3, 0);
  const gather = (get) => joined(body.map(get));
  alive(cloth({
    index: gather((p, i) => p.index.map((v) => v + starts[i])),
    position: gather((p) => p.position), normal: gather((p) => p.normal), M: gather((p) => p.M), K: gather((p) => p.K),
    joint: gather((p) => number(p.node, p.position.length / 3))
  }, live.fabric)).castShadow = true;
  // What grows on the far side of an animal is never seen, so it is left out. Wings turn too far for that.
  root.updateMatrixWorld(true);
  const facing = ({ node, arrays }) => {
    if (/^w[lr]$/.test(node)) return { node, arrays };
    const { matrixWorld } = joints[node].g;
    const [at, normal] = [new THREE.Vector3(), new THREE.Vector3()];
    const [[, place, step]] = arrays;
    const [, normals, wide] = arrays.find(([name]) => name === 'hN' || name === 'sN');
    const seen = Uint8Array.from({ length: place.length / step }, (_, i) => {
      at.fromArray(place, i * step).applyMatrix4(matrixWorld);
      normal.fromArray(normals, i * wide).transformDirection(matrixWorld);
      at.set(-at.x, EYE_HEIGHT - at.y, -at.z).normalize();
      return normal.dot(at) > -0.4 ? 1 : 0;
    });
    return { node, arrays: arrays.map(([name, values, size]) => [name, values.filter((_, i) => seen[Math.floor(i / size)]), size]) };
  };
  const together = (shape, all, material) => {
    if (!all.length) return null;
    const groups = all.map(facing);
    const arrays = groups[0].arrays.map(([name, , size], k) => [name, joined(groups.map((g) => g.arrays[k][1])), size]);
    const joint = joined(groups.map(({ node, arrays: [[, first, size]] }) => number(node, first.length / size)));
    return alive(instanced(shape, [...arrays, ['aJ', joint, 1]], material));
  };
  together(FIBRE, body.filter((p) => p.fibres).map(({ node, fibres }) => ({ node, arrays: fibres })), live.fibre);
  for (const far of [false, true]) {
    const mesh = together(far ? shapes.far : shapes.near, data.stitches.filter((g) => !nodes[g.node] && !!g.far === far), live.stitch);
    if (mesh) mesh.renderOrder = -1;
  }

  // Eyes with a bright glint, and nostrils
  const beads = { position: [], normal: [], middle: [], colour: [], aJ: [], index: [] };
  const bead = (who, hex, x, y, z, radius) => {
    const ball = new THREE.SphereGeometry(radius, 20, 14);
    const colour = new THREE.Color(hex);
    const from = beads.aJ.length;
    const { position, normal } = ball.attributes;
    for (let i = 0; i < position.count; i++) {
      beads.position.push(position.getX(i) + x, position.getY(i) + y, position.getZ(i) + z);
      beads.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      beads.middle.push(x, y, z, who === 'ehead' ? 0.98 : 0.86);
      beads.colour.push(colour.r, colour.g, colour.b, hex === '#ffffff' ? 0.6 : 0.08);
      beads.aJ.push(order.indexOf(who));
    }
    for (const i of ball.index.array) beads.index.push(from + i);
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
  const eyes = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['middle', 4], ['colour', 4], ['aJ', 1]]) {
    eyes.setAttribute(name, new THREE.Float32BufferAttribute(beads[name], size));
  }
  eyes.setIndex(beads.index);
  alive(new THREE.Mesh(eyes, live.bead)).receiveShadow = false;

  // Light and sky
  materials.sky(scene);
  const painted = scene.backgroundNode;
  scene.add(new THREE.HemisphereLight('#ffeadf', '#9a7ba6', 1.9));
  // The sun is behind the hills, so shadows fall towards the viewer. A weaker light in front keeps faces readable.
  const front = new THREE.DirectionalLight('#ffe9d6', 1.25);
  front.position.set(-6, 7, 8);
  scene.add(front);
  const sun = new THREE.DirectionalLight('#ffd59a', 2.5);
  sun.target.position.set(0, 0, -19);
  sun.position.set(-9, 13, -32);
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

  // Everything still is pictured once. Nearer layers come later and cover the ones before.
  const ground = parts.land;
  const wholeGround = ground.filter((m) => !m.geometry.attributes.hP);
  // The bottom of a far layer hides behind nearer ones, so it is left out. Shares of the distance, 0 is eye level.
  const FLOOR = { sky: -0.05, sun: -0.05, range_far: -0.06, range: -0.105, volcano: -0.115, foothills: -0.125 };
  const away = (g) => -g.getWorldPosition(new THREE.Vector3()).z;
  scene.updateMatrixWorld();
  const layers = Object.keys(parts).filter((name) => !['land', 'animals'].includes(name)).map((name) => {
    const tree = /^(tree|hut|flowers|plants)/.test(name);
    const moves = /^(tree|hut)/.test(name) || name === 'smoke' || name.startsWith('cloud');
    const distance = away(nodes[name] ?? nodes.land);
    return {
      name, meshes: parts[name], distance, room: moves, solid: tree, many: name === 'flowers', blades: blades[name], floor: FLOOR[name],
      over: name === 'grove', anchor: [0, EYE_HEIGHT, -distance],
      // Banks hide the foot of a tree, and the rim of the volcano hides the first puff of smoke.
      // The volcano stands with its foot in front of the hills beside it.
      behind: tree || name === 'grove' ? wholeGround : name === 'smoke' ? parts.volcano.slice(0, 1) : name === 'foothills' ? parts.volcano : undefined
    };
  }).sort((a, b) => b.distance - a.distance);
  // Nearer hills hide the lower part of the ones behind them.
  const hills = layers.filter((l) => /^(range|volcano|foothills)/.test(l.name));
  for (const l of layers) {
    if (l.name !== 'sky' && l.name !== 'grove' && !hills.includes(l)) continue;
    l.hiddenBy = hills.filter((h) => h.distance < l.distance && !(l.name === 'volcano' && h.name === 'foothills'));
  }
  const stills = createStills({ renderer, scene, materials, layers, land: ground, everything, light: sun, eyeHeight: EYE_HEIGHT });
  const closeup = createCloseup({ renderer, camera, edges });
  stills.cards.add(closeup.card);
  scene.traverse((o) => o.isLight && o.layers.enableAll());
  let taking = false;
  let stale = true; // the pictures no longer fit the page
  let calmAt = 0; // when to take them
  const showing = { stills: null };

  /** Shows either the pictures with the moving parts, or every real stitch. */
  function show(pictures) {
    if (showing.stills === pictures) return;
    showing.stills = pictures;
    stills.cards.visible = pictures;
    for (const m of everything) m.visible = true;
    // The crocheted sky covers all of the painted one.
    scene.backgroundNode = pictures ? null : painted;
    for (const m of parts.animals) m.layers.set(pictures ? HERD : 0);
    if (pictures) {
      rest.removeFromParent();
      closeup.forget();
    } else root.add(rest);
    sun.shadow.needsUpdate = true;
  }

  function drawReal() {
    renderer.setRenderTarget(closeup.whole());
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
  }

  async function takePictures() {
    let from = performance.now();
    const pause = async () => {
      if (performance.now() - from < 8) return;
      await breathe();
      signal.throwIfAborted();
      from = performance.now();
    };
    taking = true;
    stale = false; // A change of size while this runs makes them stale again.
    show(false);
    for (const c of clouds) c.g.position.x = c.x;
    for (const q of trees) {
      q.g.rotation.set(0, 0, 0);
      q.g.scale.set(1, 1, 1);
    }
    smoke.scale.setScalar(1);
    smoke.rotation.y = 0;
    for (const l of layers) {
      if (l.room) l.anchor = nodes[l.name].getWorldPosition(new THREE.Vector3()).toArray();
    }
    const casting = parts.animals.filter((m) => m.castShadow);
    for (const m of casting) m.castShadow = false;
    build.value = 9;
    press.depth.value = brush.force.value = 0;
    scene.updateMatrixWorld();
    await pause();
    const box = new THREE.Box3();
    for (const m of herd) box.expandByObject(m);
    stills.lightAnimals(box);
    // Everywhere a head, a tail or a wing can reach
    const reached = box.clone();
    for (const [head, tail, wing] of [[-37, -24, 45], [-7, 24, 90], [-10, 0, 140]]) {
      turn('head', head);
      turn('tail', tail);
      turn('wl', wing);
      turn('wr', -wing);
      buffalo.updateMatrixWorld();
      for (const m of herd) reached.expandByObject(m);
      await pause();
    }
    closeup.fit(reached.expandByScalar(0.2), [reach, 0.6]);
    // One plain frame puts every shadow except the animals' in the shadow map.
    sun.shadow.needsUpdate = true;
    const shot = { view: { ...view }, sway: [reach, 0.6, FOCUS], pixels: (box0.width / 2 / view.side) * ratio, pause };
    drawReal();
    await pause();
    await stills.take(shot);
    for (const m of casting) m.castShadow = true;
    showing.stills = null;
    taking = false;
    before = clock(); // The pause was for the pictures, not a slow frame.
    sample = { frames: 0, time: 0, slow: 0 };
  }

  let ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  let box = canvas.getBoundingClientRect();
  let box0 = box;
  let fitted = '';
  function resize() {
    box = canvas.getBoundingClientRect();
    const { width, height } = box;
    if (!width || !height) return;
    const { top, bottom } = covered();
    const now = [width, height, ratio, top, bottom].map((v) => Math.round(v * 4)).join();
    if (now === fitted) return;
    // The first pictures are taken at once, later ones when the page has stopped changing size.
    calmAt = fitted ? performance.now() / 1000 + 0.25 : 0;
    fitted = now;
    box0 = box;
    stale = true;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    // The foot of the hills sits between the text and the drop sheet, with most of that space given to the fields.
    const free = Math.max(height * 0.3, height - top - bottom);
    const horizon = top + free * (tall ? 0.33 : 0.42);
    // Wide enough to fill the page, and never so wide that the near end of the fields shows.
    const zoom = Math.max((tall ? 1.9 : 0.86) * width, 1.5 * free, (height - horizon) / (tall ? 0.75 : 0.62));
    Object.assign(view, { side: width / 2 / zoom, top: horizon / zoom - HILL_LINE, bottom: (height - horizon) / zoom + HILL_LINE });
    for (const c of clouds) c.x = c.share * 2 * view.side * c.distance;
  }
  resize();

  // Touch
  const clock = () => performance.now() / 1000;
  const pointer = { x: 0, y: 0, at: -9 };
  const played = { graze: -9, flap: -9 };
  const dent = spring(13, 0.16);
  const swish = spring(6, 0.35);
  const ray = new THREE.Raycaster();
  const spot = new THREE.Vector3();
  const meadow = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.15);
  const locate = (e) => {
    box = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - box.left) / box.width) * 2 - 1;
    pointer.y = 1 - ((e.clientY - box.top) / box.height) * 2;
  };
  const listening = new AbortController();
  const on = (target, type, handler) => target.addEventListener(type, handler, { passive: true, signal: listening.signal });
  on(window, 'pointermove', (e) => {
    locate(e);
    if (Math.abs(pointer.y) <= 1) pointer.at = clock();
  });
  on(stage, 'pointerdown', (e) => {
    if (e.button || e.target.closest('button, a, input, .jk-drop-sheet')) return;
    locate(e);
    ray.setFromCamera(new THREE.Vector2(pointer.x, pointer.y), camera);
    const hit = ray.intersectObjects(touchable, false)[0];
    if (!hit) return;
    press.at.value.copy(hit.point);
    press.normal.value.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
    dent.x = dent.v = 0;
    const size = Math.max(1, hit.distance / 9);
    press.size.value = size;
    dent.to = 0.27 * size;
    const who = hit.object.userData.who;
    pressed = who !== 'buffalo' && who !== 'egret';
    if (who === 'buffalo') played.graze = clock();
    if (who === 'egret') played.flap = clock();
    const tree = trees[Number(/^tree(\d+)/.exec(who)?.[1]) - 1];
    if (tree) {
      tree.y.v += ray.ray.direction.x * 1.8 + (pointer.x > 0 ? 0.54 : -0.54);
      tree.x.v += 0.5;
      tree.squash.v -= 1.5;
    }
  });
  for (const type of ['pointerup', 'pointercancel', 'blur']) on(window, type, () => { dent.to = 0; });
  on(document.documentElement, 'pointerleave', () => { dent.to = 0; });

  const born = clock();
  let before = born;
  let worked = -99;
  let pressed = false; // something still is being pressed, so its real stitches are needed
  let frames = 0;
  let forced = null; // for measuring only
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
    if (taking) return;
    const now = clock();
    const gap = now - before;
    const dt = Math.min(0.05, gap);
    before = now;
    const t = now - born;
    const follow = 1 - Math.exp(-dt * 4);
    time.value = t;
    build.value = now - worked < 7 ? (now - worked) / 6.6 : 9;

    const idle = now - pointer.at > 4;
    eye.x += ((idle ? Math.sin(t * 0.35) * 0.55 : pointer.x) * reach - eye.x) * follow;
    eye.y += ((idle ? Math.sin(t * 0.27) * 0.3 : Math.max(-1, Math.min(1, pointer.y))) * 0.6 - eye.y) * follow;
    camera.position.set(eye.x, EYE_HEIGHT + eye.y, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    // Buffalo: grazes now and then, or when pressed
    const graze = Math.max(pulse((t % 16) - 4, 1.6, 3, 1.8), pulse(now - played.graze, 1.2, 1.6, 1.4));
    turn('head', -10 + Math.sin(t * 0.8) * 2.2 - 24 * graze + (graze > 0.5 ? Math.sin(t * 7) * 1.4 * graze : 0));
    turn('tail', Math.sin(t * 2.1) * 24 * (0.55 + 0.45 * Math.sin(t * 0.4)));
    // Egret: flaps now and then, or when pressed
    const flap = Math.max(pulse(now - played.flap, 0.35, 1.5, 0.6), pulse((t % 23) - 17, 0.35, 1, 0.6));
    const wing = flap * (96 + 44 * Math.sin(t * 13));
    turn('wl', wing);
    turn('wr', -wing);
    turn('ehead', Math.sin(t * 1.3) * 5 - 16 * pulse((t % 7) - 5, 0.25, 0.1, 0.3));
    turn('egret', 20 + 10 * Math.sin(t * 0.5));
    joints.egret.g.position.z = joints.egret.rest.o[2] + flap * 1.5;

    smoke.scale.setScalar(1 + Math.sin(t * 0.9) * 0.02);
    smoke.rotation.y = Math.sin(t * 0.6) * 0.03;
    for (const c of clouds) c.g.position.x = c.x + Math.sin(t * 0.07 + c.i + 1) * c.distance * (tall ? 0.008 : 0.016);
    for (const q of trees) {
      q.x.to = Math.sin(t * 0.7 + q.i) * 0.008;
      q.y.to = Math.sin(t * 0.9 + q.i * 1.7) * 0.018;
      q.g.rotation.set(q.x.step(dt), q.y.step(dt), 0);
      const z = 1 + Math.max(-0.2, Math.min(0.2, q.squash.step(dt)));
      q.g.scale.set(1 / Math.sqrt(z), 1 / Math.sqrt(z), z);
    }

    press.depth.value = dent.step(dt);
    ray.setFromCamera(new THREE.Vector2(pointer.x, pointer.y), camera);
    const over = now - pointer.at < 0.6 && ray.ray.intersectPlane(meadow, spot);
    if (over) brush.at.value.lerp(over, 1 - Math.exp(-dt * 14));
    swish.to = over ? 1 : 0;
    brush.force.value = swish.step(dt);

    const settled = 0.012 * press.size.value; // too little to see
    if (pressed && !dent.to && Math.abs(dent.x) < settled && Math.abs(dent.v) < settled * 8) pressed = false;
    const real = forced ?? (pressed || now - worked < 7.2);
    if (!real && stale && now > calmAt) {
      // The last frame stays up while the pictures are taken. Leaving the page stops it.
      takePictures().catch((error) => {
        if (!signal.aborted) throw error;
      });
      return;
    }
    show(!real && !stale);
    if (showing.stills) {
      for (const l of layers) {
        if (!l.move || l.name === 'hut') continue;
        const g = nodes[l.name];
        if (l.name === 'smoke') l.move.set(0, -smoke.rotation.y, smoke.scale.x, smoke.scale.x);
        else if (l.name.startsWith('tree')) l.move.set(0, -g.rotation.y, g.scale.x, g.scale.z);
        else l.move.x = g.position.x / 100 - l.anchor[0];
      }
    }
    scene.updateMatrixWorld();
    order.forEach((name, i) => materials.uniforms.joints.array[i].copy(joints[name].g.matrixWorld));
    // With the pictures up only the animals cast shadows, on themselves and then on the ground.
    const turnOf = frames++ % (showing.stills ? 6 : 5);
    if (turnOf === 0) sun.shadow.needsUpdate = true;
    if (turnOf === 3) stills.shadeAgain();
    if (showing.stills) {
      closeup.drawHerd(scene);
      renderer.render(scene, camera);
    } else {
      drawReal();
      closeup.show();
    }
    // Real stitches only show for a moment, so their speed does not count.
    if (showing.stills && gap < 0.5) watchSpeed(gap);
  }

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
  renderer.setRenderTarget(closeup.whole());
  await renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  await breathe();
  await takePictures();
  show(true);
  await renderer.compileAsync(scene, camera);
  await breathe();

  if (import.meta.env.DEV) {
    window.__valley = {
      renderer, stop, start, stills, layers, showing, closeup,
      real(on) { forced = on; },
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

  return {
    draw,
    start,
    stop,
    resize,
    /** Takes everything away and crochets it again, stitch by stitch. */
    remake() { worked = clock(); },
    destroy() {
      stop();
      listening.abort();
      scene.traverse((o) => o.geometry?.dispose());
      stills.dispose();
      closeup.dispose();
      materials.dispose();
      renderer.dispose();
    }
  };
}
