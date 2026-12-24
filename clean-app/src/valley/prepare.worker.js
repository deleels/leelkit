// Unpacks the valley and works out every stitch and fibre, away from the page, so the page never freezes.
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

/** Height of the viewer's eyes, in mm. */
const VIEWER_HEIGHT = 450;

const unzip = (bytes) =>
  new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

/** Reads a valley file: header length, JSON header, stitch counts, then stitches and fabric, both gzipped. */
async function load(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Valley data: ${response.status}`);
  const file = await response.arrayBuffer();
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
 * Loose fibres, spread evenly over a piece. Pieces that never turn get none on their far side.
 * On the fields the yarn gets thicker with distance, so the fibres get longer and fewer.
 */
function fibreArrays({ position: p, normal: n, M, K, index }, fuzz, fixed, thickness, share) {
  const [P, N, D, C] = [[], [], [], []];
  // Far pieces and the fields need fewer fibres. A visitor cannot tell, and they are quicker to draw.
  let carry = 0;
  for (let t = 0; t < index.length; t += 3) {
    const [i, j, k] = [index[t], index[t + 1], index[t + 2]];
    const part = K[i * 4];
    const [length, density] = fuzz[part];
    if (!density || (fixed && (n[i * 3 + 1] > 0.6 || n[i * 3 + 2] < -0.6))) continue;
    const [ax, ay, az] = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
    const [bx, by, bz] = [p[j * 3] - ax, p[j * 3 + 1] - ay, p[j * 3 + 2] - az];
    const [cx, cy, cz] = [p[k * 3] - ax, p[k * 3 + 1] - ay, p[k * 3 + 2] - az];
    const area = Math.hypot(by * cz - bz * cy, bz * cx - bx * cz, bx * cy - by * cx) / 2;
    const thick = thickness(ay);
    carry += (area * density * share) / (thick * thick);
    while (carry > Math.random()) {
      carry--;
      let u = Math.random();
      let v = Math.random();
      if (u + v > 1) [u, v] = [1 - u, 1 - v];
      const at = (A, size, q) => A[i * size + q] * (1 - u - v) + A[j * size + q] * u + A[k * size + q] * v;
      const normal = [at(n, 3, 0), at(n, 3, 1), at(n, 3, 2)];
      const lean = [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5];
      const up = lean[0] * normal[0] + lean[1] * normal[1] + lean[2] * normal[2];
      const flat = lean.map((x, q) => x - up * normal[q]);
      const scale = (thick * length * (0.55 + Math.random() ** 3 * 0.9)) / (Math.hypot(...flat) || 1);
      for (let q = 0; q < 3; q++) {
        P.push(at(p, 3, q) - normal[q] * 0.1);
        N.push(normal[q]);
        D.push(flat[q] * scale);
      }
      P.push(part);
      C.push(0.9 + Math.random() * 0.3, at(M, 4, 0), K[i * 4 + 1], K[i * 4 + 2]);
    }
  }
  if (!P.length) return null;
  return [
    ['hP', new Float32Array(P), 4], ['hN', new Float32Array(N), 3],
    ['hD', new Float32Array(D), 3], ['hC', new Float32Array(C), 4]
  ];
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

/**
 * Sorts blades of grass or bushes into sheets, so that no two on a sheet overlap for a viewer in the middle.
 * Then each one can be pictured alone. Returns the sheets of cloth, and a way to find the sheet of a stitch.
 */
function sortApart(piece, matrix, kind, pad, gather) {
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
  const blades = new Map();
  const [ox, oy, oz] = [matrix[12], matrix[13], matrix[14]];
  const size = matrix[0];
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [p[i * 3] * size + ox, p[i * 3 + 1] * size + oy, p[i * 3 + 2] * size + oz];
    const k = find(i);
    if (!blades.has(k)) blades.set(k, { l: 9, r: -9, t: -9, b: 9, d: 0, n: 0, foot: 1e9, x: 0, y: 0, part: piece.K[i * 4], low: [1e9, 1e9, 1e9], high: [-1e9, -1e9, -1e9] });
    const q = blades.get(k);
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
      node: piece.node, kind, sheet: s, index: new Uint32Array(kept), blades: sheets[s].map(({ own, low, high, part, ...q }) => q),
      position: pick(p, 3), normal: pick(piece.normal, 3), M: pick(piece.M, 4), K: pick(piece.K, 4)
    };
  });
  const ballAt = (x, y, z) => {
    let [best, ball] = [1e9, balls[0]];
    for (const q of balls) {
      const at = [x * size + ox, y * size + oy, z * size + oz];
      // A stitch belongs to the ball whose skin it lies on, not to the one with the nearest middle.
      const far = gather
        ? Math.abs(Math.hypot(...at.map((v, k) => (v * 2 - q.low[k] - q.high[k]) / (q.high[k] - q.low[k] || 1))) - 1) * (q.high[0] - q.low[0])
        : Math.abs(q.x - at[0]) + Math.abs(q.d - at[1]) + 0.3 * Math.abs(q.y - at[2]);
      if (far < best) [best, ball] = [far, q];
    }
    return ball;
  };
  return { cloth, balls, ballAt, size, origin: [ox, oy, oz], sheetAt: (x, y, z) => ballAt(x, y, z).sheet };
}

/**
 * The pattern has no stitches where one bush hid another. Bushes can be pulled aside, so those places are filled in
 * with stitches from the same side of a bush of about the same size.
 */
function fillBushes(group, { balls, ballAt, size, origin }) {
  const place = group.arrays[0][1];
  const own = new Map(balls.map((q) => [q, []]));
  for (let i = 0; i < place.length / 4; i++) {
    const spot = [0, 1, 2].map((k) => place[i * 4 + k]);
    const q = ballAt(...spot);
    own.get(q).push({ i, at: spot.map((v, k) => ((v * size + origin[k]) * 2 - q.low[k] - q.high[k]) / (q.high[k] - q.low[k])) });
  }
  const wide = (q) => q.high[0] - q.low[0];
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
        const out = Math.max(1, 1.07 / Math.hypot(...at)); // clear of the cloth
        added.push({ i, sheet: q.sheet, part: q.part, at: at.map((v, k) => ((v * out * (q.high[k] - q.low[k]) + q.low[k] + q.high[k]) / 2 - origin[k]) / size) });
      }
    }
  }
  const sheets = [...Array.from({ length: place.length / 4 }, (_, i) => ballAt(place[i * 4], place[i * 4 + 1], place[i * 4 + 2]).sheet), ...added.map(({ sheet }) => sheet)];
  return { ...group, sheets, arrays: group.arrays.map(([name, values, n]) => {
    const all = new Float32Array(values.length + added.length * n);
    all.set(values);
    added.forEach(({ i, at, part }, j) => all.set(name === 'sP' ? [...at, part] : values.slice(i * n, i * n + n), values.length + j * n));
    return [name, all, n];
  }) };
}

/** Everything the scene needs, as plain arrays. */
async function prepare(url) {
  const data = await load(url);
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
    // Leaves bend in the wind, so they are kept apart from the ground they grow on.
    if (node === 'grove') sorted.grove = sortApart(piece, data.nodes.grove, 'grove', 0.012, gatherBushes);
    const parts = node === 'grove' ? sorted.grove.cloth : node === 'head' ? divide(piece, heads, (i) => headAt(piece.K[i * 4], piece.position[i * 3 + 1])) : node !== 'land' ? [piece] : divide(piece, kinds).flatMap((part) => {
      if (part.kind !== 'plants') return [part];
      sorted.plants = sortApart(part, data.nodes.land, 'plants', 0.0045);
      return sorted.plants.cloth;
    });
    for (const p of parts) p.fibres = fibreArrays(
      p, fuzz, node in data.nodes || /tree|cloud/.test(node),
      node === 'land' ? (y) => Math.sqrt(Math.max(0.5, (y + FIELD_START) / 1000)) * 1.3 : () => 1,
      /range|foothills|volcano|grove|smoke|sun/.test(node) ? 0.25 : node === 'land' ? 0.2 : 1
    );
    return parts;
  });
  const { ids, charts, rows, sun, clouds, trees, face, joints, base, smoke, nodes } = data;
  return {
    ids, charts, rows, sun, clouds, trees, face, joints, base, smoke, nodes, ranges, pieces,
    stitches: data.sg.flatMap((g) => {
      const group = { node: g.node, far: g.far, arrays: stitchArrays(g, data) };
      if (g.node === 'head') return divideStitches(group, heads, headAt);
      if (g.node !== 'land' && g.node !== 'grove') return [group];
      return (g.node === 'grove' ? [{ ...fillBushes(group, sorted.grove), kind: 'grove' }] : divideStitches(group, kinds)).flatMap((part) => {
        const apart = sorted[part.kind];
        if (!apart) return [part];
        const place = part.arrays[0][1];
        const at = part.sheets ?? Array.from({ length: place.length / 4 }, (_, i) => apart.sheetAt(place[i * 4], place[i * 4 + 1], place[i * 4 + 2]));
        return apart.cloth.map(({ sheet }) => ({
          ...part, sheet,
          arrays: part.arrays.map(([name, values, size]) => [name, values.filter((_, i) => at[Math.floor(i / size)] === sheet), size])
        })).filter((q) => q.arrays[0][1].length);
      });
    }),
    yarn: yarnPixels()
  };
}

self.onmessage = async ({ data: url }) => {
  try {
    const ready = await prepare(url);
    const buffers = new Set([ready.yarn.buffer]);
    for (const p of ready.pieces) {
      for (const a of [p.index, p.position, p.normal, p.M, p.K, ...(p.fibres ?? []).map((f) => f[1])]) buffers.add(a.buffer);
    }
    for (const s of ready.stitches) s.arrays.forEach(([, a]) => buffers.add(a.buffer));
    self.postMessage({ ready }, [...buffers]);
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
