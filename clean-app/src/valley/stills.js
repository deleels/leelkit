// Draws the valley from pictures that were taken in the studio. Each picture lies on a net that is as deep as the thing
// itself, so near sides slide past far ones, pieces can turn, and a press can bend them. The whole valley takes a few
// draws. Only the animals are real stitches, and they are photographed again for every frame.
import * as THREE from 'three/webgpu';
import {
  atan, attribute, cos, dot, exp, float, floor, Fn, fract, If, int, ivec2, Loop, max, min, mix, sin, smoothstep, step,
  screenUV, select, texture, textureLoad, uniform, uniformArray, uv, vec2, vec3, vec4
} from 'three/tsl';
import { createBalls, SPLASHED, SPLATS, STREAMS } from './balls.js';
import { COLUMNS, coneOf } from './cone.js';
import { createDarkroom, LIVE_FILM } from './darkroom.js';
import { GROUND } from './jelly.js';
import { CAST } from './view.js';
import { createSlobber } from './slobber.js';
import { DAWN } from './dawn.js';
import { createSky } from './sky.js';
import { stuffed } from './stuffed.js';
import { EDGE, seamOf, SOFT, TURN, turning, turningNodes } from './turning.js';

// How many points hold the shape of the fields, and how finely their distance is measured. Far rows are closer together.
const GRID = [128, 64];
const MEASURED = [256, 256];
const BUNCHED = 1.5;
// Points across the net of a round thing
const NET = 32;
// The fields are painted at -50, the animals at -35.
const ORDER = { paper: -120, sky: -110, sun: -105, spinning: -104, under: -100, over: -45, behind: -40, herd: -35, before: -30 };
// The height at which a leaf bends the most, in units of 100 mm
const LEAF = 0.53;
/** Seconds it takes to crochet the valley again */
export const MAKING = 4.6;
// Pictures on one sheet that can move by themselves
const MOVING = 32;
// The most pixels in a photograph that is taken again for every frame
const LIVE = 1.4e6;
// Squares along one side of its card, so that a press can dent it
const FINE = 24;
const STRIPS = 48;

/** The picture is shrunk by up to a half. This keeps it as crisp as one of the right size. */
const CRISP = -0.6;

/**
 * @param nets      what the studio worked out. See studio/valley/pictures.js.
 * @param pictures  { things, scenery, field, sparkle, balls } as bitmaps, their colours multiplied by their opacity
 * @param studio    the scene with the animals and the light. Nothing in it is drawn on the page.
 * @param everything  every mesh in it
 * @param nodes     the groups that move by themselves, by name
 * @param sunAt     the middle of the sun, as shares of the distance
 * @param spread    half the width of the view, as a share of the distance
 * @param herdAt    how far away the animals stand
 * @param heightOf  (x, z) => how high the fields are
 * @param isWater   (x, z) => whether that place is flooded
 */
