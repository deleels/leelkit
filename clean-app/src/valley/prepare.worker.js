// Unpacks the valley and works out every stitch and fibre, away from the page, so the page never freezes.
import { unpack } from './pack.js';
import { yarnPixels } from './yarn.js';

// Fuzz per yarn: strand length in mm, and strands per square mm. The first match counts.
const FUZZ = [
  [/window|sky|egret_dark|egret_orange|buffalo_dark/, 0, 0], [/roof/, 5, 1.6], [/cloud/, 7, 0.3], [/smoke/, 6, 0.6], [/egret/, 1.7, 2],
  [/buffalo/, 2.3, 1.9], [/_leaves|grove/, 3.6, 0.6], [/volcano|foothill|range/, 4, 0.2], [/sun/, 4, 0.3], [/land|rice|bank/, 3.2, 0.12],
  [/trunk/, 3.6, 0.16], [/hut|pebble/, 2.8, 0.16], [/leaf|flowers|lily/, 2.2, 0.1],
  [/water/, 2.6, 0.02], [/./, 0, 0]
];

/** The fields are stored with their middle at 0. This is how far that is from the viewer, in mm. */
const FIELD_START = 1700;

/** The share of a blade of grass that is in the ground */
const SUNK = 0.3;
/** They are made longer by this, so that as much of them shows as before. */
const LONGER = 1.32;

/** Height of the viewer's eyes, in mm. */
const VIEWER_HEIGHT = 450;

const unzip = (bytes) =>
  new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

/** Reads a valley file: header length, JSON header, stitch counts, then stitches and fabric, both gzipped. */
async function open(file) {
  const start = 4 + new DataView(file).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, start - 4)));
  const [a, b, c] = head.sizes;
  const [stitches, fabric] = await Promise.all([
    unzip(new Uint8Array(file, start + a, b)),
    unzip(new Uint8Array(file, start + a + b, c))
  ]);
  return { ...head, rows: new Uint16Array(file.slice(start, start + a)), stitches, fabric };
}

// The byte holds the shade number, and for grass how high up the blade this point is.
const shadeAndHeight = (byte) => (byte >> 5) + ((byte & 31) / 31) * 0.45;

/** Stitch sizes are stored as a share of the range from 0.4 to 160 mm, on a log scale. */
const sizeOf = (byte) => 0.4 * 400 ** (byte / 255);

function readFabric({ n, ni, fabric, ids, quant }) {
  const i16 = new Int16Array(fabric, 0, n * 6);
  const i8 = new Int8Array(fabric);
  const u8 = new Uint8Array(fabric);
  const steps = new Int32Array(fabric, n * 20, ni);
  const position = new Float32Array(n * 3);
  const normal = new Float32Array(n * 3);
  const M = new Float32Array(n * 4); // light, turn round the piece, distance along it, stitch chart
  const K = new Float32Array(n * 4); // part, shade, when it is worked, spare
  const ranges = ids.map(() => [1e9, -1e9]);
  for (let i = 0; i < n; i++) {
    const part = u8[16 * n + i];
    for (let k = 0; k < 3; k++) {
      position[i * 3 + k] = i16[k * n + i] / quant[part];
      normal[i * 3 + k] = i8[(12 + k) * n + i] / 127;
    }
    M.set([u8[15 * n + i] / 255, i16[3 * n + i] / 2048, i16[4 * n + i] / 40, i16[5 * n + i]], i * 4);
    K.set([part, shadeAndHeight(u8[17 * n + i]), u8[18 * n + i] / 250, 0], i * 4);
    const z = position[i * 3 + 2];
    ranges[part][0] = Math.min(ranges[part][0], z);
    ranges[part][1] = Math.max(ranges[part][1], z);
  }
  return { position, normal, M, K, steps, ranges };
}

function stitchArrays({ start, count }, data) {
  const m = data.m;
  const place = new Int16Array(data.stitches, 0, m * 3);
  const i8 = new Int8Array(data.stitches);
  const u8 = new Uint8Array(data.stitches);
  const [P, U, S, N] = [0, 1, 2, 3].map(() => new Float32Array(count * 4));
  const O = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const j = start + i;
    const byte = (k) => u8[k * m + j];
    const unit = (k) => i8[k * m + j] / 127;
    for (let k = 0; k < 3; k++) {
      P[i * 4 + k] = place[k * m + j] / data.quant[byte(17)];
      N[i * 4 + k] = unit(6 + k);
      U[i * 4 + k] = unit(9 + k) * sizeOf(byte(15));
      S[i * 4 + k] = unit(12 + k) * sizeOf(byte(16));
    }
    P[i * 4 + 3] = byte(17);
    S[i * 4 + 3] = shadeAndHeight(byte(18));
    N[i * 4 + 3] = byte(19) / 255;
    O[i] = byte(20) / 250;
  }
  return [['sP', P, 4], ['sU', U, 4], ['sS', S, 4], ['sN', N, 4], ['sO', O, 1]];
}

