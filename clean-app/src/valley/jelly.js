// How the pictures of the valley move. Every tree, bush, flower, cloud and animal is a soft thing of its own: it is
// fixed at its foot, and it can lean, twist and stretch. A press dents only what was pressed, and a pull turns it in
// depth. A press on the ground sends a shake outwards, and each thing swings when the shake reaches it.
import * as THREE from 'three/webgpu';
import { cos, exp, float, int, mix, sin, smoothstep, step, uniform, uniformArray, vec2, vec3 } from 'three/tsl';
import { TURN } from './turning.js';

/** A weight on a spring. `speed` is how fast it swings, `damping` how soon it settles. */
export function spring(speed, damping) {
  return {
    x: 0, v: 0, to: 0,
    /** Settles sooner by `grip`, for something that is held */
    step(dt, grip = 0) {
      const n = Math.max(1, Math.ceil(dt / 0.008));
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        this.v += ((this.to - this.x) * speed * speed - 2 * (damping + grip) * speed * this.v) * h;
        this.x += this.v * h;
      }
      return this.x;
    }
  };
}

// A new press starts in the next place, so the ones before it can finish swinging.
const PRESSES = 3;
const MOST = 400; // things
// A layer of hills is many ridges deep. This much of a pull on it is the same for all its ridges, as if they lay equally far
// away, so it moves as one soft body and no stitch is torn long between a crest and the ridge behind it.
const JOINED = 0.85;
const SHAKE = 13; // how fast a shake runs along the ground, in units a second
/** The number of the ground, and of grass, which only the wind and the pointer bend */
export const GROUND = 0;
export const GRASS = -1;
const limit = (v, most) => Math.max(-most, Math.min(most, v));

