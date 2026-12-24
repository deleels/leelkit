// Strings of saliva. Each is a row of points that hangs, swings, thins where it is pulled, and breaks at its weakest
// place. Its weight, its thickness and the lumps at its feet are its own, so no two look alike. Lumps slide down to the
// lowest point of a string and drip from there.
import * as THREE from 'three/webgpu';
import { atan, attribute, exp, float, length, max, sin, smoothstep, varying, vec4 } from 'three/tsl';

const POINTS = 18;
const ROWS = (POINTS - 1) * 2 + 1;
const FEET = 2;
const CORNERS = ROWS * 2 + FEET * 4;
const PULL = 5; // gravity on the glass, in halves of the window's height
const between = (a, b) => a + Math.random() * (b - a);
const ease = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };

/**
 * @param count   how many strings there can be
 * @param aspect  the width of the window for its height, as a uniform
 * @param finest  half the width of the thinnest string that can be drawn without breaking into dots
 */
export function createStrings({ count, aspect, finest }) {
  const geometry = new THREE.BufferGeometry();
  const place = new THREE.BufferAttribute(new Float32Array(count * CORNERS * 3), 3);
  const form = new THREE.BufferAttribute(new Float32Array(count * CORNERS * 4), 4); // across, along, how wide, and the number of a foot or -1
  for (const one of [place, form]) one.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', place);
  geometry.setAttribute('form', form);
  const index = [];
  for (let n = 0; n < count; n++) {
    const from = n * CORNERS;
    for (let i = 0; i < ROWS - 1; i++) {
      const a = from + i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    for (let i = 0; i < FEET; i++) {
      const a = from + ROWS * 2 + i * 4;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  geometry.setIndex(index);

  // It is drawn into the relief of the glass. The highest one wins, so strings flow into each other and into drops.
  const material = new THREE.MeshBasicNodeMaterial({ fog: false, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  Object.assign(material, { blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
  const corner = attribute('position', 'vec3');
  material.vertexNode = vec4(corner.x.div(aspect), corner.y, 0, 1);
  const f = varying(attribute('form', 'vec4'));
  const drawn = max(f.z, finest);
  const string = f.x.mul(f.x).oneMinus().max(0).mul(f.z.div(drawn).min(1)).mul(smoothstep(0, 0.003, f.z)).mul(0.95);
  // A foot is a ragged blot that reaches out towards its string.
  const turn = atan(f.y, f.x);
  const ragged = sin(turn.mul(2).add(f.w)).mul(0.13).add(sin(turn.mul(3).add(f.w.mul(2.3))).mul(0.12)).add(sin(turn.mul(5).add(f.w.mul(4.1))).mul(0.07)).add(0.5).add(exp(turn.mul(2.2).pow(2).negate()).mul(0.42));
  const foot = length(f.xy).div(ragged).pow(2).oneMinus().max(0).mul(smoothstep(0, 0.012, f.z)).mul(0.62);
  const isFoot = f.w.greaterThan(-0.5);
  const high = isFoot.select(foot, string);
  material.colorNode = vec4(high, 0, high.mul(3).min(1).mul(isFoot.select(0.45, 0.85)), 0);
  material.opacityNode = float(0);
  material.outputNode = material.colorNode;
  const mesh = Object.assign(new THREE.Mesh(geometry, material), { frustumCulled: false, renderOrder: 1 });

  const make = () => ({
    kind: 'none', since: 0, lasts: 0, a: null, b: null, joint: null, rest: 0, shown: 0, wide: 0, long: 1, cut: -1, weak: 9, shrinks: 0.3, knob: 1, torn: 0, whole: 0, seed: [], feet: [0, 0], lumps: [], grows: 0,
    x: new Float32Array(POINTS), y: new Float32Array(POINTS), vx: new Float32Array(POINTS), vy: new Float32Array(POINTS), w: new Float32Array(POINTS), thick: new Float32Array(POINTS)
  });
  const list = Array.from({ length: count }, make);

  /** Starts a string at `a`. Without `b` its other end hangs free. */
  function begin(one, { a, b = null, plain = false, ...rest }) {
    const to = b ?? [a[0], a[1] - 0.02];
    const size = rest.wide;
    Object.assign(one, {
      kind: 'span', since: 0, lasts: 9, joint: null, cut: -1, torn: 0, long: 1, grows: 0, rest: Math.hypot(to[0] - a[0], to[1] - a[1]), shown: 0, ...rest, a, b,
      shrinks: between(0.03, 0.55), knob: between(0, 0.9),
      weak: 3 + Math.floor(Math.random() * (POINTS - 7)),
      seed: [between(4, 10), between(0, 6.28), between(12, 25), between(0, 6.28), between(0, 90), between(0, 90)],
      feet: plain ? [0.8, 0] : [between(0.6, 3.2), between(0.6, 3.2)],
      lumps: plain ? [] : Array.from({ length: Math.floor(between(0, 3.6)) }, () => ({ u: between(0.08, 0.92), size: size * between(0.5, 1.7) }))
    });
    for (let i = 0; i < POINTS; i++) {
      const u = i / (POINTS - 1);
      [one.x[i], one.y[i], one.vx[i], one.vy[i]] = [a[0] + (to[0] - a[0]) * u, a[1] + (to[1] - a[1]) * u, 0, 0];
    }
  }
  /** Tears it at its weakest place. Both halves shrink back to their feet. */
  const tear = (one) => {
    if (one.cut >= 0 || one.kind === 'none') return;
    Object.assign(one, { cut: one.weak, torn: 0, whole: one.rest });
  };
  const clear = (one) => Object.assign(one, { kind: 'none', shown: 0, joint: null });

  const slides = (one, dt) => {
    const length = Math.max(0.02, one.rest);
    for (const lump of one.lumps) {
      const at = lump.u * (POINTS - 1);
      const i = Math.min(POINTS - 2, Math.floor(at));
      const d = Math.hypot(one.x[i + 1] - one.x[i], one.y[i + 1] - one.y[i]) || 1;
      const down = (one.y[i] - one.y[i + 1]) / d;
      lump.u = Math.max(0.03, Math.min(one.b || one.joint ? 0.97 : 1, lump.u + (down * dt * 0.16 * Math.min(1.5, lump.size / 0.016)) / length));
      if (one.cut >= 0 && Math.abs(at - one.cut - 0.5) < 1.2) lump.size *= Math.exp(-dt * 3);
    }
    for (let i = 0; i < one.lumps.length; i++) for (let j = one.lumps.length - 1; j > i; j--) if (Math.abs(one.lumps[i].u - one.lumps[j].u) * length < one.lumps[i].size) {
      one.lumps[i].size = Math.hypot(one.lumps[i].size, one.lumps[j].size);
      one.lumps.splice(j, 1);
    }
  };

  function moves(one, h) {
    const { x, y, vx, vy, w } = one;
    const last = POINTS - 1;
    const ends = [one.a, one.joint ? null : one.b];
    const calm = Math.exp(-h * (one.cut >= 0 ? 3.2 : 2.1));
    const [ox, oy] = [x.slice(), y.slice()];
    for (let i = 0; i <= last; i++) {
      let mass = 1;
      for (const lump of one.lumps) mass += 5 * (lump.size / 0.02) ** 2 * Math.max(0, 1 - Math.abs(lump.u * last - i));
      w[i] = 1 / mass;
      vy[i] -= PULL * h;
      x[i] += vx[i] * h * calm;
      y[i] += vy[i] * h * calm;
    }
    const pin = () => {
      if (ends[0]) [x[0], y[0], w[0]] = [...ends[0], 0];
      if (ends[1]) [x[last], y[last], w[last]] = [...ends[1], 0];
    };
    pin();
    const part = Math.max(0.0008, one.rest / last);
    for (let k = 0; k < 14; k++) {
      for (let n = 0; n < last; n++) {
        const i = k % 2 ? last - 1 - n : n;
        if (i === one.cut) continue;
        const [dx, dy] = [x[i + 1] - x[i], y[i + 1] - y[i]];
        const d = Math.hypot(dx, dy) || 0.00001;
        const both = w[i] + w[i + 1];
        if (!both) continue;
        const off = ((d - part) / d / both) * (d > part ? 1 : 0.12);
        x[i] += dx * off * w[i];
        y[i] += dy * off * w[i];
        x[i + 1] -= dx * off * w[i + 1];
        y[i + 1] -= dy * off * w[i + 1];
      }
      const { joint } = one;
      if (joint) {
        const [j, own] = [joint.node, joint.to];
        const [mx, my] = [own.x[j] * 0.75 + x[last] * 0.25, own.y[j] * 0.75 + y[last] * 0.25];
        [own.x[j], own.y[j], x[last], y[last]] = [mx, my, mx, my];
      }
    }
    // It resists sharp bends.
    for (let i = 1; i < last; i++) if (i !== one.cut && i !== one.cut + 1) {
      x[i] += ((x[i - 1] + x[i + 1]) / 2 - x[i]) * 0.12;
      y[i] += ((y[i - 1] + y[i + 1]) / 2 - y[i]) * 0.12;
    }
    pin();
    for (let i = 0; i <= last; i++) [vx[i], vy[i]] = [(x[i] - ox[i]) / h, (y[i] - oy[i]) / h];
  }

  const curve = (v, i, t, cut) => {
    const at = (k) => v[Math.max(cut >= 0 && i > cut ? cut + 1 : 0, Math.min(cut >= 0 && i <= cut ? cut : POINTS - 1, k))];
    const [p, q, r, s] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return 0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t);
  };
  /** Half its width at a share of its length */
  function widthAt(one, u, stretch) {
    const [a, b, c, d] = one.seed;
    const length = Math.max(0.03, one.rest);
    let wide = one.shown * Math.max(0.24, 0.66 + 0.3 * Math.sin(u * a + b) + 0.2 * Math.sin(u * c + d)) * stretch;
    if (one.a) wide += one.shown * one.feet[0] * 0.55 * Math.exp((-u * length) / (0.02 + one.shown * 1.6));
    if (one.b) wide += one.shown * one.feet[1] * 0.55 * Math.exp((-(1 - u) * length) / (0.02 + one.shown * 1.6));
    const fresh = Math.min(1, one.shown / one.wide);
    for (const lump of one.lumps) wide += lump.size * fresh * Math.exp(-((((u - lump.u) * length) / (lump.size * 1.15)) ** 2));
    const from = Math.abs(u * (POINTS - 1) - one.weak - 0.5);
    if (one.cut >= 0) return wide * ease((from - 0.35) / Math.max(2.4, (u * (POINTS - 1) < one.weak + 0.5 ? one.weak : POINTS - 2 - one.weak) * Math.min(1, 0.4 + one.torn))) ** 0.7 + one.shown * one.knob * Math.exp(-(((from - 1.1) / 0.8) ** 2)) * ease(one.torn * 5);
    // It gets thin at its weakest place before it tears there.
    const thins = one.kind === 'span' ? ease((one.since - one.lasts + 0.7) / 0.7) : 0;
    return wide * (1 - 0.88 * thins * Math.exp(-((from / 2.2) ** 2)));
  }

  function draws() {
    list.forEach((one, n) => {
      const from = n * CORNERS;
      if (one.kind === 'none' || one.shown <= 0) {
        place.array.fill(0, from * 3, (from + CORNERS) * 3);
        return;
      }
      let long = 0;
      for (let i = 0; i < POINTS - 1; i++) if (i !== one.cut) long += Math.hypot(one.x[i + 1] - one.x[i], one.y[i + 1] - one.y[i]);
      const stretch = Math.max(0.55, Math.min(1.15, Math.sqrt(one.rest / Math.max(0.001, long))));
      for (let r = 0; r < ROWS; r++) {
        const [i, t] = [Math.min(POINTS - 2, r >> 1), r === ROWS - 1 ? 1 : (r % 2) / 2];
        const torn = i === one.cut && t > 0;
        const [px, py] = torn ? [one.x[i], one.y[i]] : [curve(one.x, i, t, one.cut), curve(one.y, i, t, one.cut)];
        const [l, m] = [Math.max(one.cut >= 0 && i > one.cut ? one.cut + 1 : 0, i), Math.min(one.cut >= 0 && i <= one.cut ? one.cut : POINTS - 1, i + 1)];
        const [a, b] = l === m ? [Math.max(0, l - 1), m] : [l, m];
        const before = t === 0 && a > 0 && a - 1 !== one.cut ? a - 1 : a;
        const [dx, dy] = [one.x[b] - one.x[before], one.y[b] - one.y[before]];
        const d = Math.hypot(dx, dy) || 1;
        const wide = torn || i === one.cut ? 0 : widthAt(one, r / (ROWS - 1), stretch);
        const half = wide > 0.0004 ? Math.max(wide, finest) : 0;
        for (const s of [0, 1]) {
          const side = s * 2 - 1;
          place.array.set([px - (dy / d) * half * side, py + (dx / d) * half * side, 0], (from + r * 2 + s) * 3);
          form.array.set([side, 0, wide, -1], (from + r * 2 + s) * 4);
        }
      }
      [one.a, one.b].forEach((at, k) => {
        const start = from + ROWS * 2 + k * 4;
        const size = at ? one.shown * (0.7 + one.feet[k]) * 1.5 * (one.cut >= 0 ? 0.55 + 0.45 * Math.exp(-one.torn * 2) : 1) : 0;
        const [i, j] = k ? [POINTS - 1, POINTS - 4] : [0, 3];
        const [dx, dy] = [one.x[j] - one.x[i], one.y[j] - one.y[i]];
        const d = Math.hypot(dx, dy) || 1;
        const [ux, uy] = [dx / d, dy / d];
        for (let c = 0; c < 4; c++) {
          const [p, q] = [(c & 1) * 2 - 1, (c >> 1) * 2 - 1];
          place.array.set([one.x[i] + (ux * p - uy * q) * size * 1.35, one.y[i] + (uy * p + ux * q) * size * 1.35, 0], (start + c) * 3);
          form.array.set([p, q, one.feet[k] ? size : 0, one.seed[4 + k]], (start + c) * 4);
        }
      });
    });
    place.needsUpdate = true;
    form.needsUpdate = true;
  }

  return {
    mesh, list, begin, tear, clear,
    /** Moves all of them on. `drips` is told where a drop falls, and how large it is. */
    step(dt, drips) {
      const busy = list.filter((one) => one.kind !== 'none');
      const steps = Math.max(1, Math.min(5, Math.ceil(dt * 120)));
      for (const one of busy) {
        one.since += dt;
        if (one.cut >= 0) {
          if (one.torn === 0 && one.knob > 0.25) drips(one.x[one.cut], one.y[one.cut], one.shown * (0.8 + one.knob), one.vx[one.cut]);
          one.torn += dt;
          one.rest += (one.whole * one.shrinks - one.rest) * (1 - Math.exp(-dt * (1.2 + one.knob)));
        }
        if (one.joint && (one.joint.to.kind === 'none' || one.joint.to.cut >= 0)) one.joint = null;
        slides(one, dt);
        for (const lump of one.lumps) {
          const loose = !one.b && !one.joint && lump.u > 0.98;
          lump.size += dt * one.wide * (loose ? 0.2 : 0.035);
          if (lump.size < one.wide * 2.1 || one.cut >= 0) continue;
          const i = Math.round(lump.u * (POINTS - 1));
          drips(one.x[i], one.y[i] - lump.size, lump.size * 0.8, one.vx[i]);
          lump.size *= 0.42;
          one.vy.forEach((_, k) => { one.vy[k] += 0.5 * Math.max(0, 1 - Math.abs(k - i) / 5); });
          if (loose) one.rest *= 0.62;
        }
        one.rest += one.grows * dt;
      }
      for (let k = 0; k < steps; k++) for (const one of busy) moves(one, dt / steps);
      draws();
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    }
  };
}
