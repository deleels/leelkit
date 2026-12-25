import { ball, bent, cord, dice, moved, petal } from './shapes.js';

const { cos, sin, PI, abs } = Math;
const TURN = PI * 2;
const dyed = (low, high, at) => (far) => (far < at ? low : high);

/** Petals worked around a ring that faces the viewer */
function ring(any, { count, from, cup = 0, lean = 0, turn = 0, sway = 0.07, vary = 0.07, deep = 0, ...shape }) {
  return Array.from({ length: count }, (_, i) => {
    const own = petal({ ...shape, long: shape.long * any(1 - vary, 1 + vary), wide: shape.wide * any(1 - vary, 1 + vary) });
    const [curl, twist] = [cup * any(0.8, 1.2), any(-0.12, 0.12)];
    const curved = bent(own, (p) => {
      const y = p.y / shape.long;
      p.z += curl * y * y - (abs(p.x) ** 2) * 0.03 + p.x * twist;
      return p;
    });
    const folded = moved(curved, [0, from, 0], [lean + any(-0.05, 0.05), 0, 0]);
    return moved(folded, [0, 0, deep + (i % 2) * 0.7], [0, 0, turn + (i / count) * TURN + any(-sway, sway)]);
  }).flat();
}

const curve = (lean, bow) => (high) => (t) => [lean * t * t + bow * sin(t * PI), t * high, 0];

function plant({ high, path, head, tilt = [-0.25, 0, 0], leaves = [], thick = 1.55, yarn = 'green' }) {
  const line = path(high);
  const [x, y, z] = line(1);
  return [
    ...cord({ long: high + 1.5, thick: thick * 1.12, thin: thick, path: line, yarn: () => yarn }),
    ...moved(head, [x, y, z + 1], tilt),
    ...leaves.flatMap((one) => leaf(line, one))
  ];
}

/** A leaf sewn to the stem at a share of its height */
function leaf(line, { at, side, long, wide, up = 0.75, bow = 5, yarn = 'green', turn = 0.35, sharp = 0.95 }) {
  const flat = petal({ long, wide, thick: 1.5, full: 0.4, sharp, yarn: () => yarn });
  const curved = bent(flat, (p) => {
    const y = p.y / long;
    p.z += abs(p.x) * 0.34 - bow * 0.4 * y * y;
    p.x += side * bow * y * y;
    return p;
  });
  const [x, y] = line(at);
  return moved(curved, [x + side * 0.6, y, 0.8], [0.12, side * turn, -side * (PI / 2 - up)]);
}

const blade = (any, { x, z, long, wide, lean, yarn }) => {
  const flat = petal({ long, wide, thick: 1.35, full: 0.3, sharp: 1.15, yarn: () => yarn });
  return moved(bent(flat, (p) => {
    const y = p.y / long;
    p.x += lean * y * y;
    p.y -= abs(lean) * 0.28 * y * y;
    p.z += abs(p.x - lean * y * y) * 0.3 + any(-0.01, 0.01);
    return p;
  }), [x, -2, z], [0, any(-0.35, 0.35), -lean * 0.006]);
};

const knots = (any, { count, radius, size, high, yarn }) => Array.from({ length: count }, (_, i) => {
  const out = radius * Math.sqrt((i + 0.3) / count);
  const way = i * 2.39996;
  return moved(ball({ wide: size * any(0.9, 1.12), rows: 4, yarn: () => yarn(i / count) }), [cos(way) * out, sin(way) * out, high * (1 - (out / radius) ** 2 * 0.8)], [any(-0.4, 0.4), any(-0.4, 0.4), 0]);
}).flat();

