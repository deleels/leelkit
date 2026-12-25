// What a tongue leaves on the glass: thick, sticky saliva. It clings, creeps down, hangs in drips and in strings,
// and follows the pointer without ever coming off. It bends the picture behind it. The drool that hangs from the
// mouth is drawn here too, because the fuzz of the yarn would flicker on something so thin.
import * as THREE from 'three/webgpu';
import { atan, dot, exp, float, floor, Fn, fract, If, length, max, min, mix, pow, positionGeometry, screenUV, sin, smoothstep, texture, uniform, uniformArray, vec2, vec3, vec4, viewportSharedTexture } from 'three/tsl';
import { createStrings } from './strings.js';

const DROPS = 16;
const STRINGS = 11;
const STRANDS = 3; // the first strings hang from the mouth, and later from the pointer
const CELLS = [24, 16]; // a rough map of where the glass is wet
const FINE = 420; // how many cells high the film is
export const STICKS = 80; // seconds that it stays after the last lick
const ease = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

export function createSlobber({ renderer, order, over }) {
  // Places on the glass are in halves of the window's height from its middle, with y up.
  const at = {
    middle: uniform(new THREE.Vector2(0.5, 0.5)), half: uniform(0.5), aspect: uniform(1.6), // the window on the canvas
    tongue: [0, 1, 2].map(() => uniform(new THREE.Vector2())), width: uniform(0.5), wets: uniform(0), way: uniform(new THREE.Vector2(0, 1)),
    dt: uniform(0), dry: uniform(0),
    finger: uniform(new THREE.Vector2(9, 9)), trail: uniform(new THREE.Vector2(9, 9)), ahead: uniform(new THREE.Vector2()), // where it touches, where it touched before, and which way it goes
    touch: uniform(0.1), grips: uniform(0), load: uniform(0), size: uniform(1),
    clear: uniform(0)
  };
  const share = uniform(new THREE.Vector2(1, 1)); // the part of the canvas that is used
  const canvasShape = uniform(1.6); // its width for its height
  const drops = uniformArray(Array.from({ length: DROPS }, () => new THREE.Vector4(0, 9, 0, 0)), 'vec4'); // x, y, half its width, how thick its trail is, or -1 for drool
  const shapes = uniformArray(Array.from({ length: DROPS }, () => new THREE.Vector4()), 'vec4'); // how each drop leans, how thin its neck is, how long it is, and its lumps

  const random = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));
  const noise = (p) => {
    const [i, f] = [floor(p), fract(p)];
    const k = f.mul(f).mul(f.mul(-2).add(3));
    const row = (y) => mix(random(i.add(vec2(0, y))), random(i.add(vec2(1, y))), k.x);
    return mix(row(0), row(1), k.y);
  };
  const room = () => new THREE.RenderTarget(8, 8, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  let [film, next, relief] = [room(), room(), room()];
  const whole = positionGeometry.xy.mul(vec2(0.5, -0.5)).add(0.5).toVarying();
  const flat = () => Object.assign(new THREE.MeshBasicNodeMaterial({ fog: false, blending: THREE.NoBlending, depthTest: false, depthWrite: false }), { vertexNode: vec4(positionGeometry.xy, 0, 1) });
  const place = () => whole.sub(0.5).mul(vec2(at.aspect, -1)).mul(2).toVar(); // rows of a target run down
  const toUv = (p) => p.div(vec2(at.aspect, -1)).mul(0.5).add(0.5);

  // The film: what is on the glass, a moment later
  const before = texture(film.texture, whole);
  const flows = flat();
  flows.colorNode = Fn(() => {
    const p = place();
    const old = before.sample(whole).toVar(); // how thick it is, how much it was stirred, and whether its bubbles popped
    const own = old.r;
    // The thick parts creep down, faster in some channels than in others. The thin parts stick.
    const creeps = float(0).toVar();
    If(own.greaterThan(0.3), () => {
      const slack = noise(vec2(p.x.mul(9), p.y.mul(1.3))).mul(0.8).add(0.2);
      creeps.assign(own.sub(0.3).mul(slack).mul(0.075).mul(at.dt));
    });
    // The finger drags what is around it along, and draws it in while it rests.
    const run = at.finger.sub(at.trail);
    const passed = dot(p.sub(at.trail), run).div(dot(run, run).max(0.000001)).clamp(0, 1);
    const q = p.sub(at.trail.add(run.mul(passed))).toVar();
    const away = float(9).toVar();
    If(at.grips.greaterThan(0), () => away.assign(length(q).div(at.touch).mul(noise(p.mul(vec2(8, 7)).add(3)).sub(0.5).mul(0.85).add(noise(p.mul(19)).sub(0.5).mul(0.3)).add(1))));
    const near = exp(away.mul(0.55).pow(2).negate()).mul(at.grips);
    const from = p.add(vec2(0, creeps)).sub(run.mul(near).mul(0.8)).add(q.mul(near).mul(at.dt).mul(0.5));
    const stirred = max(old.g.mul(exp(at.dt.mul(-0.14))), smoothstep(2.1, 1, away).mul(at.grips)).toVar();
    // Where it was stirred it flows together again.
    const cell = stirred.mul(1.6).add(1).div(FINE);
    const read = (x, y) => before.sample(toUv(from).add(vec2(x, y).mul(vec2(cell.div(at.aspect), cell)))).r;
    const h = mix(read(0, 0), read(1, 0).add(read(-1, 0)).add(read(0, 1)).add(read(0, -1)).mul(0.25), stirred.mul(at.dt).mul(3.5).add(0.006)).toVar();
    // It is scraped off under the finger, and piles up in front of it and at both sides.
    const lumps = noise(p.mul(vec2(12, 9))).mul(1.15).add(0.3);
    If(at.grips.greaterThan(0), () => {
      h.assign(mix(h, h.mul(0.12), smoothstep(1, 0.7, away).mul(at.grips).mul(at.dt.mul(26).min(1))));
      const front = smoothstep(-0.35, 0.9, dot(q, at.ahead).div(at.touch)).mul(0.62).add(0.42);
      const ridge = exp(away.sub(1.2).div(0.24).pow(2).negate()).mul(front).mul(lumps).mul(at.load).mul(1.25);
      h.assign(max(h, mix(h, ridge, at.dt.mul(30).min(1)).mul(ridge.greaterThan(0.02).select(1, 0))));
    });
    // The tongue wipes the old streaks away and leaves new ones along its way, with a ridge at its edge.
    const wiped = float(0).toVar();
    const along = (a, b) => {
      const [to, way] = [p.sub(a), b.sub(a)];
      return length(to.sub(way.mul(dot(to, way).div(dot(way, way).max(0.0001)).clamp(0, 1))));
    };
    If(at.wets.greaterThan(0), () => {
      const rag = noise(p.mul(vec2(5, 4.2))).sub(0.5).mul(0.1).add(noise(p.mul(15)).sub(0.5).mul(0.05));
      const edge = min(along(at.tongue[0], at.tongue[1]), along(at.tongue[1], at.tongue[2])).sub(at.width).add(rag).toVar();
      const [over, on] = [dot(p.sub(at.tongue[2]), vec2(at.way.y, at.way.x.negate())), dot(p, at.way)];
      const streaks = noise(vec2(over.mul(7).add(sin(on.mul(2.6)).mul(0.6)), on.mul(0.9))).mul(0.75).add(noise(vec2(over.mul(19).add(9), on.mul(1.4))).mul(0.4));
      const lays = smoothstep(0.03, -0.07, edge).mul(smoothstep(0.2, 0.9, streaks).mul(0.7).add(0.24).add(smoothstep(-0.11, -0.03, edge).mul(0.3)));
      wiped.assign(smoothstep(0.03, -0.07, edge).mul(at.wets));
      h.assign(mix(h, max(lays, h.mul(0.5)), wiped.mul(at.dt.mul(14).min(1))));
    });
    stirred.mulAssign(wiped.oneMinus());
    // A bubble that is touched swells and pops.
    const popped = old.b.add(old.b.greaterThan(0.01).select(at.dt.mul(6), 0)).min(1).toVar();
    popped.assign(max(popped, away.lessThan(1.3).select(at.grips.mul(0.05), 0)).mul(wiped.oneMinus()));
    // Trails of the drops
    for (let i = 0; i < DROPS; i++) {
      const d = drops.element(i);
      If(d.w.greaterThan(0), () => {
        const off = p.sub(d.xy).div(vec2(d.z.mul(0.62), d.z)).length();
        h.assign(max(h, smoothstep(1, 0.2, off).mul(d.w)));
      });
    }
    // It dries from the thin parts on, so the last of it stands in beads.
    h.subAssign(at.dry.mul(at.dt).mul(noise(p.mul(14)).mul(0.24).add(0.03)));
    return vec4(vec3(h.clamp(0, 1.4), stirred, popped).mul(at.clear.oneMinus()), 1);
  })();

  // Its relief: the film with everything that stands out of it
  const layer = texture(film.texture, whole);
  const stands = flat();
  stands.colorNode = Fn(() => {
    const p = place();
    const base = layer.r;
    const thick = float(0).toVar();
    If(base.greaterThan(0.06), () => {
      const swells = noise(p.mul(vec2(8, 3)).add(7)).mul(0.6).add(noise(p.mul(vec2(19, 8))).mul(0.25)).add(0.35);
      thick.assign(smoothstep(0.06, 0.95, base).mul(swells).mul(1.15));
    });
    const film = smoothstep(0.1, 0.35, base).toVar();
    // Bubbles, large and small, in the thick parts
    // Most of the glass is dry or thin, and nothing of this shows there.
    If(base.greaterThan(0.3), () => {
      const foams = smoothstep(0.56, 0.72, noise(p.mul(vec2(3.1, 2.3)).add(40))).toVar();
      for (const [size, k, least] of [[9, 3, 0.8], [19, 11, 0.62], [34, 23, 0.55]]) {
      const cell = p.mul(size).div(at.size).add(vec2(0, k));
      const id = floor(cell);
      const own = random(id);
      const spot = vec2(random(id.add(5)), random(id.add(9))).mul(0.4).add(0.3);
      const pops = layer.sample(toUv(id.add(spot).sub(vec2(0, k)).mul(at.size).div(size))).level(0).b.toVar();
      const far = length(fract(cell).sub(spot)).div(own.mul(0.16).add(0.13).mul(pops.mul(0.6).add(1)));
      const dome = far.mul(far).oneMinus().max(0).sqrt();
      thick.addAssign(dome.mul(smoothstep(least, least + 0.05, own)).mul(smoothstep(0.3, 0.5, base)).mul(foams).mul(pops.oneMinus()).mul(0.42 / Math.sqrt(size / 8)));
    } });
    // Drops: a heavy bulb with a neck that thins upwards
    const thin = float(0).toVar(); // how much of it is a string, which bends the picture less than a thick part
    const swell = (off) => off.mul(off).oneMinus().max(0).sqrt();
    for (let i = 0; i < DROPS; i++) {
      const d = drops.element(i);
      // A drop with its neck is less than five times as long as it is wide.
      If(length(p.sub(d.xy)).lessThan(d.z.mul(5)), () => {
        const own = shapes.element(i);
        const q = p.sub(d.xy).div(d.z.max(0.0001)).toVar();
        const up = q.y.max(0).toVar();
        q.x.addAssign(up.mul(own.x).add(sin(up.mul(2.4).add(own.w)).sub(sin(own.w)).mul(own.x).mul(0.6)));
        const turn = atan(q.x, q.y.negate());
        const lumps = sin(turn.mul(2).add(own.w)).mul(0.09).add(sin(turn.mul(3).add(own.w.mul(1.7))).mul(0.07)).mul(own.x.abs().mul(2).min(1)).add(1);
        const off = length(vec2(q.x.mul(up.mul(own.y).add(1)), q.y.greaterThan(0).select(q.y.mul(own.z), q.y))).mul(lumps);
        const bulb = swell(off).mul(1.3).mul(smoothstep(0, 0.012, d.z)).mul(smoothstep(0, 5 / FINE, off.oneMinus().mul(d.z))).toVar();
        thin.assign(max(thin, bulb.mul(2).min(1).mul(d.w.lessThan(0).select(0.92, 0))));
        thick.assign(max(thick, bulb));
      });
    }
    return vec4(thick, film, thin, 1);
  })();

  // What the eye sees through it
  const form = texture(relief.texture, whole);
  const m = new THREE.MeshBasicNodeMaterial({ ...over, transparent: true, depthTest: false, depthWrite: false });
  m.vertexNode = vec4(positionGeometry.xy, 0, 1);
  const behind = viewportSharedTexture();
  m.colorNode = Fn(() => {
    const here = screenUV.div(share).toVar();
    const spot = here.sub(at.middle).div(at.half.mul(2)); // in heights of the window
    const place = vec2(spot.x.mul(canvasShape).div(at.aspect), spot.y).add(0.5).toVar();
    const step = float(1.2 / FINE);
    const read = (x, y) => form.sample(place.add(vec2(x, y).mul(vec2(step.div(at.aspect), step))));
    const [l, r, t, b, own] = [read(-1, 0).r, read(1, 0).r, read(0, -1).r, read(0, 1).r, read(0, 0)];
    const slope = vec2(l.sub(r), b.sub(t)).mul(6.5).toVar(); // which way its face leans, with y up
    const normal = vec3(slope, 1).normalize().toVar();
    const wet = smoothstep(0.03, own.b.mul(0.42).add(0.16), own.r).toVar();
    const bent = here.add(vec2(normal.x, normal.y.negate()).mul(at.half).mul(own.b.oneMinus().mul(-0.085)).mul(vec2(canvasShape.reciprocal(), 1)));
    const seen = behind.sample(bent.clamp(0.001, 0.999).mul(share)).rgb;
    const shine = (x, y, z, hard) => pow(max(dot(normal, vec3(x, y, z).normalize()), 0), hard);
    const glint = shine(-0.42, 0.6, 0.68, mix(60, 12, own.b)).mul(own.b.mul(-0.65).add(1.15)).add(shine(0.5, 0.35, 0.78, 26).mul(0.3)).add(shine(0.1, -0.75, 0.6, 14).mul(0.24));
    const rim = float(1).sub(normal.z).pow(1.4);
    const milk = own.r.mul(own.b.mul(0.34).add(0.2)).add(own.g.mul(0.05)).min(0.5);
    const under = seen.mul(float(1).sub(rim.mul(0.24))).mul(float(1).sub(milk)).add(vec3(0.94, 0.98, 1).mul(milk));
    const lit = under.add(vec3(1, 0.98, 0.94).mul(glint)).clamp(0, 1);
    const inside = smoothstep(0, 0.002, place.x).mul(smoothstep(1, 0.998, place.x)).mul(smoothstep(0, 0.002, place.y)).mul(smoothstep(1, 0.998, place.y));
    return vec4(lit.mul(wet).mul(inside), wet.mul(inside));
  })();
  const strings = createStrings({ count: STRINGS, aspect: at.aspect, finest: 3 / FINE });
  const sheet = new THREE.PlaneGeometry(2, 2);
  const mesh = new THREE.Mesh(sheet, m);
  Object.assign(mesh, { frustumCulled: false, renderOrder: order, visible: false, name: 'slobber' });
  // A QuadMesh would change its shader when it is drawn, so that could not be built before the first lick.
  const camera = new THREE.OrthographicCamera();
  const [flow, stand] = [flows, stands].map((material) => {
    const quad = new THREE.Scene();
    quad.add(Object.assign(new THREE.Mesh(sheet, material), { frustumCulled: false }));
    return quad;
  });
  stand.add(strings.mesh);
  const run = (quad, to) => {
    renderer.setRenderTarget(to);
    renderer.render(quad, camera);
    renderer.setRenderTarget(null);
  };

  const beads = Array.from({ length: DROPS }, () => ({ x: 0, y: 9, r: 0, full: 0, fast: 0, late: 0, state: 'gone', shape: [0, 0.5, 0.42, 0] }));
  const strands = strings.list.slice(0, STRANDS);
  const ropes = strings.list.slice(STRANDS);
  const drips = Array.from({ length: STRANDS }, (_, i) => ({ long: 0, v: 0, full: 0.6 + i * 0.15, swing: 0, vw: 0, x: null }));
  const map = new Uint8Array(CELLS[0] * CELLS[1]);
  const cellAt = (x, y) => {
    const [i, j] = [Math.floor((x / at.aspect.value + 1) * 0.5 * CELLS[0]), Math.floor((y + 1) * 0.5 * CELLS[1])];
    return i < 0 || j < 0 || i >= CELLS[0] || j >= CELLS[1] ? -1 : j * CELLS[0] + i;
  };
  const isWet = (x, y) => map[cellAt(x, y)] === 1;
  const wetPlace = (low, high) => {
    for (let k = 0; k < 24; k++) {
      const [x, y] = [between(-0.95, 0.95) * at.aspect.value, between(low, high)];
      if (isWet(x, y)) return [x, y];
    }
    return null;
  };
  const hand = { x: 0, y: 0, here: false, down: false, moved: -99 };
  const finger = { x: 0, y: 0, vx: 0, vy: 0, on: false, load: 0, force: 0, held: 0, gone: 0, flung: 0 };
  let [age, still, falls, hangs] = [0, 0, 0, 0]; // seconds since the first lick, since the last, until the next drop, until the next string
  let [hanging, thread, licked] = [[], null, false];
  let way = [0, 1];
  let last = null;
  const between = (a, b) => a + Math.random() * (b - a);
  /** Moves [place, speed] towards `to`. It stays calm at any length of a frame. */
  const swing = (x, v, to, quick, damping, dt) => {
    const [w, z] = [quick, damping];
    const d = w * Math.sqrt(1 - z * z);
    const [k, c, n] = [Math.exp(-w * z * dt), Math.cos(d * dt), Math.sin(d * dt)];
    const [x0, b] = [x - to, (v + w * z * (x - to)) / d];
    const x1 = k * (x0 * c + b * n);
    return [to + x1, k * (d * (b * c - x0 * n)) - w * z * x1];
  };
  const free = () => beads.find((one) => one.state === 'gone') ?? beads.filter((one) => one.state === 'drip').sort((a, b) => a.r - b.r)[0];
  const listening = new AbortController();
  const listen = (type, handler) => window.addEventListener(type, handler, { passive: true, signal: listening.signal });
  const moves = (e) => {
    if (e.isPrimary === false || !mesh.visible) return;
    const box = renderer.domElement.getBoundingClientRect();
    Object.assign(hand, { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height, here: e.pointerType !== 'touch' || hand.down, moved: age });
  };
  listen('pointermove', moves);
  listen('pointerdown', (e) => {
    if (e.isPrimary === false) return;
    hand.down = true;
    moves(e);
  });
  for (const type of ['pointerup', 'pointercancel']) listen(type, (e) => {
    if (e.isPrimary === false) return;
    hand.down = false;
    if (e.pointerType === 'touch') hand.here = false;
  });
  listen('blur', () => Object.assign(hand, { down: false, here: false }));
  document.documentElement.addEventListener('pointerleave', () => Object.assign(hand, { down: false, here: false }), { passive: true, signal: listening.signal });
  /** Where the pointer is on the glass */
  const touched = () => {
    const { x, y } = at.middle.value;
    return [((hand.x - x) * canvasShape.value) / at.half.value, (y - hand.y) / at.half.value];
  };
  const wake = () => {
    if (mesh.visible) return;
    mesh.visible = true;
    [age, still, falls, hangs, at.clear.value, licked, last] = [0, 0, 0.7, 1.2, 1, false, null];
    map.fill(0);
    for (const one of beads) Object.assign(one, { r: 0, state: 'gone' });
    strings.list.forEach(strings.clear);
    for (const one of drips) Object.assign(one, { long: 0, v: 0, x: null });
    Object.assign(finger, { on: false, force: 0, load: 0 });
    at.grips.value = 0;
  };
  /** Lets go of a strand. One that was pulled too far tears, and another one stays on the glass for a while. */
  const letGo = (one) => {
    if (one.kind !== 'held') return;
    const i = strands.indexOf(one);
    const k = ropes.findIndex((other) => other.kind === 'none');
    Object.assign(one, { kind: 'span', lasts: one.since + between(0.8, 4) });
    if (Math.hypot(one.b[0] - one.a[0], one.b[1] - one.a[1]) > one.long * 0.8) strings.tear(one);
    if (k >= 0) [strands[i], ropes[k]] = [ropes[k], one];
  };

  /** Drool hangs from the mouth in strings that grow until their drop falls off. */
  const drool = (dt) => {
    strands.forEach((one, i) => {
      const from = hanging[i];
      const drip = drips[i];
      const bead = beads[i];
      if (!from || (i === 2 && one.kind !== 'none' && one.kind !== 'drool')) return;
      if (drip.x === null) Object.assign(drip, { x: from.x, long: 0, v: 0, swing: 0, vw: 0 });
      if (one.kind !== 'drool') strings.begin(one, { kind: 'drool', a: [from.x, from.y], b: [from.x, from.y - 0.01], wide: 0.4 * from.mm, plain: true });
      const { mm, much } = from;
      const falling = bead.state === 'falls';
      // The heavier the drop, the faster it runs down.
      const goal = much * (5 + 13 * drip.full ** 2);
      [drip.long, drip.v] = swing(drip.long, drip.v, goal, falling ? 11 : 6, falling ? 0.42 : 0.75, dt);
      if (!falling) drip.full += dt * much * (0.42 + i * 0.05);
      [drip.x, drip.vw] = swing(drip.x, drip.vw, from.x, 7, 0.22, dt);
      const size = 1.3 * mm * much * ease(drip.full / 0.75);
      const end = [drip.x, from.y - Math.max(1.5, drip.long) * mm];
      Object.assign(one, { a: [from.x, from.y], b: end, rest: Math.hypot(end[0] - from.x, end[1] - from.y) * 1.02, shown: 0.32 * mm * much * Math.min(1, 1.5 / Math.sqrt(Math.max(1, drip.long / 5))) });
      if (falling) return;
      Object.assign(bead, { state: 'hangs', x: end[0], y: end[1], r: size, full: 0 });
      if (drip.full > 1.12) {
        Object.assign(bead, { state: 'falls', vx: drip.vw * 0.5, vy: drip.v * -mm, since: 0 });
        drip.full = 0;
      }
    });
  };

  /** The thread between the mouth and the glass thins while the head goes away, and snaps. */
  const pullThread = () => {
    const one = strands[2];
    if (thread) {
      if (one.kind !== 'held') strings.begin(one, { kind: 'held', a: thread.glass, b: thread.mouth, wide: 0.022 * at.size.value, long: 2.2 });
      one.b = thread.mouth;
    } else if (one.kind === 'held' && !finger.on) letGo(one);
  };

  /** What the pointer does to the saliva */
  const handle = (dt, open) => {
    const size = at.size.value;
    const here = open && licked && hand.here && age - hand.moved < (hand.down ? 99 : 6);
    const goal = here ? touched() : null;
    const before = [finger.x, finger.y];
    if (goal && !finger.on) Object.assign(finger, { on: true, x: goal[0], y: goal[1], vx: 0, vy: 0, held: 0, gone: 0 });
    if (finger.on && goal) {
      // It lags behind the pointer as if it were stuck.
      const lag = 1 - Math.exp(-dt * 19);
      finger.x += (goal[0] - finger.x) * lag;
      finger.y += (goal[1] - finger.y) * lag;
    }
    const starts = finger.force < 0.01;
    const wet = finger.on && isWet(finger.x, finger.y);
    const calm = 1 - ease((still - STICKS * 0.6) / (STICKS * 0.35));
    const [dx, dy] = starts ? [0, 0] : [finger.x - before[0], finger.y - before[1]];
    const gone = Math.hypot(dx, dy);
    const k = 1 - Math.exp(-dt * 12);
    finger.vx += (dx / dt - finger.vx) * k;
    finger.vy += (dy / dt - finger.vy) * k;
    const speed = Math.hypot(finger.vx, finger.vy);
    finger.force += ((goal ? 1 : 0) - finger.force) * (1 - Math.exp(-dt * (goal ? 18 : 30)));
    // What it scraped off gathers in front of it. While it rests, more is drawn in.
    finger.held = goal && speed < 0.12 ? finger.held + dt : 0;
    const most = wet ? Math.min(1, 0.45 + finger.gone * 2.4 + Math.min(0.5, finger.held * 0.4)) * calm : 0;
    finger.load += (most - finger.load) * (1 - Math.exp(-dt * (wet ? 16 : 3)));
    if (wet) finger.gone += gone;
    const radius = (hand.down ? 0.088 : 0.066) * size * (1 + 0.35 * ease(finger.held / 1.6));
    at.touch.value += (radius - at.touch.value) * (1 - Math.exp(-dt * 10));
    at.trail.value.set(...(starts ? [finger.x, finger.y] : before));
    at.finger.value.set(finger.x, finger.y);
    at.grips.value = finger.force < 0.01 ? 0 : finger.force;
    at.load.value = finger.load;
    if (speed > 0.05) at.ahead.value.lerp(ahead.set(finger.vx / speed, finger.vy / speed), k);
    else at.ahead.value.multiplyScalar(1 - k * 0.4);

    // It keeps up to three strands to where it has been.
    if (goal && wet && calm > 0.2) {
      const held = strands.filter((one) => one.kind === 'held');
      const newest = held.reduce((a, b) => (!a || b.since < a.since ? b : a), null);
      const spare = strands.find((one) => one.kind === 'none');
      const apart = newest ? Math.hypot(newest.a[0] - finger.x, newest.a[1] - finger.y) : 9;
      if (spare && apart > 0.2 * size) {
        const [x, y] = [between(-0.5, 0.5), between(-0.2, 0.7)].map((v) => v * at.touch.value);
        strings.begin(spare, { kind: 'held', a: [finger.x + x, finger.y + y], b: [finger.x, finger.y], wide: between(0.007, 0.024) * size, long: between(0.45, 1.1) * size });
      }
    }
    for (const one of [...strands]) {
      if (one.kind !== 'held' || thread) continue;
      one.b = goal ? [goal[0], goal[1]] : one.b;
      if (!goal || Math.hypot(one.b[0] - one.a[0], one.b[1] - one.a[1]) > one.long) letGo(one);
    }

    // A fast swipe flings drops, and a finger that lets go leaves a drop that wobbles.
    finger.flung -= dt;
    if (goal && wet && speed > 2.2 && finger.flung < 0 && calm > 0.1) {
      finger.flung = 0.03;
      const one = free();
      const [turn, push] = [between(-0.45, 0.45), between(0.45, 0.95)];
      const [vx, vy] = [finger.vx, finger.vy].map((v) => Math.max(-5, Math.min(5, v)) * push);
      if (one) Object.assign(one, { state: 'flies', since: 0, lasts: between(0.16, 0.42), x: finger.x, y: finger.y, r: 0.002, full: between(0.009, 0.024) * size, vx: vx - vy * turn, vy: vy + vx * turn });
    }
    if (!goal && finger.on) {
      finger.on = false;
      const one = wet && finger.load > 0.45 && speed < 1.2 && free();
      if (one) Object.assign(one, { state: 'drip', since: -0.4, x: finger.x, y: finger.y, r: 0.004, v: 0.3 * size, full: 0.05 * size * finger.load, fast: 0.08, late: 1 });
    }
  };
  const ahead = new THREE.Vector2();

  /** A wet place at some distance, in any direction */
  const wetNear = ([x, y], least, most) => {
    for (let k = 0; k < 16; k++) {
      const [turn, d] = [between(0, Math.PI * 2), between(least, most)];
      const spot = [x + Math.cos(turn) * d, y + Math.sin(turn) * d];
      if (isWet(...spot)) return spot;
    }
    return null;
  };
  const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  /** Four ways for strings to hang on the glass. Each starts as many as it needs, and gives false when there is no room. */
  const WAYS = [
    // One from place to place
    (from, spare, size) => {
      const to = wetNear(from, 0.15, 0.75);
      if (!to) return false;
      strings.begin(spare[0], { a: from, b: to, wide: between(0.005, 0.017) * size, lasts: between(4, 12) });
      spare[0].rest = apart(from, to) * between(1.02, 1.6);
      return true;
    },
    // A fork: a second one grows out of the first
    (from, spare, size) => {
      const [to, third] = [wetNear(from, 0.3, 0.8), wetNear(from, 0.2, 0.7)];
      if (!to || !third || spare.length < 2 || apart(to, third) < 0.15) return false;
      const lasts = between(5, 11);
      strings.begin(spare[0], { a: from, b: to, wide: between(0.008, 0.016) * size, lasts });
      spare[0].rest = apart(from, to) * between(1.05, 1.35);
      const node = 5 + Math.floor(Math.random() * 8);
      const on = [spare[0].x[node], spare[0].y[node]];
      strings.begin(spare[1], { a: third, b: on, wide: between(0.004, 0.01) * size, lasts: lasts * between(0.5, 1.4) });
      Object.assign(spare[1], { b: null, joint: { to: spare[0], node }, rest: apart(third, on) * between(0.85, 1.15) });
      return true;
    },
    // A bundle that starts close together and spreads out
    (from, spare, size) => {
      const to = wetNear(from, 0.25, 0.7);
      if (!to || spare.length < 3) return false;
      const many = Math.random() < 0.5 ? 2 : 3;
      for (let k = 0; k < many; k++) {
        const near = (spot, far) => spot.map((v) => v + between(-far, far));
        const [a, b] = [near(from, 0.03), near(to, 0.14)];
        strings.begin(spare[k], { a, b, wide: between(0.003, 0.012) * size, lasts: between(3, 10) });
        spare[k].rest = apart(a, b) * between(1.04, 1.7);
      }
      return true;
    },
    // One that hangs free, gets longer, and drips
    (from, spare, size) => {
      strings.begin(spare[0], { a: from, wide: between(0.006, 0.014) * size, lasts: between(8, 16), grows: between(0.02, 0.06) });
      spare[0].lumps = [{ u: 1, size: spare[0].wide * between(0.9, 1.6) }];
      return true;
    }
  ];
  let lastWay = -1;
  const moveStrands = (dt) => {
    const calm = 1 - ease((still - STICKS * 0.6) / (STICKS * 0.35));
    hangs -= dt;
    const spare = ropes.filter((one) => one.kind === 'none');
    if (licked && hangs < 0 && calm > 0.3 && spare.length) {
      const from = wetPlace(-0.2, 0.95);
      const kind = Math.floor(Math.random() * WAYS.length);
      if (from && kind !== lastWay && WAYS[kind](from, spare, at.size.value)) {
        lastWay = kind;
        hangs = between(1.2, 3.6);
      }
    }
    strings.list.forEach((one) => {
      const i = strands.indexOf(one);
      if (one.kind === 'none') return;
      if (one.kind === 'drool') {
        if (!hanging[i]) strings.clear(one);
        return;
      }
      if (one.kind === 'held') {
        // It hangs low while it is short, and gets thin and straight when it is pulled.
        const far = apart(one.a, one.b);
        const taut = Math.min(1, far / one.long);
        one.rest = Math.max(0.01, far * (1 + 0.45 * (1 - taut)));
        one.shown = one.wide * ease(one.since / 0.18) * (1 - 0.68 * taut ** 0.7) * calm;
        return;
      }
      if (one.since > one.lasts) strings.tear(one);
      const gone = one.cut >= 0 ? ease((one.torn - 0.9) / 1.6) : 0;
      const goal = one.wide * ease(one.since / 0.5) * (1 - gone) * calm;
      one.shown += (goal - one.shown) * (1 - Math.exp(-dt * 9));
      // Its feet creep down with the film.
      for (const foot of [one.a, one.b]) if (foot) foot[1] -= dt * 0.006 * (1 + 5 * gone);
      if (one.torn > 2.5) strings.clear(one);
    });
    if (dt > 0) strings.step(dt, (x, y, r, vx) => {
      const one = free();
      if (one) Object.assign(one, { state: 'falls', x, y, r, vx: vx * 0.3, vy: 0, since: 0 });
    });
  };

  return {
    mesh,
    /** How wet the glass is: 0 when it is dry */
    left: () => (mesh.visible ? 1 - still / STICKS : 0),
    /** Lies over the window. `middle` and `half` are its place on the canvas from the top left, and `aspect` its width for its height. `used` is the part of the canvas that shows. */
    over({ middle, half, aspect, canvas, used }) {
      share.value.set(...used);
      at.middle.value.set(...middle);
      at.half.value = half;
      at.aspect.value = aspect;
      canvasShape.value = canvas;
      at.size.value = Math.min(1, 0.5 + aspect * 0.4);
      // The film keeps its size while there is some, so nothing is lost when the page changes its shape.
      if (!mesh.visible) for (const one of [film, next, relief]) one.setSize(Math.round(FINE * aspect), FINE);
    },
    /** Builds the shaders in the background, before the first lick. */
    prepare() {
      for (const [quad, to] of [[flow, next], [stand, relief]]) {
        renderer.setRenderTarget(to);
        renderer.compileAsync(quad, camera);
        renderer.setRenderTarget(null);
      }
    },
    /** The tongue lies on the glass along three places, `width` wide to both sides. */
    lick({ lies, width }) {
      wake();
      licked = true;
      still = 0;
      lies.forEach((spot, i) => at.tongue[i].value.set(...spot));
      const tip = lies[2];
      if (last) {
        const [dx, dy] = [tip[0] - last[0], tip[1] - last[1]];
        const d = Math.hypot(dx, dy);
        if (d > 0.002) {
          // To and fro is the same way for a streak.
          const same = dx * way[0] + dy * way[1] < 0 ? -1 : 1;
          const k = Math.min(1, d * 9);
          way = [way[0] + ((dx / d) * same - way[0]) * k, way[1] + ((dy / d) * same - way[1]) * k];
          const n = Math.hypot(...way) || 1;
          way = way.map((v) => v / n);
        }
      }
      last = [...tip];
      at.way.value.set(...way);
      [at.width.value, at.wets.value] = [width, 1];
      const [hx, hy] = [at.aspect.value / CELLS[0], 1 / CELLS[1]];
      for (let j = 0; j < CELLS[1]; j++) for (let i = 0; i < CELLS[0]; i++) {
        const [x, y] = [(2 * i + 1) * hx - at.aspect.value, (2 * j + 1) * hy - 1];
        if (lies.some((spot) => Math.hypot(x - spot[0], y - spot[1]) < width)) map[j * CELLS[0] + i] = 1;
      }
    },
    /** Drool hangs from places on the glass. `mm` is the size of 1 mm there, and `string` goes from the mouth to the glass. */
    drool(list, string) {
      if (list.some((one) => one.much > 0)) wake();
      [hanging, thread] = [list, string];
      if (mesh.visible) still = 0;
    },
    /** Moves it on. The pointer can touch it while it is `open`. */
    step(dt, open) {
      if (!mesh.visible) return;
      age += dt;
      still += dt;
      if (still > STICKS || (open && !licked)) return void (mesh.visible = false);
      if (open) [hanging, thread] = [[], null];
      const calm = 1 - ease((still - STICKS * 0.55) / (STICKS * 0.35));
      at.dt.value = dt;
      at.dry.value = still < STICKS * 0.6 ? 0.004 : 0.1 + 0.9 * ease((still - STICKS * 0.6) / (STICKS * 0.35));
      const size = at.size.value;
      if (dt > 0) {
        drool(dt);
        pullThread();
        handle(dt, open);
      }
      moveStrands(dt);

      // Drops swell, let go, slip a little, stick, and slip again.
      falls -= dt;
      const fresh = licked && falls < 0 && calm > 0.05 && beads.slice(open ? 0 : STRANDS).find((one) => one.state === 'gone');
      const start = fresh && wetPlace(-0.7, 0.9);
      if (start) {
        falls = between(0.5, 1.7) / (0.35 + 0.65 * calm);
        Object.assign(fresh, { state: 'drip', x: start[0], y: start[1], r: 0.001, v: 0, full: between(0.02, 0.05) * size, fast: between(0.05, 0.16), late: Math.random() * 9, since: 0 });
      }
      beads.forEach((one, i) => {
        let trail = 0;
        if (one.state !== 'gone' && one.state !== 'hangs') one.since += dt;
        if (one.state === 'hangs' && !hanging[i]) one.state = 'gone';
        if (one.state === 'falls') {
          one.vy -= 9 * dt;
          one.x += one.vx * dt;
          one.y += one.vy * dt;
          if (one.y < -1.15 - one.r * 3) one.state = 'gone';
        } else if (one.state === 'flies') {
          one.vy -= 7 * dt;
          one.x += one.vx * dt;
          one.y += one.vy * dt;
          one.r += (one.full - one.r) * (1 - Math.exp(-dt * 40));
          if (one.since > one.lasts) Object.assign(one, { state: 'drip', since: -between(0.5, 3), v: 0.5 * size, fast: between(0.04, 0.12), late: Math.random() * 9 });
        } else if (one.state === 'drip') {
          const slips = Math.max(0, Math.sin(one.since * (1.1 + one.fast * 4) + one.late)) ** 3 + 0.07;
          const gone = one.fast * slips * ease((one.since - 0.9) / 0.8) * (one.full / 0.035 / size) ** 1.5 * dt * 2.2;
          one.y -= gone;
          one.x += Math.sin(one.y * 11 + one.late) * gone * 0.16;
          // It leaves a part of itself on its way.
          one.full = Math.max(0, one.full - gone * 0.011 * size - (calm < 0.4 ? dt * 0.003 : 0));
          if (one.full < 0.008 * size || one.y < -1.1) one.full = 0;
          // One that has just landed wobbles.
          if (one.v) {
            [one.r, one.v] = swing(one.r, one.v, one.full, 17, 0.16, dt);
            if (one.since > 1) one.v = 0;
          } else one.r += (one.full * (1 - 0.18 * slips) - one.r) * (1 - Math.exp(-dt * 2.6));
          one.r = Math.max(0, one.r);
          if (one.full === 0 && one.r < 0.002) one.state = 'gone';
          trail = one.full ? 0.5 : 0;
        }
        if (one.state === 'gone') Object.assign(one, { r: 0, shape: [between(-0.42, 0.42), between(0.15, 1.1), between(0.26, 0.72), between(0, 6.28)] });
        shapes.array[i].set(...(one.state === 'hangs' ? [0, 0.5, 0.42, 0] : one.shape));
        drops.array[i].set(one.x, one.y, one.r, /hangs|falls/.test(one.state) ? -1 : trail);
      });

      before.value = film.texture;
      run(flow, next);
      [film, next] = [next, film];
      [at.clear.value, at.wets.value] = [0, 0];
      layer.value = film.texture;
      run(stand, relief);
      form.value = relief.texture;
    },
    dispose() {
      listening.abort();
      for (const one of [film, next, relief, sheet, m, flows, stands]) one.dispose();
      strings.dispose();
    }
  };
}