/** @param eyeHeight  how high the viewer's eyes are */
export function createJelly({ eyeHeight }) {
  const vectors = (n, ...v) => Array.from({ length: n }, () => new THREE.Vector4(...v));
  const at = uniformArray(vectors(PRESSES, 0, -99, 0, 1), 'vec4'); // where, and how wide
  const push = uniformArray(vectors(PRESSES, 0, 1, 0, 0), 'vec4'); // which way is out of the cloth, and how deep the dent is
  const pull = uniformArray(vectors(PRESSES, 0, 0, 0, -9), 'vec4'); // how far the ground is lifted, and which thing is pressed
  const joined = uniformArray(new Array(PRESSES).fill(0), 'float'); // how much what is pressed moves as one body
  const soft = uniformArray(vectors(MOST, 0, 0, 0, 0), 'vec4'); // lean to the side, lean in depth, twist, stretch
  const time = uniform(0);
  const gust = uniform(0);
  const brush = { at: uniform(new THREE.Vector3(0, -99, 0)), force: uniform(0) };
  const field = uniform(new THREE.Vector4(-1, 1, 0, -1)); // the edges of the picture of the fields, as shares of the distance
  const slots = Array.from({ length: PRESSES }, () => ({ deep: spring(14, 0.17), x: spring(11, 0.15), y: spring(11, 0.15), z: spring(11, 0.15) }));
  const things = new Map();
  const shakes = [];
  let turn = 0;
  let hand = null; // what is held
  let clock = 0;

  /** How far wind, the pointer and tilting the phone push the tip of a leaf at a place. */
  function lean(world) {
    const away = world.sub(brush.at).mul(vec3(1, 0, 1));
    const swept = exp(away.dot(away).div(-0.5)).mul(brush.force);
    const wind = sin(time.mul(1.9).add(world.x.mul(1.1)).add(world.z.mul(0.7))).mul(0.09)
      .add(sin(time.mul(4.3).add(world.x.mul(5))).mul(0.018)).add(gust);
    return vec3(wind, 0, wind.mul(0.4)).add(away.div(away.length().add(0.06)).mul(swept.mul(0.5)));
  }

  /**
   * Leans, twists and stretches a point of thing `id`. `foot` is where it is fixed, with 1 / its height in w, and
   * `slope` is the way its surface faces. Returns the new place, how much brighter the turn makes it, and how the thing leans there.
   */
  function shape(point, id, foot, slope, turns = float(1)) {
    const s = soft.element(int(id.max(0).add(0.5)));
    const q = point.sub(foot.xyz);
    const h = q.y.mul(foot.w).clamp(0, 1.25);
    const turned = s.z.mul(h).mul(turns);
    const [c, k] = [cos(turned), sin(turned)];
    const tall = s.w.add(1);
    // What gets longer gets thinner. Something that is still growing is small all round.
    // Its foot keeps its place and its size, so it never comes off the ground.
    const thin = float(1).div(tall.max(0.5).sqrt());
    const wide = mix(mix(float(1), thin, h.mul(3).clamp(0, 1)), thin.min(tall.mul(2.4)).max(0), step(s.w, -0.5));
    // The mountain is too wide for that. Its rows stay level, so a slope never stretches into a ramp.
    const bend = mix(h.mul(h.add(1)).mul(0.5), h.mul(h), turns);
    // It bends like a rod. Each slice stays square to the rod, so a round crown stays round when it leans.
    const slant = s.xy.mul(h.mul(2).mul(foot.w)).mul(mix(float(0.12), float(1), turns));
    const upright = float(1).div(slant.dot(slant).add(1).sqrt());
    const slice = vec2(q.x.mul(c).add(q.z.mul(k)), q.z.mul(c).sub(q.x.mul(k))).mul(wide);
    const along = slice.dot(slant);
    const flat = slice.sub(slant.mul(along.mul(upright.mul(upright)).div(upright.add(1)))).add(s.xy.mul(bend));
    const place = vec3(
      flat.x,
      q.y.mul(tall).sub(s.x.mul(s.x).add(s.y.mul(s.y)).mul(bend).mul(foot.w).mul(0.67)).sub(along.mul(upright)),
      flat.y
    ).add(foot.xyz);
    const tip = h.mul(2).mul(foot.w.abs());
    const facing = vec3(slope.x.mul(c).add(slope.z.mul(k)), slope.y.sub(s.x.mul(tip).mul(slope.x)), slope.z.mul(c).sub(slope.x.mul(k)));
    const light = facing.sub(slope).dot(vec3(-0.5, 0.75, 0.42)).mul(0.6);
    return { place, light, slant, twist: turned, grown: tall.mul(2.4).clamp(0, 1), small: s.w.mul(-1).sub(0.5).mul(2).clamp(0, 1) };
  }

  /**
   * Leans and stretches a bush. It rolls like a ball on the line where it comes out of the ground, so its leaves keep their
   * shape. `hang` is how high a point is, from 0 at that line to 1 at the top, how much it rolls, and 1 / its height.
   */
  function mound(point, id, foot, slope, hang) {
    const s = soft.element(int(id.max(0).add(0.5)));
    const q = point.sub(foot.xyz);
    const high = hang.x;
    const turned = s.z.mul(high);
    const [c, k] = [cos(turned), sin(turned)];
    const tip = s.xy.mul(hang.z);
    const tall = s.w.add(1);
    const thin = mix(mix(float(1), float(1).div(tall.max(0.5).sqrt()), high), tall.mul(2.4).min(1).max(0), step(s.w, -0.5));
    const slice = vec2(q.x.mul(c).add(q.z.mul(k)), q.z.mul(c).sub(q.x.mul(k))).mul(thin);
    const place = vec3(
      slice.x.add(s.x.mul(high)),
      mix(q.y.add(s.w.mul(high).div(hang.z)), q.y.mul(tall), step(s.w, -0.5)).sub(slice.dot(tip).mul(high).mul(hang.y)).sub(tip.dot(tip).mul(high).mul(0.3).div(hang.z)),
      slice.y.add(s.y.mul(high))
    ).add(foot.xyz);
    const facing = vec3(slope.x.mul(c).add(slope.z.mul(k)), slope.y.sub(tip.x.mul(slope.x)), slope.z.mul(c).sub(slope.x.mul(k)));
    return { place, light: facing.sub(slope).dot(vec3(-0.5, 0.75, 0.42)).mul(0.35), small: s.w.mul(-1).sub(0.5).mul(2).clamp(0, 1) };
  }

  /** What every press does to one place on thing `id`. `loose` is 0 where the cloth is sewn down. */
  function bend(world, id, loose) {
    let move = vec3(0);
    let light = float(1);
    for (let i = 0; i < PRESSES; i++) {
      const [a, p, d] = [at.element(i), push.element(i), pull.element(i)];
      const share = mix(float(1), world.z.div(a.z.min(-0.01)), joined.element(i)).toVar();
      const eye = vec3(0, eyeHeight, 0);
      const q = world.sub(eye).div(share).add(eye).sub(a.xyz).div(a.w);
      const far = q.dot(q);
      const same = step(id.sub(d.w).abs(), 0.5).mul(loose);
      const near = exp(far.mul(-7.7)).mul(p.w).mul(same);
      const sideways = q.sub(p.xyz.mul(q.dot(p.xyz)));
      const lift = exp(far.mul(-2.4)).mul(same);
      move = move.add(p.xyz.mul(near.mul(a.w).mul(p.y.mul(0.5).sub(1))).add(sideways.mul(near.mul(a.w).mul(1.5))).add(d.xyz.mul(lift)).mul(share));
      // Light comes from above and behind, so the upper side of a dent is dark and the far side of a lifted fold is lit.
      const shade = step(0.5, id).mul(-0.4).add(1);
      light = light.sub(near.mul(shade).mul(q.y.sub(q.z.mul(p.y)).mul(4.6).sub(q.x.mul(1.4)).add(0.75)))
        .sub(lift.mul(d.y).div(a.w).mul(q.z.mul(3.4).add(q.x.mul(1.4))).mul(step(id, 0.5)))
        // A hill that is pulled swells towards the viewer, so its upper left side catches the light and the other side is dark.
        .add(lift.mul(d.z).div(a.w).mul(q.y.mul(2.2).sub(q.x.mul(3.2)).sub(0.4)).mul(step(0.5, id)));
    }
    return { move, light };
  }
  /** How loose the fields are at a place. Their rim is sewn down, so a pull never shows what is behind them. */
  function rim(world) {
    const d = world.z.negate().max(1);
    const x = world.x.div(d).sub(field.x).div(field.y.sub(field.x));
    const y = field.z.sub(world.y.sub(eyeHeight).div(d)).div(field.z.sub(field.w));
    return smoothstep(0.02, 0.16, y).mul(smoothstep(1, 0.9, y)).mul(smoothstep(0, 0.05, x)).mul(smoothstep(1, 0.95, x));
  }
  /** How far the ground has moved at a place. Whatever stands there goes with it. */
  const ride = (world) => bend(world, float(GROUND), rim(world)).move;
  /** The same, worked out here and not on the graphics card */
  function rideOf(x, y, z, id = GROUND) {
    const soft01 = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
    const f = field.value;
    const [u, v] = [(x / -z - f.x) / (f.y - f.x), (f.z - (y - eyeHeight) / -z) / (f.z - f.w)];
    const loose = id !== GROUND ? 1 : soft01(0.02, 0.16, v) * soft01(1, 0.9, v) * soft01(0, 0.05, u) * soft01(1, 0.95, u);
    const out = [0, 0, 0];
    for (let i = 0; i < PRESSES; i++) {
      const [a, d] = [at.array[i], pull.array[i]];
      if (d.w !== id) continue;
      const q = [(x - a.x) / a.w, (y - a.y) / a.w, (z - a.z) / a.w];
      const far = q[0] ** 2 + q[1] ** 2 + q[2] ** 2;
      const near = Math.exp(-7.7 * far) * push.array[i].w * a.w * loose;
      const lift = Math.exp(-2.4 * far) * loose;
      out[0] += q[0] * near * 1.5 + d.x * lift;
      out[1] += d.y * lift - near * 0.5;
      out[2] += q[2] * near * 1.5 + d.z * lift;
    }
    return out;
  }
  /** Shade is warm, so yellow yarn does not turn green in it. */
  const tinted = (light) => light.clamp(0.35, 1.5).pow(vec3(0.75, 1.15, 0.95));

  /** Finds a thing by name, or makes it. `tall` is negative for something that hangs. `stiff` things swing less. `cloth` is stretched out, so a pull lifts only the place that is held. `shown` is how much of its height is seen. */
  function thing(name, { foot, tall, stiff = 1, speed = 6, cloth = false, give = 1, turns = 1, leans = false, shown = tall }) {
    let one = things.get(name);
    if (!one) {
      const id = things.size + 1;
      if (id >= MOST) return { id: GROUND, foot, tall };
      const vary = 1 + (((id * 37) % 11) - 5) * 0.035; // no two swing in step
      one = { id, name, x: spring(speed * vary, 0.1), z: spring(speed * vary * 1.1, 0.1), twist: spring(speed * 1.25 * vary, 0.12), long: spring(speed * 1.9 * vary, tall < 0 ? 0.7 : 0.2) };
      things.set(name, one);
    }
    return Object.assign(one, { foot, tall, stiff, cloth, give, turns, leans, shown });
  }

  const kick = (one, x, z, down) => {
    // Presses in quick succession do not add up.
    const calm = 1 / (1 + (Math.hypot(one.x.v, one.z.v) / Math.abs(one.tall)) ** 2 * 0.4);
    const size = (Math.abs(one.tall) / one.stiff) * calm;
    one.x.v += x * size;
    one.z.v += z * size;
    one.twist.v += (x * 1.1 * calm) / one.stiff;
    one.long.v -= (down * calm) / one.stiff;
  };

  return {
    time, gust, brush, lean, bend, shape, mound, tinted, thing, things, field, rim, ride, rideOf,
    /** Starts a press at a point. `one` is a thing, or null for the ground. */
    press(one, point, normal, distance) {
      turn = (turn + 1) % PRESSES;
      const size = one && !one.cloth ? Math.min(Math.max(0.7, distance / 9), Math.abs(one.tall) * 0.55) : Math.max(1, distance / 9);
      at.array[turn].set(point.x, point.y, point.z, size);
      push.array[turn].set(normal.x, normal.y, normal.z, 0);
      pull.array[turn].set(0, 0, 0, one ? one.id : GROUND);
      joined.array[turn] = one?.cloth && !one.leans ? JOINED : 0;
      const s = slots[turn];
      for (const k of [s.deep, s.x, s.y, s.z]) k.x = k.v = k.to = 0;
      s.deep.to = 0.3;
      hand = { one, x: point.x, y: point.y, z: point.z, size, slot: s };
      if (!one) {
        shakes.push({ x: point.x, z: point.z, from: clock, power: 1, met: new Set() });
        return;
      }
      if (one.cloth) return;
      // A push lands above the foot, so a high one leans the thing more than a low one.
      const high = Math.max(0.15, Math.min(1, (point.y - one.foot[1]) / one.tall));
      kick(one, limit((one.foot[0] - point.x) / Math.abs(one.tall), 0.6) * 2 * high, -1.6 * high, 1.5);
    },
    /** Pulls what is held towards a point in the same plane. It gives less the further it goes. */
    drag(x, y) {
      if (!hand) return;
      const { one, size, slot } = hand;
      if (one && !one.cloth) {
        const tall = Math.abs(one.tall);
        const high = Math.max(0.3, Math.min(1, (hand.y - one.foot[1]) / one.tall));
        const [dx, dy] = [(x - hand.x) / tall, (y - hand.y) / tall];
        // Cloth that is pulled is not pushed in any more.
        slot.deep.to = 0.3 * Math.exp(-(dx * dx + dy * dy) * 30);
        one.x.to = Math.tanh(dx / high) * 0.3 * Math.abs(one.shown) * one.give / one.stiff;
        // A pull to the side also turns the thing, so its other side comes round. A pull down brings it nearer.
        one.twist.to = Math.tanh(dx * 1.6) * 0.42 * one.turns / Math.sqrt(one.stiff);
        one.z.to = Math.tanh(-dy) * 0.26 * tall / one.stiff;
        const up = Math.tanh(dy * Math.sign(one.tall) * 1.2);
        one.long.to = up * 0.24 * Math.min(1.2, one.give) / Math.sqrt(one.stiff);
        // A bush that is pulled aside and up at once gives no more than one that is pulled one way.
        if (one.shown !== one.tall) {
          const least = 1 / Math.max(1, Math.hypot(Math.tanh(dx / high), up));
          one.x.to *= least;
          one.long.to *= least;
        }
        return;
      }
      const [dx, dy] = [(x - hand.x) / size, (y - hand.y) / size];
      slot.x.to = Math.tanh(dx) * 0.3 * size;
      slot.y.to = Math.max(0, Math.tanh(dy)) * 0.34 * size;
      slot.z.to = Math.max(0, Math.tanh(-dy)) * 0.3 * size;
      if (one) {
        const far = Math.tanh(Math.hypot(dx, dy) * 0.8) * size;
        const least = 1 / Math.max(1, Math.hypot(Math.tanh(dx), Math.tanh(dy)));
        slot.x.to = Math.tanh(dx) * 0.42 * size * least;
        slot.y.to = Math.tanh(dy) * (dy > 0 ? 0.3 : 0.2) * size * least;
        slot.z.to = far * 0.55;
        slot.deep.to = 0.3 * Math.exp(-(dx * dx + dy * dy) * 8);
        // The mountain is one stiff cone. It leans and turns as a whole.
        if (one.leans) {
          const [over, up] = [(x - hand.x) / one.tall, (y - hand.y) / one.tall];
          one.x.to = Math.tanh(over) * 0.225 * one.tall;
          one.z.to = Math.tanh(-up) * 0.2 * one.tall;
          one.twist.to = Math.tanh(over * 1.4) * TURN;
          slot.x.to *= 0.3;
          slot.y.to *= dy > 0 ? 0.75 : 0.5;
          slot.z.to *= 0.4;
        }
        return;
      }
      // Things on the lifted cloth lean away from the fold.
      for (const o of things.values()) {
        if (o.tall < 0 || o.cloth) continue;
        const [ax, az] = [o.foot[0] - hand.x, o.foot[2] - hand.z];
        o.x.to = Math.exp(-(ax * ax + az * az) / (size * size * 2)) * (slot.x.to * 0.6 + Math.sign(ax) * slot.y.to * 0.5) / o.stiff;
      }
    },
    held: () => hand,
    /** How far a thing is twisted now, in radians */
    turned: (one) => (one ? soft.array[one.id].z : 0),
    release() {
      if (!hand) return;
      const { one, slot } = hand;
      if (!one && Math.hypot(slot.x.x, slot.y.x, slot.z.x) > 0.1) shakes.push({ x: hand.x, z: hand.z, from: clock, power: 0.8, met: new Set() });
      hand = null;
      for (const s of slots) s.deep.to = s.x.to = s.y.to = s.z.to = 0;
      for (const o of things.values()) o.x.to = o.z.to = o.twist.to = o.long.to = 0;
    },
    /** Hides everything, to let it grow again one by one. */
    bury() { for (const o of things.values()) if (!o.cloth && o.name !== 'sun') [o.long.x, o.long.to, o.long.v] = [-1, -1, 0]; },
    grow(one) { one.long.to = 0; },
    shake(x, z, power) { shakes.push({ x, z, from: clock, power, met: new Set() }); },
    step(dt) {
      clock += dt;
      for (let i = shakes.length - 1; i >= 0; i--) {
        const s = shakes[i];
        const reached = (clock - s.from) * SHAKE;
        for (const o of things.values()) {
          if (o.tall < 0 || o.cloth || s.met.has(o)) continue;
          const [ax, az] = [o.foot[0] - s.x, o.foot[2] - s.z];
          const far = Math.hypot(ax, az);
          if (far > reached) continue;
          s.met.add(o);
          const force = s.power / (1 + (far / 3.5) ** 2);
          kick(o, (ax / (far + 0.4)) * force * 2.2, (az / (far + 0.4)) * force * 1.4, force * 1.6);
        }
        if (reached > 30) shakes.splice(i, 1);
      }
      slots.forEach((s, i) => {
        push.array[i].w = s.deep.step(dt);
        Object.assign(pull.array[i], { x: s.x.step(dt), y: s.y.step(dt), z: s.z.step(dt) });
      });
      for (const o of things.values()) {
        const wind = o.stiff > 2 ? 0 : Math.sin(clock * 0.9 + o.id * 1.7) * 0.012 * Math.abs(o.tall);
        const most = Math.abs(o.tall) * 0.6;
        const grip = hand?.one === o ? 0.35 : 0;
        soft.array[o.id].set(limit(o.x.step(dt, grip), most) + wind, limit(o.z.step(dt, grip), most), limit(o.twist.step(dt, grip), 0.75), limit(o.long.step(dt, grip), 0.45 + (o.long.x < 0 ? 0.55 : 0)));
      }
    }
  };
}