export const GARDEN = {
  daisy(any) {
    const head = [
      ...ring(any, { count: 11, from: 3.6, long: 12, wide: 6.1, full: 0.66, sharp: 0.42, cup: 1.2, yarn: dyed('cream_low', 'cream', 0.34) }),
      ...moved(ball({ wide: 5.4, high: 3.4, rows: 7, yarn: dyed('gold', 'gold_low', 0.82) }), [0, 0, 1.6])
    ];
    return plant({ high: 47, path: curve(3, -2.4), head, tilt: [-0.3, 0.12, 0.1], leaves: [{ at: 0.22, side: -1, long: 20, wide: 8 }, { at: 0.36, side: 1, long: 17, wide: 7.4, up: 0.95 }] });
  },
  sunny(any) {
    const head = [
      ...ring(any, { count: 12, from: 5.2, long: 11.4, wide: 6.4, full: 0.5, sharp: 0.8, cup: -0.6, turn: 0.26, deep: -1.4, yarn: dyed('gold_low', 'gold_low', 0) }),
      ...ring(any, { count: 12, from: 5, long: 10.6, wide: 6.2, full: 0.5, sharp: 0.8, cup: 1.4, yarn: dyed('gold_low', 'gold', 0.4) }),
      ...moved(ball({ wide: 6.8, high: 2.6, rows: 7, yarn: () => 'brown_low' }), [0, 0, 1]),
      ...moved(knots(any, { count: 19, radius: 5.9, size: 1.75, high: 2.6, yarn: (k) => (k < 0.35 ? 'brown_low' : 'brown') }), [0, 0, 1.4])
    ];
    return plant({ high: 51, path: curve(-3, 2), thick: 1.8, yarn: 'green_dark', head, tilt: [-0.2, -0.16, 0], leaves: [{ at: 0.3, side: 1, long: 20, wide: 11, yarn: 'green_dark', sharp: 0.8, up: 0.6 }, { at: 0.46, side: -1, long: 17, wide: 10, yarn: 'green_dark', sharp: 0.8 }] });
  },
  poppy(any) {
    const wide = { full: 0.68, sharp: 0.36 };
    const head = [
      ...ring(any, { count: 3, from: 1.6, long: 15.4, wide: 18, ...wide, cup: 2.4, turn: PI / 3, deep: -1.6, sway: 0.1, yarn: dyed('coral_low', 'coral_low', 0) }),
      ...ring(any, { count: 3, from: 1.4, long: 14, wide: 17, ...wide, cup: 5, sway: 0.1, yarn: dyed('coral_low', 'coral', 0.36) }),
      ...Array.from({ length: 11 }, (_, i) => moved(ball({ wide: 1.35, rows: 4, yarn: () => (i % 3 ? 'plum' : 'gold') }), [cos((i / 11) * TURN) * 5.2, sin((i / 11) * TURN) * 5.2, 3])).flat(),
      ...moved(ball({ wide: 3.6, high: 3.2, rows: 5, yarn: () => 'plum' }), [0, 0, 2.6])
    ];
    return plant({ high: 48, path: curve(4, 3), head, tilt: [-0.42, 0.2, 0.1], thick: 1.4, leaves: [{ at: 0.12, side: -1, long: 21, wide: 6, yarn: 'green_blue', up: 1 }, { at: 0.24, side: 1, long: 15, wide: 5.4, yarn: 'green_blue', up: 0.9 }] });
  },
  tulip(any) {
    const cup = (count, radius, long, wide, yarn, turn, open) => Array.from({ length: count }, (_, i) => {
      const own = bent(petal({ long: long * any(0.96, 1.04), wide, thick: 1.3, full: 0.42, sharp: 0.72, yarn }), (p) => {
        const y = p.y / long;
        const out = radius * (0.35 + 1.05 * sin(Math.min(1, 0.12 + y * 0.98) * PI * 0.62)) + open * y * y;
        const a = p.x / Math.max(radius, out * 0.95);
        p.x = sin(a) * (out + p.z);
        p.z = cos(a) * (out + p.z);
        return p;
      });
      return moved(own, [0, -1, 0], [0, turn + (i / count) * TURN, 0]);
    }).flat();
    const head = [
      ...cup(3, 6.4, 21, 14.5, dyed('rose_low', 'rose_low', 0), PI / 3, -2),
      ...cup(3, 7.2, 20, 15.5, dyed('rose_low', 'rose', 0.24), 0.12, 0.8)
    ];
    return plant({ high: 41, path: curve(-2, -2), thick: 1.8, yarn: 'green_light', head, tilt: [0.16, 0, 0.09], leaves: [{ at: 0.02, side: -1, long: 34, wide: 9, yarn: 'green', up: 1.24, bow: 4 }, { at: 0.03, side: 1, long: 28, wide: 9, yarn: 'green', up: 1.12, bow: 6 }] });
  },
  lavender(any) {
    const line = curve(5, 1.6)(66);
    const buds = [];
    for (let row = 0; row < 10; row++) {
      const t = 0.4 + row * 0.06 + any(-0.006, 0.006);
      const [x, y] = line(t);
      const full = sin(PI * (0.24 + (row / 10) * 0.72)) ** 0.8;
      const around = 1.4 + 2.3 * full;
      const count = row < 2 ? 3 : row > 7 ? 4 : 5;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TURN + row * 0.63 + any(-0.25, 0.25);
        const long = 3 * any(0.85, 1.2);
        const one = ball({ wide: 2 * any(0.82, 1.16) * (0.62 + full * 0.42), high: long, rows: 4, yarn: () => (any() < 0.3 ? 'violet_low' : 'violet') });
        buds.push(...moved(one, [x + sin(a) * around, y + any(-0.7, 0.7), cos(a) * around], [-0.75 * any(0.7, 1.2), a, 0]));
      }
    }
    const [x, y] = line(1);
    return [
      ...cord({ long: 66, thick: 1.4, path: line, yarn: () => 'green_blue' }), ...buds, ...moved(ball({ wide: 1.8, rows: 4, yarn: () => 'violet' }), [x, y + 0.6, 0]),
      ...leaf(line, { at: 0.05, side: 1, long: 25, wide: 5, up: 1.15, yarn: 'green_blue' }), ...leaf(line, { at: 0.09, side: -1, long: 21, wide: 5, up: 1.02, yarn: 'green_blue' })
    ];
  },
  cosmos(any) {
    const head = [
      ...ring(any, { count: 8, from: 2.8, long: 13.4, wide: 10.4, full: 0.68, sharp: 0.4, notch: 1, cup: 2.2, yarn: dyed('pink_low', 'pink', 0.3) }),
      ...moved(ball({ wide: 3.9, high: 2.6, rows: 5, yarn: dyed('gold', 'gold_low', 0.8) }), [0, 0, 2])
    ];
    return plant({ high: 46, path: curve(-5, -1.5), thick: 1.35, head, tilt: [-0.34, -0.2, -0.05], leaves: [{ at: 0.2, side: 1, long: 18, wide: 5, up: 1 }, { at: 0.34, side: -1, long: 15, wide: 4.8, up: 0.9 }, { at: 0.5, side: 1, long: 10, wide: 4.4, up: 0.9 }] });
  },
  bluet(any) {
    const line = curve(-1.5, 1)(26);
    const top = line(0.98);
    const arms = [[-9, 34, 0.86, 0.22], [9.4, 40, 1, -0.2], [-1, 53, 0.95, 0.05]].map(([x, y, size, roll]) => {
      const path = (t) => [top[0] + (x - top[0]) * t ** 1.3, top[1] - 2 + (y - top[1] + 2) * t, t];
      const head = [
        ...ring(any, { count: 5, from: 2, long: 7.6, wide: 7.8, full: 0.66, sharp: 0.36, cup: 1.4, yarn: dyed('blue_low', 'blue', 0.3) }),
        ...moved(ball({ wide: 2.5, high: 2.1, rows: 4, yarn: () => 'gold' }), [0, 0, 1.4])
      ];
      return [...cord({ long: Math.hypot(x, y - top[1]) + 2, thick: 1.2, path, yarn: () => 'green_light' }), ...moved(head, [x, y, 2], [-0.24, roll, roll * 2], size)];
    }).flat();
    return [...cord({ long: 26, thick: 1.5, path: line, yarn: () => 'green_light' }), ...arms, ...leaf(line, { at: 0.2, side: -1, long: 17, wide: 8, up: 0.8, yarn: 'green_light' }), ...leaf(line, { at: 0.34, side: 1, long: 16, wide: 7.6, up: 0.7, yarn: 'green_light' })];
  },
  bud(any) {
    const line = (t) => [7 * t ** 2.4 - 2.4 * sin(t * PI), 45 * t - 4.5 * t ** 7, 0];
    const shell = (count, long, wide, radius, yarn, turn) => Array.from({ length: count }, (_, i) => moved(bent(petal({ long, wide, thick: 1.1, full: 0.42, sharp: 0.85, yarn }), (p) => {
      const out = radius * sin(Math.min(1, 0.1 + (p.y / long) * 0.85) * PI);
      const a = p.x / Math.max(2.5, out);
      return p.set(sin(a) * (out + p.z), p.y, cos(a) * (out + p.z));
    }), [0, 0, 0], [0, turn + (i / count) * TURN + any(-0.05, 0.05), 0])).flat();
    const head = [
      ...moved(ball({ wide: 4.4, high: 7.6, rows: 9, yarn: () => 'pink_low' }), [0, 8, 0], [-PI / 2, 0, 0]),
      ...shell(3, 16.5, 9.6, 5, dyed('pink_low', 'pink', 0.3), 0.5),
      ...shell(4, 9.4, 6.4, 5.8, () => 'green', 0.1)
    ];
    return plant({ high: 1, path: () => line, thick: 1.5, head, tilt: [0.2, 0, -0.42], leaves: [{ at: 0.2, side: 1, long: 19, wide: 7.6, up: 0.9 }, { at: 0.38, side: -1, long: 15, wide: 7, up: 0.8 }] })
      .concat(cord({ long: 45, thick: 1.5, path: line, yarn: () => 'green' }));
  },
  tuft(any) {
    return [[-7, -1, 25, -12, 'green_dark'], [6.5, -1.5, 29, 11, 'green'], [-3.4, 0, 37, -5, 'green'], [2.4, -0.6, 41, 5, 'green_dark'], [-9, 1.5, 17, -9, 'green_light'], [0, 1.4, 30, -1, 'green_light'], [8.6, 1.6, 19, 10, 'green_light'], [4, 2.2, 23, 6, 'green'], [-4.6, 2.4, 22, -7, 'green_dark']]
      .flatMap(([x, z, long, lean, yarn]) => blade(any, { x, z, long, wide: 4.6, lean, yarn }));
  },
  reed(any) {
    return [[-3, 0, 66, -11, 'green_blue'], [2.6, -0.8, 58, 13, 'green'], [0, 1, 50, 3, 'green_light'], [-5, 1.4, 40, -13, 'green'], [5, 1.6, 36, 13, 'green_blue'], [1, 2.4, 27, -3, 'green']]
      .flatMap(([x, z, long, lean, yarn]) => blade(any, { x, z, long, wide: 4.8, lean, yarn }));
  },
  fern() {
    const line = curve(7, -2.5)(50);
    const pairs = Array.from({ length: 6 }, (_, i) => [-1, 1].flatMap((side) => leaf(line, { at: 0.2 + i * 0.135 + (side > 0 ? 0.045 : 0), side, long: 15.5 - Math.abs(i - 1) * 1.7, wide: 6.6 - i * 0.35, up: 0.55 + i * 0.09, bow: 2.4, yarn: i % 2 ? 'green_blue' : 'green_dark', turn: 0.25 }))).flat();
    const [x, y] = line(0.99);
    return [...cord({ long: 51, thick: 1.4, thin: 1.1, path: line, yarn: () => 'green_dark' }), ...pairs, ...moved(petal({ long: 10, wide: 5, thick: 1.1, full: 0.4, sharp: 0.9, yarn: () => 'green_blue' }), [x, y - 1, 0], [0, 0, -0.26])];
  },
  dock() {
    const line = (t) => [0, t * 10, 0];
    return [
      ...leaf(line, { at: 0, side: -1, long: 34, wide: 14, up: 1.18, bow: 3, yarn: 'green_dark', sharp: 0.7 }), ...leaf(line, { at: 0, side: 1, long: 30, wide: 13, up: 1.02, bow: 4, yarn: 'green', sharp: 0.7 }),
      ...moved(leaf(line, { at: 0, side: -1, long: 22, wide: 11, up: 0.5, bow: 2, yarn: 'green_light', sharp: 0.7 }), [0, 0, 2.5]), ...moved(leaf(line, { at: 0, side: 1, long: 20, wide: 10.5, up: 0.42, bow: 2, yarn: 'green_blue', sharp: 0.7 }), [0, 0, 2.5]),
      ...moved(leaf(line, { at: 0, side: 1, long: 22, wide: 11, up: 1.45, bow: 1, yarn: 'green_light', sharp: 0.7 }), [-1, 0, 4])
    ];
  }
};
export const grow = (name, i) => GARDEN[name](dice(97 + i * 31));
