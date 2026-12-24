// Pictures of everything in the valley. Each thing is worked out once, stitch by stitch and at twice the sharpness of
// the page, with fuzz and light added. After that only the pictures are drawn. Round things keep their shape: their
// picture lies on a coarse net that is as deep as the thing itself, so near sides slide past far ones, pieces can turn,
// and a press can bend them. The whole valley takes a few draws and no shadows have to be found again.
import * as THREE from 'three/webgpu';
import {
  attribute, cos, dot, exp, float, floor, Fn, fract, If, int, ivec2, max, mix, positionView, sin, smoothstep, sRGBTransferOETF, step,
  screenUV, texture, textureLoad, uniform, uniformArray, uv, vec2, vec3, vec4
} from 'three/tsl';
import { GRASS, GROUND } from './jelly.js';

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
// The sides of one square in the net of a hill or the sky, as a share of the distance
const SQUARE = 0.0155;
// Points across the net of a round thing
const NET = 32;
// The fields are painted at -50, the animals at -35.
const ORDER = { paper: -120, sky: -110, sun: -105, spinning: -104, under: -100, over: -45, behind: -40, herd: -35, before: -30 };
// The height at which a leaf bends the most, in units of 100 mm
const LEAF = 0.53;
/** Seconds it takes to crochet the valley again */
export const MAKING = 4.6;
// Pictures on one sheet that can move by themselves
const MOVING = 24;

/**
 * @param layers    [{ name, meshes, distance, node, sharp }], the parts to picture. `node` carries a part that moves.
 * @param land      the meshes of the fields
 * @param studio    the scene with the real stitches and the light. Nothing in it is drawn on the page.
 * @param sunAt     the middle of the sun, as shares of the distance
 * @param spread    half the width of the view, as a share of the distance
 * @param stand     puts everything that moves where it stands in the pictures
 * @param tuft      { at, blades } the grass the buffalo eats: copies of blades, each at its own place
 */