/**
 * Loose fibres, spread evenly over a piece. Pieces that never turn, and the body of the buffalo, get none on their far side.
 * On the fields the yarn gets thicker with distance, so the fibres get longer and fewer.
 */
function fibreArrays({ position: p, normal: n, M, K, index }, fuzz, { fixed, stands }, thickness, share) {
  // Far pieces and the fields need fewer fibres. A visitor cannot tell, and they are quicker to draw.
  const count = index.length / 3;
  const many = new Uint16Array(count);
  let [carry, total] = [0, 0];
  for (let t = 0; t < count; t++) {
    const [i, j, k] = [index[t * 3] * 3, index[t * 3 + 1] * 3, index[t * 3 + 2] * 3];
    const density = fuzz[K[(i / 3) * 4]][1];
    if (!density || (fixed && (n[i + 1] > 0.6 || n[i + 2] < -0.6)) || (stands && n[i + 1] > 0.5)) continue;
    const [bx, by, bz] = [p[j] - p[i], p[j + 1] - p[i + 1], p[j + 2] - p[i + 2]];
    const [cx, cy, cz] = [p[k] - p[i], p[k + 1] - p[i + 1], p[k + 2] - p[i + 2]];
    const [x, y, z] = [by * cz - bz * cy, bz * cx - bx * cz, bx * cy - by * cx];
    const thick = thickness(p[i + 1]);
    carry += ((Math.sqrt(x * x + y * y + z * z) / 2) * density * share) / (thick * thick);
    while (carry > Math.random()) {
      carry--;
      many[t]++;
      total++;
    }
  }
  if (!total) return null;
  const [P, N, D, C] = [4, 3, 3, 4].map((size) => new Float32Array(total * size));
  let to = 0;
  for (let t = 0; t < count; t++) {
    const [i, j, k] = [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]];
    const part = K[i * 4];
    const length = fuzz[part][0] * thickness(p[i * 3 + 1]);
    for (let more = many[t]; more; more--, to++) {
      let u = Math.random();
      let v = Math.random();
      if (u + v > 1) [u, v] = [1 - u, 1 - v];
      const w = 1 - u - v;
      let up = 0;
      for (let q = 0; q < 3; q++) {
        const out = n[i * 3 + q] * w + n[j * 3 + q] * u + n[k * 3 + q] * v;
        const lean = Math.random() - 0.5;
        N[to * 3 + q] = out;
        D[to * 3 + q] = lean;
        P[to * 4 + q] = p[i * 3 + q] * w + p[j * 3 + q] * u + p[k * 3 + q] * v - out * 0.1;
        up += lean * out;
      }
      for (let q = 0; q < 3; q++) D[to * 3 + q] -= up * N[to * 3 + q];
      const scale = (length * (0.55 + Math.random() ** 3 * 0.9)) / (Math.hypot(D[to * 3], D[to * 3 + 1], D[to * 3 + 2]) || 1);
      for (let q = 0; q < 3; q++) D[to * 3 + q] *= scale;
      P[to * 4 + 3] = part;
      C[to * 4] = 0.9 + Math.random() * 0.3;
      C[to * 4 + 1] = M[i * 4] * w + M[j * 4] * u + M[k * 4] * v;
      C[to * 4 + 2] = K[i * 4 + 1];
      C[to * 4 + 3] = K[i * 4 + 2];
    }
  }
  return [['hP', P, 4], ['hN', N, 3], ['hD', D, 3], ['hC', C, 4]];
}

/** Splits a piece by what each part of it is: the ground, 'plants' that bend, or 'flowers'. */
function divide(piece, kinds, kindAt = (i) => kinds[piece.K[i * 4]]) {
  return [...new Set(kinds)].map((kind) => {
    const renumber = new Map();
    const index = [];
    for (let t = 0; t < piece.index.length; t += 3) {
      if (kindAt(piece.index[t]) !== kind) continue;
      for (let c = t; c < t + 3; c++) {
        const i = piece.index[c];
        if (!renumber.has(i)) renumber.set(i, renumber.size);
        index.push(renumber.get(i));
      }
    }
    const pick = (values, size) => {
      const kept = new Float32Array(renumber.size * size);
      for (const [i, j] of renumber) for (let q = 0; q < size; q++) kept[j * size + q] = values[i * size + q];
      return kept;
    };
    return {
      node: piece.node, kind, index: new Uint32Array(index),
      position: pick(piece.position, 3), normal: pick(piece.normal, 3), M: pick(piece.M, 4), K: pick(piece.K, 4)
    };
  });
}

/** The same for stitches. The part number is the fourth value of each place. */
function divideStitches(group, kinds, kindAt = (part) => kinds[part]) {
  const place = group.arrays[0][1];
  const at = Array.from({ length: place.length / 4 }, (_, i) => kindAt(place[i * 4 + 3], place[i * 4 + 1]));
  return [...new Set(kinds)].map((kind) => ({
    ...group, kind,
    arrays: group.arrays.map(([name, values, size]) =>
      [name, values.filter((_, i) => at[Math.floor(i / size)] === kind), size])
  })).filter((g) => g.arrays[0][1].length);
}

