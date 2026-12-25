// The flowers of the valley: the eight of the loading screen, with fewer and thicker stitches, as their neighbours have.
// Each is made of pieces that are pictured apart, so they slide past each other when the flower turns. A length of 2 is one stitch.
import { ball, bent, cord, dice, moved, petal } from '../flowers/shapes.js';

const { abs, cos, sin, PI } = Math;
const TURN = PI * 2;
const dyed = (low, high, at) => (far) => (far < at ? low : high);

function ring(any, { count, from, cup = 0, turn = 0, deep = 0, ...shape }) {
  return Array.from({ length: count }, (_, i) => {
    const own = petal({ ...shape, long: shape.long * any(0.94, 1.06), wide: shape.wide * any(0.94, 1.06) });
    const twist = any(-0.12, 0.12);
    const curved = bent(own, (p) => {
      const y = p.y / shape.long;
      p.z += cup * y * y + p.x * twist;
      return p;
    });
    return moved(moved(curved, [0, from, 0]), [0, 0, deep + (i % 2) * 0.5], [0, 0, turn + (i / count) * TURN + any(-0.06, 0.06)]);
  }).flat();
}

/** Petals that stand around the middle as a cup */
const shell = (any, { count, long, wide, radius, open = 0, yarn, turn, low = 0 }) => Array.from({ length: count }, (_, i) => moved(bent(petal({ long, wide, thick: 1.3, full: 0.45, sharp: 0.75, yarn }), (p) => {
  const y = p.y / long;
  const out = radius * (0.35 + sin(Math.min(1, 0.12 + y * 0.95) * PI * 0.64)) + open * y * y;
  const a = p.x / Math.max(radius, out);
  return p.set(sin(a) * (out + p.z), p.y + low, cos(a) * (out + p.z));
}), [0, 0, 0], [0, turn + (i / count) * TURN + any(-0.05, 0.05), 0])).flat();

function leaf(line, { at, side: own, flip, long, wide, up, bow = 3, yarn }) {
  const side = own * flip;
  const curved = bent(petal({ long, wide, thick: 1.5, full: 0.42, sharp: 0.85, yarn: () => yarn }), (p) => {
    const y = p.y / long;
    p.z += abs(p.x) * 0.28 + y * 3;
    p.x += side * bow * y * y;
    return p;
  });
  const [x, y] = line(at);
  return { role: 'leaf', joint: [x, y, 0], made: moved(curved, [x + side * 0.6, y, 0.8], [0.12, side * 0.4, -side * (PI / 2 - up)]) };
}

const flat = (made, joint) => ({ role: 'flat', joint, made });
const eye = (made, joint) => ({ role: 'eye', joint, made });
const full = (made, joint) => ({ role: 'round', joint, made });

/** A stem with leaves, and a face of petals that looks along `tilt` */
function faced({ flip, tall, line, thick = 1.5, green, tilt, leaves, rings, middle, knob = 2.4 }) {
  const [x, y] = line(1);
  const at = [x, y, 1.6];
  const seat = (made) => moved(made, at, tilt);
  return [
    { role: 'stem', made: [...cord({ long: tall, thick: thick * 1.1, thin: thick, path: line, yarn: () => green }), ...moved(ball({ wide: knob, rows: 4, yarn: () => green }), [x, y, 0.2])] },
    ...leaves.map((one) => leaf(line, { yarn: green, flip, ...one })),
    ...rings.map((made) => flat(seat(made), at)),
    eye(seat(middle), at)
  ];
}
const curve = (tall, lean, bow, flip) => (t) => [flip * (lean * t * t + bow * sin(t * PI)), t * tall, 0];

