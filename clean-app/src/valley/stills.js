// Pictures of everything in the valley that keeps still. Each layer is worked out once, stitch by stitch and at
// twice the sharpness of the page and smoothed down to it, then shown as a flat card at its own
// distance. Near cards still slide past far ones. The fields are one picture laid over their real shape, so the banks keep their depth.
import * as THREE from 'three/webgpu';
import {
  attribute, cos, float, int, ivec2, max, mix, positionView, shadow, sin, sRGBTransferOETF, texture, textureLoad, uniform, uniformArray, uv, vec2, vec3, vec4
} from 'three/tsl';
import { HERD } from './closeup.js';

// The most pixels in one photograph. Larger layers are pictured at the sharpness of the page instead of twice that.
const MOST = 14e6;
// How many points hold the shape of the fields, and how finely their distance is measured. Far rows are closer together.
const GRID = [128, 64];
const MEASURED = [256, 256];
const BUNCHED = 1.5;
const STRIPS = 4;
// Empty pixels between two pictures on a sheet
const GAP = 12;
// How finely the tops of the hills are measured
const COLUMNS = 512;
// The fields are painted at -50, the animals at -35.
const ORDER = { under: -100, over: -45, behind: -40, before: -30 };
// The height at which a leaf bends the most, in units of 100 mm
const LEAF = 0.53;
// What is left of the light where an animal shades the ground
const SHADE = [0.64, 0.69, 0.8];

/**
 * @param layers    [{ name, meshes, distance, anchor, sharp }], the parts to picture. `anchor` is the point a card turns about.
 * @param land      the meshes of the fields and the hut
 * @param animals   their meshes, which shade the ground
 * @param light     where the sun and its target are
 */