/** Which balls of the grove make up one bush: a ball on top goes with the one under it, and close ones go together. */
function gatherBushes(balls) {
  const lead = balls.map((_, i) => i);
  const find = (i) => (lead[i] === i ? i : find(lead[i]));
  const shared = (a, b) => (Math.min(a.r, b.r) - Math.max(a.l, b.l)) / Math.min(a.r - a.l, b.r - b.l);
  const low = Math.min(...balls.map((q) => q.foot)) + 45;
  balls.forEach((q, i) => {
    let [best, under] = [0, -1];
    balls.forEach((o, j) => {
      if (i === j || Math.abs(o.d - q.d) > 130) return;
      const share = shared(q, o) - Math.abs(o.d - q.d) / 400;
      if (q.foot > low && o.foot <= low && share > best) [best, under] = [share, j];
      if (q.foot <= low && o.foot <= low && shared(q, o) > 0.55 && Math.abs(o.d - q.d) < 60) lead[find(i)] = find(j);
    });
    if (under >= 0) lead[find(i)] = find(under);
  });
  return balls.map((_, i) => find(i));
}

/** The height of the cloth of the fields, on a grid, and with `partAt` its yarn. Everything is in mm. */
function levelOf({ position: p, index, K }) {
  const CELL = 5;
  const [low, high] = [[1e9, 1e9], [-1e9, -1e9]];
  for (let i = 0; i < p.length; i += 3) for (const k of [0, 1]) {
    low[k] = Math.min(low[k], p[i + k]);
    high[k] = Math.max(high[k], p[i + k]);
  }
  const [w, h] = [0, 1].map((k) => Math.ceil((high[k] - low[k]) / CELL) + 1);
  const top = new Float32Array(w * h).fill(-1e9);
  const part = new Uint8Array(w * h);
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => { const i = index[t + k] * 3; return [(p[i] - low[0]) / CELL, (p[i + 1] - low[1]) / CELL, p[i + 2]]; });
    const whole = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (!whole) continue;
    for (let y = Math.ceil(Math.min(a[1], b[1], c[1])); y <= Math.max(a[1], b[1], c[1]); y++) {
      for (let x = Math.ceil(Math.min(a[0], b[0], c[0])); x <= Math.max(a[0], b[0], c[0]); x++) {
        const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / whole;
        const v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / whole;
        if (u < -0.001 || v < -0.001 || u + v > 1.001) continue;
        const z = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]);
        if (z > top[y * w + x]) [top[y * w + x], part[y * w + x]] = [z, K[index[t] * 4]];
      }
    }
  }
  const cell = (x, y) => Math.max(0, Math.min(h - 1, Math.round((y - low[1]) / CELL))) * w + Math.max(0, Math.min(w - 1, Math.round((x - low[0]) / CELL)));
  return Object.assign((x, y) => top[cell(x, y)], { partAt: (x, y) => part[cell(x, y)] });
}

/** Sets every blade of grass into the ground, so that its widest part comes out of the cloth. */
function plant(p, count, find, level) {
  const own = new Map();
  for (let i = 0; i < count; i++) {
    const k = find(i);
    const q = own.get(k) ?? { low: 1e9, high: -1e9, x: 0, y: 0, n: 0 };
    q.low = Math.min(q.low, p[i * 3 + 2]);
    q.high = Math.max(q.high, p[i * 3 + 2]);
    own.set(k, q);
  }
  for (let i = 0; i < count; i++) {
    const q = own.get(find(i));
    if (p[i * 3 + 2] > q.low + (q.high - q.low) * 0.3) continue;
    q.x += p[i * 3];
    q.y += p[i * 3 + 1];
    q.n++;
  }
  for (const q of own.values()) {
    [q.x, q.y] = [q.x / q.n, q.y / q.n];
    const ground = level(q.x, q.y);
    q.ground = ground > -1e8 ? ground : q.low;
    q.rise = (z) => q.ground + (z - q.low - (q.high - q.low) * SUNK) * LONGER;
    q.was = (z) => (z - q.ground) / LONGER + (q.high - q.low) * SUNK + q.low;
  }
  for (let i = 0; i < count; i++) p[i * 3 + 2] = own.get(find(i)).rise(p[i * 3 + 2]);
  return own;
}