export function createStills({ renderer, studio, jelly, nets, pictures, everything, nodes, eyeHeight, sunAt, spread, herdAt, heightOf, isWater, relief, tall }) {
  const cards = new THREE.Scene();
  cards.matrixWorldAutoUpdate = false;
  const darkroom = createDarkroom({ renderer, studio, everything, eyeHeight, sunAt, spread });
  const { store, album, develop, photograph, hide } = darkroom;
  /** Seconds of work done. Everything worked later than this is hidden. */
  const build = uniform(99);
  const over = { // Colours in the pictures are already multiplied by their opacity.
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, fog: false
  };
  const own = []; // everything to give back
  const keep = (thing) => { own.push(thing); return thing; };
  /** A finished picture as a texture. Its colours are screen colours, so nothing converts them. */
  const shown = (image, small = true) => {
    const t = keep(new THREE.Texture(image));
    Object.assign(t, {
      flipY: false, premultiplyAlpha: true, generateMipmaps: small, needsUpdate: true,
      minFilter: small ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter, magFilter: small ? THREE.LinearFilter : THREE.NearestFilter
    });
    return t;
  };
  const maps = Object.fromEntries(Object.entries(pictures).map(([name, image]) => [name, shown(image, name !== 'sparkle')]));
  const moving = []; // [the matrix the page reads, the node, the way back to where it was pictured]
  const grass = uniform(1); // how much of the tuft is left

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
  const paper = keep(new THREE.MeshBasicNodeMaterial({ fog: false, depthTest: false, depthWrite: false }));
  const sheetOf = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); return vec3(r, g, b); };
  const down = page.top.add(screenUV.y.mul(page.height)).div(page.whole);
  paper.vertexNode = vec4(attribute('position', 'vec3').xy.mul(2), 0.5, 1);
  paper.side = THREE.DoubleSide;
  paper.colorNode = mix(mix(sheetOf('#ee9aa8'), sheetOf('#fabd9d'), down.div(0.34).clamp(0, 1)), mix(sheetOf('#ffe3b0'), sheetOf('#ffedc9'), down.sub(0.7).div(0.3).clamp(0, 1)), down.sub(0.34).div(0.36).clamp(0, 1));
  const backdrop = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), paper);
  backdrop.frustumCulled = false;
  backdrop.renderOrder = ORDER.paper;
  cards.add(backdrop);

  /** Lava runs down the volcano wherever its yarn is orange, and lights the yarn beside it. */
  const fury = uniform(0); // how close the volcano is to going off
  // The streams on it: which strip of the cone, where they start and end, and how wide. Then how hot, how much is left, and their swing.
  const streams = uniformArray(Array.from({ length: STREAMS * 2 }, () => new THREE.Vector4()), 'vec4');
  const running = uniform(0); // how many there are
  // The drops that have just hit it: where, how far they reach and which way they went, how long and wide and how far they
  // slid, then how hot, how much is left, their number and their age, and last their size, how many droplets jumped out, and
  // how much longer they are than wide
  const splats = uniformArray(Array.from({ length: SPLATS * 4 }, () => new THREE.Vector4()), 'vec4');
  const splashed = uniform(0, 'int');
  // The mountain is cut into level strips. Each row of this picture says how many of them touch a strip, and which. So a pixel
  // looks only at those.
  const strips = (() => {
    const { slope } = nets.scenery.values;
    let [low, top] = [9, -9];
    for (let i = 0; i < slope.length; i += 3) if (slope[i + 2] > 1.5) [low, top] = [Math.min(low, slope[i + 1]), Math.max(top, slope[i + 1])];
    const list = new Uint8Array((SPLATS + 1) * STRIPS);
    const map = keep(new THREE.DataTexture(list, SPLATS + 1, STRIPS, THREE.RedFormat));
    map.needsUpdate = true;
    const row = (v) => Math.max(0, Math.min(STRIPS - 1, Math.floor(((v - low) / (top - low)) * STRIPS)));
    return {
      get: (k, v) => textureLoad(map, ivec2(k, int(v.sub(low).div(top - low).mul(STRIPS).clamp(0, STRIPS - 1)))).r.mul(255).add(0.5).toInt(),
      /** `all` are [height, how far it reaches] */
      sort(all) {
        for (let i = 0; i < STRIPS; i++) list[i * (SPLATS + 1)] = 0;
        all.forEach(([v, reach], n) => {
          for (let i = row(v - reach); i <= row(v + reach); i++) list[i * (SPLATS + 1) + ++list[i * (SPLATS + 1)]] = n;
        });
        map.needsUpdate = true;
      }
    };
  })();
  const spun = uniform(0); // how far the mountain is turned, in radians
  const bright = (c) => dot(c.rgb ?? c, vec3(0.4, 0.4, 0.2));
  const seamAt = uniform(seamOf(0)); // the angle on the cone where the picture of the hidden side begins
  const round = turningNodes(nets.mountain.cone);
  /**
   * The cloth of the mountain that is at a place when it is turned: where it is seen at rest and on the sheet, and how much
   * more light it gets there. The cloth that is hidden at rest was pictured beside the mountain. Every stitch has one place on
   * the cone, and both pictures have it there.
   */
  const wound = (() => {
    const { perShare, ends, sides, light, lit } = nets.mountain;
    const table = keep(new THREE.DataTexture(Uint16Array.from({ length: (light.length / 3) * 4 }, (_, i) => THREE.DataUtils.toHalfFloat(i % 4 === 3 ? 1 : light[Math.floor(i / 4) * 3 + (i % 4)])), ...lit, THREE.RGBAFormat, THREE.HalfFloatType));
    Object.assign(table, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
    const { cone } = nets.mountain;
    const shine = (angle, high) => texture(table, vec2(angle.div(3.2).add(0.5), high)).level(0).rgb;
    return (at, map, pixel) => {
      const [angle, y] = (({ x, y }) => [x.toVar(), y.toVar()])(round.cloth(at).toVar());
      const way = spun.sign();
      const high = y.sub(cone.y).div(cone.rise).toVar();
      const from = angle.sub(spun).toVar(); // where on the cone this cloth is at rest
      const rest = round.seen(angle, y).toVar();
      const other = from.add(way.mul(TURN)).toVar();
      const [there, aside] = [round.facing(from).toVar(), round.facing(other).toVar()];
      const shift = round.seen(there, y).sub(rest).toVar();
      const hidden = round.seen(aside, y).sub(rest);
      const side = from.sub(round.front).mul(way).toVar();
      const seam = side.sub(seamAt);
      const past = max(smoothstep(SOFT, -SOFT, seam), smoothstep(ends[0] + EDGE[1], ends[0] + EDGE[0], at.x.add(shift.x))).toVar();
      const where = uv().add(shift.mul(vec2(...perShare))).toVar();
      const beside = uv().add(hidden.mul(vec2(...perShare))).add(vec2(way.greaterThan(0).select(float(sides[0]), float(sides[1])), 0)).toVar();
      const now = shine(angle, high).toVar();
      // Beside the outline many stitches of a picture fall on one pixel. A single look would hit and miss them, which flickers.
      const thin = angle.sub(round.front).cos().max(0.12).toVar();
      const look = (spot, seenAt) => {
        const packed = seenAt.sub(round.front).cos().div(thin).toVar();
        const apart = pixel.mul(packed.mul(smoothstep(1.2, 1.8, packed)).div(3)).toVar();
        return map.sample(spot).add(map.sample(spot.add(apart))).add(map.sample(spot.sub(apart))).div(3).toVar();
      };
      const [a, b] = [look(where, there), look(beside, aside)];
      const plain = (c) => c.rgb.div(c.a.max(0.05));
      const before = mix(plain(a), plain(b), past).toVar();
      const colour = mix(plain(a).mul(now.div(shine(from, high))), plain(b).mul(now.div(shine(other, high))), past).toVar();
      return { colour, places: [where, beside], past, gain: bright(colour).add(0.01).div(bright(before).add(0.01)), seen: mix(a.a, b.a, past), shift, gone: side.lessThan(-1.5), around: mix(nearby.at(where), nearby.at(beside), past) };
    };
  })();
  /** The colour of lava. `heat` runs from 0 to 1. `knit` is above 1 on the crown of a stitch and below 1 between two. */
  const lavaOf = (heat, knit) => mix(mix(mix(vec3(0.2, 0.09, 0.17), vec3(0.74, 0.1, 0.08), smoothstep(0.02, 0.32, heat)), vec3(1, 0.42, 0.08), smoothstep(0.3, 0.62, heat)), vec3(1, 0.9, 0.45), smoothstep(0.62, 1.02, heat)).mul(knit.pow(1.3));
  const heatOf = (c) => smoothstep(0.32, 0.6, c.r.sub(c.b)).mul(c.a);
  // What lies round every place of the mountain never changes: how bright its yarn is, and how much of it is lava. It is
  // worked out once for a size of the page, and kept beside the picture.
  const nearby = (() => {
    const { values: { uv: corners, slope } } = nets.scenery;
    const [from, to] = [new THREE.Vector2(1, 1), new THREE.Vector2(0, 0)];
    for (let i = 0; i < corners.length / 2; i++) {
      if (slope[i * 3 + 2] <= 1.5) continue;
      const at = new THREE.Vector2(corners[i * 2], corners[i * 2 + 1]);
      from.min(at);
      to.max(at);
    }
    for (const at of nets.mountain.box) [from.min(new THREE.Vector2(at[0], at[1])), to.max(new THREE.Vector2(at[2], at[3]))];
    // When the mountain turns, its cloth runs a little over the edge.
    from.subScalar(0.02).max(new THREE.Vector2(0, 0));
    to.addScalar(0.02).min(new THREE.Vector2(1, 1));
    const [start, span] = [vec2(from.x, from.y), vec2(to.x - from.x, to.y - from.y)];
    const kept = texture(new THREE.Texture());
    let target = null;
    let [last, printer] = ['', null];
    return {
      /** x: how bright the yarn round a place is, y: how much lava there is a little further away */
      at: (where) => kept.sample(where.sub(start).div(span)).rg,
      take(map, size) {
        const now = `${size.value.x} ${size.value.y}`;
        if (now === last) return;
        last = now;
        if (!printer) {
          const m = keep(new THREE.MeshBasicNodeMaterial({ fog: false, blending: THREE.NoBlending, depthTest: false, depthWrite: false }));
          m.colorNode = Fn(() => {
            const where = start.add(uv().mul(span)).toVar();
            const [around, spill, whole] = [float(0).toVar(), float(0).toVar(), float(0.01).toVar()];
            for (const [x, y] of [[7, 2], [-7, -2], [2, -7], [-2, 7]]) {
              const near = map.sample(where.add(vec2(x, y).div(size))).toVar();
              around.addAssign(bright(near));
              whole.addAssign(near.a);
            }
            for (const [x, y] of [[16, 5], [-16, -5], [5, -16], [-5, 16], [27, -21], [-27, 21], [-21, -27], [21, 27]]) spill.addAssign(heatOf(map.sample(where.add(vec2(x, y).div(size)))));
            return vec4(around.add(0.01).div(whole), spill.div(8), 0, 1);
          })();
          printer = new THREE.QuadMesh(m);
        }
        target?.dispose();
        target = store((to.x - from.x) * size.value.x, (to.y - from.y) * size.value.y, { depthBuffer: false, type: THREE.HalfFloatType, format: THREE.RGFormat });
        renderer.setRenderTarget(target);
        printer.render(renderer);
        renderer.setRenderTarget(null);
        kept.value = target.texture;
      },
      dispose: () => target?.dispose()
    };
  })();
  const molten = (cloth, tint, slope, map, cone) => Fn(() => {
    const out = cloth.toVar();
    const pixel = uv().dFdx().toVar();
    If(slope.z.greaterThan(1.5), () => {
      const half = slope.z.sub(2); // half the width of the mountain at this height
      const [from, down, low, shift] = [cone.x.toVar(), cone.y.toVar(), slope.y.toVar(), float(0).toVar()];
      const [around, gain] = [nearby.at(uv()).toVar(), float(1).toVar()];
      // When the mountain turns, its cloth runs over the front and goes away round the side. Its outline stays, for it is round.
      If(spun.abs().greaterThan(0.0005), () => {
        const cloth = wound(slope.xy, map, pixel);
        out.assign(mix(out, vec4(cloth.colour.mul(out.a), out.a), smoothstep(0.3, 0.7, cloth.seen)));
        around.assign(cloth.around);
        gain.assign(cloth.gain);
        shift.assign(cloth.shift.x);
        low.addAssign(cloth.shift.y);
        down.subAssign(cloth.shift.y.div(nets.mountain.high));
        from.assign(cloth.gone.select(float(-9), cone.x.add(shift.div(half))));
      });
      out.assign(vec4(out.rgb.mul(tint), out.a));
      // Above 1 on the crown of a stitch, below 1 between two
      const knit = bright(out).div(out.a.max(0.05)).div(around.x.max(0.0001)).div(gain).clamp(0.55, 1.5).toVar();
      const hot = heatOf(out).toVar();
      const side = slope.x.add(shift);
      const drop = low.mul(150);
      const run = sin(drop.add(sin(side.mul(60)).mul(1.8)).add(jelly.time.mul(1.1))).mul(0.5).add(0.5);
      const slow = sin(drop.mul(0.34).add(side.mul(43)).add(jelly.time.mul(0.5))).mul(0.5).add(0.5);
      const heat = run.mul(0.5).add(slow.mul(0.5)).mul(0.75).add(knit.sub(1).mul(0.9)).add(0.12).add(fury.mul(0.45)).clamp(0, 1);
      const lava = mix(mix(vec3(0.72, 0.09, 0.1), vec3(1, 0.4, 0.09), smoothstep(0, 0.45, heat)), vec3(1, 0.88, 0.42), smoothstep(0.45, 1, heat)).mul(knit.pow(1.3)).mul(out.a);
      const shade = sin(side.mul(37).add(sin(low.mul(52)).mul(1.4))).mul(0.5).add(0.5);
      const yarn = out.rgb.mul(knit.pow(1.6)).mul(mix(vec3(0.8, 0.76, 0.92), vec3(1.06, 0.98, 1), shade));
      const breath = sin(jelly.time.mul(1.1).add(slope.y.mul(30))).mul(0.16).add(0.84);
      const lit = vec3(0.85, 0.27, 0.04).mul(around.y).mul(breath.add(fury.mul(1.3))).mul(knit.mul(knit)).mul(out.a);
      out.assign(vec4(mix(yarn.add(lit), lava, hot), out.a));
      If(running.greaterThan(0.5).or(splashed.greaterThan(0)), () => {
        const [most, warmth, body] = [float(0).toVar(), float(0).toVar(), float(-9).toVar()];
        const ragged = knit.sub(1).mul(0.55);
        Loop(STREAMS, ({ i }) => {
          const a = streams.element(i.mul(2));
          If(from.sub(a.x).mul(half).abs().lessThan(a.w.mul(2.8)).and(down.greaterThan(a.y.sub(0.05))).and(down.lessThan(a.z.add(0.05))), () => {
            const b = streams.element(i.mul(2).add(1));
            // It swings a little on its way down, but it always goes the way the slope goes.
            const swing = sin(down.mul(17).add(b.z)).mul(0.6).add(sin(down.mul(41).add(b.z.mul(3))).mul(0.25)).mul(a.w);
            const off = from.sub(a.x).mul(half).sub(swing).div(a.w);
            const [below, left] = [down.sub(a.y), a.z.sub(down)];
            // It is narrow at its start and gathers in a round front.
            const end = left.div(a.w.mul(5)).clamp(0, 1);
            const front = exp(left.sub(a.w.mul(3.5)).div(a.w.mul(6)).pow2().negate()).mul(0.55);
            const broad = smoothstep(-0.02, 0.05, below).mul(end.mul(end.oneMinus().add(1)).max(0).sqrt()).mul(front.add(0.72));
            const edge = broad.sub(off.abs()).add(ragged.mul(broad.min(0.5))).mul(2.6);
            const near = edge.add(below.min(left).min(0).mul(200)).sub(b.y.oneMinus().mul(4)).toVar();
            warmth.assign(mix(warmth, b.x.add(front.mul(0.35)).sub(off.abs().min(1).mul(0.3)), step(body, near)));
            body.assign(max(body, near));
            most.assign(max(most, edge.clamp(0, 1).mul(b.y)));
          });
        });
        Loop({ start: 1, end: splashed.greaterThan(0).select(strips.get(int(0), low), int(0)), condition: '<=', name: 'k' }, ({ k }) => {
          const i = strips.get(k, low).toVar();
          const a = splats.element(i.mul(4)).toVar();
          const spot = vec2(from.sub(a.x).mul(half), low.sub(a.y)).toVar();
          If(max(spot.x.abs(), spot.y.abs()).lessThan(a.z), () => {
            const [b, c, own] = [1, 2, 3].map((k) => splats.element(i.mul(4).add(k)));
            const [ahead, aside] = [cos(a.w).toVar(), sin(a.w).toVar()];
            const turned = (q) => vec2(q.x.mul(ahead).add(q.y.mul(aside)), q.y.mul(ahead).sub(q.x.mul(aside)));
            const near = turned(spot.sub(b.zw)).div(b.xy).toVar();
            const way = atan(near.y, near.x);
            const waves = sin(way.mul(2).add(c.z)).mul(0.07).add(sin(way.mul(3).add(c.z.mul(2.3))).mul(0.1)).add(sin(way.mul(5).add(c.z.mul(4.1))).mul(0.07));
            const gone = c.y.oneMinus().mul(3.4);
            const edge = waves.add(1).sub(near.length()).add(ragged.mul(0.5)).mul(2.6).sub(gone).toVar();
            // Its droplets lie where they came down. Balls.js throws them there.
            const beside = turned(spot).div(own.x).toVar();
            for (let k = 0; k < SPLASHED; k++) {
              const turn = sin(c.z.mul(1.7 + k)).mul(0.3).add((k - 1) * 0.8);
              const out = sin(c.z.mul(3.1 + k * 1.3)).mul(0.3).add(1.75);
              const size = sin(c.z.mul(5.3 + k * 2.1)).mul(0.05).add(0.22).mul(smoothstep(0.27 + k * 0.05, 0.4 + k * 0.05, c.w));
              const lies = size.mul(1.35).sub(beside.sub(vec2(cos(turn).mul(own.z), sin(turn)).mul(out)).length()).mul(6).sub(gone);
              edge.assign(max(edge, mix(float(-9), lies, step(k + 0.5, own.y))));
            }
            // Where it touches other lava the two flow together.
            const inside = edge.clamp(0, 1);
            warmth.assign(mix(warmth, c.x.add(edge.clamp(0, 2).mul(0.06)), smoothstep(-1, 1, edge.sub(body))));
            const meets = edge.sub(body).abs().oneMinus().max(0);
            body.assign(max(body, edge).add(meets.mul(meets).mul(0.25)));
            most.assign(max(most, body.clamp(0, 1).mul(step(0.001, inside.add(meets)))));
          });
        });
        const glows = warmth.add(run.sub(0.5).mul(0.22)).add(knit.sub(1).mul(0.95)).clamp(0, 1.1);
        const flow = lavaOf(glows, knit).mul(out.a);
        out.assign(vec4(mix(out.rgb, flow, most), out.a));
      });
    }).Else(() => { out.assign(vec4(out.rgb.mul(tint), out.a)); });
    return out;
  })();

  const crater = (({ x, v, wide, distance: d }) => ({ x: x * d, y: eyeHeight + v * d, z: -d - 1.5, wide: wide * d }))(nets.crater);
  const smoke = jelly.things.get('smoke');
  const { bulk } = nets; // On a narrow page the headline is close to the volcano.

  const burn = uniform(0); // how far the hut is burnt down. From 1 to 2 its ashes blow away.
  const hut = uniform(jelly.things.get('hut')?.id ?? -9); // its number
  /** Fire eats the hut from the roof down. The yarn gets black, glows at the edge, and is gone. A low heap stays. */
  const charred = (cloth, at) => Fn(() => {
    const out = cloth.toVar();
    If(burn.greaterThan(0.001).and(at.w.greaterThan(0.5)), () => {
      const worn = sin(at.x.mul(31).add(sin(at.y.mul(19)).mul(1.9))).mul(sin(at.y.mul(43).add(sin(at.x.mul(15)).mul(2.1)))).mul(0.5).add(0.5);
      const own = worn.mul(0.6).add(bright(out).div(out.a.max(0.05)).mul(0.3)).clamp(0, 1).toVar(); // a stitch burns from its crown inwards
      const ragged = sin(at.x.mul(6).add(at.y.mul(9))).mul(0.5).add(sin(at.x.mul(17).sub(at.y.mul(11))).mul(0.3)).add(own.mul(0.35)).mul(0.2);
      const reached = burn.min(1).mul(2.3).sub(at.z.oneMinus().mul(0.75)).sub(ragged).toVar();
      const black = smoothstep(0, 0.3, reached);
      const flicker = sin(jelly.time.mul(5).add(at.x.mul(7)).add(at.y.mul(5))).mul(0.25).add(0.75);
      const ember = smoothstep(0, 0.22, reached).mul(smoothstep(0.62, 0.26, reached)).add(smoothstep(0.62, 0.8, own).mul(smoothstep(0.5, 0.9, reached)).mul(smoothstep(1.4, 0.9, burn)).mul(0.7)).mul(flicker);
      const coal = out.rgb.mul(0.2).add(vec3(0.05, 0.035, 0.07).mul(out.a));
      const seen = mix(out.rgb, coal, black).add(mix(vec3(0.95, 0.16, 0.03), vec3(1, 0.72, 0.2), flicker.mul(ember)).mul(ember).mul(out.a));
      const eaten = step(reached.sub(1.02).max(0), at.z.mul(-2.2).add(1.25).add(own.mul(0.45)).max(0).add(0.001)).mul(step(burn.sub(1), own.mul(0.98)));
      out.assign(vec4(seen, out.a).mul(eaten));
    });
    return out;
  })();

  const skin = (solid, map, size, moves, bushes = false) => {
    const hang = attribute('hang', 'vec3');
    const m = new THREE.MeshBasicNodeMaterial({ ...over, depthTest: false, depthWrite: false, side: bushes ? THREE.FrontSide : THREE.DoubleSide });
    const pin = attribute('pin', 'vec4'); // the matrix, when it is made, what dents it, what leans it
    const p = attribute('position', 'vec3');
    const fixed = attribute('foot', 'vec4');
    const slope = attribute('slope', 'vec3');
    const along = moves.element(int(pin.x.add(0.5)));
    let at = along.mul(vec4(p, 1)).xyz;
    // A cloud may hang far from where it was pictured, and its string goes with it.
    const foot = solid ? fixed : vec4(along.mul(vec4(fixed.xyz, 1)).xyz, fixed.w);
    if (solid) {
      // Blades of the tuft are bitten off one after the other, and grow back out of the ground.
      const turn = hang.y.sub(1).mul(0.45);
      const left = mix(float(1), smoothstep(turn, turn.add(0.55), grass), step(0.5, hang.y));
      at = vec3(mix(attribute('across', 'float'), at.x, max(left, step(hang.y, 0.5))), foot.y.add(at.y.sub(foot.y).mul(left)), at.z);
      const tall = p.y.sub(foot.y).div(LEAF).clamp(0, 1);
      at = at.add(jelly.lean(vec3(foot.x, 0, foot.z)).mul(tall.mul(tall)).mul(step(pin.z, -0.5)));
    }
    const hutAt = vec4(p.x.sub(foot.x), p.y.sub(foot.y), p.y.sub(foot.y).mul(foot.w), step(pin.w.sub(hut).abs(), 0.5)); // where on the hut, how high from 0 to 1, and whether it is the hut
    if (solid) {
      // Its roof falls in and the walls sink into a heap, one side before the other.
      const falls = smoothstep(0.34, 0.86, burn.add(sin(hutAt.x.mul(5)).mul(0.07))).mul(hutAt.w);
      at = vec3(at.x.add(hutAt.x.mul(falls).mul(0.22)), foot.y.add(at.y.sub(foot.y).mul(falls.mul(-0.6).add(1))), at.z);
    }
    const { place, light: turned, small = float(0) } = bushes ? jelly.mound(at.toVar(), pin.w, foot, slope, hang) : solid ? (() => {
      const ball = attribute('ball', 'vec4');
      const own = step(0.0001, ball.w.abs()); // a petal or a ball, which turns about its joint
      const shade = step(hang.y, -1.5); // the shadow of a flower. Its joint is the point of the flower that casts it.
      const joint = mix(at, ball.xyz, max(own, shade)).toVar();
      const leaning = jelly.shape(joint, pin.w, foot, slope);
      const piece = stuffed({ local: at.sub(ball.xyz), round: ball.w, slope, slant: leaning.slant, twist: leaning.twist });
      const cast = leaning.place.sub(joint).toVar();
      const place = mix(leaning.place.add(piece.place.mul(leaning.grown).mul(own)), at.add(vec3(cast.x.add(cast.y.mul(CAST[0])), 0, cast.z.add(cast.y.mul(CAST[1])))), shade);
      return { place, light: mix(leaning.light, piece.light, own).mul(shade.oneMinus()).add(hang.y.clamp(-1, 0).mul(shade.oneMinus())) };
    })() : (() => {
      // The mountain turns in its picture, and here it only leans.
      const cone = step(1.5, slope.z);
      const aside = hang.y.clamp(-1, 1);
      const { place, light, small } = jelly.shape(at.toVar(), pin.w, foot, mix(slope, vec3(aside, 0.35, aside.mul(aside).oneMinus().sqrt()).normalize(), cone), cone.oneMinus());
      return { place, light: light.mul(cone.mul(-0.65).add(1)), small };
    })();
    // What is sewn down does not move, except while it is still coming up out of the ground.
    const stands = (solid || bushes ? place : mix(at, place, hang.x.max(small))).toVar();
    const { move, light } = jelly.bend(stands, pin.z, hang.x);
    let spot = stands.add(move);
    if (solid) {
      // It stands on the ground, so it goes where the ground goes. The foot follows every fold, the top follows the foot.
      const high = p.y.sub(foot.y).mul(foot.w.abs()).clamp(0, 1);
      spot = spot.add(jelly.ride(vec3(mix(p.x, foot.x, high), foot.y, mix(p.z, foot.z, high)).toVar()).mul(hang.z));
    }
    m.positionNode = spot;
    const seen = knitted(map, pin.y.toVarying(), attribute('across', 'float').toVarying(), uv().mul(size).div(vec2(11, 7)));
    const tint = jelly.tinted(light.add(turned)).toVarying();
    m.colorNode = solid ? charred(vec4(seen.rgb.mul(tint), seen.a), hutAt.toVarying()) : molten(seen, tint, slope.toVarying(), map, hang.yz.toVarying());
    return keep(m);
  };
  /** For the tests: paints one thing by how far its picture is stretched, a quarter of red for each time, on black. */
  const gauges = [];
  const gauged = uniform(-1);
  const gauge = (map, size, m) => {
    gauges.push(() => {
      const slope = attribute('slope', 'vec3').toVarying();
      m.colorNode = Fn(() => {
        const long = (at) => {
          const [x, y] = [at.mul(size).dFdx().toVar(), at.mul(size).dFdy().toVar()];
          const [sum, area] = [dot(x, x).add(dot(y, y)), x.x.mul(y.y).sub(x.y.mul(y.x))];
          return sum.sub(sum.mul(sum).sub(area.mul(area).mul(4)).max(0).sqrt()).mul(0.5).max(0.0001).inverseSqrt();
        };
        const { places, past } = wound(slope.xy, map, uv().dFdx());
        const side = mix(long(places[0]), long(places[1]), step(0.5, past));
        const pin = attribute('pin', 'vec4');
        const held = step(min(pin.z.sub(gauged).abs(), pin.w.sub(gauged).abs()).toVarying(), 0.5);
        const whole = step(0.5, map.a);
        return vec4(slope.z.greaterThan(1.5).select(side, long(uv())).div(4).min(1), 1, 0, 1).mul(vec4(held, held, 0, 1)).mul(whole);
      })();
      m.needsUpdate = true;
    });
  };
  const sky = createSky({ season: DAWN, tall, sunAt, relief, knitted, over });
  const SIZES = { position: 3, uv: 2, pin: 4, foot: 4, slope: 3, hang: 3, across: 1, ball: 4 };
  /** All the cards of one sheet. They are drawn in one go for each place in the order. */
  const sheets = ['things', 'scenery'].map((name) => {
    const { values, index, moves: rows, size: whole } = nets[name];
    const size = uniform(new THREE.Vector2(...whole)); // of the sheet, in pixels of the page
    const moves = uniformArray(Array.from({ length: rows.length + 1 }, () => new THREE.Matrix4()), 'mat4');
    rows.forEach(({ node, back }, i) => moving.push([moves.array[i + 1], nodes[node], new THREE.Matrix4().fromArray(back)]));
    const map = texture(maps[name], uv()).bias(CRISP);
    const material = skin(name === 'things', map, size, moves);
    // The far side of a bush that turns is hidden by its front.
    const bushes = index.over && skin(false, map, size, moves, true);
    if (import.meta.env.DEV) for (const m of [material, bushes]) if (m) gauge(map, size, m);
    const shared = Object.entries(values).map(([key, list]) => [key, new THREE.BufferAttribute(list, SIZES[key])]);
    for (const [order, list] of Object.entries(index)) {
      const g = keep(new THREE.BufferGeometry());
      for (const [key, value] of shared) g.setAttribute(key, value);
      g.setIndex(new THREE.BufferAttribute(list, 1));
      const mesh = new THREE.Mesh(g, order === 'over' ? bushes : order === 'sky' ? sky.material : material);
      Object.assign(mesh, { frustumCulled: false, renderOrder: ORDER[order], name: order, sheet: true });
      cards.add(mesh);
    }
    return { size, whole, map };
  });
  const targets = nets.found.map(({ one, node, tops, ...rest }) => ({ ...rest, one: jelly.things.get(one), node: nodes[node], tops }));

  // The animals are photographed again for every frame, from where the eye is. So they are solid from every side.
  const live = (() => {
    const [box, eyeAt, used, dents] = [uniform(new THREE.Vector4()), uniform(new THREE.Vector2()), uniform(new THREE.Vector2(1, 1)), uniform(1)];
    const g = keep(new THREE.PlaneGeometry(1, 1, FINE, FINE));
    g.deleteAttribute('normal');
    const m = keep(new THREE.MeshBasicNodeMaterial({ ...over, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
    const at = vec2(uv().x, uv().y.oneMinus());
    const still = vec3(mix(box.x, box.y, at.x).mul(herdAt).add(eyeAt.x), mix(box.z, box.w, at.y).mul(herdAt).add(eyeHeight).add(eyeAt.y), -herdAt).toVar();
    const [body, bird] = ['buffalo', 'egret'].map((name) => jelly.bend(still, float(jelly.things.get(name).id), dents));
    m.positionNode = still.add(body.move).add(bird.move);
    const print = texture(new THREE.Texture(), at.mul(used));
    const seen = print.toVar();
    m.colorNode = vec4(seen.rgb.mul(jelly.tinted(body.light.add(bird.light).sub(1)).toVarying()), seen.a);
    const mesh = new THREE.Mesh(g, m);
    Object.assign(mesh, { frustumCulled: false, renderOrder: ORDER.herd, name: 'live', visible: false });
    cards.add(mesh);
    let rooms = [];
    let most = 2;
    const free = (room) => {
      room.shot?.dispose();
      room.to?.dispose();
      room.shot = room.to = null;
    };
    const open = (room) => {
      if (room.shot) return;
      // The largest photograph is less than twice as sharp as the page, to save memory.
      const more = Math.max(1, Math.min(most, Math.sqrt(LIVE / (room.w * room.h))));
      room.to = album(room.w, room.h);
      room.shot = store(room.w * more, room.h * more, LIVE_FILM);
    };
    return {
      mesh, print,
      /** Photographs are up to `times` as sharp as the page. */
      sharpen(times) {
        most = times;
        rooms.forEach(free);
      },
      /** Makes room for photographs of these sizes, small ones first, in pixels of the page. */
      fit(sizes) {
        const old = rooms;
        // A room that is large enough, and not much too large, is kept. Making one takes long enough to see.
        rooms = sizes.map(([w, h], i) => {
          const was = old[i];
          if (was?.shot && was.w >= w && was.h >= h && was.w * was.h < w * h * 1.6) return was;
          return { w: Math.ceil(w), h: Math.ceil(h), idle: 0 };
        });
        for (const was of old) if (!rooms.includes(was)) free(was);
      },
      /** Makes the largest room before it is needed. */
      open: () => rooms.length && open(rooms[rooms.length - 1]),
      rest() { mesh.visible = false; },
      /**
       * @param shown   the meshes to photograph
       * @param behind  meshes that hide a part of them
       * @param box     what to show, as shares of the distance from the eye
       * @param nearest how far away the nearest thing is
       * @param glow    how much the sun shines on it
       * @param pixels  screen pixels for one unit of view
       * @param large   whether to use the largest room, for a box that changes its size
       * @param soft    whether a press can dent it
       */
      shoot({ shown, behind, large = false, box: around, nearest: close, eye, pixels, glow = 1, soft = true }) {
        // It starts and ends on whole pixels of the page, so what stands still keeps its stitches and its fuzz still.
        const grid = { l: Math.floor(around.l * pixels), r: Math.ceil(around.r * pixels), t: Math.ceil(around.t * pixels), b: Math.floor(around.b * pixels) };
        const [w, h] = [grid.r - grid.l, grid.t - grid.b];
        mesh.visible = w > 1 && h > 1 && rooms.length > 0;
        if (!mesh.visible) return;
        const room = (large ? null : rooms.find((r) => r.w >= w && r.h >= h)) ?? rooms[rooms.length - 1];
        const seenPart = Object.fromEntries(Object.entries(grid).map(([side, v]) => [side, v / pixels]));
        open(room);
        // The first room is always needed. The others are given back after a while.
        for (const other of rooms) {
          other.idle = other === room ? 0 : other.idle + 1;
          if (other !== rooms[0] && other.idle > 1500) free(other);
        }
        const [width, height] = [Math.min(room.to.width, w), Math.min(room.to.height, h)];
        const more = Math.max(1, Math.floor(Math.min(2, room.shot.width / width, room.shot.height / height) * 4) / 4);
        const [wide, high] = [Math.floor(width * more), Math.floor(height * more)];
        room.shot.viewport.set(0, 0, wide, high);
        photograph(room.shot, [...behind, ...shown], seenPart, (mesh) => (behind.includes(mesh) ? hide : null), eye, close < herdAt ? 0.08 : 1);
        const part = [wide / room.shot.width, high / room.shot.height];
        develop(room.shot, room.to, { x: 0, y: 0, width, height, part, grain: [grid.l, -grid.t] }, seenPart, { hair: Math.min(12, (0.05 * pixels) / close), glow, dusk: 0.5, lit: { l: seenPart.l + eye.x / herdAt, t: seenPart.t + eye.y / herdAt } });
        print.value = room.to.texture;
        box.value.set(seenPart.l, seenPart.r, seenPart.t, seenPart.b);
        eyeAt.value.set(eye.x, eye.y);
        used.value.set(width / room.to.width, height / room.to.height);
        dents.value = soft ? 1 : 0;
      },
      dispose: () => rooms.forEach(free)
    };
  })();
  let wet = null;
  /** The wet film on the glass. It is made when it is first needed. */
  const slobber = () => {
    if (!wet) {
      wet = createSlobber({ renderer, order: 201, over });
      cards.add(wet.mesh);
    }
    return wet;
  };

  // The fields: one picture on their real shape
  const { l, r, t, b, size: fieldSize, upper, line, deep } = nets.field;
  const depth = (() => {
    const data = new Uint16Array(deep.length * 4);
    const [none, full] = [0, 0x3c00]; // 0 and 1 as half floats
    deep.forEach((d, i) => { data.set([d, d, d, d ? full : none], i * 4); });
    const map = keep(new THREE.DataTexture(data, ...MEASURED, THREE.RGBAFormat, THREE.HalfFloatType));
    map.needsUpdate = true;
    return map;
  })();
  const field = { from: uniform(new THREE.Vector4(l, r, t, b)), size: uniform(new THREE.Vector2(...fieldSize)) };
  jelly.field.value.set(l, r, t, b);
  /** Where a place in the view of the fields is on their picture, whose lower part is half as sharp */
  const onField = (at) => vec2(at.x, at.y.lessThan(upper).select(at.y.mul(line / upper), at.y.sub(upper).mul((1 - line) / Math.max(1e-6, 1 - upper)).add(line)));
  const fieldMap = texture(maps.field, uv()).bias(CRISP);
  const fieldSkin = (() => {
    const place = uv();
    const cell = ivec2(int(place.x.mul(MEASURED[0] - 1).add(0.5)), int(float(1).sub(place.y).pow(BUNCHED).mul(MEASURED[1] - 1).add(0.5)));
    const seen = textureLoad(depth, cell);
    // A hair further away than it is, so feet and stems are never cut off
    const away = mix(float(36), seen.r, seen.a).mul(1.004);
    const at = vec2(cell.x.toFloat().add(0.5).div(MEASURED[0]), cell.y.toFloat().add(0.5).div(MEASURED[1]));
    const { x: l, y: r, z: t, w: b } = field.from;
    const still = vec3(mix(l, r, at.x).mul(away), mix(t, b, at.y).mul(away).add(eyeHeight), away.negate()).toVar();
    const { move, light } = jelly.bend(still, float(GROUND), jelly.rim(still));
    const spot = at.toVarying();
    const lies = onField(spot);
    const shot = fieldMap.sample(lies);
    const water = texture(maps.sparkle, lies);
    const glint = sin(jelly.time.mul(0.9).add(water.r.mul(40))).mul(0.5).add(0.5).pow(6).mul(0.2).mul(water.g);
    const m = keep(new THREE.MeshBasicNodeMaterial({ ...over, depthTest: false, depthWrite: false }));
    m.positionNode = still.add(move);
    const shown = knitted(shot, at.y.sqrt().mul(1.5).add(0.3).toVarying(), spot.x, spot.mul(field.size).div(vec2(11, 7)));
    m.colorNode = vec4(shown.rgb.mul(glint.add(1)).mul(jelly.tinted(light).toVarying()), shown.a);
    return m;
  })();

  // How far away the fields are where a splash lies. A bank in front of it hides it.
  const veil = (() => {
    const map = textureLoad(depth, ivec2(0, 0));
    return {
      hides(world) {
        const far = world.z.negate();
        const { x: l, y: r, z: t, w: b } = field.from;
        const at = vec2(world.x.div(far).sub(l).div(r.sub(l)), t.sub(world.y.sub(eyeHeight).div(far)).div(t.sub(b))).clamp(0, 1);
        map.uvNode = ivec2(at.mul(vec2(...MEASURED)).min(vec2(MEASURED[0] - 1, MEASURED[1] - 1)));
        return step(map.r.mul(1.02).add(0.3), far).mul(step(0.5, map.a));
      }
    };
  })();
  /** The colour of the fields at a place, and how much a stitch stands out there */
  const yarn = (world) => {
    const far = world.z.negate();
    const { x: l, y: r, z: t, w: b } = field.from;
    const at = vec2(world.x.div(far).sub(l).div(r.sub(l)), t.sub(world.y.sub(eyeHeight).div(far)).div(t.sub(b))).toVar();
    const seen = (x, y) => fieldMap.sample(onField(at).add(vec2(x, y).div(field.size)));
    const cloth = seen(0, 0).rgb.toVar();
    const around = [[6, 2], [-6, -2], [2, -6], [-2, 6]].reduce((sum, [x, y]) => sum.add(bright(seen(x, y))), float(0.02));
    return { cloth, knit: bright(cloth).mul(4).add(0.02).div(around).clamp(0.55, 1.5).toVar() };
  };
  const peak = { ...nets.peak, cone: coneOf(nets.peak.tops, nets.peak.f.b, nets.crater.x) }; // the volcano as it is pictured
  const between = (list, k) => { const i = Math.max(0, Math.min(COLUMNS - 2, Math.floor(k))); return list[i] + (list[i + 1] - list[i]) * Math.max(0, Math.min(1, k - i)); };
  const hill = {
    distance: () => peak.distance,
    turned: turning(nets.mountain.cone).moved,
    cone: (a, v) => peak.cone.cone(a, v),
    top: (a) => between(peak.tops, ((a + 1) / 2) * COLUMNS),
    low: (a) => Math.max(peak.f.b, ...peak.nearer.map((tops) => between(tops, ((a + 1) / 2) * COLUMNS))) + 0.012,
    at(a, v) {
      const { f, depth } = peak;
      const [w, h] = peak.size;
      const [x, y] = [Math.max(0, Math.min(w - 1.001, ((a - f.l) / (f.r - f.l)) * (w - 1))), Math.max(0, Math.min(h - 1.001, ((f.t - v) / (f.t - f.b)) * (h - 1)))];
      const [i, j] = [Math.floor(x), Math.floor(y)];
      const get = (m, n) => depth[n * w + m];
      const row = (n) => get(i, n) + (get(i + 1, n) - get(i, n)) * (x - i);
      return row(j) + (row(j + 1) - row(j)) * (y - j);
    }
  };
  const balls = createBalls({
    cards, over, crater, smoke, jelly, bulk, land: heightOf, water: isWater, hill, behind: veil.hides, yarn, lavaOf, eyeHeight, spread, shown: smoothstep(2.7, 3.3, build),
    orders: [ORDER.under - 0.5, ORDER.under + 1, ORDER.over - 1, ORDER.behind - 1, ORDER.before + 1, -49.5]
  });

  balls.picture.value = maps.balls;
  balls.settle();
  balls.settleHouse(jelly.things.get('hut'));
  const g = keep(new THREE.PlaneGeometry(1, 1, GRID[0] - 1, GRID[1] - 1));
  g.deleteAttribute('normal');
  const fields = new THREE.Mesh(g, fieldSkin);
  Object.assign(fields, { frustumCulled: false, renderOrder: -50 });
  cards.add(fields);

  /** The thing at a place in the view, given as shares of the distance: { one, name, distance }, or null. */
  function find(a, v, eye, extra = []) {
    let [close, least] = [null, 0.007]; // a leaf is too thin to hit, so a press just beside it counts
    for (const { l, r, t, b, d, one, name, cover, deep, thin, tops, node, was } of [...extra, ...targets]) {
      // The eye may have moved since the picture was taken.
      const [x, y] = [a + (eye.x - (node ? node.matrixWorld.elements[12] - was[0] : 0)) / d, v + (eye.y - (node ? node.matrixWorld.elements[13] - was[1] : 0)) / d];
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
      if (cover[k]) return { one, name, distance: deep ? deep[k] : d };
    }
    return close;
  }

  return {
    /** Shows only how far the picture of thing `id` is stretched. There is no way back. */
    gauge(id) {
      if (gauged.value < 0) gauges.forEach((change) => change());
      gauged.value = id;
      for (const mesh of cards.children) if (!mesh.sheet) mesh.layers.disableAll();
    },
    cards, maps: Object.values(maps), find, build, live, slobber, balls, crater, sky, fury, grass, page, backdrop,
    /** Fits what is measured in pixels to the sharpness of the page: `pixels` for one unit of view. */
    sharpen(pixels) {
      const share = pixels / nets.pixels;
      sky.sharpen(pixels);
      for (const { size, whole } of sheets) size.value.set(...whole).multiplyScalar(share);
      field.size.value.set(...fieldSize).multiplyScalar(share);
    },
    /** Moves the pictures of things that move by themselves. */
    follow() {
      nearby.take(sheets[1].map, sheets[1].size);
      spun.value = jelly.turned(jelly.things.get('volcano'));
      seamAt.value = seamOf(spun.value);
      const { gone, anew } = balls.burning();
      burn.value = gone;
      if (anew) {
        const home = jelly.things.get('hut');
        [home.long.x, home.long.v] = [-1, 0];
        jelly.grow(home);
        balls.rebuilt();
      }
      running.value = 0;
      balls.flows.forEach((q, i) => {
        const left = Math.min(1, Math.max(0, (q.life - q.age) / 2.5));
        if (left) running.value++;
        streams.array[i * 2].set(q.aside, q.from, q.to, Math.max(0.0001, q.wide));
        streams.array[i * 2 + 1].set(q.hot - (q.age / q.life) * (q.hot + 0.09), left, q.wave, 0);
      });
      splashed.value = balls.splats.length;
      if (balls.splats.length) strips.sort(balls.splats.map((q) => [q.v, q.wide * (q.long * 2.4 + 1) + Math.max(Math.abs(q.x), Math.abs(q.y))]));
      balls.splats.forEach((q, i) => {
        splats.array[i * 4].set(q.aside, q.v, q.wide * (q.long * 2.4 + 1) + Math.max(Math.abs(q.x), Math.abs(q.y)), q.way);
        splats.array[i * 4 + 1].set(q.longNow, q.wideNow, q.x, q.y);
        splats.array[i * 4 + 2].set(q.heat, q.left, q.number, q.age);
        splats.array[i * 4 + 3].set(q.wide, q.many, q.long, 0);
      });
      for (const [matrix, node, back] of moving) matrix.multiplyMatrices(node.matrixWorld, back);
    },
    dispose() {
      balls.dispose();
      sky.dispose();
      live.dispose();
      nearby.dispose();
      wet?.dispose();
      darkroom.dispose();
      own.forEach((thing) => thing.dispose());
    }
  };
}
