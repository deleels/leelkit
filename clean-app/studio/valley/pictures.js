// Takes the pictures of the valley, once, for everybody. Each thing is worked out stitch by stitch at twice the sharpness
// of the largest page, with fuzz and light added. Round things keep their shape: their picture lies on a coarse net that is
// as deep as the thing itself, so near sides slide past far ones, pieces can turn, and a press can bend them.
import * as THREE from 'three/webgpu';
import { attribute, positionView, vec3 } from 'three/tsl';
import { COLUMNS as COLUMNS_OF_BALLS, ROWS as ROWS_OF_BALLS, SHAPES } from '../../src/valley/balls.js';
import { COLUMNS, coneOf, craterOf } from '../../src/valley/cone.js';
import { createDarkroom } from '../../src/valley/darkroom.js';
import { GRASS, GROUND } from '../../src/valley/jelly.js';
import { FRONT } from '../../src/valley/view.js';
import { closed, coneFrom, lightOn, mended, reachOf, TURN } from './winding.js';

// How finely the distance of the fields is measured
const MEASURED = [256, 256];
/** Closes the holes in a survey of the fields, where a ray fell between two pieces of cloth. One hole would drag the cloth around it far away. What reaches the edge is the sky. */
function patched({ deep, cover }, n, m) {
  const beside = (c) => [c % n > 0 ? c - 1 : -1, c % n < n - 1 ? c + 1 : -1, c - n, c + n].filter((k) => k >= 0 && k < n * m);
  const outside = new Uint8Array(n * m);
  const next = [];
  const reach = (c) => { if (!cover[c] && !outside[c]) next.push(((outside[c] = 1), c)); };
  for (let i = 0; i < n; i++) [i, (m - 1) * n + i].forEach(reach);
  for (let j = 0; j < m; j++) [j * n, j * n + n - 1].forEach(reach);
  while (next.length) beside(next.pop()).forEach(reach);
  let holes = Array.from(cover.keys()).filter((c) => !cover[c] && !outside[c]);
  while (holes.length) {
    const closed = holes.map((c) => [c, beside(c).filter((k) => cover[k])]).filter(([, near]) => near.length).map(([c, near]) => [c, near.reduce((sum, k) => sum + deep[k], 0) / near.length]);
    for (const [c, d] of closed) [deep[c], cover[c]] = [d, 1];
    holes = holes.filter((c) => !cover[c]);
  }
  return { deep, cover };
}
const STRIPS = 4;
// Empty pixels between two pictures on a sheet. The lava looks for hot yarn as far away as `FAR`.
const [GAP, FAR] = [12, 34];
// The sides of one square in the net of a hill or the sky, as a share of the distance
const SQUARE = 0.0155;
// Points across the net of a round thing, and of a bush
const NET = 32;
const BUSH = 14;
// How finely the depth of a row of bushes or hills is measured
const SURVEY = [640, 160];
const PEAK = [160, 80];
const TILE = 2048;

/**
 * @param layers    [{ name, meshes, distance, node, sharp }], the parts to picture. `node` carries a part that moves.
 * @param land      the meshes of the fields
 * @param near      how far away the ground is that still has room to move when the eye is at the side
 * @param reach     { side, top, bottom, split } the edges of everything a page can show, as shares of the distance.
 *                  Beyond `split` above and below, only tall pages look, so the pictures there are half as sharp.
 * @param pixels    pixels for one unit of view
 * @param balled    { at, size, meshes } the real smoke and lava of the volcano
 * @param tuft      { at, blades } the grass the buffalo eats: copies of blades, each at its own place
 */