/** Shades the ground round every blade, and sews the blade on with a few whip stitches. */
function sewOn(group, roots, sew) {
  const CELL = 40;
  const near = new Map();
  for (const q of roots) {
    const key = `${Math.floor(q.x / CELL)},${Math.floor(q.y / CELL)}`;
    near.set(key, [...(near.get(key) ?? []), q]);
  }
  const place = group.arrays[0][1];
  const normal = group.arrays.find(([name]) => name === 'sN')[1];
  for (let i = 0; i < place.length / 4; i++) {
    const [x, y] = [place[i * 4], place[i * 4 + 1]];
    let shade = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      for (const q of near.get(`${Math.floor(x / CELL) + a},${Math.floor(y / CELL) + b}`) ?? []) {
        shade = Math.max(shade, Math.exp(-(((x - q.x) ** 2 + ((y - q.y) * 0.8) ** 2) / (q.wide * 1.5) ** 2)));
      }
    }
    normal[i * 4 + 3] *= 1 - shade * 0.7;
  }
  if (group.far) return group;
  const added = { sP: [], sU: [], sS: [], sN: [], sO: [] };
  for (const q of roots) {
    const n = Math.max(4, Math.round(q.wide / 3.2));
    for (let i = 0; i < n; i++) {
      const turn = -Math.PI * ((i + 0.5) / n) + Math.sin(q.x * 7 + i * 3) * 0.12; // the side the viewer sees
      const [c, k] = [Math.cos(turn), Math.sin(turn)];
      const [out, long] = [q.wide * 0.62, Math.min(11, 5 + q.wide * 0.22) * (0.85 + 0.3 * Math.abs(Math.sin(q.y + i * 5)))];
      added.sP.push(q.x + c * out, q.y + k * out, q.level(q.x + c * out, q.y + k * out) + long * 0.3, sew);
      added.sU.push(-k * long * 0.42, c * long * 0.42, 0, 0);
      added.sS.push(-c * long * 0.55, -k * long * 0.55, long * 0.72, 0.2 * (i % 3));
      added.sN.push(c * 0.72, k * 0.72, 0.6, 0.72);
      added.sO.push(0.5);
    }
  }
  return { ...group, arrays: group.arrays.map(([name, values, size]) => {
    const all = new Float32Array(values.length + added[name].length);
    all.set(values);
    all.set(added[name], values.length);
    return [name, all, size];
  }) };
}

/**
 * Sorts blades of grass or bushes into sheets, so that no two on a sheet overlap for a viewer in the middle.
 * Then each one can be pictured alone. Returns the sheets of cloth, and a way to find the sheet of a stitch.
 */