export function createStills({ renderer, scene, materials, layers, land, everything, light, eyeHeight }) {
  const cards = new THREE.Group();
  cards.visible = false;
  scene.add(cards);
  const { backend } = renderer;
  const LARGEST = Math.min(8192, backend.device?.limits.maxTextureDimension2D ?? backend.gl.getParameter(backend.gl.MAX_TEXTURE_SIZE));
  const { time } = materials.uniforms;
  const lens = new THREE.PerspectiveCamera();
  const edges = { l: -1, r: 1, t: 1, b: -1 };
  lens.position.set(0, eyeHeight, 0);
  lens.layers.enableAll();
  lens.updateProjectionMatrix = function () {
    Object.assign(this, { near: 1, far: 260 });
    this.projectionMatrix.makePerspective(edges.l, edges.r, edges.t, edges.b, 1, 260, this.coordinateSystem, this.reversedDepth);
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  };

  // Stand-ins used while taking the pictures
  const cloth = attribute('position', 'vec3');
  const measure = new THREE.MeshBasicNodeMaterial({ fog: false });
  measure.positionNode = cloth;
  measure.colorNode = vec3(positionView.z.negate());
  const hide = new THREE.MeshBasicNodeMaterial({ fog: false, colorWrite: false });
  hide.positionNode = cloth;
  const hideStitch = new THREE.MeshBasicNodeMaterial({ fog: false, colorWrite: false });
  hideStitch.positionNode = materials.stitch.positionNode;
  const nothing = new THREE.MeshBasicNodeMaterial({ visible: false });
  const black = new THREE.MeshBasicNodeMaterial({ fog: false, color: '#000000' });
  black.positionNode = cloth;

  // A light of its own finds the animals' shadows, so the ones already in the picture are not drawn twice.
  const shade = new THREE.DirectionalLight('#ffffff', 1);
  shade.castShadow = true;
  shade.shadow.mapSize.set(1024, 1024);
  Object.assign(shade.shadow, { normalBias: 0.05, bias: -0.0006, radius: 3, autoUpdate: false });
  shade.shadow.camera.layers.enable(HERD);

  const store = (width, height, options = {}) => new THREE.RenderTarget(
    Math.min(LARGEST, Math.max(8, Math.ceil(width))), Math.min(LARGEST, Math.max(8, Math.ceil(height))), options
  );
  /** Holds finished pictures. They are as sharp as the page, so they need no smaller copies. */
  const album = (width, height) => {
    const target = store(width, height, { depthBuffer: false });
    target.texture.colorSpace = THREE.SRGBColorSpace;
    renderer.initRenderTarget(target);
    return target;
  };
  const copy = new THREE.MeshBasicNodeMaterial({ fog: false, transparent: true, blending: THREE.NoBlending, depthTest: false, depthWrite: false });
  const copied = texture(new THREE.Texture(), uv());
  copy.colorNode = copied;
  const copier = new THREE.QuadMesh(copy);
  /** Pictures some meshes at twice the size, halves that, and puts the result at x, y in an album. */
  function paste(shown, bounds, swap, to, { x, y, width, height }) {
    const twice = Math.max(width, height) * 2 <= LARGEST && width * height * 4 <= MOST;
    const size = twice ? 2 : 1;
    const shot = store(width * size, height * size, { samples: 4 });
    shot.texture.colorSpace = THREE.SRGBColorSpace;
    photograph(shot, shown, bounds, swap);
    // Each pixel is read between four of the photograph, which averages them.
    copied.value = shot.texture;
    to.viewport.set(x, y, width, height);
    const { autoClear } = renderer;
    renderer.autoClear = false;
    renderer.setRenderTarget(to);
    copier.render(renderer);
    renderer.setRenderTarget(null);
    renderer.autoClear = autoClear;
    shot.dispose();
  }

  const over = { // Colours in the pictures are already multiplied by their opacity.
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, fog: false
  };
  /** Screen colour of a picture whose light is already multiplied by its opacity. */
  const premultiplied = (c) => vec4(sRGBTransferOETF(c.rgb.div(max(c.a, 0.004))).mul(c.a), c.a);
  let made = [];
  let herdAt = 18; // how far away the animals stand
  let shaded = { l: 0, r: 0, t: 0, b: 0 }; // the part of the view the animals can shade

  /** Takes one photograph of `shown`, with `swap` giving some meshes another material for the moment. */
  function photograph(target, shown, bounds, swap) {
    Object.assign(edges, bounds);
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld();
    const wanted = new Set(shown);
    for (const m of everything) m.visible = wanted.has(m);
    const own = swap ? shown.map((m) => [m, m.material]) : [];
    for (const [m] of own) m.material = swap(m) ?? m.material;
    renderer.setRenderTarget(target);
    renderer.render(scene, lens);
    renderer.setRenderTarget(null);
    for (const [m, material] of own) m.material = material;
  }

  function dispose() {
    for (const { mesh, targets } of made) {
      cards.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
      targets.forEach((t) => t.dispose());
    }
    made = [];
  }

  /** The part of the view a layer can fill, with room for the eye to move. */
  function frame({ meshes, distance, room, floor = -9 }, view, sway) {
    const slack = [0, 1].map((k) => sway[k] * Math.abs(1 / distance - 1 / sway[2]) + 0.012);
    const all = { l: -view.side - slack[0], r: view.side + slack[0], t: view.top + slack[1], b: -view.bottom - slack[1] };
    const box = new THREE.Box3();
    const spot = new THREE.Vector3();
    const tight = { l: 9, r: -9, t: -9, b: 9 };
    for (const m of meshes) {
      if (!m.geometry.attributes.aM) continue;
      m.geometry.computeBoundingBox();
      box.copy(m.geometry.boundingBox);
      for (let i = 0; i < 8; i++) {
        spot.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(m.matrixWorld);
        const d = Math.max(1, -spot.z);
        const [x, y] = [spot.x / d, (spot.y - eyeHeight) / d];
        Object.assign(tight, { l: Math.min(tight.l, x), r: Math.max(tight.r, x), t: Math.max(tight.t, y), b: Math.min(tight.b, y) });
      }
    }
    const pad = 0.012 + (tight.t - tight.b) * 0.05;
    // Clouds and trees move by themselves, so they are pictured whole.
    if (room) return { l: tight.l - pad, r: tight.r + pad, t: tight.t + pad, b: tight.b - pad };
    return { l: Math.max(all.l, tight.l - pad), r: Math.min(all.r, tight.r + pad), t: Math.min(all.t, tight.t + pad), b: Math.max(all.b, tight.b - pad, floor) };
  }

  /** The top of a row of hills, in narrow columns from the left to the right of the view. Shares of the distance. */
  function skyline(meshes) {
    const tops = new Float32Array(COLUMNS).fill(-9);
    const spot = new THREE.Vector3();
    const column = (x) => ((x + 1) / 2) * COLUMNS;
    for (const { geometry, matrixWorld } of meshes) {
      const { position, aM } = geometry.attributes;
      if (!aM) continue;
      const seen = new Float32Array(position.count * 2);
      for (let i = 0; i < position.count; i++) {
        spot.fromBufferAttribute(position, i).applyMatrix4(matrixWorld);
        seen[i * 2] = column(spot.x / -spot.z);
        seen[i * 2 + 1] = (spot.y - eyeHeight) / -spot.z;
      }
      const index = geometry.index.array;
      for (let t = 0; t < index.length; t += 3) {
        for (let k = 0; k < 3; k++) {
          const [i, j] = [index[t + k] * 2, index[t + ((k + 1) % 3)] * 2];
          const [from, to] = seen[i] < seen[j] ? [i, j] : [j, i];
          const run = seen[to] - seen[from] || 1;
          for (let c = Math.max(0, Math.ceil(seen[from])); c <= Math.min(COLUMNS - 1, seen[to]); c++) {
            tops[c] = Math.max(tops[c], seen[from + 1] + ((seen[to + 1] - seen[from + 1]) * (c - seen[from])) / run);
          }
        }
      }
    }
    return tops;
  }

  /** Cuts a row of hills into upright strips. It leaves out the air above them, and what nearer hills always hide. */
  function strips(layer, f, sway) {
    const nearer = layer.hiddenBy.map((other) => ({ tops: other.skyline, shift: [0, 1].map((k) => sway[k] * Math.abs(1 / other.distance - 1 / layer.distance)) }));
    const between = (tops, l, r, pick, none) => {
      let best = none;
      const [from, to] = [l, r].map((x) => ((x + 1) / 2) * COLUMNS);
      for (let c = Math.floor(from); c <= Math.ceil(to); c++) best = pick(best, tops[c] ?? (none > 0 ? -9 : 9));
      return best;
    };
    const n = 48;
    const edge = (i) => f.l + ((f.r - f.l) * i) / n;
    return Array.from({ length: n }, (_, i) => {
      const [l, r] = [edge(i), edge(i + 1)];
      const t = layer.name === 'sky' ? f.t : Math.min(f.t, between(layer.skyline, l - 0.012, r + 0.012, Math.max, -9) + 0.014);
      const b = Math.max(f.b, ...nearer.map(({ tops, shift }) => between(tops, l - shift[0] - 0.002, r + shift[0] + 0.002, Math.min, 9) - shift[1] - 0.004));
      return { l, r, t, b, d: layer.distance };
    }).filter((c) => c.t > c.b);
  }

  /** Flowers share one picture. Each clump gets its own small card at its own distance. */
  function clumps(meshes, f) {
    const boxes = [];
    for (const { geometry, matrixWorld } of meshes) {
      if (!geometry.attributes.aM) continue;
      const { position } = geometry.attributes;
      const lead = Array.from({ length: position.count }, (_, i) => i);
      const find = (i) => {
        while (lead[i] !== i) i = lead[i] = lead[lead[i]];
        return i;
      };
      const index = geometry.index.array;
      for (let t = 0; t < index.length; t += 3) for (const k of [1, 2]) lead[find(index[t])] = find(index[t + k]);
      const found = new Map();
      const spot = new THREE.Vector3();
      for (let i = 0; i < position.count; i++) {
        spot.fromBufferAttribute(position, i).applyMatrix4(matrixWorld);
        const [x, y, d] = [spot.x / -spot.z, (spot.y - eyeHeight) / -spot.z, -spot.z];
        const k = find(i);
        const b = found.get(k) ?? { l: 9, r: -9, t: -9, b: 9, d: 0, n: 0, near: 1e9 };
        found.set(k, { near: Math.min(b.near, d), l: Math.min(b.l, x), r: Math.max(b.r, x), t: Math.max(b.t, y), b: Math.min(b.b, y), d: b.d + d, n: b.n + 1 });
      }
      boxes.push(...found.values());
    }
    const pad = 0.0025;
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const [a, b] = [boxes[i], boxes[j]];
        if (a.l > b.r + pad * 2 || b.l > a.r + pad * 2 || a.b > b.t + pad * 2 || b.b > a.t + pad * 2) continue;
        boxes[i] = { l: Math.min(a.l, b.l), r: Math.max(a.r, b.r), t: Math.max(a.t, b.t), b: Math.min(a.b, b.b), d: a.d + b.d, n: a.n + b.n, near: Math.min(a.near, b.near) };
        boxes.splice(j, 1);
        i = -1;
        break;
      }
    }
    return boxes.map(({ l, r, t, b, d, n, near }) => ({
      near,
      l: Math.max(f.l, l - pad), r: Math.min(f.r, r + pad), t: Math.min(f.t, t + pad), b: Math.max(f.b, b - pad), d: d / n
    })).filter((c) => c.r > c.l && c.t > c.b);
  }

  /** Finds a place for every picture on one sheet, in rows. Shrinks them all if they do not fit. */
  function arrange(list) {
    for (let scale = 1; ; scale *= 0.94) {
      for (const q of list) {
        q.width = Math.min(LARGEST - GAP, Math.max(8, Math.ceil(q.w * scale)));
        q.height = Math.min(LARGEST - GAP, Math.max(8, Math.ceil(q.h * scale)));
      }
      const width = Math.min(LARGEST, Math.max(2048, ...list.map((q) => q.width + GAP)));
      let [x, y, row] = [0, 0, 0];
      for (const q of [...list].sort((a, b) => b.height - a.height)) {
        if (x + q.width > width) [x, y, row] = [0, y + row, 0];
        Object.assign(q, { x, y });
        x += q.width + GAP;
        row = Math.max(row, q.height + GAP);
      }
      if (y + row <= LARGEST) return [width, y + row];
    }
  }

  /** The corners of one card, or of every flower or leaf on it. `grown` holds the foot of a leaf, and how far up a corner is. */
  function corners({ layer, f }, sway, add) {
    const [x, y, z] = layer.anchor;
    for (const q of layer.blades ?? []) {
      const pad = 0.0022;
      const [l, r, top, low] = [q.l - pad, q.r + pad, q.t + pad, q.b - pad];
      if (r < f.l || l > f.r || top < f.b || low > f.t) continue;
      const d = q.d / 100;
      // A blade is a strip, so it can bend.
      add(STRIPS, d, (k, side) => {
        const [a, v] = [side ? r : l, low + ((top - low) * k) / STRIPS];
        return { a, v, at: [a * d - x, eyeHeight + v * d - y, -d - z], grown: [q.x / 100, Math.max(0, eyeHeight + v * d - q.foot / 100), -d] };
      });
    }
    for (const c of layer.blades ? [] : layer.many ? clumps(layer.meshes, f) : layer.hiddenBy ? strips(layer, f, sway) : [{ ...f, d: layer.distance }]) {
      add(1, c.near ?? c.d, (k, side) => {
        const [a, v] = [side ? c.r : c.l, k ? c.t : c.b];
        return { a, v, at: [a * c.d - x, eyeHeight + v * c.d - y, -c.d - z], grown: [0, 0, 0] };
      });
    }
  }

  /** Pictures many layers on one sheet, so that all their cards are drawn in one go. */
  async function sheet(list, solid, sway, pause) {
    if (!list.length) return;
    const [width, height] = arrange(list);
    const target = album(width, height);
    const moves = uniformArray(list.map(() => new THREE.Vector4(0, 0, 1, 1)), 'vec4');
    const values = { position: [], uv: [], pin: [], grown: [] };
    const index = { under: [], over: [], behind: [], before: [] };
    const loose = []; // trees, flowers and leaves, to be sorted by distance
    for (const [i, q] of list.entries()) {
      await pause();
      const { layer, f } = q;
      const cut = layer.behind ?? [];
      const stand = (m) => {
        if (!cut.includes(m)) return null;
        const { sP, hP } = m.geometry.attributes;
        return sP ? hideStitch : hP ? nothing : hide;
      };
      paste([...cut, ...layer.meshes], f, cut.length ? stand : null, target, q);
      if (layer.room) layer.move = moves.array[i];
      const to = layer.over ? index.over : index.under;
      corners(q, sway, (steps, d, corner) => {
        const n = values.position.length / 3;
        const list = [];
        for (let k = 0; k <= steps; k++) {
          for (const side of [0, 1]) {
            const { a, v, at, grown } = corner(k, side);
            values.position.push(...at);
            values.uv.push((q.x + ((a - f.l) / (f.r - f.l)) * q.width) / width, (q.y + ((f.t - v) / (f.t - f.b)) * q.height) / height);
            values.pin.push(...layer.anchor, i);
            values.grown.push(...grown);
          }
          const j = n + k * 2;
          if (k < steps) list.push(j, j + 1, j + 2, j + 1, j + 3, j + 2);
        }
        if (solid) loose.push({ d, list });
        else to.push(...list);
      });
    }
    for (const { d, list } of loose.sort((a, b) => b.d - a.d)) (d > herdAt ? index.behind : index.before).push(...list);
    const m = new THREE.MeshBasicNodeMaterial({ ...over, depthTest: false, depthWrite: false });
    m.colorNode = premultiplied(texture(target.texture, uv()));
    const pin = attribute('pin', 'vec4');
    const move = moves.element(int(pin.w.add(0.5)));
    const p = attribute('position', 'vec3');
    const flat = p.xy.mul(move.zw);
    const [c, s] = [cos(move.y), sin(move.y)];
    const placed = vec3(flat.x.mul(c).sub(flat.y.mul(s)).add(move.x), flat.x.mul(s).add(flat.y.mul(c)), p.z).add(pin.xyz);
    const grown = attribute('grown', 'vec3');
    const tall = grown.y.div(LEAF).min(1);
    m.positionNode = solid ? placed.add(materials.lean(vec3(grown.x, 0, grown.z)).mul(tall.mul(tall))) : placed;
    const sizes = { position: 3, uv: 2, pin: 4, grown: 3 };
    const shared = Object.entries(values).map(([name, list]) => [name, new THREE.Float32BufferAttribute(list, sizes[name])]);
    let held = [target];
    for (const [name, list] of Object.entries(index)) {
      if (!list.length) continue;
      const g = new THREE.BufferGeometry();
      for (const [key, value] of shared) g.setAttribute(key, value);
      g.setIndex(list);
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false;
      mesh.renderOrder = ORDER[name];
      cards.add(mesh);
      made.push({ mesh, targets: held });
      held = [];
    }
  }

  /**
   * Takes every picture. Nothing else may draw until it is done.
   *
   * @param pixels  screen pixels for one unit of view, sharpness included
   * @param pause   lets the page answer clicks between two pictures
   */
  async function take({ view, sway, pixels, pause }) {
    dispose();
    cards.visible = false;
    const clear = renderer.getClearColor(new THREE.Color());
    const clearAlpha = renderer.getClearAlpha();
    const { backgroundNode } = scene;
    scene.backgroundNode = null;
    renderer.setClearColor(0x000000, 0);
    materials.uniforms.shimmer.value = 0;

    for (const layer of layers) {
      if (!layer.hiddenBy || layer.skyline) continue;
      layer.skyline = skyline(layer.meshes);
      await pause();
    }
    const wanted = layers.map((layer) => {
      const f = frame(layer, view, sway);
      layer.move = null;
      return { layer, f, w: (f.r - f.l) * pixels, h: (f.t - f.b) * pixels };
    }).filter(({ f }) => f.r - f.l > 0.002 && f.t - f.b > 0.002);
    // Everything is painted from far to near.
    await sheet(wanted.filter((q) => q.layer.solid), true, sway, pause);
    await sheet(wanted.filter((q) => !q.layer.solid), false, sway, pause);
    await pause();

    // The fields
    const near = sway[0] * 0.075 + 0.012;
    const f = { l: -view.side - near, r: view.side + near, t: -0.075, b: -view.bottom - sway[1] * 0.075 - 0.012 };
    const [w, h] = [(f.r - f.l) * pixels, (f.t - f.b) * pixels];
    const colour = album(w, h);
    paste(land, f, null, colour, { x: 0, y: 0, width: colour.width, height: colour.height });
    await pause();
    const plain = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    const depth = store(...MEASURED, { ...plain, type: THREE.HalfFloatType });
    const fabric = land.filter((m) => m.geometry.attributes.aM);
    photograph(depth, fabric, f, () => measure);
    await pause();
    const sparkle = store(w, h, plain);
    photograph(sparkle, land.filter((m) => !m.geometry.attributes.hP), f, (m) => (m.geometry.attributes.sP ? materials.sparkle : black));
    await pause();

    const [nx, ny] = GRID;
    const g = new THREE.PlaneGeometry(1, 1, nx - 1, ny - 1);
    g.attributes.normal.array.forEach((_, i, all) => { all[i] = i % 3 === 1 ? 1 : 0; });
    const place = uv();
    const cell = ivec2(int(place.x.mul(MEASURED[0] - 1).add(0.5)), int(float(1).sub(place.y).pow(BUNCHED).mul(MEASURED[1] - 1).add(0.5)));
    const seen = textureLoad(depth.texture, cell);
    // A hair further away than it is, so feet and stems are never cut off
    const away = mix(float(36), seen.r, seen.a).mul(1.004);
    const at = vec2(cell.x.toFloat().add(0.5).div(MEASURED[0]), cell.y.toFloat().add(0.5).div(MEASURED[1]));
    const position = vec3(
      mix(float(f.l), float(f.r), at.x).mul(away), mix(float(f.t), float(f.b), at.y).mul(away).add(eyeHeight), away.negate()
    );
    const spot = at.toVarying();
    const shot = texture(colour.texture, spot);
    const water = texture(sparkle.texture, spot);
    const glint = sin(time.mul(0.9).add(water.r.mul(40))).mul(0.5).add(0.5).pow(6).mul(0.27).mul(water.g);
    // Only the squares an animal can shade look for its shadow.
    const squares = [[], [], []];
    const { l, r, t, b } = shaded;
    const all = g.index.array;
    for (let q = 0; q < all.length; q += 6) {
      const [cx, cy] = [(all[q] % nx) / (nx - 1), (Math.floor(all[q] / nx) / (ny - 1)) ** BUNCHED];
      const [x, y] = [f.l + (f.r - f.l) * cx, f.t + (f.b - f.t) * cy];
      // The far end of the fields is ragged. The rest is solid, which is quicker to draw.
      const list = squares[x > l && x < r && y < t && y > b ? 1 : y > -0.125 ? 2 : 0];
      for (let k = 0; k < 6; k++) list.push(all[q + k]);
    }
    squares.forEach((index, kind) => {
      const shades = kind === 1;
      if (!index.length && kind !== 2) return;
      const part = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'uv']) part.setAttribute(name, g.attributes[name]);
      part.setIndex(index);
      const m = new THREE.MeshBasicNodeMaterial(kind === 2 ? { ...over } : { fog: false });
      m.positionNode = position;
      const lit = shot.rgb.mul(glint.add(1));
      m.colorNode = premultiplied(vec4(shades ? lit.mul(mix(vec3(...SHADE), vec3(1), shadow(shade))) : lit, shot.a));
      const mesh = new THREE.Mesh(part, m);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.renderOrder = -50;
      cards.add(mesh);
      made.push({ mesh, targets: kind === 2 ? [colour, depth, sparkle] : [] });
      if (!shades) return;
      // The ground hides the soles of the animals' feet.
      const cover = new THREE.MeshBasicNodeMaterial({ fog: false, colorWrite: false });
      cover.positionNode = position;
      const under = new THREE.Mesh(part, cover);
      under.layers.set(HERD);
      under.frustumCulled = false;
      under.renderOrder = -50;
      cards.add(under);
      made.push({ mesh: under, targets: [] });
    });

    materials.uniforms.shimmer.value = 1;
    renderer.setClearColor(clear, clearAlpha);
    scene.backgroundNode = backgroundNode;
  }

  /** Fits the animals' shadow to where they stand. */
  function lightAnimals(box) {
    const middle = box.getCenter(new THREE.Vector3());
    herdAt = -middle.z;
    const r = box.getSize(new THREE.Vector3()).length() * 0.62;
    const d = -box.max.z;
    const [w, h] = [(box.max.x - box.min.x) / d, (box.max.y - box.min.y) / d];
    shaded = { l: box.min.x / d - w * 0.4, r: box.max.x / d + w * 0.6, t: (box.min.y - eyeHeight) / d + h * 0.5, b: (box.min.y - eyeHeight) / d - h * 1.5 };
    shade.position.copy(light.position).sub(light.target.position).setLength(14).add(middle);
    shade.target.position.copy(middle);
    Object.assign(shade.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 30 });
    shade.shadow.camera.updateProjectionMatrix();
    shade.updateMatrixWorld();
    shade.target.updateMatrixWorld();
  }

  return {
    cards,
    take,
    lightAnimals,
    shadeAgain() { shade.shadow.needsUpdate = true; },
    size: () => made.reduce((n, { targets }) => n + targets.reduce((k, t) => k + t.width * t.height * (t.texture.type === THREE.HalfFloatType ? 8 : 4), 0), 0),
    dispose() {
      dispose();
      [measure, hide, hideStitch, nothing, black, copy].forEach((m) => m.dispose());
      shade.dispose();
    }
  };
}
