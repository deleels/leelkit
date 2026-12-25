// The crocheted valley on the home page. All sizes in the data are in mm, with z up.
import * as THREE from 'three/webgpu';
import { attribute, cos, float, sin, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { createMaterials } from './materials.js';
import { createJelly, spring } from './jelly.js';
import { dip } from './dyes.js';
import { createHerd } from './herd.js';
import { createLick, LICK, TONGUE, tongueRows } from './lick.js';
import { BITES, createMouthful, GROWS, mealAt } from './meal.js';
import { createNeck, neckRows, SHOULDER } from './neck.js';
import { ValleyRenderer } from './renderer.js';
import { createLight, createStitches, EYE_HEIGHT, FIBRE } from './stitches.js';
import { LIVE_FILM } from './darkroom.js';
import { createStills, MAKING } from './stills.js';
import { createTilt } from './tilt.js';
import { arrival, eyeRoom, fitView, FRONT, widest } from './view.js';
import sunPicture from '../assets/valley/sun.webp';

/** The width of one point of the shadows, in units of 100 mm */
const TEXEL = 0.0186;
/** How fast a change of size goes */
const GLIDE = 7.5;
/** When the egret comes flying, in seconds after the start, and how long it takes to the back of the buffalo */
const FLIGHT = { from: 3.6, long: 2.8 };
const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const pulse = (t, up, hold, down) => ease(t / up) * (1 - ease((t - up - hold) / down));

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
 * @param card      a promise of the graphics device, or of nothing to draw with WebGL
 * @param stitches  a promise of the stitches of the animals and the nets of the pictures
 * @param pictures  a promise of the pictures the studio made
 * @param tall      true for the upright valley made for phones
 * @param aimAt     gives the place for the picture inside the box of the canvas: `left`, `top`, `width`, `height`, how many
 *                  pixels at its top and bottom other things cover, its lower edge, whether it `glides` there, and whether
 *                  it is the `whole` window
 * @param onMove    called for every frame in which the picture moves to another place
 * @param onSlow    called once if this device cannot keep up
 * @param onVisit   called with true when the buffalo comes to the window and needs all of it, and with false when it leaves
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

/** `later` takes the steps that give everything back. They run when the visitor leaves, also if that is during the work: `until` stops waiting for it then. */
async function makeValley({ canvas, stage, card, stitches: preparing, pictures: picturing, tall, aimAt, onMove = () => {}, onSlow, onVisit = () => {}, signal }, later) {
  const left = new Promise((_, reject) => { signal.addEventListener('abort', () => reject(signal.reason), { once: true }); });
  left.catch(() => {});
  const until = async (work) => {
    signal.throwIfAborted();
    const result = await Promise.race([work, left]);
    signal.throwIfAborted();
    return result;
  };
  const host = canvas.closest('.jk-painting');
  const handheld = matchMedia('(pointer: coarse)').matches;
  const sunny = new THREE.TextureLoader().loadAsync(sunPicture);
  sunny.catch(() => {});
  const renderer = new ValleyRenderer({ canvas, antialias: false, depth: false, device: await until(card) });
  later(() => renderer.dispose());
  // What reaches the canvas is in screen colours already. That saves a full-size copy of every frame.
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(new THREE.Color().setRGB(0.98, 0.76, 0.64, THREE.LinearSRGBColorSpace), 1); // only seen while the valley is crocheted again
  // The graphics card starts up while the worker unpacks the stitches.
  const [{ nets, ...data }, pictures] = await until(Promise.all([preparing, picturing, renderer.init()]));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  // The neck has rows of its own, after those of all other things.
  const neckChart = data.charts.length;
  const bodyChart = (() => {
    const coat = data.ids.indexOf('buffalo_p2');
    const { M, K } = data.pieces.find((piece) => piece.node === 'body');
    for (let i = 0; i < K.length; i += 4) if (K[i] === coat) return M[i + 3];
    throw new Error('The body of the buffalo has no yarn');
  })();
  const tongueChart = neckChart + 1;
  data.ids.push(TONGUE.name);
  data.ranges.push(TONGUE.range);
  const materials = createMaterials({ spread: tall ? 0.27 : 0.58, ids: data.ids, heights: [...data.charts, data.charts[bodyChart], TONGUE.high], rows: Uint16Array.from([...data.rows, ...neckRows(data.rows, bodyChart, data.charts[bodyChart]), ...tongueRows()]), ranges: data.ranges, sun: data.sun, yarn: data.yarn, worn: data.ids.filter((id) => /^(buffalo|egret|rice|tongue)/.test(id)) });
  later(() => materials.dispose());
  const jelly = createJelly({ eyeHeight: EYE_HEIGHT });
  for (const { name, ...about } of nets.jelly) jelly.thing(name, about);

  // The animals are real stitches. Groups in them move by themselves.
  const { scene, root, buffalo, joints, parts, everything, shapes, eyes, nose, turn, part, dispose } = createStitches({ data, materials });
  later(dispose);
  const nodes = {};
  const clouds = nets.clouds.map((cloud, i) => {
    const g = nodes[`cloud${i}`] = new THREE.Group();
    g.scale.setScalar(cloud.size);
    root.add(g);
    return { ...cloud, g, x: 0, i };
  });
  const strands = (() => {
    const { hD, hC } = parts.body.find((m) => m.geometry.attributes.hP).geometry.attributes;
    const some = Array.from({ length: 2000 }, (_, i) => Math.floor((i * hD.count) / 2000));
    return { long: some.map((i) => Math.hypot(hD.getX(i), hD.getY(i), hD.getZ(i))), bright: some.map((i) => hC.getX(i)) };
  })();
  const headChart = parts.head.find((m) => m.geometry.attributes.aM).geometry.attributes.aM.getW(0);
  // A stitch is a few pixels wide on a phone, so a simple one looks the same there and is drawn faster.
  const herd = createHerd({ scene, everything, materials, simple: handheld ? [shapes.near, shapes.far] : [] });
  const inBird = new Set();
  joints.egret.g.traverse((node) => inBird.add(node));
  const neck = createNeck({ materials, chart: neckChart, part, strands, shapes: { stitch: handheld ? shapes.far : shapes.near, fibre: FIBRE }, woolly: handheld ? 0.5 : 1, high: data.charts[bodyChart] });
  for (const m of neck.meshes) {
    joints.body.g.add(m);
    everything.push(m);
  }

  const mouthful = createMouthful({ joint: joints.head.g, material: materials.fabric, yarn: part('rice'), rows: headChart });
  everything.push(...mouthful.meshes);
  later(() => mouthful.dispose());
  // Light and sky
  scene.updateMatrixWorld();
  const disc = new THREE.Vector3(...nets.sun.at);
  const { sunAt, plume } = nets;
  materials.haze(scene, sunAt);
  const sun = createLight(scene, 1);
  scene.updateMatrixWorld();

  // The eye moves with the pointer. Things at FOCUS keep their place on the page, nearer things slide past them.
  const FOCUS = 32;
  const [reach, rise] = eyeRoom(tall);
  const front = Math.max(FRONT, EYE_HEIGHT / -nets.field.b); // how far away the ground or its picture ends
  const eye = { x: 0, y: 0 };
  let held = false; // keeps the eye in the middle
  // The edges of the view, as shares of the distance. The horizon is 0.
  const view = { side: 0.58, mid: 0, top: 0.36, bottom: 0.27 };
  const edges = () => {
    const [x, y] = [eye.x / FOCUS, eye.y / FOCUS];
    return { l: view.mid - view.side - x, r: view.mid + view.side - x, t: view.top - y, b: -view.bottom - y };
  };
  const camera = new THREE.PerspectiveCamera();
  camera.updateProjectionMatrix = function () {
    const { l, r, t, b } = edges();
    Object.assign(this, { near: 1, far: 260 });
    this.projectionMatrix.makePerspective(l, r, t, b, 1, 260, this.coordinateSystem, this.reversedDepth);
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  };

  const away = (g) => -g.getWorldPosition(new THREE.Vector3()).z;
  const [BUFFALO, EGRET] = ['buffalo', 'egret'];
  const REACH = 260; // how far the head can be pulled, in mm
  const stood = buffalo.getWorldPosition(new THREE.Vector3());
  const hoof = stood.y + 2 * data.base[0] * 0.01; // where its feet are
  const scale = data.base[0] * 0.01; // the size of one mm of the animals
  const herdAway = away(buffalo);
  const perch = joints.egret.g.getWorldPosition(new THREE.Vector3());
  {
    // The shadows of the animals fall on the animals only. Those on the fields are in the pictures.
    const { camera: lens, mapSize } = sun.shadow;
    const across = [3.2 * scale / 0.0215, 2.6 * scale / 0.0215];
    const seen = new THREE.Vector3(stood.x, hoof + 45 * scale, stood.z).applyMatrix4(new THREE.Matrix4().lookAt(sun.position, sun.target.position, new THREE.Vector3(0, 1, 0)).setPosition(sun.position).invert());
    Object.assign(lens, { left: seen.x - across[0], right: seen.x + across[0], top: seen.y + across[1], bottom: seen.y - across[1] });
    mapSize.set(Math.round((across[0] * 2) / TEXEL), Math.round((across[1] * 2) / TEXEL));
  }

  // The height of the fields on a fine net, for whatever lands on them
  const { lands } = nets;
  const isWater = (x, z) => lands.wet[Math.max(0, Math.min(lands.h - 1, Math.round((z - lands.z) / lands.step))) * lands.w + Math.max(0, Math.min(lands.w - 1, Math.round((x - lands.x) / lands.step)))] === 1;
  function heightOf(x, z) {
    const [u, v] = [Math.max(0, Math.min(lands.w - 1.01, (x - lands.x) / lands.step)), Math.max(0, Math.min(lands.h - 1.01, (z - lands.z) / lands.step))];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const row = (n) => lands.high[n * lands.w + i] + (lands.high[n * lands.w + i + 1] - lands.high[n * lands.w + i]) * (u - i);
    return row(j) + (row(j + 1) - row(j)) * (v - j);
  }

  const DRIFT = tall ? 0.03 : 0.05; // how far a cloud wanders to each side, as a share of its distance
  /** Where a cloud hangs, as a share of the distance. It keeps clear of the smoke, on the side with more room. */
  function hangAt({ share, sides }, side) {
    const at = share * 2 * side;
    const room = DRIFT + 0.01;
    if (sides.low > plume.top || at + sides.r + room < plume.l || at + sides.l - room > plume.r) return at;
    const left = plume.l - room - sides.r;
    return left > -side ? left : plume.r + room - sides.l;
  }

  const UP = new THREE.Vector3(0, 0, 1);
  /** Turns the head of the buffalo to the side, on top of its nod. 0 is forwards, and -90 is towards the viewer. */
  const lookRound = (degrees) => joints.head.g.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, (degrees * Math.PI) / 180));

  // The cloth of the ground in front of the feet of the buffalo
  const banks = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(nets.banks, 3)), new THREE.MeshBasicNodeMaterial());
  banks.frustumCulled = false;
  scene.add(banks);
  everything.push(banks);
  later(() => banks.material.dispose());
  const stills = createStills({ renderer, studio: scene, jelly, nets, pictures, everything, nodes, eyeHeight: EYE_HEIGHT, sunAt, spread: tall ? 0.3 : 0.58, herdAt: herdAway, heightOf, isWater, relief: materials.relief, tall });
  later(() => stills.dispose());

  const sharp = Math.min(window.devicePixelRatio || 1, 1.5); // of the pictures
  let ratio = sharp; // of the canvas, which drops if frames are late
  let box = host.getBoundingClientRect();
  let stands = box.top + window.scrollY; // how far down the page the picture starts
  let page = null; // { width, height, pixels } its size, and the size of one unit of the view when it is at rest
  let [fitted, sized] = ['', ''];
  const room = { width: 0, height: 0 }; // the size of the canvas. It only grows, because making it anew stops the picture.
  /** Moves to `to` in about 1.3 seconds, with a soft start and a soft stop, also when `to` changes on the way. */
  function glider(x = 0) {
    const [lead, own] = [spring(GLIDE, 1), spring(GLIDE, 1)];
    lead.x = lead.to = own.x = own.to = x;
    return {
      get x() { return own.x; },
      get to() { return lead.to; },
      set to(v) { lead.to = v; },
      put(v) { for (const one of [lead, own]) Object.assign(one, { x: v, to: v, v: 0 }); },
      shift(by) { for (const one of [lead, own]) { one.x += by; one.to += by; } },
      step(dt) { own.to = lead.step(dt); own.step(dt); },
      rests: (close) => Math.abs(lead.to - own.x) < close && Math.abs(own.v) < close * 10,
    };
  }
  /**
   * Where the picture lies in the canvas, in pixels of the page: the size of one unit of the view, as a logarithm, the
   * middle, the horizon, and the lower edge of what shows. Every change of size or place moves these, so nothing jumps.
   */
  const lie = Object.fromEntries(['zoom', 'x', 'y', 'cut'].map((k) => [k, glider()]));
  /** The window that the saliva lies on. It keeps its size when the valley gets smaller again. */
  const glass = { wide: 1, high: 1, x: glider(), y: glider(), zoom: glider(1) };
  let coming = false; // whether the loading screen is about to go, and the sun has to be in the middle
  let moving = false;
  function frameView() {
    const most = widest(tall);
    const k = Math.max(Math.exp(lie.zoom.x), box.width / 2 / most);
    const x = Math.max(box.width - most * k, Math.min(most * k, lie.x.x));
    Object.assign(view, { side: box.width / 2 / k, mid: (box.width / 2 - x) / k, top: lie.y.x / k, bottom: (box.height - lie.y.x) / k });
  }
  function moveOn(dt) {
    if (!moving) return;
    const all = [...Object.values(lie), glass.x, glass.y, glass.zoom];
    for (const one of all) one.step(dt);
    if (all.every((one) => one.rests(one === lie.zoom || one === glass.zoom ? 0.0002 : 0.2))) {
      for (const one of all) one.put(one.to);
      moving = false;
    }
    frameView();
    onMove({ cut: lie.cut.x, aside: lie.x.x - box.width / 2, high: box.height, moving });
  }
  let drawing = false; // whether the page is drawn already
  // The buffalo comes to lick the window after three pops by tapping.
  const visit = { on: false, from: 0, pops: 0, last: -99, wet: 0, face: null };
  let sample = { frames: 0, time: 0, slow: 0 };
  /**
   * The pictures reach every edge that a page can show, so a page of another size only looks at another part of them.
   * `shift` is how far the canvas has moved on the screen. The picture stays where it was, and then moves to its new place.
   */
  function resize([dx, dy] = [0, 0]) {
    const was = box;
    box = host.getBoundingClientRect();
    const { width, height } = box;
    if (!width || !height) return void (box = was);
    stands = box.top + window.scrollY;
    const goal = aimAt(box);
    const fitting = fitView({ width: goal.width, height: goal.height, top: goal.over.top, bottom: goal.over.bottom, tall });
    const pixels = goal.width / 2 / fitting.side;
    const want = { zoom: Math.log(pixels), x: goal.left + goal.width / 2, y: goal.top + fitting.top * pixels, cut: goal.cut };
    if (coming) {
      const first = arrival({ width: goal.width, height: goal.height, ...goal.over, tall });
      Object.assign(want, { zoom: Math.log(first.pixels), x: goal.left + first.x, y: goal.top + first.y });
    }
    const now = [width, height, ratio, dx, dy, ...Object.values(want).map((v) => v.toFixed(2)), goal.whole].join();
    if (now === fitted) return;
    fitted = now;
    if (page) {
      moving = true;
      for (const [one, by] of [[lie.x, dx], [lie.y, dy], [lie.cut, dy], [glass.x, dx], [glass.y, dy]]) one.shift(by);
      for (const k in want) lie[k].to = want[k];
      if (coming || !goal.glides) for (const k in want) lie[k].put(want[k]);
      const least = Math.max(goal.width / glass.wide, goal.whole ? goal.height / glass.high : 0);
      if (goal.whole || glass.zoom.to < least) {
        glass.zoom.to = goal.whole ? least : Math.max(glass.zoom.to, least);
        [glass.x.to, glass.y.to] = [goal.left + (goal.width - glass.wide * glass.zoom.to) / 2, goal.whole ? 0 : glass.y.to];
      }
    } else for (const k in want) lie[k].put(want[k]);
    frameView();
    const side = goal.width / 2 / pixels;
    for (const c of clouds) {
      c.goal = hangAt(c, side) * c.distance;
      if (!page) c.x = c.goal;
    }
    page = { width, height, pixels };
    // A phone gets room for the whole screen at once. The picture then lies in the upper left part of the canvas.
    room.width = Math.ceil(Math.max(room.width, width, handheld ? Math.min(screen.width, width * 1.5) : 0));
    room.height = Math.ceil(Math.max(room.height, height, handheld ? Math.min(screen.height, height * 1.5) : 0));
    if (sized !== [room.width, room.height, ratio].join()) {
      sized = [room.width, room.height, ratio].join();
      renderer.setPixelRatio(ratio);
      renderer.setSize(room.width, room.height);
      stills.page.height.value = room.height;
    }
    renderer.setViewport(0, 0, width, height);
    renderer.setScissor(0, 0, width, height);
    renderer.setScissorTest(true);
    const dots = pixels * sharp;
    stills.sharpen(dots);
    const least = (mm) => (mm * scale * dots) / herdAway;
    const [w, h] = [Math.min(width * sharp, least(2 * REACH + 150)), Math.min(height * sharp, least(REACH + 190))];
    stills.live.fit([[Math.min(width * sharp, least(200)) + 4, Math.min(height * sharp, least(160)) + 4], [w + 4, h + 4], [width * sharp + 4, height * sharp + 4]]);
    sample = { frames: 0, time: 0, slow: 0 };
    if (drawing) draw(true);
  }

  // Touch
  const clock = () => performance.now() / 1000;
  const pointer = { x: 0, y: 0, at: -9 };
  const played = { flap: -9 };
  const meal = { from: -99, next: performance.now() / 1000 + 4, calm: 1, broken: false, at: mealAt(-1) }; // when it last began to graze, when it does again, how much of it shows, whether it was broken off, and where it takes the head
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
  let limb = null; // the one that is held
  // The head can be pulled far from the body. The neck grows between them, in mm.
  const pulled = { x: spring(9, 0.2), z: spring(9, 0.2), look: spring(6, 0.5), out: false, taps: [], until: 0 };
  const HARD = 85; // how far the head is pulled before the neck gives way, in mm
  function popNeck() {
    pulled.out = true;
    pulled.x.v += 260;
    jelly.shake(stood.x, stood.z, 0.8);
  }
  const shaken = { far: 0, way: 0 }; // the volcano: where the pointer last turned back, and which way it goes
  const quake = { at: -9 };
  // Where the egret looks, in degrees from its place in the pictures
  const heading = Object.assign(spring(7, 0.62), { next: 4 });
  const flaps = () => { if (clock() - played.flap > 2.4) played.flap = clock(); };
  /** What a press in this direction reaches: a thing, or else the ground. Neither of them in the sky. */
  function under([a, v]) {
    const grass = field([a, v]);
    const hit = stills.find(a, v, eye, animalsAt()) ?? touchSun([a, v]);
    return { hit: hit && grass && grass.d < hit.distance - 0.7 ? null : hit, grass };
  }
  const listening = new AbortController();
  later(() => listening.abort());
  const on = (target, type, handler) => target.addEventListener(type, handler, { passive: true, signal: listening.signal });
  on(window, 'pointermove', (e) => {
    if (visit.on) return;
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
    const [dx, dy] = [x - hand.x, y - hand.y];
    const name = hand.one?.name;
    if (name === 'sun' && rolling.from) rollSun(x, y);
    if (name === 'volcano') shakeVolcano(e.clientX);
    // The body only leans a little when the neck gives way, and the sun when it is rolled.
    // A light pull only turns the head. A hard one pops the neck out, and then the body barely leans.
    const far = Math.hypot(dx, dy) / scale;
    if (limb === 'head' && far > HARD && !pulled.out) popNeck();
    const share = limb === 'head' && pulled.out ? 0.25 : limb === 'head' ? 0.6 : name === 'sun' ? 0.3 : 1;
    jelly.drag(hand.x + dx * share, hand.y + dy * share);
    if (limb === 'head' && pulled.out) {
      const k = far > 1 ? (Math.tanh(far / REACH) * REACH) / far / scale : 0;
      [pulled.x.to, pulled.z.to] = [dx * k, dy * k];
      // It looks where it is pulled: forwards, at the viewer, or back over its shoulder, and up or down.
      const [side, high] = [dx / scale, dy / scale];
      // It looks all the way back when it is above the body or on its way over it. Pulled down, it looks ahead.
      const low = ease((high + 80) / 80);
      const most = 95 + 85 * Math.max(ease((high - 10) / 60), ease((-side - 30) / 70)) * low;
      pulled.look.to = -Math.min(most, 90 * (1 - Math.max(-1, Math.min(1, (side + 4) / 44)))) * ease((far - 8) / 40) * low;
      limbs.head.to = Math.max(-32, Math.min(32, high * 0.32)) * (0.4 + 0.6 * Math.abs(Math.cos((pulled.look.to * Math.PI) / 180)));
    }
    // A held head, leg or tail also turns in its joint.
    if (limb && !(limb === 'head' && pulled.out)) limbs[limb].to = Math.max(-26, Math.min(26, (/^(head|ehead)$/.test(limb) ? y - hand.y : hand.x - x) * (limb === 'tail' ? -30 : 34)));
  });
  on(stage, 'pointerdown', (e) => {
    if (visit.on || e.button || e.target.closest('button, a, input, .jk-drop-sheet')) return;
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
    if (one.name === 'sun') Object.assign(rolling, { from: [eye.x + a * distance, EYE_HEIGHT + eye.y + v * distance] });
    if (one.name === 'volcano') {
      Object.assign(shaken, { far: e.clientX, way: 0 });
      if (stills.balls.work(0.055)) goOff();
    }
    if (one.name === EGRET && clock() - played.flap > 2.4) heading.to += Math.random() < 0.5 ? 90 : -90;
    // A poke in the side of the buffalo makes the egret jump too.
    if (one.name === EGRET || name === 'body') flaps();
    if (name in limbs) {
      limb = name;
      limbs[limb].v = limb === 'head' ? -120 : 160;
      if (limb === 'head') {
        const now = clock();
        pulled.taps = [...pulled.taps.filter((at) => now - at < 3), now];
        if (pulled.taps.length > 8) {
          // Too many taps, and it shoots up by itself.
          popNeck();
          Object.assign(pulled, { taps: [], until: now + 0.9 });
          [pulled.x.to, pulled.z.to, pulled.z.v] = [48, 105, 700];
          limbs.head.to = 14;
          quake.at = now - 0.25;
          Object.assign(visit, { pops: now - visit.last < 60 ? visit.pops + 1 : 1, last: now });
          if (visit.pops > 2) startVisit();
          else prepareVisit();
        }
      }
    }
  });
  /** Makes the tongue and the eyelids, and their shaders, before they are needed. */
  function prepareVisit() {
    if (visit.face) return;
    visit.face = createLick({ materials, joint: joints.head.g, scene, scale, chart: tongueChart, part, lidChart: headChart, eyes, nose });
    later(() => visit.face.dispose());
    everything.push(...visit.face.meshes);
    for (const m of everything) m.visible = visit.face.meshes.includes(m);
    const like = new THREE.RenderTarget(8, 8, LIVE_FILM);
    renderer.setRenderTarget(like);
    renderer.compileAsync(scene, camera).finally(() => like.dispose());
    renderer.setRenderTarget(null);
    const { mesh, prepare } = stills.slobber();
    coverGlass();
    prepare();
    mesh.visible = true;
    renderer.compileAsync(stills.cards, camera);
    mesh.visible = false;
  }
  function startVisit() {
    prepareVisit();
    Object.assign(visit, { on: true, from: clock(), pops: 0, open: false });
    pulled.until = Infinity;
    [pulled.x.to, pulled.z.to] = [48, 88];
  }
  function endVisit() {
    if (visit.open) onVisit(false);
    visit.on = visit.open = false;
    visit.face.rest();
    stills.live.mesh.renderOrder = visit.order;
    resize();
  }
  const relax = () => {
    pulled.x.to = pulled.z.to = pulled.look.to = limbs.head.to = pulled.until = 0;
    pulled.out = false;
  };
  const letGo = () => {
    jelly.release();
    if (limb === 'head' && Math.hypot(pulled.x.to, pulled.z.to) < 6) meal.next = Math.min(meal.next, clock() - meal.from < 12 ? meal.next : clock() + 0.6);
    if (limb && !pulled.until) limbs[limb].to = 0;
    limb = null;
    if (!pulled.until) relax();
    if (rolling.from) {
      rolling.from = null;
    }
    look.from = null;
  };
  on(window, 'keydown', (e) => {
    if (e.key === 'Escape' && visit.on) visit.from = Math.min(visit.from, clock() - LICK.leaves);
  });
  for (const type of ['pointerup', 'pointercancel', 'blur']) on(window, type, letGo);
  on(document.documentElement, 'pointerleave', letGo);
  /** Every turn of the pointer while the mountain is shaken works it up a little. A wide one counts for more. */
  function shakeVolcano(x) {
    const way = Math.sign(x - shaken.far);
    if (way === shaken.way || !shaken.way) {
      if (way) Object.assign(shaken, { far: x, way });
      return;
    }
    const wide = Math.abs(x - shaken.far) / Math.max(26, box.width * 0.025);
    if (wide < 1) return;
    Object.assign(shaken, { far: x, way });
    if (stills.balls.work(0.028 * Math.min(1.6, wide ** 0.5))) goOff();
  }
  function goOff() {
    quake.at = clock();
    jelly.shake(0, -46, 2.2);
  }
  const tilt = createTilt(stage, listening.signal);
  const steady = { x: spring(9, 1), y: spring(9, 1) }; // follows the phone without shaking

  const DRIFTING = 3;
  const born = clock();
  let before = born;
  let worked = -99; // when the valley was started again
  let made = new Set(); // the things that stand already
  const spin = { angle: 0, speed: DRIFTING, way: 1, until: 0, follow: null }; // the sun: degrees, degrees a second, and which way it goes on turning: 1 is to the right
  const rolling = { from: null, push: 0 }; // the sun under the pointer, and the push it has not taken up yet
  const FASTEST = 110; // degrees a second

  /** Lowers the sharpness when frames are late, and gives up if that is not enough. */
  let blurred = null; // how fast it was before the canvas lost sharpness, and whether that is over
  let watchSpeed = (dt) => {
    sample.frames++;
    sample.time += dt;
    if (sample.frames < 45) return;
    const rate = sample.frames / sample.time;
    sample = { frames: 0, time: 0, slow: rate < 48 ? sample.slow + 1 : 0 };
    if (sample.slow < 2) return;
    if (!halved) {
      spare();
      sample.slow = 0;
    } else if (blurred && !blurred.done && rate < blurred.rate * 1.1) {
      // Fewer pixels did not help, so the page gets its sharpness back.
      ratio = sharp;
      blurred.done = true;
      resize();
    } else if (ratio > 0.75 && !blurred?.done) {
      blurred = { rate };
      ratio = Math.max(0.75, ratio - 0.25);
      resize();
    } else if (rate < 18 && sample.slow >= 4) {
      stop();
      onSlow();
    }
  };

  /** `soon` is for a picture between two others, when the window has changed. The animals then keep the photograph they have. */
  function draw(soon) {
    if (!page) return;
    bodies = null;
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
    if (age < FLIGHT.from + FLIGHT.long + 0.5) grow(age);
    moveOn(dt);

    const idle = now - pointer.at > 4;
    if (visit.on) for (const k of ['x', 'y']) eye[k] *= Math.exp(-dt * 3);
    else if (held) eye.x = eye.y = 0;
    else {
      const turned = tilt.read();
      const hand = turned || look.stay || look.from || idle ? [0, 0] : [pointer.x, limit(pointer.y)];
      if (!look.from && !look.stay) for (const k of ['x', 'y']) look[k] *= Math.exp(-dt * 2.5);
      const drift = turned ? 0 : idle && !look.from ? 1 : 0;
      const x = (turned ? steady.x.step(((steady.x.to = turned.x), dt)) : 0) + hand[0] + look.x + Math.sin(t * 0.35) * (tall ? 0.2 : 0.4) * drift;
      const y = (turned ? steady.y.step(((steady.y.to = turned.y), dt)) : 0) + hand[1] + look.y + Math.sin(t * 0.27) * (tall ? 0.125 : 0.25) * drift;
      const quick = turned || look.from ? 1 - Math.exp(-dt * 16) : follow;
      // No side of the ground may show at the lower edge of the window, where the ground is nearest.
      const below = Math.max(0, box.height + stands - window.scrollY - window.innerHeight); // pixels of the picture below the window
      const low = Math.max(0.1, view.bottom - (below * 2 * view.side) / box.width);
      const sink = Math.max(0, Math.min(rise, EYE_HEIGHT - low * front));
      const nearest = Math.max(front, (EYE_HEIGHT + eye.y) / low);
      const beside = Math.min(reach, Math.max(0, nets.field.r - view.side - Math.abs(view.mid)) * nearest);
      eye.x += (limit(x) * beside - eye.x) * quick;
      eye.y += (limit(y) * (y > 0 ? rise : sink) - eye.y) * quick;
    }
    const tremble = held ? 0 : Math.exp(-(now - quake.at) * 2.2) * 0.14;
    camera.position.set(eye.x + Math.sin(now * 61) * tremble, EYE_HEIGHT + eye.y + Math.sin(now * 47) * tremble, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    jelly.step(dt);
    for (const name in limbs) limbs[name].step(dt);
    standOn();
    // Buffalo: puts its nose in the tuft, tears off a mouthful, and lifts its head to chew
    // It does not graze while its neck is out, and a meal that is broken off ends softly.
    const away = pulled.out || visit.on || Math.hypot(pulled.x.x, pulled.z.x) > 3 || Math.abs(pulled.look.x) > 3;
    meal.calm += ((away ? 0 : 1) - meal.calm) * (1 - Math.exp(-dt * 9));
    if (away) meal.next = Math.max(meal.next, now + 2.5);
    if (meal.calm < 0.02) meal.broken = true;
    if (now > meal.next && meal.calm > 0.98) Object.assign(meal, { from: now, next: now + 19, broken: false });
    const eats = meal.broken ? 0 : meal.calm;
    const since = now - meal.from;
    meal.at = Object.fromEntries(Object.entries(mealAt(since)).map(([k, v]) => [k, v * eats]));
    const { tear } = meal.at;
    mouthful.show(since, eats);
    turn('head', -10 + Math.sin(t * 0.8) * 2.2 + meal.at.nod + limbs.head.x);
    joints.head.g.quaternion.multiply(rolled.setFromAxisAngle(spotted.set(1, 0, 0), (meal.at.roll * Math.PI) / 180));
    joints.head.g.position.set(...joints.head.rest.o);
    // The whole animal leans back when it tears.
    if (tear > 0.3) jelly.things.get(BUFFALO).x.v -= dt * 0.5 * tear;
    stretchNeck(dt);
    const grass = jelly.things.get('tuft');
    if (grass && age > MAKING) {
      // Every bite takes some blades. They grow back out of the ground, one after the other.
      const bitten = eats && BITES.reduce((n, at) => n + ease((since - at) / 0.12), 0) / BITES.length;
      const grown = eats && since < GROWS ? 0 : dt / 4;
      stills.grass.value = Math.min(1, since < GROWS ? Math.min(1 - bitten, stills.grass.value + grown) : stills.grass.value + grown);
      if (tear > 0.5) grass.x.v -= 0.06;
    }
    turn('tail', Math.sin(t * 2.1) * 24 * (0.55 + 0.45 * Math.sin(t * 0.4)) + limbs.tail.x);
    // Egret: flaps now and then, or when pressed. It stands on the buffalo, so it goes where that goes.
    const poked = now - played.flap;
    const flap = Math.max(pulse(poked, 0.35, 1.1, 0.6), pulse((t % 23) - 17, 0.35, 1, 0.6), flight ? 1 : 1 - ease((now - landed) / 0.7));
    const wing = flap * (96 + 44 * Math.sin(t * 13));
    turn('wl', wing);
    turn('wr', -wing);
    turn('ehead', Math.sin(t * 1.3) * 5 - 16 * pulse((t % 7) - 5, 0.25, 0.1, 0.3) + limbs.ehead.x);
    if (flight) heading.next = t + 2.5;
    if (t > heading.next) {
      heading.next = t + 2.2 + Math.random() * 3.5;
      const step = 35 + Math.random() * 110;
      heading.to += Math.random() < 0.5 ? step : -step;
      hops = now;
    }
    const looks = heading.step(dt) + 5 * Math.sin(t * 0.5);
    const [ex, ey, ez] = joints.egret.rest.o;
    const own = jelly.things.get(EGRET);
    // It leans, twists and stretches about its feet, and its feet stay on the back.
    const tallest = 72 * scale;
    const [thin, stretched] = [1 / Math.sqrt(Math.max(0.3, 1 + own.long.x)), Math.max(0.001, 1 + own.long.x)];
    const { g: egg } = joints.egret;
    egg.matrixAutoUpdate = false;
    egg.matrix.makeTranslation(
      ex + (flight?.x ?? 0), ey + (flight?.y ?? 0),
      ez + (flight?.z ?? 0) + flap * 1.5 + pulse(poked, 0.16, 0.1, 0.4) * 9 + pulse(now - hops, 0.12, 0.02, 0.2) * 4
    ).multiply(tipped.makeRotationY(flight?.tip ?? 0)).multiply(leaning.set(thin, 0, own.x.x / tallest, 0, 0, thin, -own.z.x / tallest, 0, 0, 0, stretched, 0, 0, 0, 0, 1))
      .multiply(turning.makeRotationZ(((joints.egret.rest.r + looks) * Math.PI) / 180 + own.twist.x));

    stills.balls.step(dt, jelly.things.get('volcano'));
    stills.fury.value = stills.balls.fury();
    for (const c of clouds) {
      c.x += (c.goal - c.x) * follow;
      c.g.position.y = c.distance;
      c.g.position.x = c.x + Math.sin(t * (0.25 + (c.i % 3) * 0.04) + c.i * 1.9) * c.distance * DRIFT;
      c.g.position.z = c.high + Math.sin(t * 0.55 + c.i * 2.3) * c.distance * 0.004;
    }
    turnSun(now, dt);
    stills.sky.step(dt, spin.speed, DRIFTING);

    const over = now - pointer.at < 0.6 && field(aim());
    if (over) jelly.brush.at.value.lerp(over, 1 - Math.exp(-dt * 14));
    swish.to = over ? 1 : 0;
    jelly.brush.force.value = swish.step(dt);

    scene.updateMatrixWorld();
    stills.follow();
    if (soon !== true || visit.on) shootLive();
    creep(dt);
    renderer.render(stills.cards, camera);
    if (gap < 0.5 && !visit.on && age > MAKING) watchSpeed(gap);
  }

  const rolled = new THREE.Quaternion();
  const [leaning, turning, tipped] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()];
  const [planted, hip, straight, bow, twirl] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Quaternion()];
  const home = buffalo.position.clone();
  const LEGS = ['fl', 'fr', 'hl', 'hr'];
  const LEG = 31; // from its joint to the ground, in mm
  /** Leans, turns and stretches the buffalo. Its feet stay where they are, and its legs reach for them. */
  function standOn() {
    const { x: leanX, z: leanZ, twist, long } = jelly.things.get(BUFFALO);
    const [rx, ry, rz] = jelly.rideOf(stood.x, hoof, stood.z);
    buffalo.position.set(home.x + rx * 100, home.y - rz * 100, home.z + ry * 100);
    const high = Math.max(0.001, 1 + long.x);
    const wide = Math.min(1 / Math.sqrt(Math.max(0.5, high)), high < 0.5 ? high * 2.4 : 9);
    const size = data.base[0];
    buffalo.scale.set(size * wide, size * wide, size * high);
    const body = joints.body.g;
    const tallest = 72 * scale;
    bow.setFromAxisAngle(spotted.set(-leanZ.x * -1, leanX.x, 0).normalize(), Math.atan(Math.hypot(leanX.x, leanZ.x) / tallest) * 0.8);
    body.quaternion.setFromAxisAngle(UP, twist.x * 0.6).premultiply(bow);
    for (const leg of LEGS) {
      const { g, rest } = joints[leg];
      turn(leg, rest.r);
      straight.set(0, 0, -LEG).applyQuaternion(g.quaternion);
      planted.set(...rest.o).add(straight);
      hip.copy(planted).sub(body.position).applyQuaternion(twirl.copy(body.quaternion).invert()).sub(spotted.set(...rest.o));
      const reach = hip.length() / LEG;
      turn(leg, rest.r + limbs[leg].x);
      g.quaternion.premultiply(twirl.setFromUnitVectors(straight.normalize(), hip.normalize()));
      g.scale.set(1, 1, reach);
    }
  }
  const spotted = new THREE.Vector3();
  /** Where a ball about a place in a piece is in the view, as shares of the distance from the eye */
  const ballIn = (g, x, y, z, r) => {
    g.localToWorld(spotted.set(x, y, z));
    const d = -spotted.z;
    const [a, v] = [(spotted.x - eye.x) / d, (spotted.y - EYE_HEIGHT - eye.y) / d];
    return { l: a - (r * scale) / d, r: a + (r * scale) / d, b: v - (r * scale) / d, t: v + (r * scale) / d };
  };
  /** Where the animals can be pressed. They move, so this is found anew, near parts first. */
  let bodies = null; // found once for every picture
  const animalsAt = () => (bodies ??= [
    ...ballsAt(EGRET, [['ehead', 11, 0, 17, 15], ['egret', -2, 0, 28, 15], ['egret', 0, 0, 9, 9]]),
    ...ballsAt(BUFFALO, [
      ['head', 32, 0, -4, 14], ['head', 4, 0, 6, 21], ...[['fr', 'hr'], ['fl', 'hl']].flat().flatMap((leg) => [[leg, 0, 0, -12, 8], [leg, 0, 0, -26, 8]]),
      ['tail', -3, 0, -12, 7], ['tail', -3, 0, -24, 7], ['body', 14, 0, 42, 23], ['body', -6, 0, 42, 24], ['body', -24, 0, 42, 19]
    ])
  ]);
  function ballsAt(who, balls) {
    const one = jelly.things.get(who);
    return balls.map(([name, x, y, z, r]) => {
      const box = ballIn(joints[name].g, x, y, z, r);
      // The search adds the place of the eye itself.
      const [dx, dy] = [eye.x / herdAway, eye.y / herdAway];
      return { l: box.l + dx, r: box.r + dx, t: box.t + dy, b: box.b + dy, d: herdAway - 0.3, one, name };
    });
  }
  // The parts of the animals that move the most, in mm of their joint
  const FAR = [
    ['head', 39, 0, -8], ['head', 0, 41, 38], ['head', 0, -41, 38], ['head', -20, 0, 0], ['tail', -24, 0, -27], ['tail', 0, 0, -29],
    ['body', 24, 0, 66], ['body', -40, 0, 50], ['body', -34, 0, 12], ['fl', 0, 0, -30], ['fr', 0, 0, -30], ['hl', 0, 0, -30], ['hr', 0, 0, -30],
    ['egret', -16, 0, 25], ['egret', 12, 0, 38], ['ehead', 26, 0, 12], ['ehead', 0, 0, 33], ['wl', -14, 3, -10], ['wr', -14, -4, -9]
  ];
  const last = { at: new Float32Array((FAR.length + 5) * 2), as: '' };
  const LEAST = 0.3; // pixels
  /**
   * Whether anything in the photograph of the animals has moved by `least` pixels since it was taken. Its card hangs in the
   * valley, so it follows the eye by itself. Remembers the new places if so.
   */
  function moved(dots, as, always, least) {
    let far = always || as !== last.as || dots !== last.dots;
    const now = [];
    const see = (g, x, y, z) => {
      g.localToWorld(spotted.set(x, y, z));
      const near = herdAway / -spotted.z;
      now.push((eye.x + (spotted.x - eye.x) * near) * (dots / herdAway), (eye.y + (spotted.y - EYE_HEIGHT - eye.y) * near) * (dots / herdAway));
    };
    for (const [name, ...at] of FAR) see(joints[name].g, ...at);
    for (let i = 4; i < neck.spine.length; i += 8) see(joints.body.g, ...neck.spine[i].toArray());
    now.push(neck.roll() * 20 * scale * (dots / herdAway), 0);
    for (let i = 0; i < now.length && !far; i++) far = Math.abs(now[i] - last.at[i]) > least;
    if (far) Object.assign(last, { as, dots, at: now });
    return far;
  }
  function shootLive() {
    const up = (name) => jelly.things.get(name).long.x > -0.95;
    const [grazes, stands] = [up(BUFFALO), up(EGRET)];
    if (!grazes && !stands) return void stills.live.rest();
    const chews = mouthful.meshes.filter((blade) => blade.scale.x > 0.01);
    // A slow device gets fewer pictures of an animal at rest, before the page loses any sharpness.
    const busy = visit.on || limb || pulled.until || Math.hypot(pulled.x.v, pulled.z.v, meal.at.x, meal.at.z) > 0.5 || clock() - worked < FLIGHT.from + FLIGHT.long + 1;
    const dots = page.pixels * sharp;
    if (!moved(dots, [grazes, stands, chews.length].join(), visit.on || chews.length, halved && !busy ? 1.2 : LEAST)) return;
    herd.follow((node) => (inBird.has(node) ? stands : grazes));
    const shown = [...herd.meshes, ...(grazes ? [...neck.meshes, ...chews] : []), ...(visit.on ? visit.face.meshes : [])];
    const all = edges();
    const seen = [];
    if (up(EGRET)) seen.push(ballIn(joints.egret.g, 4, 0, 36, 46));
    if (up(BUFFALO)) {
      seen.push(ballIn(joints.body.g, 0, 0, 34, 50), ballIn(joints.head.g, 6, 0, 8, 54));
      for (let i = 0; i < neck.spine.length; i += 4) seen.push(ballIn(joints.body.g, ...neck.spine[i].toArray(), 32));
    }
    const side = (pick, k, most) => pick(most, (pick === Math.max ? Math.min : Math.max)(...seen.map((s) => s[k])));
    const around = { l: side(Math.max, 'l', all.l - 0.01), r: side(Math.min, 'r', all.r + 0.01), b: side(Math.max, 'b', all.b - 0.01), t: side(Math.min, 't', all.t + 0.01) };
    // The tongue and the face reach every side of the window. Before that, only the place around the animals is pictured.
    const licks = visit.on && visit.open && visit.face.at(clock() - visit.from).tongue > 0;
    // Its shadows are found again when it moves a lot. At rest it only breathes, so every tenth picture is enough.
    if (busy || ++shaded > 9) {
      shaded = 0;
      sun.shadow.needsUpdate = true;
    }
    stills.live.shoot({
      shown, behind: [banks], eye, pixels: dots, large: visit.on, box: licks ? all : around, soft: !visit.on,
      glow: visit.on ? 1 - 0.8 * visit.face.at(clock() - visit.from).near : 1,
      nearest: visit.on ? Math.min(herdAway, -joints.head.g.getWorldPosition(spotted).z) : herdAway
    });
  }

  /** Lets things come up out of the ground when their turn comes, far ones first. The animals are last. */
  let shaded = 99; // pictures since the shadows were found
  let halved = false;
  /** Draws the animals with less work: photographs as sharp as the page, half the hairs, and fewer pictures at rest. */
  function spare() {
    halved = true;
    stills.live.sharpen(1);
    herd.thin(0.5);
  }
  let flight = null; // where the egret is on its way to the back of the buffalo, in mm from its place there
  let landed = -9;
  let hops = -9; // when the egret last hopped round
  const ends = [0, 1, 2, 3].map(() => new THREE.Vector3());
  const [there, facing, tilted, inBody] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Matrix4()];
  /** The part of the picture that the canvas shows: its middle, as shares of the distance from the eye, and half its height and width */
  function windowPart() {
    const all = edges();
    return { x: (all.l + all.r) / 2, y: (all.t + all.b) / 2, wide: (all.r - all.l) / 2, high: (all.t - all.b) / 2 };
  }
  /** Takes the head from its long neck to the window, step by step as the story goes. */
  function comeCloser() {
    const t = clock() - visit.from;
    const { g } = joints.head;
    const body = joints.body.g;
    if (!visit.open && t > LICK.opens && t < LICK.leaves) {
      Object.assign(visit, { open: true, order: stills.live.mesh.renderOrder });
      stills.live.mesh.renderOrder = 200;
      onVisit(true);
    }
    if (visit.open && t > LICK.closes) {
      visit.open = false;
      onVisit(false);
    }
    if (t > LICK.leaves && pulled.until === Infinity) pulled.until = clock() + 0.75;
    const now = visit.face.at(t);
    const shown = windowPart();
    // So close that the face fills the window
    const nearest = 0.34 + 0.585 / (1.21 * shown.wide ** 0.6 * shown.high ** 0.4);
    body.updateWorldMatrix(true, false);
    inBody.copy(body.matrixWorld).invert();
    const lick = now.press * now.high;
    there.copy(g.position).applyMatrix4(body.matrixWorld);
    const d0 = -there.z;
    const d = Math.exp(Math.log(d0) + (Math.log(nearest) - Math.log(d0)) * now.near);
    const [a, v] = [(there.x - eye.x) / d0, (there.y - EYE_HEIGHT - eye.y) / d0].map((k, i) => k + ([shown.x, shown.y + shown.high * (0.2 + 0.16 * lick)][i] - k) * now.near);
    there.set(eye.x + a * d, EYE_HEIGHT + eye.y + v * d, -d).applyMatrix4(inBody);
    g.position.copy(there);
    // It turns to the eye of the viewer.
    spotted.set(eye.x, EYE_HEIGHT + eye.y, 0).applyMatrix4(inBody).sub(there);
    const flat = Math.hypot(spotted.x, spotted.y);
    facing.setFromAxisAngle(UP, Math.atan2(spotted.y, spotted.x)).multiply(tilted.setFromAxisAngle(joints.head.axis, Math.atan2(spotted.z, flat)));
    facing.multiply(tilted.setFromAxisAngle(joints.head.axis, ((now.nod + 9 * lick) * Math.PI) / 180));
    facing.multiply(tilted.setFromAxisAngle(spotted.set(1, 0, 0), ((now.roll + 2.5 * Math.sin(t * 2.1) * now.near) * Math.PI) / 180));
    g.quaternion.slerp(facing, now.turn);
    g.updateMatrixWorld(true);
    const wall = 0.33 / Math.max(shown.wide, 0.2);
    const lap = visit.face.show(t, { eye, eyeHeight: EYE_HEIGHT, glass: Math.min(wall, nearest - 0.95), middle: shown, half: shown.high });
    if (visit.open) {
      const slobber = stills.slobber();
      if (!slobber.mesh.visible) coverGlass();
      slobber.drool(lap.drool, lap.string);
      if (now.near > 0.98 && lap.pressed) {
        visit.wet = visit.wet || clock();
        slobber.lick(lap);
      }
    }
    if (t > LICK.ends) endVisit();
  }
  /** The saliva lies on the window, as large as it was at the first lick. */
  function coverGlass() {
    const slobber = stills.slobber();
    if (!slobber.mesh.visible) {
      Object.assign(glass, { wide: box.width, high: box.height });
      glass.x.put(0);
      glass.y.put(0);
      glass.zoom.put(1);
    }
    const [w, h] = [glass.wide * glass.zoom.x, glass.high * glass.zoom.x];
    slobber.over({ middle: [(glass.x.x + w / 2) / box.width, (glass.y.x + h / 2) / box.height], half: h / 2 / box.height, aspect: glass.wide / glass.high, canvas: box.width / box.height, used: [box.width / room.width, box.height / room.height] });
  }
  /** It stays long after the buffalo has gone home, and sticks to the pointer. */
  function creep(dt) {
    if (!visit.face) return;
    const slobber = stills.slobber();
    if (!slobber.mesh.visible) return void (visit.wet = 0);
    coverGlass();
    slobber.step(dt, !visit.on);
  }
  /** Moves the head to where it is pulled, and lays the neck between it and the body. */
  function stretchNeck(dt) {
    if (pulled.until && clock() > pulled.until) relax();
    const grip = pulled.until ? 0.25 : limb === 'head' ? 0.5 : 0.62;
    // It bends like an iron rod: never tighter than a round loop. So a head that is pulled back rises over the body.
    // A head that is pulled down stays in front of the legs.
    // It comes home slower than it goes out, so the eye can follow it.
    const pace = pulled.out || visit.on ? dt : dt * 0.6;
    const [across, down] = [pulled.x.step(pace, grip), pulled.z.step(pace, grip)];
    const turnsBack = across < 0 ? -7 * Math.tanh(-across / 7) + (across + 7 * Math.tanh(-across / 7)) * ease((down + 80) / 80) : across;
    // On its way down it goes forwards round the chest first, as when it grazes.
    const dips = ease((-down - 4) / 56);
    const x = turnsBack + 46 * dips * ease((70 - turnsBack) / 70) + meal.at.x;
    const back = ease(-x / 60);
    const least = -34 + 122 * back;
    const over = down - least;
    const z = (over > 30 ? down : least + 30 * Math.exp((over - 30) / 30)) + meal.at.z;
    const look = pulled.look.step(pace, grip) + meal.at.look;
    const far = Math.hypot(x, z);
    const { g } = joints.head;
    lookRound(look);
    g.position.x += x;
    g.position.z += z;
    // Over the back it passes in front of the egret.
    g.position.y -= 46 * back + 8 * Math.sin((Math.abs(look) * Math.PI) / 180);
    if (visit.on) comeCloser(dt);
    const [from, out, into, to] = ends;
    from.set(SHOULDER.x, 0, SHOULDER.z);
    to.set(3, 0, -2).applyQuaternion(g.quaternion).add(g.position);
    // It bends like a hose: it leaves the body forwards and comes into the head from behind and below.
    const long = from.distanceTo(to);
    // A long neck comes forwards out of the chest before it turns up, so its rows do not fold.
    const swan = ease((long - 50) / 60) * (1 - back);
    out.subVectors(to, from).normalize().multiplyScalar(0.55 - 0.4 * swan);
    out.x += 0.7 + 0.6 * back + 0.5 * dips + 0.3 * swan;
    out.multiplyScalar(Math.min(long * 0.4, 46 + 8 * swan) * (1 + 0.9 * back)).add(from);
    out.y -= 34 * back;
    into.set(-1, 0, -0.7 + 0.6 * back).normalize().applyQuaternion(g.quaternion).multiplyScalar(Math.min(long * 0.4, 62) * (1 + 0.5 * back)).add(to);
    neck.lay(ends, { hard: ease((far - 90) / 170), crown: spotted.set(0, 0, 1).applyQuaternion(g.quaternion), dt });
    herd.free(g, neck.apart());
  }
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
    const way = (age - FLIGHT.from) / FLIGHT.long;
    if (way < 0) return;
    if (!made.has(bird)) {
      made.add(bird);
      Object.assign(bird.long, { x: 0, to: 0, v: 0 });
      Object.assign(heading, { x: 0, to: 0, v: 0 });
    }
    if (way < 1) flight = flyIn(way);
    else if (flight) {
      flight = null;
      landed = clock();
      bird.long.v -= 2.6;
      jelly.things.get(BUFFALO).long.v -= 0.45;
    }
  }
  /** It comes over the left edge of the picture, glides down in a curve, and stands up on its wings before it lands. */
  function flyIn(way) {
    const start = Math.min(-150, ((view.mid - view.side - eye.x / herdAway) * herdAway - perch.x) / scale - 50);
    const s = 1 - (1 - way) ** 1.7;
    const [a, b, c] = [(1 - s) ** 3, 3 * (1 - s) ** 2 * s, 3 * (1 - s) * s * s];
    const bob = Math.sin(clock() * 13 - 1.2) * 4 * (1 - s);
    return {
      x: a * start + b * start * 0.45 + c * -34, y: a * 30 + b * -24 + c * -8, z: a * 105 + b * 120 + c * 40 + bob,
      tip: 0.75 * (1 - ease((way - 0.45) / 0.3)) - 0.34 * ease((way - 0.5) / 0.25) * (1 - ease((way - 0.84) / 0.16))
    };
  }
  function begin() {
    worked = clock();
    made = new Set();
    jelly.bury();
  }

  // The sun turns by itself all day. When the loading screen goes, it is at the same angle as the sun there.
  const face = await until(sunny);
  const SUN = nets.sun.radius * 2.66; // its width with all its rays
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
    const goal = now < spin.until ? spin.speed : DRIFTING * spin.way;
    // It is heavy. A drag pushes it a little faster each time, and it takes a long while to run down again.
    const push = rolling.push * (1 - Math.exp(-dt * 3));
    rolling.push -= push;
    spin.speed = Math.max(-FASTEST, Math.min(FASTEST, spin.speed + push));
    spin.speed += (goal - spin.speed) * (1 - Math.exp(-dt * (now < spin.until ? 1.1 : rolling.from ? 0.5 : 0.22)));
    if (Math.abs(spin.speed) > DRIFTING) spin.way = Math.sign(spin.speed);
    spin.angle = (spin.angle + spin.speed * dt) % 360;
    sunTurn.value = (spin.angle * Math.PI) / 180;
    spin.follow?.(spin.angle);
  }
  /** A drag pushes the rim of the sun, like a heavy wheel: to the right turns it clockwise. */
  function rollSun(x, y) {
    const [fromX, fromY] = rolling.from;
    const size = SUN * 0.3;
    const side = limit((x - disc.x) / size);
    const degrees = (((x - fromX) - (y - fromY) * side) / size) * (180 / Math.PI);
    rolling.from = [x, y];
    rolling.push = Math.max(-FASTEST, Math.min(FASTEST, rolling.push + degrees * 0.13));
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
  // The page gets ready in small steps, so nothing on the loading screen stops: one picture at a time, and the shaders away from the page.
  await until(breathe());
  resize();
  for (const map of stills.maps) {
    renderer.initTexture(map);
    await until(frame());
  }
  for (const m of everything) {
    if (!m.material.userData.paint) continue;
    later(await until(dip(renderer, m)));
    await until(frame());
  }
  camera.updateProjectionMatrix();
  scene.updateMatrixWorld();
  const proof = new THREE.RenderTarget(8, 8, LIVE_FILM);
  renderer.setRenderTarget(proof);
  for (const m of everything) m.visible = m !== banks;
  await until(renderer.compileAsync(scene, camera));
  renderer.setRenderTarget(null);
  proof.dispose();
  if (handheld) spare();
  standOn();
  stretchNeck(0);
  scene.updateMatrixWorld();
  shootLive();
  await until(frame());
  await until(renderer.compileAsync(stills.cards, camera));
  drawing = true;

  if (import.meta.env.DEV) {
    window.__valley = {
      draw, herd,
      renderer, stop, start, stills, jelly, eye, joints,
      visit, startVisit, prepareVisit, meal, spin, heading, pulled, played, clouds, hold(on) { held = on; },
      heightAt: heightOf, isWater, view, neck: () => ({ shown: Math.hypot(pulled.x.x, pulled.z.x) > 3 || Math.abs(pulled.look.x) > 3, eats: Math.hypot(meal.at.x, meal.at.z) > 0.05, tightest: neck.tightest(), roll: neck.roll(), ...neck.size() }),
      /** The part of a thing at a place in the window, such as the head of the buffalo */
      piece(clientX, clientY) {
        const was = { ...pointer };
        locate({ clientX, clientY });
        const { hit } = under(aim());
        Object.assign(pointer, was);
        return hit?.name;
      },
      /** The name of the thing at a place in the window, 'ground', or 'sky' */
      at(clientX, clientY) {
        const was = { ...pointer };
        locate({ clientX, clientY });
        const { hit, grass } = under(aim());
        Object.assign(pointer, was);
        return hit ? hit.one.name : grass ? 'ground' : 'sky';
      },
      eating: () => clock() - meal.from < 0.4, arriving: () => clock() - worked < FLIGHT.from + FLIGHT.long + 1, lies: () => ({ zoom: Math.exp(lie.zoom.x), x: lie.x.x, y: lie.y.x, moving, glass: [glass.x.x, glass.y.x, glass.wide * glass.zoom.x, glass.high * glass.zoom.x] }), api: () => api, clock,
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
      coming = true;
      resize();
      paper.top.value = top;
      paper.whole.value = whole;
      begin();
      Object.assign(spin, { angle, speed, way: 1, until: clock() + 0.6, follow });
      start();
    },
    /** Lets a drag on the sky turn the view and stay there. */
    explore(on) {
      look.stay = on;
    },
    /** Resolves when the graphics card has caught up and frames come on time, or as fast as this device can draw them. */
    async settled() {
      let [last, good, best] = [performance.now(), 0, Infinity];
      for (let i = 0; i < 40 && good < 4; i++) {
        draw();
        await frame();
        const now = performance.now();
        good = now - last < Math.max(24, best * 1.3) ? good + 1 : 0;
        best = Math.min(best, now - last);
        last = now;
      }
    },
    /** Keeps the view still and straight ahead. */
    hold(on) {
      held = on;
      // The sun gives a small jump once the sun of the loading screen is gone.
      if (!on && spin.follow) sunThing.long.v = 0.7;
      if (!on) spin.follow = null;
      if (!on && coming) {
        coming = false;
        resize();
      }
    },
    /** Takes everything away and crochets it again, stitch by stitch. */
    remake() { begin(); }
  };
  return api;
}