function sortApart(piece, matrix, kind, pad, gather, level) {
  const { position: p, index } = piece;
  const count = p.length / 3;
  // Blades are separate tubes. Corners in the same place belong together.
  const lead = Array.from({ length: count }, (_, i) => i);
  const find = (i) => {
    while (lead[i] !== i) i = lead[i] = lead[lead[i]];
    return i;
  };
  const same = new Map();
  for (let i = 0; i < count; i++) {
    const key = `${Math.round(p[i * 3] * 4)},${Math.round(p[i * 3 + 1] * 4)},${Math.round(p[i * 3 + 2] * 4)}`;
    if (same.has(key)) lead[find(i)] = find(same.get(key));
    else same.set(key, i);
  }
  for (let t = 0; t < index.length; t += 3) for (const k of [1, 2]) lead[find(index[t])] = find(index[t + k]);
  const planted = level && plant(p, count, find, level);
  const blades = new Map();
  const [ox, oy, oz] = [matrix[12], matrix[13], matrix[14]];
  const size = matrix[0];
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [p[i * 3] * size + ox, p[i * 3 + 1] * size + oy, p[i * 3 + 2] * size + oz];
    const k = find(i);
    if (!blades.has(k)) blades.set(k, { l: 9, r: -9, t: -9, b: 9, d: 0, n: 0, foot: 1e9, x: 0, y: 0, part: piece.K[i * 4], low: [1e9, 1e9, 1e9], high: [-1e9, -1e9, -1e9] });
    const q = blades.get(k);
    if (planted) Object.assign(q, { rise: planted.get(k).rise, was: planted.get(k).was, ground: planted.get(k).ground });
    const [a, b] = [x / y, (z - VIEWER_HEIGHT) / y];
    [x, y, z].forEach((v, k) => {
      q.low[k] = Math.min(q.low[k], v);
      q.high[k] = Math.max(q.high[k], v);
    });
    Object.assign(q, {
      l: Math.min(q.l, a), r: Math.max(q.r, a), t: Math.max(q.t, b), b: Math.min(q.b, b),
      d: q.d + y, n: q.n + 1, foot: Math.min(q.foot, z), x: q.x + x, y: q.y + z
    });
  }
  const list = [...blades.values()];
  if (kind === 'grove') {
    for (const q of list) q.faces = [];
    for (let t = 0; t < index.length; t += 3) blades.get(find(index[t])).faces.push([0, 1, 2].map((k) => [...p.subarray(index[t + k] * 3, index[t + k] * 3 + 3)]));
  }
  for (const q of list) {
    q.x /= q.n;
    q.d /= q.n;
    q.y /= q.n;
  }
  const balls = [...list];
  let whole = list;
  if (gather) {
    const bush = gather(list);
    whole = [...new Set(bush)].map((k) => {
      const own = list.filter((_, i) => bush[i] === k);
      const all = (get, pick) => pick(...own.map(get));
      const one = {
        own, l: all((q) => q.l, Math.min), r: all((q) => q.r, Math.max), t: all((q) => q.t, Math.max), b: all((q) => q.b, Math.min),
        foot: all((q) => q.foot, Math.min), d: all((q) => q.d, Math.min)
      };
      return Object.assign(one, { x: ((one.l + one.r) / 2) * one.d });
    });
  }
  const sheets = [];
  for (const q of whole.sort((a, b) => b.d - a.d)) {
    let s = sheets.findIndex((sheet) => sheet.every((o) => q.l > o.r + pad || o.l > q.r + pad || q.b > o.t + pad || o.b > q.t + pad));
    if (s < 0) s = sheets.push([]) - 1;
    q.sheet = s;
    q.own?.forEach((o) => { o.sheet = s; });
    sheets[s].push(q);
  }
  const sheetOf = Array.from({ length: count }, (_, i) => blades.get(find(i)).sheet);
  const cloth = sheets.map((_, s) => {
    const renumber = new Map();
    const kept = [];
    for (const i of index) {
      if (sheetOf[i] !== s) continue;
      if (!renumber.has(i)) renumber.set(i, renumber.size);
      kept.push(renumber.get(i));
    }
    const pick = (values, size) => {
      const out = new Float32Array(renumber.size * size);
      for (const [i, j] of renumber) for (let q = 0; q < size; q++) out[j * size + q] = values[i * size + q];
      return out;
    };
    return {
      node: piece.node, kind, sheet: s, index: new Uint32Array(kept), blades: sheets[s].map(({ own, low, high, part, rise, was, ...q }) => q),
      position: pick(p, 3), normal: pick(piece.normal, 3), M: pick(piece.M, 4), K: pick(piece.K, 4)
    };
  });
  const ballAt = (x, y, z) => {
    let [best, ball] = [1e9, balls[0]];
    if (gather) {
      // A stitch belongs to the ball whose cloth it lies on, not to the one with the nearest middle.
      const at = [x * size + ox, y * size + oy, z * size + oz];
      for (const q of balls) {
        if (at.some((v, k) => v < q.low[k] - 12 || v > q.high[k] + 12)) continue;
        const far = apartFrom(q.faces, [x, y, z]);
        if (far < best) [best, ball] = [far, q];
      }
      if (best < 1e9) return ball;
    }
    for (const q of balls) {
      const at = [x * size + ox, y * size + oy, z * size + oz];
      const far = gather
        ? Math.abs(Math.hypot(...at.map((v, k) => (v * 2 - q.low[k] - q.high[k]) / (q.high[k] - q.low[k] || 1))) - 1) * (q.high[0] - q.low[0])
        : Math.abs(q.x - at[0]) + Math.abs(q.d - at[1]) + 0.3 * Math.abs((q.was ? q.was(q.y) : q.y) - at[2]);
      if (far < best) [best, ball] = [far, q];
    }
    return ball;
  };
  const roots = planted && [...planted.values()].map((q) => ({ ...q, wide: 1, level }));
  if (roots) [...planted.keys()].forEach((k, i) => { roots[i].wide = Math.max(6, blades.get(k).high[0] - blades.get(k).low[0]); });
  return { cloth, balls, ballAt, roots, size, origin: [ox, oy, oz], sheetAt: (x, y, z) => ballAt(x, y, z).sheet };
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const crossed = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Where a line from `middle` comes out of some triangles, and which way the cloth faces there */
function outermost(faces, middle, way) {
  let best = null;
  for (const [a, b, c] of faces) {
    const [one, two, from] = [minus(b, a), minus(c, a), minus(middle, a)];
    const p = crossed(way, two);
    const whole = dot(one, p);
    if (Math.abs(whole) < 1e-9) continue;
    const u = dot(from, p) / whole;
    const q = crossed(from, one);
    const v = dot(way, q) / whole;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const far = dot(two, q) / whole;
    if (far <= 0 || (best && far <= best.far)) continue;
    const face = crossed(one, two);
    const long = Math.hypot(...face) * Math.sign(dot(face, way));
    best = { far, at: middle.map((m, k) => m + way[k] * far), up: face.map((n) => n / long) };
  }
  return best;
}
/** How far a place is from the nearest of some triangles */
function apartFrom(faces, at) {
  let best = 1e9;
  for (const [a, b, c] of faces) {
    const sides = [[a, b], [b, c], [c, a]];
    const face = crossed(minus(b, a), minus(c, a));
    const long = Math.hypot(...face);
    if (long && sides.every(([from, to]) => dot(crossed(minus(to, from), minus(at, from)), face) >= 0)) {
      best = Math.min(best, Math.abs(dot(minus(at, a), face)) / long);
      continue;
    }
    for (const [from, to] of sides) {
      const [side, own] = [minus(to, from), minus(at, from)];
      const k = Math.max(0, Math.min(1, dot(own, side) / (dot(side, side) || 1)));
      best = Math.min(best, Math.hypot(...own.map((v, i) => v - side[i] * k)));
    }
  }
  return best;
}
/** Turns `v` the way that takes the direction `from` to `to` */
function turnTo([x, y, z], from, to) {
  const long = Math.hypot(...from);
  const [a, v] = [[...from].map((n) => n / long), [x, y, z]];
  const axis = crossed(a, to);
  const share = 1 / Math.max(0.05, 1 + dot(a, to));
  const side = crossed(axis, v);
  return crossed(axis, side).map((n, k) => v[k] + side[k] + n * share);
}