export function createStills({ renderer, studio, materials, jelly, layers, land, everything, eyeHeight, sunAt, spread, stand, tuft }) {
  const cards = new THREE.Scene();
  cards.matrixWorldAutoUpdate = false;
  const { backend } = renderer;
  const LARGEST = Math.min(8192, backend.device?.limits.maxTextureDimension2D ?? backend.gl.getParameter(backend.gl.MAX_TEXTURE_SIZE));
  /** Seconds of work done. Everything worked later than this is hidden. */
  const build = uniform(99);
  const lens = new THREE.PerspectiveCamera();
  const edges = { l: -1, r: 1, t: 1, b: -1 };
  lens.position.set(0, eyeHeight, 0);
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

  const store = (width, height, options = {}) => new THREE.RenderTarget(
    Math.min(LARGEST, Math.max(8, Math.ceil(width))), Math.min(LARGEST, Math.max(8, Math.ceil(height))), options
  );
  /** Holds finished pictures, in screen colours already multiplied by their opacity. The page only has to copy them. */
  const album = (width, height) => {
    const target = store(width, height, { depthBuffer: false });
    renderer.initRenderTarget(target);
    return target;
  };

  // The darkroom: halves a photograph, and adds the fuzz and the mood of the light. It runs once for each picture.
  const darkroom = new THREE.MeshBasicNodeMaterial({ fog: false, transparent: true, blending: THREE.NoBlending, depthTest: false, depthWrite: false });
  const negative = texture(new THREE.Texture(), uv());
  const print = {
    size: uniform(new THREE.Vector2(8, 8)), // of the finished picture, in pixels
    from: uniform(new THREE.Vector2()), // the left and top of what it shows, as shares of the distance
    span: uniform(new THREE.Vector2()),
    hair: uniform(4), // the length of the fuzz in pixels
    glow: uniform(1),
    dusk: uniform(1)
  };
  darkroom.colorNode = Fn(() => {
    const here = uv();
    const px = here.mul(print.size);
    const look = (offset) => negative.sample(here.add(offset.div(print.size)));
    const seen = negative.sample(here).toVar();
    // Which way the thing lies from here. Hairs grow the other way.
    const inward = vec2(0).toVar();
    for (let i = 0; i < 8; i++) {
      const [x, y] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
      inward.addAssign(vec2(x, y).mul(look(vec2(x, y).mul(print.hair.mul(0.7))).a));
    }
    const wave = sin(px.x.mul(0.31).add(sin(px.y.mul(0.23)).mul(2.1))).add(sin(px.y.mul(0.37).add(sin(px.x.mul(0.19)).mul(2.6)))).mul(0.24);
    const aim = inward.add(vec2(0.0001, 0.0002)).normalize();
    const [c, s] = [cos(wave), sin(wave)];
    const along = vec2(aim.x.mul(c).sub(aim.y.mul(s)), aim.x.mul(s).add(aim.y.mul(c))).toVar();
    // Noise smeared along the hairs gives the hairs.
    const speck = (p) => fract(fract(dot(floor(p), vec2(0.06711056, 0.00583715))).mul(52.9829189).add(sin(dot(floor(p), vec2(12.99, 78.23))).mul(437.58)));
    const smear = float(0).toVar();
    for (let i = -3; i <= 3; i++) smear.addAssign(speck(px.mul(1.35).add(along.mul(i * 1.1))));
    const hair = smear.div(7).sub(0.5).mul(9).toVar();
    // Wool has a soft halo of very fine hairs: dense at the edge and almost nothing further out. The sun shines through it.
    const halo = vec4(0).toVar();
    [[0.25, 0.62], [0.5, 0.4], [0.75, 0.22], [1, 0.1]].forEach(([reach, dense]) => {
      const root = look(along.mul(print.hair.mul(reach)));
      halo.assign(max(halo, root.mul(smoothstep(-1.5, 1.6, hair).mul(dense))));
    });
    const toSun = vec2(...sunAt).sub(print.from.add(here.mul(print.span))).mul(vec2(1, -1)).normalize();
    const back = dot(along.negate(), toSun).mul(0.5).add(0.5).mul(0.55);
    halo.rgb.assign(mix(halo.rgb.mul(1.12), vec3(1, 0.72, 0.42).mul(halo.a), back.mul(print.glow)));
    const whole = seen.add(halo.mul(float(1).sub(seen.a))).toVar();
    // The low sun lights a pool in the middle. The sides fall into violet shade, and what is near the sun glows.
    const at = print.from.add(vec2(here.x, here.y).mul(print.span));
    const aside = at.sub(vec2(...sunAt)).mul(vec2(1, 0.8)).length().div(spread);
    const shade = smoothstep(0.3, 1.45, aside).mul(print.dusk);
    const light = whole.rgb.mul(mix(vec3(1.1, 1.05, 0.98), vec3(0.6, 0.5, 0.72), shade));
    const flare = vec3(1, 0.47, 0.13).mul(exp(aside.mul(aside).mul(-5.5))).mul(0.2).mul(print.glow).mul(whole.a);
    const lit = light.add(flare).div(max(whole.a, 0.004));
    return vec4(sRGBTransferOETF(lit.clamp(0, 1)).mul(whole.a), whole.a);
  })();
  const printer = new THREE.QuadMesh(darkroom);

  /** Pictures some meshes at twice the size, halves that, and puts the result at x, y in an album. */
  function paste(shown, bounds, swap, to, { x, y, width, height }, { hair = 0, glow = 1, dusk = 1 }) {
    const twice = Math.max(width, height) * 2 <= LARGEST && width * height * 4 <= MOST;
    const size = twice ? 2 : 1;
    const shot = store(width * size, height * size, { samples: 4, type: THREE.HalfFloatType });
    photograph(shot, shown, bounds, swap);
    // Each pixel is read between four of the photograph, which averages them.
    negative.value = shot.texture;
    print.size.value.set(width, height);
    print.from.value.set(bounds.l, bounds.t);
    print.span.value.set(bounds.r - bounds.l, bounds.b - bounds.t);
    Object.assign(print.hair, { value: hair });
    Object.assign(print.glow, { value: glow });
    Object.assign(print.dusk, { value: dusk });
    to.viewport.set(x, y, width, height);
    const { autoClear } = renderer;
    renderer.autoClear = false;
    renderer.setRenderTarget(to);
    printer.render(renderer);
    renderer.setRenderTarget(null);
    renderer.autoClear = autoClear;
    shot.dispose();
  }

  const over = { // Colours in the pictures are already multiplied by their opacity.
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, fog: false
  };
  let made = [];
  let targets = []; // what a press can find, near ones first
  let moving = []; // [the matrix the page reads, the node, the way back to where it was pictured]
  const herdAt = layers.find((l) => l.herd).distance; // how far away the animals stand

  /** Takes one photograph of `shown`, with `swap` giving some meshes another material for the moment. */
  function photograph(target, shown, bounds, swap) {
    // The page may have moved things since the last picture.
    stand();
    Object.assign(edges, bounds);
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld();
    const wanted = new Set(shown);
    for (const m of everything) m.visible = wanted.has(m);
    const own = swap ? shown.map((m) => [m, m.material]) : [];
    for (const [m] of own) m.material = swap(m) ?? m.material;
    const clear = renderer.getClearColor(new THREE.Color());
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(target);
    renderer.render(studio, lens);
    renderer.setRenderTarget(null);
    renderer.setClearColor(clear, 1);
    for (const [m, material] of own) m.material = material;
  }

  function forget(list) {
    for (const { mesh, targets: own } of list) {
      cards.remove(mesh);
      mesh.geometry.dispose();
      own.forEach((t) => t.dispose());
    }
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

  /** The sides of a cloud without its string */
  function puff({ meshes, knot }) {
    const box = { l: 9, r: -9, t: -9, b: 9 };
    const spot = new THREE.Vector3();
    for (const { geometry, matrixWorld } of meshes) {
      const { position, aM } = geometry.attributes;
      if (!aM) continue;
      for (let i = 0; i < position.count; i++) {
        if (position.getZ(i) > knot) continue;
        spot.fromBufferAttribute(position, i).applyMatrix4(matrixWorld);
        const [x, y] = [spot.x / -spot.z, (spot.y - eyeHeight) / -spot.z];
        Object.assign(box, { l: Math.min(box.l, x), r: Math.max(box.r, x), t: Math.max(box.t, y), b: Math.min(box.b, y) });
      }
    }
    return box;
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

  /** Cuts hills or sky into squares. It leaves out the air above them, and what nearer hills always hide. */
  function hillNet({ layer, f }, sway, add) {
    const nearer = layer.hiddenBy.map((other) => ({ tops: other.skyline, shift: [0, 1].map((k) => sway[k] * Math.abs(1 / other.distance - 1 / layer.distance)) }));
    const extreme = (tops, l, r, pick, none) => {
      let best = none;
      const [from, to] = [l, r].map((x) => ((x + 1) / 2) * COLUMNS);
      for (let c = Math.floor(from); c <= Math.ceil(to); c++) best = pick(best, tops[c] ?? (none > 0 ? -9 : 9));
      return best;
    };
    const [nx, ny] = [Math.ceil((f.r - f.l) / SQUARE), Math.ceil((f.t - f.b) / SQUARE)];
    const kept = new Set();
    const lows = [];
    for (let i = 0; i < nx; i++) {
      const [l, r] = [f.l + ((f.r - f.l) * i) / nx, f.l + ((f.r - f.l) * (i + 1)) / nx];
      const top = layer.name === 'sky' ? f.t : extreme(layer.skyline, l - 0.012, r + 0.012, Math.max, -9) + 0.014;
      const low = Math.max(f.b, ...nearer.map(({ tops, shift }) => extreme(tops, l - shift[0] - 0.02, r + shift[0] + 0.02, Math.min, 9) - shift[1] - 0.035));
      lows.push(low);
      for (let j = 0; j < ny; j++) {
        const [t, b] = [f.t - ((f.t - f.b) * j) / ny, f.t - ((f.t - f.b) * (j + 1)) / ny];
        if (b < top && t > low) kept.add(j * nx + i);
      }
    }
    add({ nx, ny, kept, at: (u, v) => [f.l + (f.r - f.l) * u, f.t - (f.t - f.b) * v, layer.distance],
      // The foot of a hill is sewn down behind the nearer ones.
      loose: (a, v) => {
        const k = ((a - f.l) / (f.r - f.l)) * nx - 0.5;
        const low = Math.max(lows[Math.max(0, Math.min(nx - 1, Math.floor(k)))], lows[Math.max(0, Math.min(nx - 1, Math.ceil(k)))]);
        return Math.max(0, Math.min(1, (v - low) / 0.06));
      },
      cloth: layer.name === 'sky' ? null : jelly.thing(layer.name, { foot: [0, 0, -layer.distance], tall: 9, cloth: true })
    });
  }

  /** How far away each point of a thing is, on a square net. Points beside it take the distance of the nearest edge. */
  async function relief({ layer, f }) {
    const n = NET;
    const [dx, dy] = [(f.r - f.l) / (n - 1) / 2, (f.t - f.b) / (n - 1) / 2];
    const target = store(n, n, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.HalfFloatType });
    const cut = layer.behind ?? [];
    const own = layer.meshes.filter((m) => m.geometry.attributes.aM);
    photograph(target, [...cut.filter((m) => m.geometry.attributes.aM), ...own], { l: f.l - dx, r: f.r + dx, t: f.t + dy, b: f.b - dy }, (m) => (cut.includes(m) ? hide : measure));
    const read = await renderer.readRenderTargetPixelsAsync(target, 0, 0, n, n);
    target.dispose();
    const line = read.length / n >= n * 4 ? Math.floor(read.length / n) : n * 4;
    const deep = new Float32Array(n * n);
    const cover = new Uint8Array(n * n);
    for (let j = 0; j < n; j++) {
      const from = (backend.isWebGLBackend ? n - 1 - j : j) * line;
      for (let i = 0; i < n; i++) {
        const [d, a] = [read[from + i * 4], read[from + i * 4 + 3]].map((v) => (read instanceof Uint16Array ? THREE.DataUtils.fromHalfFloat(v) : v));
        if (a > 0.5) [deep[j * n + i], cover[j * n + i]] = [d, 1];
      }
    }
    const known = Uint8Array.from(cover);
    for (let left = n; left && known.includes(0); left--) {
      const before = Uint8Array.from(known);
      for (let k = 0; k < n * n; k++) {
        if (before[k]) continue;
        let [sum, count] = [0, 0];
        for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const [i, j] = [(k % n) + x, Math.floor(k / n) + y];
          if (i < 0 || j < 0 || i >= n || j >= n || !before[j * n + i]) continue;
          sum += deep[j * n + i];
          count++;
        }
        if (count) [deep[k], known[k]] = [sum / count, 1];
      }
    }
    for (let k = 0; k < n * n; k++) if (!known[k]) deep[k] = layer.distance;
    // Steps between two parts of one thing are softened, so its picture never tears.
    const soft = deep.map((d, k) => {
      const [i, j] = [k % n, Math.floor(k / n)];
      let [sum, count] = [d * 2, 2];
      for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        if (i + x < 0 || j + y < 0 || i + x >= n || j + y >= n) continue;
        sum += deep[(j + y) * n + i + x];
        count++;
      }
      return sum / count;
    });
    return { deep: soft, cover };
  }

  /** A net over something round that has its own place on a picture. It bulges towards the viewer like a ball. */
  function round(q, box, d, name, body, add, near = d) {
    const wide = ((box.r - box.l) / 2) * d;
    const swell = (u, v) => Math.sqrt(Math.max(0, 1 - ((u * 2 - 1) ** 2 + (v * 2 - 1) ** 2) * 0.8));
    const one = jelly.thing(name, body);
    add({
      nx: 7, ny: 7, near, one,
      at: (u, v) => [box.l + (box.r - box.l) * u, box.t - (box.t - box.b) * v, d - swell(u, v) * wide * 0.8],
      slope: (u, v) => [(u * 2 - 1) * 0.8, (1 - v * 2) * 0.8, Math.max(0.2, swell(u, v))]
    });
    found.push({ ...box, d, one, name });
  }

  let blades = []; // where every blade of grass is on its sheet
  const grass = uniform(1); // how much of the tuft is left
  let found = [];

  /** Leaves that grow close together are one plant. */
  const plants = new Map();
  function clump(layer, i) {
    if (!plants.size) {
      const all = layers.filter((l) => l.kind === 'plants').flatMap((l) => l.blades.map((p, k) => ({ key: `${l.name}:${k}`, x: p.x / 100, y: p.foot / 100, z: -p.d / 100, tall: ((p.t - p.b) * p.d) / 100 })));
      const lead = all.map((_, k) => k);
      const find = (k) => (lead[k] === k ? k : (lead[k] = find(lead[k])));
      all.forEach((a, k) => all.forEach((b, j) => { if (j < k && Math.hypot(a.x - b.x, (a.z - b.z) * 0.7) < 0.34) lead[find(k)] = find(j); }));
      const groups = new Map();
      all.forEach((a, k) => groups.set(find(k), [...(groups.get(find(k)) ?? []), a]));
      for (const own of groups.values()) {
        const mean = (get) => own.reduce((n, a) => n + get(a), 0) / own.length;
        const foot = [mean((a) => a.x), Math.min(...own.map((a) => a.y)), mean((a) => a.z)];
        const body = { name: `plant:${Math.round(foot[0] * 10)}:${Math.round(foot[2] * 10)}`, foot, tall: Math.max(...own.map((a) => a.tall + a.y)) - foot[1], stiff: 0.9, speed: 9 };
        for (const a of own) plants.set(a.key, body);
      }
    }
    const body = plants.get(`${layer.name}:${i}`);
    return jelly.thing(body.name, body);
  }

  /** The nets that carry one picture: one for a round thing, one for each flower or leaf, or squares for a hill. */
  function nets(q, sway, add) {
    const { layer, f } = q;
    if (layer.kind === 'grove') {
      // Every bush is a round thing of its own.
      for (const p of layer.blades) {
        const pad = 0.0065;
        const [l, r, t, b] = [p.l - pad, p.r + pad, Math.min(f.t, p.t + pad), Math.max(f.b, p.b - pad)];
        if (r < f.l || l > f.r) continue;
        const d = p.d / 100;
        round(q, { l: Math.max(l, f.l), r: Math.min(r, f.r), t, b }, d, `${layer.name}:${Math.round(p.x)}`, { foot: [p.x / 100, p.foot / 100, -d], tall: (p.t - p.b) * d, stiff: 1.5, speed: 7 }, add);
      }
    } else if (layer.blades) {
      for (const [i, p] of layer.blades.entries()) {
        const pad = 0.0022;
        const [l, r, top, low] = [p.l - pad, p.r + pad, p.t + pad, p.b - pad];
        if (r < f.l || l > f.r || top < f.b || low > f.t) continue;
        const d = p.d / 100;
        // A blade is a strip, so it can bend.
        add({
          nx: 1, ny: STRIPS, near: d, at: (u, v) => [l + (r - l) * u, top - (top - low) * v, d],
          grown: { foot: p.foot / 100 }, one: clump(layer, i)
        });
        found.push({ l, r, t: top, b: low, d, one: clump(layer, i), name: layer.name, thin: true });
        if (layer.kind === 'plants') blades.push({ q, l, r, top, low, d });
      }
    } else if (layer.many) {
      for (const c of clumps(layer.meshes, f)) {
        const x = ((c.l + c.r) / 2) * c.d;
        round(q, c, c.d, `flower:${Math.round(x * 10)}:${Math.round(c.d * 10)}`, { foot: [x, eyeHeight + c.b * c.d, -c.d], tall: (c.t - c.b) * c.d, speed: 9 }, add, c.near);
      }
    } else if (layer.hiddenBy && layer.skyline) hillNet(q, sway, add);
    else if (layer.name === 'sky') hillNet(q, sway, add);
    else {
      // Small things need fewer squares. Empty squares are left out, with room for the fuzz.
      const n = Math.max(q.width, q.height) > 150 ? NET - 1 : 15;
      const kept = new Set();
      const [cell, room] = [(NET - 1) / n, 1 + (NET / 0.93) * 0.004 / Math.min(f.r - f.l, f.t - f.b)];
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          const [l, r, t, b] = [i * cell - room, (i + 1) * cell + room, j * cell - room, (j + 1) * cell + room].map(Math.round);
          search: for (let y = Math.max(0, t); y <= Math.min(NET - 1, b); y++) {
            for (let x = Math.max(0, l); x <= Math.min(NET - 1, r); x++) {
              if (!q.cover[y * NET + x]) continue;
              kept.add(j * n + i);
              break search;
            }
          }
        }
      }
      add({
        nx: n, ny: n, near: layer.distance,
        one: layer.body ? jelly.thing(layer.body.name, layer.body) : null,
        slope: (u, v) => {
          const [i, j] = [Math.round(u * (NET - 1)), Math.round(v * (NET - 1))];
          const deep = (x, y) => q.deep[Math.max(0, Math.min(NET - 1, y)) * NET + Math.max(0, Math.min(NET - 1, x))];
          const [dx, dy] = [((f.r - f.l) / (NET - 1)) * layer.distance * 2, ((f.t - f.b) / (NET - 1)) * layer.distance * 2];
          return new THREE.Vector3((deep(i + 1, j) - deep(i - 1, j)) / dx, (deep(i, j - 1) - deep(i, j + 1)) / dy, 1).normalize().toArray();
        },
        // The strings that clouds and smoke hang from are too thin to be measured.
        kept: /^(cloud|smoke)/.test(layer.name) ? null : kept,
        at: (u, v) => [f.l + (f.r - f.l) * u, f.t - (f.t - f.b) * v, q.deep[Math.round(v * (NET - 1)) * NET + Math.round(u * (NET - 1))]]
      });
    }
  }

  /**
   * Shows only the stitches that are made. Rows are worked from side to side and back, each stitch swells from a point,
   * and fresh yarn is bright. `when` is the time of a row, `across` runs from 0 to 1 along it.
   */
  const knitted = (picture, when, across, pixels) => Fn(() => {
    const seen = picture.toVar();
    If(build.lessThan(90), () => {
      const row = floor(pixels.y);
      const x = pixels.x.add(row.mul(0.5));
      const cell = vec2(floor(x), row);
      const back = fract(row.mul(0.5)).mul(2);
      const early = fract(fract(dot(cell, vec2(0.06711056, 0.00583715))).mul(52.9829189));
      const age = build.sub(when).sub(mix(across, across.oneMinus(), back).mul(0.07)).sub(early.mul(0.16));
      const from = vec2(fract(x).sub(0.5), fract(pixels.y).sub(0.5)).abs();
      const size = max(from.x.add(from.y.mul(0.35)), from.y).mul(1.6);
      const made = step(size, age.div(0.16)).mul(step(0, age));
      const fresh = float(1).sub(age.div(0.5).clamp(0, 1));
      seen.assign(vec4(mix(seen.rgb, vec3(1, 0.94, 0.8).mul(seen.a), fresh.mul(0.75)), seen.a).mul(made));
    });
    return seen;
  })();

  // The page behind the valley while it is made: the colours of the loading screen, with the sun turning on them
  const page = { top: uniform(0), height: uniform(1), whole: uniform(1) };
  const paper = new THREE.MeshBasicNodeMaterial({ fog: false, depthTest: false, depthWrite: false });
  const sheetOf = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); return vec3(r, g, b); };
  const down = page.top.add(screenUV.y.mul(page.height)).div(page.whole);
  paper.vertexNode = vec4(attribute('position', 'vec3').xy.mul(2), 0.5, 1);
  paper.side = THREE.DoubleSide;
  paper.colorNode = mix(mix(sheetOf('#ee9aa8'), sheetOf('#fabd9d'), down.div(0.34).clamp(0, 1)), mix(sheetOf('#ffe3b0'), sheetOf('#ffedc9'), down.sub(0.7).div(0.3).clamp(0, 1)), down.sub(0.34).div(0.36).clamp(0, 1));
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), paper);
  backdrop.frustumCulled = false;
  backdrop.renderOrder = ORDER.paper;
  cards.add(backdrop);

  /** Lava runs down the volcano wherever its yarn is orange, and lights the yarn beside it. */
  const molten = (cloth, slope, map, size) => Fn(() => {
    const out = cloth.toVar();
    If(slope.z.greaterThan(1.5), () => {
      const bright = (c) => dot(c.rgb, vec3(0.4, 0.4, 0.2));
      const heatOf = (c) => smoothstep(0.32, 0.6, c.r.sub(c.b)).mul(c.a);
      const [around, spill, whole] = [float(0).toVar(), float(0).toVar(), float(0.01).toVar()];
      for (const [x, y] of [[7, 2], [-7, -2], [2, -7], [-2, 7]]) {
        const near = map.sample(uv().add(vec2(x, y).div(size))).toVar();
        around.addAssign(bright(near));
        whole.addAssign(near.a);
      }
      for (const [x, y] of [[16, 5], [-16, -5], [5, -16], [-5, 16], [27, -21], [-27, 21], [-21, -27], [21, 27]]) spill.addAssign(heatOf(map.sample(uv().add(vec2(x, y).div(size)))));
      // Above 1 on the crown of a stitch, below 1 between two
      const knit = bright(out).div(out.a.max(0.05)).mul(whole).div(around.add(0.01)).clamp(0.55, 1.5).toVar();
      const hot = heatOf(out).toVar();
      const drop = slope.y.mul(150);
      const run = sin(drop.add(sin(slope.x.mul(60)).mul(1.8)).add(jelly.time.mul(1.1))).mul(0.5).add(0.5);
      const slow = sin(drop.mul(0.34).add(slope.x.mul(43)).add(jelly.time.mul(0.5))).mul(0.5).add(0.5);
      const heat = run.mul(0.5).add(slow.mul(0.5)).mul(0.75).add(knit.sub(1).mul(0.9)).add(0.12).clamp(0, 1);
      const lava = mix(mix(vec3(0.72, 0.09, 0.1), vec3(1, 0.4, 0.09), smoothstep(0, 0.45, heat)), vec3(1, 0.88, 0.42), smoothstep(0.45, 1, heat)).mul(knit.pow(1.3)).mul(out.a);
      const shade = sin(slope.x.mul(37).add(sin(slope.y.mul(52)).mul(1.4))).mul(0.5).add(0.5);
      const yarn = out.rgb.mul(knit.pow(1.6)).mul(mix(vec3(0.8, 0.76, 0.92), vec3(1.06, 0.98, 1), shade));
      const breath = sin(jelly.time.mul(1.1).add(slope.y.mul(30))).mul(0.16).add(0.84);
      const lit = vec3(0.85, 0.27, 0.04).mul(spill.div(8)).mul(breath).mul(knit.mul(knit)).mul(out.a);
      out.assign(vec4(mix(yarn.add(lit), lava, hot), out.a));
    });
    return out;
  })();

  /** Small balls of glowing wool that jump out of the crater and fall back. `crater` is where: a, v and the distance. */
  const crater = uniform(new THREE.Vector3(0, 0, 60));
  const EMBERS = 14;
  const embers = (() => {
    const g = new THREE.BufferGeometry();
    const [corners, seeds, index] = [[], [], []];
    for (let i = 0; i < EMBERS; i++) {
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        corners.push(x, y, 0);
        seeds.push(i / EMBERS, (i * 0.618) % 1, (i * 0.377) % 1);
      }
      index.push(...[0, 1, 2, 0, 2, 3].map((k) => k + i * 4));
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    g.setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 3));
    g.setIndex(index);
    const m = new THREE.MeshBasicNodeMaterial({ ...over, depthTest: false, depthWrite: false });
    const [corner, seed] = [attribute('position', 'vec3'), attribute('seed', 'vec3')];
    const life = fract(jelly.time.mul(seed.z.mul(0.12).add(0.2)).add(seed.x));
    const side = seed.y.sub(0.5).mul(2);
    const size = mix(0.0024, 0.005, seed.z).mul(smoothstep(0, 0.1, life)).mul(smoothstep(0.72, 1, life).oneMinus()).mul(step(90, build));
    const a = crater.x.add(side.mul(0.016)).add(side.mul(life).mul(0.05)).add(corner.x.mul(size));
    const v = crater.y.add(life.mul(life.oneMinus()).mul(mix(0.14, 0.26, seed.z))).sub(life.mul(0.03)).add(corner.y.mul(size));
    m.positionNode = vec3(a.mul(crater.z), v.mul(crater.z).add(eyeHeight), crater.z.negate());
    const spot = corner.xy.toVarying();
    const far = spot.length();
    const twist = sin(spot.x.mul(7).add(spot.y.mul(9)).add(sin(spot.y.mul(5)).mul(2))).mul(0.14).add(0.94);
    const cool = life.toVarying();
    const solid = smoothstep(0.78, 1, far).oneMinus();
    m.colorNode = vec4(mix(vec3(1, 0.84, 0.36), vec3(1, 0.42, 0.14), smoothstep(0.2, 0.9, cool)).mul(twist).mul(far.mul(far).mul(-0.3).add(1.05)), 1).mul(solid);
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = ORDER.under - 0.5;
    cards.add(mesh);
    return mesh;
  })();
  function findCrater(tops, distance) {
    const top = Math.max(...tops);
    const on = [...tops.keys()].filter((i) => tops[i] > top - 0.012);
    const [l, r] = [on[0], on[on.length - 1]];
    crater.value.set(((l + r) / COLUMNS) - 1, Math.min(...tops.slice(l, r + 1)) - 0.012, distance);
  }

  // The materials stay when the pictures are taken again, so nothing has to be compiled twice.
  const skin = (solid, deep, map, size, moves) => {
    const hang = attribute('hang', 'vec3');
    const m = new THREE.MeshBasicNodeMaterial({ ...over, depthTest: deep, depthWrite: deep, side: THREE.DoubleSide });
    const pin = attribute('pin', 'vec4'); // the matrix, when it is made, what dents it, what leans it
    const p = attribute('position', 'vec3');
    const foot = attribute('foot', 'vec4');
    const slope = attribute('slope', 'vec3');
    let at = moves.element(int(pin.x.add(0.5))).mul(vec4(p, 1)).xyz;
    if (deep) {
      // Where a piece is sewn on, it stays with the piece it hangs from.
      at = mix(moves.element(int(hang.y.add(0.5))).mul(vec4(p, 1)).xyz, at, hang.x);
    } else if (solid) {
      // Blades of the tuft are bitten off one after the other, and grow back out of the ground.
      const turn = hang.y.sub(1).mul(0.45);
      const left = mix(float(1), smoothstep(turn, turn.add(0.55), grass), step(0.5, hang.y));
      at = vec3(mix(attribute('across', 'float'), at.x, max(left, step(hang.y, 0.5))), foot.y.add(at.y.sub(foot.y).mul(left)), at.z);
      const tall = p.y.sub(foot.y).div(LEAF).clamp(0, 1);
      at = at.add(jelly.lean(vec3(foot.x, 0, foot.z)).mul(tall.mul(tall)).mul(step(pin.z, -0.5)));
    }
    const { place, light: turned } = jelly.shape(at.toVar(), pin.w, foot, slope);
    const stands = place.toVar();
    const { move, light } = jelly.bend(stands, pin.z, deep ? float(1) : hang.x);
    let spot = stands.add(move);
    if (solid) {
      // It stands on the ground, so it goes where the ground goes. The foot follows every fold, the top follows the foot.
      const high = p.y.sub(foot.y).mul(foot.w.abs()).clamp(0, 1);
      spot = spot.add(jelly.ride(vec3(mix(p.x, foot.x, high), foot.y, mix(p.z, foot.z, high)).toVar()).mul(hang.z));
    }
    m.positionNode = spot;
    const shown = knitted(map, pin.y.toVarying(), attribute('across', 'float').toVarying(), uv().mul(size).div(vec2(11, 7)));
    const lit = shown.rgb.mul(jelly.tinted(light.add(turned)).toVarying());
    m.colorNode = solid ? vec4(lit, shown.a) : molten(vec4(lit, shown.a), slope.toVarying(), map, size);
    // Pieces of the animals hide each other by depth. The thin ends of the fuzz do not.
    if (deep) m.maskNode = shown.a.greaterThan(0.06);
    return m;
  };
  const skins = [true, false].map((solid) => {
    const map = texture(new THREE.Texture(), uv());
    const size = uniform(new THREE.Vector2(8, 8));
    const moves = uniformArray(Array.from({ length: MOVING }, () => new THREE.Matrix4()), 'mat4');
    return { map, size, moves, flat: skin(solid, false, map, size, moves), deep: solid ? skin(solid, true, map, size, moves) : null };
  });
  const [things, scenery] = skins;

  /** Pictures many layers on one sheet, so that all their cards are drawn in one go. Returns what is new. */
  async function sheet(list, own, sway, pixels, pause) {
    const solid = own === things;
    const [width, height] = arrange(list);
    const target = album(width, height);
    const values = { position: [], uv: [], pin: [], foot: [], slope: [], hang: [], across: [] };
    const index = { sky: [], sun: [], under: [], over: [], behind: [], herd: [], before: [] };
    const loose = []; // trees, flowers and leaves, to be sorted by distance
    const moves = []; // the first one never moves
    const number = {};
    stand(); // The page may have moved them since. The way back must start from the pose in the pictures.
    for (const { layer } of list) {
      if (layer.node) number[layer.name] = moves.push([layer.node, layer.node.matrixWorld.clone().invert()]);
    }
    const put = ({ layer, q, f }, { nx, ny, kept, near, at, grown, one, slope, shift, cloth, loose: slack, eaten = 0, root }) => {
      const n = values.position.length / 3;
      const move = number[layer.name] ?? 0;
      const far = Math.max(0, 1 - layer.distance / 100);
      for (let j = 0; j <= ny; j++) {
        for (let k = 0; k <= nx; k++) {
          const [a, v, d] = at(k / nx, j / ny);
          let place = [a * d, eyeHeight + v * d, -d];
          values.uv.push((q.x + ((a - f.l) / (f.r - f.l)) * q.width) / width, (q.y + ((f.t - v) / (f.t - f.b)) * q.height) / height);
          if (shift) place = shift(k / nx, j / ny);
          values.position.push(...place);
          // The sky is made from the sun outwards, hills from the foot up with near ones first, and grass from far to near.
          const when = one || layer.herd ? -9
            : layer.name === 'sky' ? Math.hypot(a - sunAt[0], v - sunAt[1]) / spread * 1.1 + 0.1
              : layer.name === 'sun' ? -9 : layer.hiddenBy ? 0.35 + Math.max(0, 0.53 - far) * 1.7 + ((v - f.b) / (f.t - f.b)) * 0.7 : 1.2 + far * 2.2;
          values.pin.push(move, when, grown ? GRASS : one ? one.id : cloth ? cloth.id : GROUND - 2, one ? one.id : 0);
          values.across.push(root ?? (a / spread + 1) / 2);
          if (one) values.foot.push(...one.foot, 1 / one.tall);
          else values.foot.push(0, 0, 0, 0);
          values.slope.push(...(slope ? slope(k / nx, j / ny) : [a, v, layer.name === 'volcano' ? 2 : 1]));
          values.hang.push(
            layer.sewn ? layer.sewn(...place) : slack ? slack(a, v) : 1, layer.herd ? (layer.sewn ? number[layer.from] ?? move : move) : eaten,
            one && one.tall > 0 && one.name !== 'egret' ? 1 : 0
          );
        }
      }
      const squares = [];
      for (let j = 0; j < ny; j++) {
        for (let k = 0; k < nx; k++) {
          if (kept && !kept.has(j * nx + k)) continue;
          const c = n + j * (nx + 1) + k;
          squares.push(c, c + nx + 1, c + 1, c + 1, c + nx + 1, c + nx + 2);
        }
      }
      if (layer.herd) index.herd.push(...squares);
      else if (solid) loose.push({ d: near, squares });
      else for (const v of squares) (index[layer.name] ?? (layer.kind === 'grove' ? index.over : index.under)).push(v);
    };
    for (const q of list) {
      await pause();
      const { layer, f } = q;
      const cut = layer.behind ?? [];
      const hides = (m) => {
        if (!cut.includes(m)) return null;
        const { sP, hP } = m.geometry.attributes;
        return sP ? hideStitch : hP ? nothing : hide;
      };
      // Fuzz is as long as it would be on the real thing, so far things get less.
      const long = layer.name === 'sky' || layer.name === 'hut' ? 0 : (layer.kind === 'plants' || layer.many ? 0.02 : layer.herd ? 0.05 : 0.085) * pixels / Math.min(layer.distance, 42);
      paste([...cut, ...layer.meshes], f, cut.length ? hides : null, target, q, {
        hair: long, glow: /^(sun|sky)$/.test(layer.name) ? 0 : 1, dusk: layer.name === 'sun' ? 0 : layer.name === 'sky' ? 0.55 : layer.herd ? 0.5 : 1
      });
      nets(q, sway, (net) => put({ layer, q, f }, net));
    }
    if (solid) {
      // The tuft the buffalo eats from
      const best = blades.filter(({ q: { f }, l, r, top, low }) => top - low > 0.012 && l > f.l && r < f.r && low > f.b).sort((a, b) => a.d - b.d);
      for (const [i, { x, y, z, tall, lean }] of (best.length ? tuft.blades : []).entries()) {
        const { q, l, r, top, low, d } = best[(i * 5) % Math.min(best.length, 14)];
        const wide = ((r - l) / (top - low)) * tall * 0.5;
        put({ layer: q.layer, q, f: q.f }, {
          nx: 1, ny: STRIPS, near: -z, grown: { foot: y }, eaten: 1 + ((i * 5) % 13) / 13, root: x,
          one: jelly.thing('tuft', { foot: tuft.at, tall: 0.5, speed: 8 }),
          at: (u, v) => [l + (r - l) * u, top - (top - low) * v, d],
          shift: (u, v) => [x + (u * 2 - 1) * wide + lean * (1 - v) ** 2, y + tall * (1 - v), z]
        });
      }
      if (best.length) {
        const [x, y, z] = tuft.at;
        found.push({ l: (x - 0.4) / -z, r: (x + 0.4) / -z, t: (y + 0.45 - eyeHeight) / -z, b: (y - eyeHeight) / -z, d: -z, one: jelly.things.get('tuft'), name: 'tuft', thin: true });
      }
    }
    for (const { d, squares } of loose.sort((a, b) => b.d - a.d)) (d > herdAt ? index.behind : index.before).push(...squares);
    const sizes = { position: 3, uv: 2, pin: 4, foot: 4, slope: 3, hang: 3, across: 1 };
    const shared = Object.entries(values).map(([name, list]) => [name, new THREE.Float32BufferAttribute(list, sizes[name])]);
    const meshes = [];
    for (const [name, list] of Object.entries(index)) {
      if (!list.length) continue;
      const g = new THREE.BufferGeometry();
      for (const [key, value] of shared) g.setAttribute(key, value);
      g.setIndex(list);
      const mesh = new THREE.Mesh(g, name === 'herd' ? own.deep : own.flat);
      mesh.frustumCulled = false;
      mesh.renderOrder = ORDER[name];
      mesh.name = name;
      meshes.push({ mesh, targets: meshes.length ? [] : [target] });
    }
    return {
      meshes,
      show() {
        own.map.value = target.texture;
        own.size.value.set(width, height);
        moving.push(...moves.map(([node, back], i) => [own.moves.array[i + 1], node, back]));
      }
    };
  }

  // The fields: one picture on their real shape
  const field = {
    colour: new THREE.Texture(), depth: new THREE.Texture(), sparkle: new THREE.Texture(),
    from: uniform(new THREE.Vector4()), size: uniform(new THREE.Vector2(8, 8))
  };
  const fieldSkin = (() => {
    const place = uv();
    const cell = ivec2(int(place.x.mul(MEASURED[0] - 1).add(0.5)), int(float(1).sub(place.y).pow(BUNCHED).mul(MEASURED[1] - 1).add(0.5)));
    const seen = textureLoad(field.depth, cell);
    field.depth = seen;
    // A hair further away than it is, so feet and stems are never cut off
    const away = mix(float(36), seen.r, seen.a).mul(1.004);
    const at = vec2(cell.x.toFloat().add(0.5).div(MEASURED[0]), cell.y.toFloat().add(0.5).div(MEASURED[1]));
    const { x: l, y: r, z: t, w: b } = field.from;
    const still = vec3(mix(l, r, at.x).mul(away), mix(t, b, at.y).mul(away).add(eyeHeight), away.negate()).toVar();
    const { move, light } = jelly.bend(still, float(GROUND), jelly.rim(still));
    const spot = at.toVarying();
    const shot = field.colour = texture(field.colour, spot);
    const water = field.sparkle = texture(field.sparkle, spot);
    const glint = sin(jelly.time.mul(0.9).add(water.r.mul(40))).mul(0.5).add(0.5).pow(6).mul(0.2).mul(water.g);
    const m = new THREE.MeshBasicNodeMaterial({ ...over, depthTest: false, depthWrite: false });
    m.positionNode = still.add(move);
    const shown = knitted(shot, at.y.sqrt().mul(1.5).add(0.3).toVarying(), spot.x, spot.mul(field.size).div(vec2(11, 7)));
    m.colorNode = vec4(shown.rgb.mul(glint.add(1)).mul(jelly.tinted(light).toVarying()), shown.a);
    return m;
  })();

  /**
   * Takes every picture. The page may go on drawing the old ones.
   *
   * @param pixels  screen pixels for one unit of view, sharpness included
   * @param pause   lets the page answer clicks between two pictures
   * @returns a function that puts the new pictures in place of the old ones
   */
  async function take({ view, sway, pixels, pause }) {
    // One small picture of everything puts every shadow in the shadow map.
    const speck = store(8, 8);
    photograph(speck, everything, { l: -view.side, r: view.side, t: view.top, b: -view.bottom });
    speck.dispose();
    await pause();

    for (const layer of layers) {
      if (!layer.hiddenBy || layer.skyline || layer.name === 'sky') continue;
      layer.skyline = skyline(layer.meshes);
      if (layer.name === 'volcano') findCrater(layer.skyline, layer.distance);
      await pause();
    }
    stand();
    const wanted = layers.map((layer) => {
      const f = frame(layer, view, sway);
      return { layer, f, w: (f.r - f.l) * pixels, h: (f.t - f.b) * pixels };
    }).filter(({ f }) => f.r - f.l > 0.002 && f.t - f.b > 0.002);
    const whole = wanted.filter(({ layer }) => !layer.blades && !layer.many && !layer.hiddenBy);
    await Promise.all(whole.map(async (q) => Object.assign(q, await relief(q))));
    await pause();
    // Everything is painted from far to near.
    [blades, found] = [[], []];
    const near = await sheet(wanted.filter((q) => q.layer.solid), things, sway, pixels, pause);
    const far = await sheet(wanted.filter((q) => !q.layer.solid), scenery, sway, pixels, pause);
    await pause();
    stand();
    for (const { layer, f, cover, deep } of whole) {
      if (layer.knot) {
        // The string is so long that a net over all of it would miss the cloud.
        found.push({ ...puff(layer), d: layer.distance, one: jelly.things.get(layer.body.name), name: layer.name, node: layer.node, was: layer.node.matrixWorld.elements[12] });
        continue;
      }
      if (layer.body) found.push({ ...f, d: layer.distance, one: jelly.things.get(layer.body.name), name: layer.name, cover, deep, node: layer.herd ? null : layer.node, was: layer.node?.matrixWorld.elements[12] });
    }
    for (const { layer, f } of wanted) if (layer.hiddenBy && layer.name !== 'sky') found.push({ ...f, d: layer.distance, one: jelly.things.get(layer.name), name: layer.name, tops: layer.skyline });
    const next = found.sort((a, b) => a.d - b.d);

    // The fields
    const slack = sway[0] * 0.075 + 0.012;
    const f = { l: -view.side - slack, r: view.side + slack, t: -0.075, b: -view.bottom - sway[1] * 0.075 - 0.012 };
    const [w, h] = [(f.r - f.l) * pixels, (f.t - f.b) * pixels];
    const colour = album(w, h);
    paste(land, f, null, colour, { x: 0, y: 0, width: colour.width, height: colour.height }, { hair: 0 });
    await pause();
    const plain = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    const depth = store(...MEASURED, { ...plain, type: THREE.HalfFloatType });
    photograph(depth, land.filter((m) => m.geometry.attributes.aM), f, () => measure);
    await pause();
    const sparkle = store(w / 1.5, h / 1.5, plain);
    photograph(sparkle, land.filter((m) => !m.geometry.attributes.hP), f, (m) => (m.geometry.attributes.sP ? materials.sparkle : black));
    await pause();
    const g = new THREE.PlaneGeometry(1, 1, GRID[0] - 1, GRID[1] - 1);
    g.deleteAttribute('normal');
    const mesh = new THREE.Mesh(g, fieldSkin);
    mesh.frustumCulled = false;
    mesh.renderOrder = -50;

    // The new pictures replace the old ones between two frames.
    return () => {
      forget(made);
      moving = [];
      near.show();
      far.show();
      field.colour.value = colour.texture;
      field.depth.value = depth.texture;
      field.sparkle.value = sparkle.texture;
      field.from.value.set(f.l, f.r, f.t, f.b);
      jelly.field.value.set(f.l, f.r, f.t, f.b);
      field.size.value.set(colour.width, colour.height);
      made = [...near.meshes, ...far.meshes, { mesh, targets: [colour, depth, sparkle] }];
      for (const m of made) cards.add(m.mesh);
      targets = next;
      // The real stitches are not needed until the page changes size, so the graphics card can forget them.
      for (const e of everything) e.geometry.dispose();
    };
  }

  /** The thing at a place in the view, given as shares of the distance: { one, name, distance }, or null. */
  function find(a, v, eye) {
    let [close, least] = [null, 0.007]; // a leaf is too thin to hit, so a press just beside it counts
    for (const { l, r, t, b, d, one, name, cover, deep, thin, tops, node, was } of targets) {
      // The eye may have moved since the picture was taken.
      const [x, y] = [a + (eye.x - (node ? node.matrixWorld.elements[12] - was : 0)) / d, v + eye.y / d];
      if (thin && !close) {
        const beside = Math.hypot(Math.max(l - x, x - r, 0), Math.max(b - y, y - t, 0));
        if (beside > 0 && beside < least) close = { one, name, distance: d };
      }
      if (x < l || x > r || y < b || y > t) continue;
      if (close && close.distance < d - 0.7) return close;
      if (thin || tops) {
        if (thin || y < tops[Math.round(((x + 1) / 2) * COLUMNS)]) return { one, name, distance: d };
        continue;
      }
      const [i, j] = [(x - l) / (r - l), (t - y) / (t - b)];
      if (!cover) {
        if ((i * 2 - 1) ** 2 + (j * 2 - 1) ** 2 < 1.15) return { one, name, distance: d };
        continue;
      }
      const k = Math.round(j * (NET - 1)) * NET + Math.round(i * (NET - 1));
      if (cover[k]) return { one, name, distance: deep[k] };
    }
    return close;
  }

  return {
    cards, take, find, build, grass, page, backdrop,
    /** Moves the pictures of things that move by themselves. */
    follow() {
      for (const [matrix, node, back] of moving) matrix.multiplyMatrices(node.matrixWorld, back);
    },
    size: () => made.reduce((n, { targets: own }) => n + own.reduce((k, t) => k + t.width * t.height * (t.texture.type === THREE.HalfFloatType ? 8 : 4), 0), 0),
    dispose() {
      forget(made);
      backdrop.geometry.dispose();
      embers.geometry.dispose();
      embers.material.dispose();
      [measure, hide, hideStitch, nothing, black, darkroom, paper, fieldSkin, ...skins.flatMap((k) => [k.flat, k.deep])].forEach((m) => m?.dispose());
    }
  };
}