export async function takePictures({ renderer, studio, materials, layers, land, everything, eyeHeight, sunAt, spread, tuft, balled, shadow, herdAt, reach: view, sway, near, pixels, things: jellies, onStep = () => {} }) {
  const darkroom = createDarkroom({ renderer, studio, everything, eyeHeight, sunAt, spread });
  const { LARGEST, store, album, hide } = darkroom;
  const { backend } = renderer;
  const thing = (name, about) => {
    const one = { ...about, name, leans: Boolean(about.leans) };
    const at = jellies.findIndex((o) => o.name === name);
    if (at < 0) return Object.assign(one, { id: jellies.push(one) });
    return Object.assign(jellies[at], one);
  };
  const crater = {};
  let [blades, found] = [[], []];
  const plants = new Map();

  // Stand-ins used while taking the pictures
  const cloth = attribute('position', 'vec3');
  const measure = new THREE.MeshBasicNodeMaterial({ fog: false });
  measure.positionNode = cloth;
  measure.colorNode = vec3(positionView.z.negate());
  const hideStitch = new THREE.MeshBasicNodeMaterial({ fog: false, colorWrite: false });
  hideStitch.positionNode = materials.stitch.positionNode;
  const nothing = new THREE.MeshBasicNodeMaterial({ visible: false });
  const black = new THREE.MeshBasicNodeMaterial({ fog: false, color: '#000000' });
  black.positionNode = cloth;
  const photograph = (...all) => {
    shadow.intensity = 1;
    darkroom.photograph(...all);
  };

  /** Pictures a part of the view in tiles, so that every tile is photographed at twice its size. */
  function paste(shown, bounds, swap, to, { x, y, width, height }, look) {
    const [wide, high] = [bounds.r - bounds.l, bounds.t - bounds.b];
    if (look.hair && (width > 4096 || height > 4096)) throw new Error('Fuzz does not cross the edge of a tile');
    const [across, down] = look.hair ? [1, 1] : [Math.ceil(width / TILE), Math.ceil(height / TILE)];
    for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) {
      const [l, r] = [i, i + 1].map((k) => Math.round((width * k) / across));
      const [t, b] = [j, j + 1].map((k) => Math.round((height * k) / down));
      const part = { l: bounds.l + (wide * l) / width, r: bounds.l + (wide * r) / width, t: bounds.t - (high * t) / height, b: bounds.t - (high * b) / height };
      darkroom.paste(shown, part, swap, to, { x: x + l, y: y + t, width: r - l, height: b - t }, look);
    }
  }

  /** The part of the view a layer can fill, with room for the eye to move. */
  function frame({ meshes, distance, room, floor = -9, beyond = 0 }, view, sway) {
    const slack = [0, 1].map((k) => sway[k] * Math.abs(1 / distance - 1 / sway[2]) + 0.012 + (k ? 0 : beyond));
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

  /** Gives the places above a hill the distance of its top, and softens the rest. */
  function filled({ deep, cover }, fallback) {
    const [w, h] = SURVEY;
    const out = Float32Array.from(deep);
    for (let i = 0; i < w; i++) {
      let last = 0;
      for (let j = h - 1; j >= 0; j--) {
        const k = j * w + i;
        if (cover[k]) last = deep[k];
        else out[k] = last || fallback;
      }
      for (let j = h - 2, k; j > 0; j--) if (!cover[(k = j * w + i)] && cover[k - w]) out[k] = out[k - w];
    }
    const reach = 6;
    const soft = (from, step, count, lines, across) => {
      const to = new Float32Array(from.length);
      for (let l = 0; l < lines; l++) for (let i = 0; i < count; i++) {
        let [sum, n] = [0, 0];
        for (let o = -reach; o <= reach; o++) if (i + o >= 0 && i + o < count) { sum += from[l * across + (i + o) * step]; n++; }
        to[l * across + i * step] = sum / n;
      }
      return to;
    };
    return soft(soft(out, 1, w, h, w), w, h, w, 1);
  }

  /** Cuts hills or sky into squares. It leaves out the air above them, and what nearer hills always hide. */
  function hillNet({ layer, f: whole, net: f = whole, depth }, sway, add) {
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
    const [w, h] = SURVEY;
    const deepAt = (u, v) => (depth ? depth[Math.round(v * (h - 1)) * w + Math.round(u * (w - 1))] : layer.distance);
    const leans = layer.name === 'volcano';
    add({ nx, ny, kept, at: (u, v) => [f.l + (f.r - f.l) * u, f.t - (f.t - f.b) * v, deepAt(u, v)],
      // The foot of a hill is sewn down behind the nearer ones.
      loose: (a, v) => {
        const k = ((a - f.l) / (f.r - f.l)) * nx - 0.5;
        const low = Math.max(lows[Math.max(0, Math.min(nx - 1, Math.floor(k)))], lows[Math.max(0, Math.min(nx - 1, Math.ceil(k)))]);
        return Math.max(0, Math.min(1, (v - low) / 0.06));
      },
      cloth: layer.name === 'sky' ? null : thing(layer.name, leans
        ? { foot: [crater.x * layer.distance, eyeHeight + f.b * layer.distance, -layer.distance], tall: (Math.max(...layer.skyline) - f.b) * layer.distance, cloth: true, speed: 6, leans }
        : { foot: [0, 0, -layer.distance], tall: 9, cloth: true }),
      leans: leans && coneOf(layer.skyline, f.b, crater.x)
    });
  }

  /** How far away each point of a layer is, and where it is covered, on a net of n by m points */
  async function survey({ layer, f }, n, m) {
    const [dx, dy] = [(f.r - f.l) / (n - 1) / 2, (f.t - f.b) / (m - 1) / 2];
    const target = store(n, m, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.HalfFloatType });
    const cut = layer.behind ?? [];
    const own = layer.meshes.filter((m) => m.geometry.attributes.aM);
    photograph(target, [...cut.filter((m) => m.geometry.attributes.aM), ...own], { l: f.l - dx, r: f.r + dx, t: f.t + dy, b: f.b - dy }, (m) => (cut.includes(m) ? hide : measure));
    const read = await renderer.readRenderTargetPixelsAsync(target, 0, 0, n, m);
    target.dispose();
    // Rows may have empty bytes at their end, all but the last one.
    const line = m > 1 ? Math.round((read.length - n * 4) / (m - 1)) : n * 4;
    const deep = new Float32Array(n * m);
    const cover = new Uint8Array(n * m);
    for (let j = 0; j < m; j++) {
      const from = (backend.isWebGLBackend ? m - 1 - j : j) * line;
      for (let i = 0; i < n; i++) {
        const [d, a] = [read[from + i * 4], read[from + i * 4 + 3]].map((v) => (read instanceof Uint16Array ? THREE.DataUtils.fromHalfFloat(v) : v));
        if (a > 0.5) [deep[j * n + i], cover[j * n + i]] = [d, 1];
      }
    }
    return { deep, cover };
  }

  /** Points beside a thing take the distance of its nearest edge, and steps between two parts of it are softened, so its picture never tears. */
  function smoothed(deep, cover, n, fallback) {
    deep = Float32Array.from(deep);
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
    for (let k = 0; k < n * n; k++) if (!known[k]) deep[k] = fallback;
    return deep.map((d, k) => {
      const [i, j] = [k % n, Math.floor(k / n)];
      let [sum, count] = [d * 2, 2];
      for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        if (i + x < 0 || j + y < 0 || i + x >= n || j + y >= n) continue;
        sum += deep[(j + y) * n + i + x];
        count++;
      }
      return sum / count;
    });
  }

  async function relief(q) {
    const { deep, cover } = await survey(q, NET, NET);
    return { deep: smoothed(deep, cover, NET, q.layer.distance), cover };
  }

  /** The real shape of one bush: how far away it is on a small net, and which way it faces there */
  function bushShape(q, box, d) {
    const [w, h] = SURVEY;
    const [deep, cover] = [new Float32Array(BUSH * BUSH), new Uint8Array(BUSH * BUSH)];
    /** The number of the measured point at column i and row j of a net of n by n over the bush */
    const pointAt = (i, j, n) => {
      const [a, v] = [box.l + ((box.r - box.l) * i) / (n - 1), box.t - ((box.t - box.b) * j) / (n - 1)];
      return Math.round(((q.f.t - v) / (q.f.t - q.f.b)) * (h - 1)) * w + Math.round(((a - q.f.l) / (q.f.r - q.f.l)) * (w - 1));
    };
    for (let j = 0; j < BUSH; j++) for (let i = 0; i < BUSH; i++) {
      const at = pointAt(i, j, BUSH);
      if (q.cover[at]) [deep[j * BUSH + i], cover[j * BUSH + i]] = [q.deep[at], 1];
    }
    const soft = smoothed(deep, cover, BUSH, d);
    const near = (i, j) => soft[Math.max(0, Math.min(BUSH - 1, j)) * BUSH + Math.max(0, Math.min(BUSH - 1, i))];
    const [dx, dy] = [((box.r - box.l) / (BUSH - 1)) * d * 2, ((box.t - box.b) / (BUSH - 1)) * d * 2];
    const spot = (u, v) => [Math.round(u * (BUSH - 1)), Math.round(v * (BUSH - 1))];
    // The banks in front hide its foot. The line where it comes out from behind them is sewn down, all along the bush.
    const [high, wide] = [box.t - box.b, box.r - box.l];
    const line = Array.from({ length: BUSH }, (_, i) => {
      const x = Math.max(0, Math.min(w - 1, Math.round(((box.l + (wide * i) / (BUSH - 1) - q.f.l) / (q.f.r - q.f.l)) * (w - 1))));
      const [from, to] = [box.t, box.b].map((v) => Math.max(0, Math.min(h - 1, Math.round(((q.f.t - v) / (q.f.t - q.f.b)) * (h - 1)))));
      for (let y = to; y > from; y--) if (q.cover[y * w + x]) return q.f.t - ((q.f.t - q.f.b) * y) / (h - 1);
      return box.b;
    });
    const sewn = line.map((_, i) => Math.max(...line.slice(Math.max(0, i - 1), i + 2)) + (high / (BUSH - 1)) * 1.1);
    const middle = [...sewn].sort((a, b) => a - b)[BUSH >> 1];
    return {
      shown: (box.t - middle) * d,
      cover: Uint8Array.from({ length: NET * NET }, (_, k) => q.cover[pointAt(k % NET, Math.floor(k / NET), NET)]), // where it can be pressed
      loose: (a, v) => {
        const low = sewn[Math.max(0, Math.min(BUSH - 1, Math.round(((a - box.l) / wide) * (BUSH - 1))))];
        return Math.max(0, Math.min(1, (v - low) / (box.t - low)));
      },
      at: (u, v) => [box.l + (box.r - box.l) * u, box.t - (box.t - box.b) * v, near(...spot(u, v))],
      slope(u, v) {
        const [i, j] = spot(u, v);
        return new THREE.Vector3((near(i + 1, j) - near(i - 1, j)) / dx, (near(i, j - 1) - near(i, j + 1)) / dy, 1).normalize().toArray();
      }
    };
  }

  /** A net over something round that has its own place on a picture. It bulges towards the viewer like a ball. */
  function round(q, box, d, name, body, add, near = d, shape = null) {
    const wide = ((box.r - box.l) / 2) * d;
    const swell = (u, v) => Math.sqrt(Math.max(0, 1 - ((u * 2 - 1) ** 2 + (v * 2 - 1) ** 2) * 0.8));
    if (shape) body.shown = shape.shown;
    const one = thing(name, body);
    add({
      nx: shape ? BUSH - 1 : 7, ny: shape ? BUSH - 1 : 7, near, one,
      at: shape?.at ?? ((u, v) => [box.l + (box.r - box.l) * u, box.t - (box.t - box.b) * v, d - swell(u, v) * wide * 0.8]),
      slope: shape?.slope ?? ((u, v) => [(u * 2 - 1) * 0.8, (1 - v * 2) * 0.8, Math.max(0.2, swell(u, v))]),
      loose: shape?.loose,
      // A wide bush rolls less, so its ends are not torn off the ground.
      rolls: shape && [Math.min(0.9, (0.6 * shape.shown) / wide), 1 / shape.shown]
    });
    found.push({ ...box, d, near, one, name, ...(shape && { cover: shape.cover }) });
  }

  function clump(layer, i) {
    if (!plants.size) {
      const all = layers.filter((l) => l.kind === 'plants').flatMap((l) => l.blades.map((p, k) => ({ key: `${l.name}:${k}`, x: p.x / 100, y: p.ground / 100, z: -p.d / 100, tall: ((p.t - p.b) * p.d) / 100 })));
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
    return thing(body.name, body);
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
        const box = { l: Math.max(l, f.l), r: Math.min(r, f.r), t, b };
        round(q, box, d, `${layer.name}:${Math.round(p.x)}`, { foot: [p.x / 100, eyeHeight + p.b * d, -d], tall: (p.t - p.b) * d, stiff: 1.4, speed: 7, give: 1.7, turns: 0.56 }, add, d, bushShape(q, box, d));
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
          grown: true, at0: [((p.l + p.r) / 2) * d, p.ground / 100, -d], one: clump(layer, i)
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
        one: layer.body ? thing(layer.body.name, layer.body) : null,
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

  /** Finds a place for every picture on one sheet, in rows. */
  function arrange(list, least = 1024) {
    const sorted = [...list].sort((a, b) => b.height - a.height);
    let best = null;
    for (let width = Math.max(least, ...list.map((q) => q.width + GAP)); width <= LARGEST; width += 256) {
      let [x, y, row] = [0, 0, 0];
      const spots = new Map();
      for (const q of sorted) {
        if (x + q.width + GAP > width) [x, y, row] = [0, y + row, 0];
        spots.set(q, [x, y]);
        x += q.width + GAP;
        row = Math.max(row, q.height + GAP);
      }
      const height = y + row;
      if (height > LARGEST) continue;
      const cost = width * height * (Math.max(width, height) > 4096 ? 4 : 1);
      if (!best || cost < best.cost) best = { cost, size: [width, height], spots };
    }
    if (!best) throw new Error('The pictures do not fit on one sheet');
    for (const [q, [x, y]] of best.spots) Object.assign(q, { x, y });
    return best.size;
  }

  async function pixelsOf(target) {
    const { width, height } = target;
    const read = await renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height);
    const line = height > 1 ? Math.round((read.length - width * 4) / (height - 1)) : width * 4;
    const out = new Uint8Array(width * height * 4);
    for (let j = 0; j < height; j++) out.set(read.subarray((backend.isWebGLBackend ? height - 1 - j : j) * line, (backend.isWebGLBackend ? height - 1 - j : j) * line + width * 4), j * width * 4);
    return { width, height, data: out };
  }

  /** Which parts of the two pictures of the turned mountain the page can need */
  function sidesOf({ width, f, layer }, whole) {
    const share = width / (f.r - f.l);
    const [l, r] = reachOf(coneFrom(layer.meshes, layer.turner, eyeHeight), f).map((a, k) => Math.round((a - f.l) * share) + (k ? -8 : 8));
    return [{ left: whole.left, width: l - whole.left }, { left: r, width: whole.left + whole.width - r }];
  }

  /** Pictures many layers, and packs what their nets use on one sheet, so that all their cards are drawn in one go. */
  async function sheet(list, solid) {
    for (const q of list) Object.assign(q, { width: Math.max(8, Math.ceil((q.f.r - q.f.l) * q.pixels)), height: Math.max(8, Math.ceil((q.f.t - q.f.b) * q.pixels)) });
    const pieces = [];
    const moves = [];
    const put = (q, { nx, ny, kept, near, at, at0, grown, one, leans, slope, shift, cloth, loose: slack, eaten = 0, root, rolls }, own = pieces) => {
      const { layer, f } = q;
      let move = 0;
      if (layer.node) {
        move = moves.findIndex(({ node }) => node === layer.name) + 1;
        if (!move) move = moves.push({ node: layer.name, back: layer.node.matrixWorld.clone().invert().toArray() });
      }
      const far = Math.max(0, 1 - layer.distance / 100);
      const points = [];
      for (let j = 0; j <= ny; j++) for (let k = 0; k <= nx; k++) {
        const [a, v, d] = at(k / nx, j / ny);
        const place = shift ? shift(k / nx, j / ny) : [a * d, eyeHeight + v * d, -d];
        // The sky is made from the sun outwards, hills from the foot up with near ones first, and grass from far to near.
        const when = one ? -9
          : layer.name === 'sky' ? Math.hypot(a - sunAt[0], v - sunAt[1]) / spread * 1.1 + 0.1
            : layer.hiddenBy ? 0.35 + Math.max(0, 0.53 - far) * 1.7 + ((v - f.b) / (f.t - f.b)) * 0.7 : 1.2 + far * 2.2;
        const { aside, down } = leans ? leans.cone(a, v) : {};
        points.push({
          x: ((a - f.l) / (f.r - f.l)) * q.width, y: ((f.t - v) / (f.t - f.b)) * q.height, position: place,
          pin: [move, when, grown ? GRASS : one ? one.id : cloth ? cloth.id : GROUND - 2, one ? one.id : leans ? cloth.id : 0],
          across: [root ?? (a / spread + 1) / 2],
          foot: one ? [one.foot[0], at0?.[1] ?? one.foot[1], one.foot[2], 1 / one.tall] : leans ? [...cloth.foot, 1 / cloth.tall] : [0, 0, 0, 0],
          slope: slope ? slope(k / nx, j / ny) : [a, v, leans ? 2 + leans.half(v, a) : 1],
          hang: leans ? [slack(a, v), aside, down] : rolls ? [slack(a, v), ...rolls] : [slack ? slack(a, v) : 1, eaten, one && one.tall > 0 ? 1 : 0]
        });
      }
      const [numbers, used, squares] = [new Map(), [], []];
      const number = (i) => {
        if (!numbers.has(i)) numbers.set(i, used.push(points[i]) - 1);
        return numbers.get(i);
      };
      for (let j = 0; j < ny; j++) for (let k = 0; k < nx; k++) {
        if (kept && !kept.has(j * nx + k)) continue;
        const c = j * (nx + 1) + k;
        squares.push(...[c, c + nx + 1, c + 1, c + 1, c + nx + 1, c + nx + 2].map(number));
      }
      if (squares.length) own.push({ q, near, points: used, squares, group: solid ? (near > herdAt ? 'behind' : 'before') : layer.kind === 'grove' ? 'over' : layer.name === 'sky' ? 'sky' : 'under' });
    };
    for (const q of list) nets(q, sway, (net) => {
      if (!q.layer.knot) return put(q, net);
      // The string of a cloud is one narrow piece of its own, so the empty sky beside it takes no room on the sheet.
      const { nx, ny } = net;
      const { l, r, t } = puff(q.layer);
      const low = Math.max(0, Math.floor(((q.f.t - t - 0.004) / (q.f.t - q.f.b)) * ny));
      const [from, to] = [Math.floor(nx * 0.5) - 1, Math.floor(nx * 0.5) + 1];
      if (r <= l) throw new Error(`${q.layer.name} has no body`);
      const cells = (keeps) => new Set(Array.from({ length: nx * ny }, (_, c) => c).filter((c) => keeps(c % nx, Math.floor(c / nx))));
      put(q, { ...net, kept: cells((x, y) => y < low && x >= from && x <= to) });
      put(q, { ...net, kept: cells((x, y) => y >= low) });
    });
    if (solid) {
      // The tuft the buffalo eats from
      const best = blades.filter(({ q: { f }, l, r, top, low }) => top - low > 0.012 && l > f.l && r < f.r && low > f.b).sort((a, b) => a.d - b.d);
      for (const [i, { x, y, z, tall, lean }] of (best.length ? tuft.blades : []).entries()) {
        const { q, l, r, top, low, d } = best[(i * 5) % Math.min(best.length, 14)];
        const wide = ((r - l) / (top - low)) * tall * 0.5;
        put(q, {
          nx: 1, ny: STRIPS, near: -z, grown: { foot: y }, eaten: 1 + ((i * 5) % 13) / 13, root: x,
          one: thing('tuft', { foot: tuft.at, tall: 0.5, speed: 8 }),
          at: (u, v) => [l + (r - l) * u, top - (top - low) * v, d],
          shift: (u, v) => [x + (u * 2 - 1) * wide + lean * (1 - v) ** 2, y + tall * (1 - v), z]
        });
      }
      if (best.length) {
        const [x, y, z] = tuft.at;
        found.push({ l: (x - 0.4) / -z, r: (x + 0.4) / -z, t: (y + 0.45 - eyeHeight) / -z, b: (y - eyeHeight) / -z, d: -z, one: { name: 'tuft' }, name: 'tuft', thin: true });
      }
    }

    // What the nets use of each picture: one piece for each net, or all of it if they overlap.
    const boxes = [];
    for (const q of list) {
      const own = pieces.filter((p) => p.q === q);
      if (!own.length) continue;
      const edge = q.layer.name === 'volcano' ? FAR : GAP / 2;
      const around = (points) => {
        const box = { l: 1e9, r: 0, t: 1e9, b: 0 };
        for (const { x, y } of points) Object.assign(box, { l: Math.min(box.l, x), r: Math.max(box.r, x), t: Math.min(box.t, y), b: Math.max(box.b, y) });
        const [l, r, t, b] = [Math.max(0, Math.floor(box.l) - edge), Math.min(q.width, Math.ceil(box.r) + edge), Math.max(0, Math.floor(box.t) - edge), Math.min(q.height, Math.ceil(box.b) + edge)];
        return { q, left: l, top: t, width: r - l, height: b - t };
      };
      const each = own.map((p) => around(p.points));
      const whole = around(own.flatMap((p) => p.points));
      if (q.layer.name === 'volcano') whole.sides = sidesOf(q, whole);
      const cost = ({ width, height }) => (width + GAP) * (height + GAP);
      const apart = each.reduce((n, b) => n + cost(b), 0) < cost(whole);
      if (whole.sides) Object.assign(whole, { rest: whole.width, width: whole.width + whole.sides.reduce((n, s) => n + s.width + GAP, 0) });
      own.forEach((p, i) => { p.box = apart ? each[i] : whole; });
      boxes.push(...(apart ? each : [whole]));
    }
    const size = arrange(boxes, solid ? 512 : 1024);
    // The hidden sides of the mountain lie to the left and to the right of its picture.
    for (const b of boxes) if (b.sides) [b.x, b.sides[0].x, b.sides[1].x] = [b.x + b.sides[0].width + GAP, b.x, b.x + b.sides[0].width + GAP + b.rest + GAP];
    let turned = null;
    const data = new Uint8Array(size[0] * size[1] * 4);
    for (const [i, q] of list.entries()) {
      const { layer, f } = q;
      const wanted = boxes.filter((b) => b.q === q);
      if (!wanted.length) continue;
      onStep(`${layer.name} ${i + 1} of ${list.length}`);
      const cut = layer.behind ?? [];
      const hides = (m) => {
        if (!cut.includes(m)) return null;
        const { sP, hP } = m.geometry.attributes;
        return sP ? hideStitch : hP ? nothing : hide;
      };
      // Fuzz is as long as it would be on the real thing, so far things get less.
      const long = layer.name === 'sky' || layer.name === 'hut' ? 0 : (layer.kind === 'plants' || layer.many ? 0.02 : 0.085) * q.pixels / Math.min(layer.distance, 42);
      const shoot = async () => {
        const target = album(q.width, q.height);
        paste([...cut, ...layer.meshes], f, cut.length ? hides : null, target, { x: 0, y: 0, width: q.width, height: q.height }, { hair: long, glow: layer.name === 'sky' ? 0 : 1, dusk: layer.name === 'sky' ? 0.55 : 1 });
        const seen = await pixelsOf(target);
        target.dispose();
        return seen;
      };
      const lay = (seen, { left, top, width, height, x, y }) => {
        for (let j = 0; j < height; j++) data.set(seen.data.subarray(((top + j) * q.width + left) * 4, ((top + j) * q.width + left + width) * 4), ((y + j) * size[0] + x) * 4);
      };
      const seen = layer.name === 'volcano' ? mended(await shoot(), pixels * 0.008) : await shoot();
      for (const b of wanted) lay(seen, { ...b, width: b.rest ?? b.width });
      const [whole] = wanted.filter((b) => b.sides);
      if (!whole) continue;
      const cone = coneFrom(layer.meshes, layer.turner, eyeHeight);
      const shots = [{ ...seen, turned: 0 }];
      for (const [k, way] of [1, -1].entries()) {
        layer.turner.rotation.z += way * TURN;
        layer.turner.updateMatrixWorld(true);
        const other = closed(await shoot());
        layer.turner.rotation.z -= way * TURN;
        layer.turner.updateMatrixWorld(true);
        shots.push({ ...other, turned: way * TURN });
        lay(other, { ...whole, ...whole.sides[k] });
      }
      const share = [q.width / (f.r - f.l) / size[0], -q.height / (f.t - f.b) / size[1]];
      const tops = layer.hiddenBy.map((other) => other.skyline);
      turned = {
        cone, perShare: share, ends: [f.l + whole.left / (q.width / (f.r - f.l)), f.l + (whole.left + whole.rest) / (q.width / (f.r - f.l))],
        // What to add on the sheet to go from a place on the mountain to the same place on its side
        sides: whole.sides.map((s) => (s.x - s.left - whole.x + whole.left) / size[0]),
        box: whole.sides.map((s) => [s.x / size[0], whole.y / size[1], (s.x + s.width) / size[0], (whole.y + whole.height) / size[1]]),
        high: Math.max(...layer.skyline) - f.b,
        ...lightOn(cone, shots, f, (a) => Math.max(f.b, ...tops.map((t) => t[Math.max(0, Math.min(COLUMNS - 1, Math.round(((a + 1) / 2) * COLUMNS)))])) - 0.02)
      };
    }
    const sizes = { position: 3, uv: 2, pin: 4, foot: 4, slope: 3, hang: 3, across: 1 };
    const [values, index] = [Object.fromEntries(Object.keys(sizes).map((k) => [k, []])), {}];
    // Painted from far to near
    let count = 0;
    for (const { points, squares, box, group } of pieces.sort((a, b) => (solid || a.group === 'over' ? b.near - a.near : 0))) {
      for (const p of points) {
        values.uv.push((p.x - box.left + box.x) / size[0], (p.y - box.top + box.y) / size[1]);
        for (const name of ['position', 'pin', 'foot', 'slope', 'hang', 'across']) values[name].push(...p[name]);
      }
      const into = (index[group] ??= []);
      for (const s of squares) into.push(s + count);
      count += points.length;
    }
    return {
      picture: { width: size[0], height: size[1], data },
      nets: {
        size, moves, values: Object.fromEntries(Object.entries(values).map(([name, list]) => [name, new Float32Array(list)])),
        index: Object.fromEntries(Object.entries(index).map(([name, list]) => [name, new Uint32Array(list)]))
      },
      mountain: turned
    };
  }

  // One small picture of everything puts every shadow in the shadow map.
  shadow.needsUpdate = true;
  const speck = store(8, 8);
  photograph(speck, everything, { l: -view.side, r: view.side, t: view.top, b: -view.bottom });
  speck.dispose();

  const CELL = 208;
  const ballSheet = album(COLUMNS_OF_BALLS * CELL, ROWS_OF_BALLS * CELL);
  balled.meshes.forEach((own, i) => {
    const [cx, cy, d] = balled.at;
    const r = (balled.size * 1.22) / d;
    const box = { l: cx / d - r, r: cx / d + r, t: (cy - eyeHeight) / d + r, b: (cy - eyeHeight) / d - r };
    darkroom.paste(own, box, null, ballSheet, { x: (i % COLUMNS_OF_BALLS) * CELL, y: Math.floor(i / COLUMNS_OF_BALLS) * CELL, width: CELL, height: CELL }, { hair: SHAPES[i].hair ?? 4, dusk: 0, glow: 0 });
  });

  for (const layer of layers) {
    if (!layer.hiddenBy || layer.name === 'sky') continue;
    layer.skyline = skyline(layer.meshes);
    if (layer.name === 'volcano') Object.assign(crater, craterOf(layer.skyline), { distance: layer.distance });
  }
  const bulk = spread < 0.4 ? 0.58 : 1; // On a narrow page the headline is close to the volcano.
  thing('smoke', { foot: [crater.x * crater.distance, eyeHeight + crater.v * crater.distance, -crater.distance], tall: 9.5 * bulk, stiff: 1.1, speed: 3 });

  const wanted = layers.map((layer) => ({ layer, f: frame(layer, view, sway), pixels })).filter(({ f }) => f.r - f.l > 0.002 && f.t - f.b > 0.002)
    .flatMap((q) => {
      if (q.layer.name !== 'sky' || q.f.t <= view.split[0]) return [q];
      const { f } = q;
      const mid = view.split[0];
      const pad = 8 / pixels;
      return [
        { ...q, net: { ...f, t: mid }, f: { ...f, t: mid + pad } },
        { ...q, net: { ...f, b: mid }, f: { ...f, b: mid - pad * 2 }, pixels: pixels / 2 }
      ];
    });
  const whole = wanted.filter(({ layer }) => !layer.blades && !layer.many && !layer.hiddenBy);
  for (const q of whole) Object.assign(q, await relief(q));
  for (const q of wanted) {
    if (q.layer.kind === 'grove') Object.assign(q, await survey(q, ...SURVEY));
    else if (q.layer.hiddenBy && q.layer.name !== 'sky') q.depth = filled(await survey(q, ...SURVEY), q.layer.distance);
  }
  const things = await sheet(wanted.filter((q) => q.layer.solid), true);
  const scenery = await sheet(wanted.filter((q) => !q.layer.solid), false);
  for (const { layer, f, cover, deep } of whole) {
    const was = layer.node?.matrixWorld.elements.slice(12, 14);
    const about = { d: layer.distance, one: layer.body, name: layer.name, node: layer.node ? layer.name : null, was };
    // The string is so long that a net over all of it would miss the cloud.
    if (layer.knot) found.push({ ...puff(layer), ...about });
    else if (layer.body) found.push({ ...f, ...about, cover, deep: Float32Array.from(deep) });
  }
  for (const { layer, f } of wanted) if (layer.hiddenBy && layer.name !== 'sky') found.push({ ...f, d: layer.distance, one: { name: layer.name }, name: layer.name, tops: layer.skyline });
  const plume = jellies.find((o) => o.name === 'smoke');
  found.push({ l: crater.x - (plume.tall * 0.42 + bulk) / crater.distance, r: crater.x + (1.6 * bulk) / crater.distance, b: crater.v - 0.004, t: crater.v + (plume.tall + 1.5) / crater.distance, d: crater.distance + 0.5, one: plume, name: 'smoke' });

  // The fields. Their lower part is half as sharp.
  onStep('fields');
  // The nearest ground moves the most when the eye moves, so it needs the most room.
  const slack = sway[0] / near + 0.012;
  const f = { l: -view.side - slack, r: view.side + slack, t: -0.075, b: Math.max(-view.bottom - sway[1] / near, -eyeHeight / FRONT) - 0.012 };
  const upper = Math.min(1, (f.t + view.split[1]) / (f.t - f.b));
  const [w, h] = [Math.ceil((f.r - f.l) * pixels), Math.ceil((f.t - f.b) * pixels * (upper + (1 - upper) / 2))];
  const line = Math.round((h * upper) / (upper + (1 - upper) / 2));
  const colour = album(w, h);
  const sparkle = store(w / 1.5, h / 1.5, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const cut = f.t - (f.t - f.b) * upper;
  const halves = [[{ ...f, b: cut }, 0, line], [{ ...f, t: cut }, line, h]];
  for (const [part, from, to] of halves) {
    if (to === from) continue;
    paste(land, part, null, colour, { x: 0, y: from, width: w, height: to - from }, { hair: 0, lit: undefined });
    const [top, low] = [from, to].map((y) => Math.round((y / h) * sparkle.height));
    sparkle.viewport.set(0, top, sparkle.width, low - top);
    const { autoClear } = renderer;
    renderer.autoClear = from === 0;
    photograph(sparkle, land.filter((m) => !m.geometry.attributes.hP), part, (m) => (m.geometry.attributes.sP ? materials.sparkle : black));
    renderer.autoClear = autoClear;
  }
  const { deep, cover } = patched(await survey({ layer: { meshes: land }, f }, ...MEASURED), ...MEASURED);
  const mountain = wanted.find(({ layer }) => layer.name === 'volcano');
  const result = {
    pictures: { things: things.picture, scenery: scenery.picture, field: await pixelsOf(colour), sparkle: await pixelsOf(sparkle), balls: await pixelsOf(ballSheet) },
    nets: {
      pixels, crater, bulk, things: things.nets, scenery: scenery.nets, mountain: scenery.mountain, jelly: jellies,
      found: found.sort((a, b) => (a.near ?? a.d) - (b.near ?? b.d)).map(({ one, ...rest }) => ({ ...rest, one: one.name })),
      peak: { f: mountain.f, depth: Float32Array.from({ length: PEAK[0] * PEAK[1] }, (_, i) => mountain.depth[Math.round((Math.floor(i / PEAK[0]) / (PEAK[1] - 1)) * (SURVEY[1] - 1)) * SURVEY[0] + Math.round(((i % PEAK[0]) / (PEAK[0] - 1)) * (SURVEY[0] - 1))]), size: PEAK, tops: mountain.layer.skyline, distance: mountain.layer.distance, nearer: mountain.layer.hiddenBy.map((l) => l.skyline) },
      field: { ...f, size: [w, h], upper, line: line / h, deep: Uint16Array.from(deep, (d, i) => (cover[i] ? THREE.DataUtils.toHalfFloat(d) : 0)) }
    }
  };
  for (const t of [colour, sparkle, ballSheet]) t.dispose();
  return result;
}