/**
 * The pattern has no stitches where one bush hid another. Bushes can be pulled aside, so those places are filled in
 * with stitches from the same side of a bush of about the same size. Each one lies on the cloth of its own bush.
 */
function fillBushes(group, { balls, ballAt, size, origin }) {
  const place = group.arrays[0][1];
  const wide = (q) => q.high[0] - q.low[0];
  const [across, along, normals] = ['sU', 'sS', 'sN'].map((name) => group.arrays.find(([other]) => other === name)[1]);
  const middleOf = (q) => [0, 1, 2].map((k) => ((q.low[k] + q.high[k]) / 2 - origin[k]) / size);
  const own = new Map(balls.map((q) => [q, []]));
  for (let i = 0; i < place.length / 4; i++) {
    const spot = [0, 1, 2].map((k) => place[i * 4 + k]);
    const q = ballAt(...spot);
    // One that stands off the cloth goes down onto it, and lies along it.
    const on = outermost(q.faces, middleOf(q), minus(spot, middleOf(q)));
    if (on && on.far < 1) {
      place.set(on.at, i * 4);
      const from = [...normals.subarray(i * 4, i * 4 + 3)];
      for (const list of [across, along, normals]) list.set(turnTo(list.subarray(i * 4, i * 4 + 3), from, on.up), i * 4);
    }
    // A stitch is flat, so a long one would stick out of a small ball.
    const most = (wide(q) / size) * 0.31;
    for (const list of [across, along]) {
      const long = Math.hypot(...list.subarray(i * 4, i * 4 + 3));
      if (long > most) for (let k = 0; k < 3; k++) list[i * 4 + k] *= most / long;
    }
    own.get(q).push({ i, at: spot.map((v, k) => ((v * size + origin[k]) * 2 - q.low[k] - q.high[k]) / (q.high[k] - q.low[k])) });
  }
  const full = balls.map((q) => ({ q, dense: own.get(q).length / wide(q) ** 2 })).sort((a, b) => b.dense - a.dense).slice(0, 40).map(({ q }) => q);
  const added = [];
  for (const q of balls) {
    const taken = own.get(q).map(({ at }) => at);
    const apart = 34 / wide(q);
    for (const donor of [...full].sort((a, b) => Math.abs(Math.log(wide(a) / wide(q))) - Math.abs(Math.log(wide(b) / wide(q))))) {
      if (donor === q) continue;
      for (const { i, at } of own.get(donor)) {
        if (at[1] > 0.45 || taken.some((o) => Math.hypot(o[0] - at[0], o[1] - at[1], o[2] - at[2]) < apart)) continue;
        taken.push(at);
        const on = outermost(q.faces, middleOf(q), at.map((v, k) => v * (q.high[k] - q.low[k])));
        // A stitch from a larger bush would stick out of a small one.
        if (on) added.push({ i, less: Math.min(1, wide(q) / wide(donor)), sheet: q.sheet, part: q.part, ...on });
      }
    }
  }
  const sheets = [...Array.from({ length: place.length / 4 }, (_, i) => ballAt(place[i * 4], place[i * 4 + 1], place[i * 4 + 2]).sheet), ...added.map(({ sheet }) => sheet)];
  return { ...group, sheets, arrays: group.arrays.map(([name, values, n]) => {
    const all = new Float32Array(values.length + added.length * n);
    all.set(values);
    added.forEach(({ i, at, up, less, part }, j) => {
      const was = [...values.subarray(i * n, i * n + n)];
      const long = /s[US]/.test(name) ? less : 1;
      const turned = /s[USN]/.test(name) ? [...turnTo(was, normals.subarray(i * 4, i * 4 + 3), up).map((v) => v * long), was[3]] : was;
      all.set(name === 'sP' ? [...at, part] : turned, values.length + j * n);
    });
    return [name, all, n];
  }) };
}

/**
 * The pattern has no stitches on the fields where a tree or the hut hid them. Trees can be pulled aside and the hut can
 * burn down, so those places are filled in with stitches of the same yarn from beside them.
 */