const BLOOMS = {
  daisy: (any, tilt, tall, flip) => faced({
    flip, tall: 23 * tall, line: curve(23 * tall, 1.6, -1.2, flip), green: 'green', tilt,
    leaves: [{ at: 0.16, side: -1, long: 11, wide: 5.4, up: 0.75 }, { at: 0.34, side: 1, long: 9.5, wide: 5, up: 0.9 }],
    rings: [ring(any, { count: 8, from: 2.2, long: 7.4, wide: 5.6, thick: 1.8, full: 0.62, sharp: 0.42, cup: 0.9, yarn: dyed('cream_low', 'cream', 0.3) })],
    middle: moved(ball({ wide: 3.5, high: 2.6, rows: 5, yarn: () => 'gold' }), [0, 0, 1.5])
  }),
  sunny: (any, tilt, tall, flip) => faced({
    flip, tall: 25 * tall, line: curve(25 * tall, -1.6, 1, flip), thick: 1.8, green: 'green_dark', tilt, knob: 3,
    leaves: [{ at: 0.2, side: 1, long: 11.5, wide: 7, up: 0.6 }, { at: 0.38, side: -1, long: 10, wide: 6.4, up: 0.75 }],
    rings: [
      ring(any, { count: 8, from: 3.6, long: 7, wide: 5.6, thick: 1.6, full: 0.5, sharp: 0.75, cup: -0.8, turn: 0.39, deep: -1.6, yarn: () => 'gold_low' }),
      ring(any, { count: 8, from: 3.4, long: 6.6, wide: 5.6, thick: 1.6, full: 0.5, sharp: 0.75, cup: 1.4, yarn: dyed('gold_low', 'gold', 0.35) })
    ],
    middle: moved(ball({ wide: 4.7, high: 2.9, rows: 7, yarn: () => (any() < 0.4 ? 'brown' : 'brown_low') }), [0, 0, 1.2])
  }),
  poppy: (any, tilt, tall, flip) => faced({
    flip, tall: 22 * tall, line: curve(22 * tall, 2, 1.6, flip), thick: 1.4, green: 'green_blue', tilt,
    leaves: [{ at: 0.1, side: -1, long: 11, wide: 4.6, up: 0.95 }, { at: 0.22, side: 1, long: 9, wide: 4.4, up: 0.85 }],
    rings: [
      ring(any, { count: 3, from: 0.8, long: 9.2, wide: 11.4, thick: 1.6, full: 0.66, sharp: 0.38, cup: 1.4, turn: PI / 3, deep: -1.6, yarn: () => 'coral_low' }),
      ring(any, { count: 3, from: 0.8, long: 8.6, wide: 10.8, thick: 1.6, full: 0.66, sharp: 0.38, cup: 3.4, yarn: dyed('coral_low', 'coral', 0.36) })
    ],
    middle: [
      ...moved(ball({ wide: 2.7, high: 2.4, rows: 4, yarn: () => 'plum' }), [0, 0, 2.6]),
      ...Array.from({ length: 6 }, (_, i) => moved(ball({ wide: 1.1, rows: 4, yarn: () => 'gold' }), [cos((i / 6) * TURN) * 3.5, sin((i / 6) * TURN) * 3.5, 2.4])).flat()
    ]
  }),
  cosmos: (any, tilt, tall, flip) => faced({
    flip, tall: 23.5 * tall, line: curve(23.5 * tall, -2.4, -0.8, flip), thick: 1.4, green: 'green', tilt,
    leaves: [{ at: 0.18, side: 1, long: 10, wide: 4.4, up: 0.95 }, { at: 0.36, side: -1, long: 8.5, wide: 4.2, up: 0.9 }],
    rings: [ring(any, { count: 6, from: 1.8, long: 7.8, wide: 7.8, thick: 1.7, full: 0.68, sharp: 0.4, notch: 0.7, cup: 1.6, yarn: dyed('pink_low', 'pink', 0.32) })],
    middle: moved(ball({ wide: 2.9, high: 2.4, rows: 5, yarn: () => 'gold' }), [0, 0, 1.6])
  }),
  tulip(any, tilt, tall, flip) {
    const line = curve(18 * tall, -1, -1, flip);
    const [x, y] = line(1);
    const cup = [
      ...shell(any, { count: 3, long: 12.6, wide: 9.4, radius: 4, open: -1, yarn: () => 'rose_low', turn: PI / 3 }),
      ...shell(any, { count: 3, long: 12, wide: 9.8, radius: 4.5, open: 0.5, yarn: dyed('rose_low', 'rose', 0.26), turn: 0.12 + tilt[1] })
    ];
    return [
      { role: 'stem', made: cord({ long: 18 * tall, thick: 1.9, thin: 1.7, path: line, yarn: () => 'green_light' }) },
      leaf(line, { flip, at: 0.02, side: -1, long: 17, wide: 5.6, up: 1.2, bow: 2.4, yarn: 'green' }), leaf(line, { flip, at: 0.03, side: 1, long: 14, wide: 5.6, up: 1.08, bow: 3.4, yarn: 'green' }),
      full(moved(cup, [x, y - 0.8, 0], [0.14, 0, 0.06 * flip]), [x, y, 0])
    ];
  },
  lavender(any, tilt, tall, flip) {
    const high = 34 * tall;
    const line = curve(high, 2.2, 0.8, flip);
    const buds = Array.from({ length: 7 }, (_, row) => {
      const t = 0.43 + row * 0.088;
      const [x, y] = line(t);
      const size = [2, 2.4, 2.5, 2.4, 2.2, 1.9, 1.6][row];
      const count = row > 5 ? 2 : 4;
      return Array.from({ length: count }, (_, i) => {
        const a = (i / count) * TURN + row * 0.8 + any(-0.2, 0.2);
        return moved(ball({ wide: size * any(0.9, 1.1), high: size * 1.25, rows: 4, yarn: () => (any() < 0.3 ? 'violet_low' : 'violet') }), [x + sin(a) * size * 0.85, y + any(-0.4, 0.4), cos(a) * size * 0.85], [-0.75, a, 0]);
      }).flat();
    }).flat();
    return [
      { role: 'stem', made: cord({ long: high * 0.95, thick: 1.4, path: line, yarn: () => 'green_blue' }) },
      leaf(line, { flip, at: 0.05, side: 1, long: 13, wide: 4.2, up: 1.1, yarn: 'green_blue' }), leaf(line, { flip, at: 0.09, side: -1, long: 11, wide: 4.2, up: 0.98, yarn: 'green_blue' }),
      full([...buds, ...moved(ball({ wide: 1.5, rows: 4, yarn: () => 'violet' }), [...line(1.02).slice(0, 2), 0])], [...line(0.42).slice(0, 2), 0])
    ];
  },
  bluet(any, tilt, tall, flip) {
    const line = curve(14 * tall, -0.8, 0.5, flip);
    const top = line(0.96);
    const arms = [[-5.4, 18, 0.3], [5.6, 20.5, -0.3], [-0.2, 27, 0.05]].map(([x, y, turned]) => ({ at: [x * flip, y * tall, 1.4], turned: turned * flip }));
    const cords = arms.map(({ at: [x, y] }) => cord({ long: Math.hypot(x - top[0], y - top[1]) + 1.5, thick: 1.25, path: (t) => [top[0] + (x - top[0]) * t ** 1.3, top[1] - 1 + (y - top[1] + 1) * t, t * 0.6], yarn: () => 'green_light' })).flat();
    return [
      { role: 'stem', made: [...cord({ long: 14 * tall, thick: 1.6, path: line, yarn: () => 'green_light' }), ...cords] },
      leaf(line, { flip, at: 0.24, side: -1, long: 9.5, wide: 5, up: 0.7, yarn: 'green_light' }), leaf(line, { flip, at: 0.4, side: 1, long: 9, wide: 5, up: 0.6, yarn: 'green_light' }),
      ...arms.flatMap(({ at, turned }) => {
        const seat = (made) => moved(made, at, [tilt[0], tilt[1] + turned, turned]);
        return [
          flat(seat(ring(any, { count: 5, from: 1, long: 4.4, wide: 4.8, thick: 1.6, full: 0.64, sharp: 0.36, cup: 0.8, yarn: dyed('blue_low', 'blue', 0.3) })), at),
          eye(seat(moved(ball({ wide: 1.8, high: 1.6, rows: 4, yarn: () => 'gold' }), [0, 0, 1.3])), at)
        ];
      })
    ];
  },
  bud(any, tilt, tall, flip) {
    const path = (t) => [flip * (4 * t ** 2.4 - 1.4 * sin(t * PI)), (21 * t - 1.6 * t ** 7) * tall, 0];
    const [x, y] = path(1);
    const head = [
      ...moved(ball({ wide: 3.2, high: 5.2, rows: 6, yarn: () => 'pink_low' }), [0, 5, 0], [-PI / 2, 0, 0]),
      ...shell(any, { count: 3, long: 10.4, wide: 7.4, radius: 3.3, open: -3, yarn: dyed('pink_low', 'pink', 0.3), turn: 0.5 }),
      ...shell(any, { count: 4, long: 5.6, wide: 4.6, radius: 3.7, yarn: () => 'green', turn: 0.1, low: -0.6 })
    ];
    return [
      { role: 'stem', made: cord({ long: 21 * tall, thick: 1.5, path, yarn: () => 'green' }) },
      leaf(path, { flip, at: 0.18, side: 1, long: 10.5, wide: 5, up: 0.85, yarn: 'green' }), leaf(path, { flip, at: 0.36, side: -1, long: 9, wide: 4.6, up: 0.75, yarn: 'green' }),
      full(moved(head, [x, y - 0.6, 0], [0.2, 0, -0.4 * flip]), [x, y, 0])
    ];
  }
};

/** The pieces of one flower, from far to near. `turn` is how far its face looks aside, `nod` how far up, `tall` how long its stem is. `flip` is -1 for one whose stem and leaves are the other way round. */
export const grown = ({ kind, seed, turn, nod, tall, flip }) => BLOOMS[kind](dice(seed), [-0.24 - nod, turn, turn * -0.3], tall, flip);