function fillFields(group, level, matrix, hiders) {
  const place = group.arrays[0][1];
  const count = place.length / 4;
  const CELL = 30;
  const near = new Map();
  const key = (x, y) => Math.floor(x / CELL) * 4096 + Math.floor(y / CELL);
  const keep = (x, y) => { const k = key(x, y); if (near.has(k)) near.get(k).push(x, y); else near.set(k, [x, y]); };
  for (let i = 0; i < count; i++) keep(place[i * 4], place[i * 4 + 1]);
  const nearest = (x, y) => {
    let best = CELL * CELL;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const own = near.get(key(x + a * CELL, y + b * CELL)) ?? [];
      for (let i = 0; i < own.length; i += 2) {
        const far = (own[i] - x) ** 2 + (own[i + 1] - y) ** 2;
        if (far > 1e-6 && far < best) best = far;
      }
    }
    return Math.sqrt(best);
  };
  const [size, ox, oy, oz] = [matrix[0], matrix[12], matrix[13], matrix[14]];
  const added = [];
  const over = (i) => place[i * 4 + 2] - level(place[i * 4], place[i * 4 + 1]);
  for (const box of hiders) {
    const room = (box.r - box.l) * 0.12;
    const hidden = (x, y, z) => {
      const d = y * size + oy;
      const [a, v] = [(x * size + ox) / d, (z * size + oz - VIEWER_HEIGHT) / d];
      return d > box.d && a > box.l - room && a < box.r + room && v > box.b - room && v < box.t + room;
    };
    const [from, to] = [box.l - room, box.r + room];
    const donors = [];
    for (let i = 0; i < count; i++) {
      const d = place[i * 4 + 1] * size + oy;
      const a = (place[i * 4] * size + ox) / d;
      const v = (place[i * 4 + 2] * size + oz - VIEWER_HEIGHT) / d;
      if (d > box.d * 0.95 && a > from - (to - from) * 2 && a < to + (to - from) * 2 && v > box.b - room * 2 && v < box.t + room * 2 && Math.abs(over(i)) < 5) donors.push({ i, apart: nearest(place[i * 4], place[i * 4 + 1]) * 0.85 });
    }
    const wide = (to - from) * box.d / size;
    for (const across of [0.6, -0.6, 1, -1, 1.5, -1.5]) for (const deep of [0, 0.15, -0.15]) {
      for (const { i, apart } of donors) {
        const [x, y] = [place[i * 4] + across * wide, place[i * 4 + 1] + deep * wide];
        const d = y * size + oy;
        if (d < box.d || (x * size + ox) / d < from || (x * size + ox) / d > to) continue;
        const z = level(x, y);
        if (z < -1e8 || !hidden(x, y, z) || level.partAt(x, y) !== place[i * 4 + 3]) continue;
        if (nearest(x, y) < apart) continue;
        keep(x, y);
        added.push({ i, at: [x, y, z + over(i), place[i * 4 + 3]] });
      }
    }
  }
  return { ...group, arrays: group.arrays.map(([name, values, n]) => {
    const all = new Float32Array(values.length + added.length * n);
    all.set(values);
    added.forEach(({ i, at }, j) => all.set(name === 'sP' ? at : values.subarray(i * n, i * n + n), values.length + j * n));
    return [name, all, n];
  }) };
}

/** What a piece that stands on the fields hides: shares of the distance, and how far away it is. */
function hiderOf({ position: p }, matrix) {
  const box = { l: 9, r: -9, t: -9, b: 9, d: 1e9 };
  for (let i = 0; i < p.length; i += 3) {
    const [x, d, z] = [0, 1, 2].map((k) => matrix[k] * p[i] + matrix[4 + k] * p[i + 1] + matrix[8 + k] * p[i + 2] + matrix[12 + k]);
    const [a, v] = [x / d, (z - VIEWER_HEIGHT) / d];
    Object.assign(box, { l: Math.min(box.l, a), r: Math.max(box.r, a), b: Math.min(box.b, v), t: Math.max(box.t, v), d: Math.min(box.d, d) });
  }
  return box;
}

/** Everything the scene needs, as plain arrays. */
async function prepare(file) {
  const data = await open(file);
  const { position, normal, M, K, steps, ranges } = readFabric(data);
  const fuzz = data.ids.map((name) => FUZZ.find(([test]) => test.test(name)).slice(1));
  let from = 0;
  let last = 0;
  const sorted = {};
  const kinds = data.ids.map((id) => (id === 'leaf' ? 'plants' : /^(flowers|flower_eye|lily)$/.test(id) ? 'flowers' : 'land'));
  // The back of the head is sewn to the neck, and the near horn lies in front of it, so that horn is pictured apart.
  const heads = data.ids.map((id) => (/^buffalo_(cream|tan|dark)$/.test(id) ? 'horns' : 'head'));
  const headAt = (part, y) => (heads[part] === 'horns' && y < 0 ? 'horns' : 'head');
  const pieces = data.groups.flatMap(({ node, start, count }) => {
    const index = new Uint32Array(count);
    let to = from;
    for (let i = 0; i < count; i++) {
      last += steps[start + i];
      index[i] = last - from;
      to = Math.max(to, last + 1);
    }
    const cut = (values, size) => values.slice(from * size, to * size);
    const piece = { node, index, position: cut(position, 3), normal: cut(normal, 3), M: cut(M, 4), K: cut(K, 4) };
    from = to;
    if (node === 'smoke') return [];
    // Leaves bend in the wind, so they are kept apart from the ground they grow on.
    if (node === 'grove') sorted.grove = sortApart(piece, data.nodes.grove, 'grove', 0.012, gatherBushes);
    if (node === 'land') {
      piece.divided = divide(piece, kinds);
      sorted.level = levelOf(piece.divided.find(({ kind }) => kind === 'land'));
    }
    const parts = node === 'grove' ? sorted.grove.cloth : node === 'head' ? divide(piece, heads, (i) => headAt(piece.K[i * 4], piece.position[i * 3 + 1])) : node !== 'land' ? [piece] : piece.divided.flatMap((part) => {
      if (part.kind !== 'plants') return [part];
      sorted.plants = sortApart(part, data.nodes.land, 'plants', 0.0045, undefined, sorted.level);
      return sorted.plants.cloth;
    });
    for (const p of parts) p.fibres = fibreArrays(
      p, fuzz, { fixed: node in data.nodes || /tree|cloud/.test(node), stands: /^(body|[fh][lr])$/.test(node) },
      node === 'land' ? (y) => Math.sqrt(Math.max(0.5, (y + FIELD_START) / 1000)) * 1.3 : () => 1,
      /range|foothills|volcano|grove|sun/.test(node) ? 0.25 : node === 'land' ? 0.2 : 1
    );
    return parts;
  });
  const { ids, charts, rows, sun, clouds, trees, face, joints, base, nodes } = data;
  const hiders = pieces.flatMap((piece) => {
    const matrix = piece.node === 'hut' ? nodes.hut : trees[Number(/^tree(\d+)$/.exec(piece.node)?.[1]) - 1];
    return matrix ? [hiderOf(piece, matrix)] : [];
  });
  return {
    ids, charts, rows, sun, clouds, trees, face, joints, base, nodes, ranges, pieces,
    stitches: data.sg.filter((g) => g.node !== 'smoke').flatMap((g) => {
      const group = { node: g.node, far: g.far, arrays: stitchArrays(g, data) };
      if (g.node === 'head') return divideStitches(group, heads, headAt);
      if (g.node !== 'land' && g.node !== 'grove') return [group];
      return (g.node === 'grove' ? [{ ...fillBushes(group, sorted.grove), kind: 'grove' }] : divideStitches(group, kinds)).flatMap((part) => {
        const apart = sorted[part.kind];
        if (part.kind === 'land' && sorted.plants) return [sewOn(fillFields(part, sorted.level, nodes.land, hiders), sorted.plants.roots, data.ids.indexOf('sew'))];
        if (!apart) return [part];
        const place = part.arrays[0][1];
        if (part.kind === 'plants') {
          const blades = Array.from({ length: place.length / 4 }, (_, i) => apart.ballAt(place[i * 4], place[i * 4 + 1], place[i * 4 + 2]));
          part.sheets = blades.map((q) => q.sheet);
          blades.forEach((q, i) => { place[i * 4 + 2] = q.rise(place[i * 4 + 2]); });
        }
        const at = part.sheets ?? Array.from({ length: place.length / 4 }, (_, i) => apart.sheetAt(place[i * 4], place[i * 4 + 1], place[i * 4 + 2]));
        return apart.cloth.map(({ sheet }) => ({
          ...part, sheet,
          arrays: part.arrays.map(([name, values, size]) => [name, values.filter((_, i) => at[Math.floor(i / size)] === sheet), size])
        })).filter((q) => q.arrays[0][1].length);
      });
    })
  };
}

/** The buffers of all lists in a value */
function buffersIn(value, found = []) {
  if (ArrayBuffer.isView(value)) found.push(value.buffer);
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => buffersIn(v, found));
  return found;
}

self.onmessage = async ({ data }) => {
  try {
    if (data === 'yarn') {
      const yarn = yarnPixels();
      return self.postMessage({ ready: yarn }, [yarn.buffer]);
    }
    const [file, nets] = data;
    const [stitches, shapes] = await Promise.all([prepare(file), nets && unpack(nets)]);
    const ready = { ...stitches, nets: shapes };
    const buffers = new Set(buffersIn(shapes));
    for (const p of ready.pieces) {
      for (const a of [p.index, p.position, p.normal, p.M, p.K, ...(p.fibres ?? []).map((f) => f[1])]) buffers.add(a.buffer);
    }
    for (const s of ready.stitches) s.arrays.forEach(([, a]) => buffers.add(a.buffer));
    self.postMessage({ ready }, [...buffers]);
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
