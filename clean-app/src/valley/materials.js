// The three materials of the valley: the fabric, the raised stitches on it, and the loose fibres.
import * as THREE from 'three/webgpu';
import {
  abs, attribute, cameraViewMatrix, clamp, cross, dFdx, dFdy, dot, float, floor, fog, fract, int, ivec2, length, max, mix, mod, normalView,
  normalize, positionView, positionViewDirection, pow, select, sin, smoothstep, step, texture, textureLoad,
  transformNormalToView, uniformArray, varying, vec2, vec3, vec4
} from 'three/tsl';
import { dyeBath } from './dyes.js';
import { DRIFT, GLOW, GROUND, HAZE, HEATHER, STRIPE, TINTS, WATER, YARN, ZIGZAG } from './colours.js';

const DARK = [0.26, 0.2, 0.32];

/**
 * @param ids      part names, in the order the data numbers them
 * @param heights  row height of every stitch chart, in mm
 * @param rows     stitches in each of the 128 rows of every chart
 * @param ranges   lowest and highest point of every part, in mm
 * @param sun      [x, y, z, radius] in mm
 * @param spread   half the width of the view, as a share of the distance
 * @param worn     the parts that are drawn, if not all. The shaders leave out the patterns of the others.
 * @param yarn     pixels of the stitch relief: slope in red and green, height in blue
 */
export function createMaterials({ ids, heights, rows, ranges, sun, yarn, spread, worn = ids }) {
  const side = Math.sqrt(yarn.length / 4);
  const stitches = new THREE.DataTexture(yarn, side, side);
  Object.assign(stitches, {
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    generateMipmaps: true, anisotropy: 4, needsUpdate: true
  });
  const rowPixels = new Uint8Array(rows.length * 4);
  rows.forEach((count, i) => {
    rowPixels[i * 4] = count % 256;
    rowPixels[i * 4 + 1] = count / 256;
  });
  const rowCounts = new THREE.DataTexture(rowPixels, 128, rows.length / 128);
  rowCounts.needsUpdate = true;
  const patterns = new Set(worn.map((name) => YARN[name][0]));
  const rowHeights = uniformArray(heights, 'float');
  const smoothParts = uniformArray(ids.map((n) => (n.includes('window') ? 1 : 0)), 'float');

  // Four entries per part: three colours, with the pattern and its size in w, then the height range.
  const dye = uniformArray(ids.flatMap((name, i) => {
    const [pattern, a, b, c, size] = YARN[name];
    const colours = [a, b, c].map((hex) => new THREE.Color(hex));
    const spare = [pattern, size, 0];
    return [
      ...colours.map((k, j) => new THREE.Vector4(k.r, k.g, k.b, spare[j])),
      new THREE.Vector4(ranges[i][0], ranges[i][1], 0, 0)
    ];
  }), 'vec4');

  const random = (v) => fract(sin(v.x.mul(12.9898).add(v.y.mul(78.233)).add(v.z.mul(37.719))).mul(43758.5453));
  const noise = (p) => sin(p.x.mul(0.061).add(sin(p.y.mul(0.083)).mul(1.7)))
    .add(sin(p.y.mul(0.071).add(sin(p.z.mul(0.059)).mul(1.9))))
    .add(sin(p.z.mul(0.067).add(sin(p.x.mul(0.077)).mul(1.6)))).div(3);
  const shaded = (light) => mix(vec3(...DARK), vec3(1), light);
  const isSun = (id) => step(abs(id.sub(ids.indexOf('sun') + 0.5)), 0.75).mul(0.62);

  /**
   * Yarn colour at a point. `across` runs 0 to 1 over a stitch so a colour change follows its V.
   * `cell` is one random number per stitch. `up` is the height of the surface normal.
   * The sky fills most of the page, so it skips the patterns it does not use.
   */
  function dyed(p, id, across, cell, tint, up, only) {
    const at = (k) => varying(dye.element(int(id.add(0.5)).mul(4).add(k)));
    const [A, B, C, range] = [at(0), at(1), at(2), at(3)];
    const [a, b, c, pattern, size] = [A.xyz, B.xyz, C.xyz, A.w, B.w];
    const is = (k) => abs(pattern.sub(k)).lessThan(0.5);
    const rawSize = dye.element(int(id.add(0.5)).mul(4).add(1)).w;
    const n = varying(vec3(noise(p.mul(rawSize)), noise(p.yzx.mul(rawSize).mul(1.9).add(17)), noise(p)));
    const jitter = cell.sub(0.5);
    if (only === 'sky') {
      // The sky is worked in rounds from the sun outwards: cream, peach, then rose.
      const reachOut = length(vec2(p.x, p.z)).div(600);
      const round = floor(clamp(reachOut.mul(2.1).sub(0.2).add(n.x.mul(0.2)).add(n.y.mul(0.1)).add(jitter.mul(0.13)), 0, 0.999).mul(9)).div(8);
      const air = select(round.lessThan(0.5), mix(a, b, round.mul(2)), mix(b, c, round.sub(0.5).mul(2)));
      return air;
    }
    const four = (v, x, y, z) => {
      const m = mod(floor(v), 4);
      return select(m.lessThan(0.5), x, select(m.lessThan(1.5), y, select(m.lessThan(2.5), x, z)));
    };
    const three = (t) => select(t.lessThan(0.5), mix(c, a, t.mul(2)), mix(a, b, t.sub(0.5).mul(2)));

    const heather = mix(
      mix(a, b, smoothstep(-0.15, 0.35, n.x.add(jitter.mul(0.3)))),
      c,
      smoothstep(0.2, 0.45, n.y.add(jitter.mul(0.3)))
    );

    const wave = n.z.mul(0.5);
    const z = p.z.add(across.mul(0.7)).add(wave);
    const flat = step(3, range.y.sub(range.x));
    const stripe = four(select(flat.greaterThan(0.5), z, p.y.add(wave.mul(2.2)).add(across.mul(0.7))).div(size), a, b, c);

    const rise = clamp(z.sub(range.x).div(range.y.sub(range.x)).add(jitter.mul(0.22)).add(n.z.mul(0.16)), 0, 1);
    const fade = mix(mix(a, b, smoothstep(0.05, 0.5, rise)), c, smoothstep(0.5, 0.92, rise));
    const zig = abs(fract(p.x.add(p.y.mul(0.6)).add(n.y.mul(9)).div(29)).sub(0.5)).mul(n.x.mul(12).add(20));
    const band = fract(p.z.sub(range.x).add(n.z.mul(9)).add(zig).div(size));
    const zigzag = mix(
      fade,
      select(band.lessThan(n.y.mul(0.12).add(0.17)), vec3(1, 0.86, 0.62), fade),
      float(1).sub(smoothstep(0.9, 0.97, rise))
    );

    const ring = length(vec2(p.x.sub(sun[0]), p.z.sub(sun[2]))).div(sun[3]);
    const warm = floor(clamp(ring.add(n.x.mul(0.22)).add(jitter.mul(0.26)), 0, 0.999).mul(6)).div(5);
    const glow = select(warm.lessThan(0.5), mix(c, a, warm.mul(2)), mix(a, b, warm.sub(0.5).mul(1.7)));

    const tints = select(tint.lessThan(0.5), a, select(tint.lessThan(1.5), b, select(tint.lessThan(2.5), c,
      select(tint.lessThan(3.5), vec3(0.42, 0.2, 0.75), vec3(0.85, 0.06, 0.09)))));

    const soil = four(z.div(5.2), vec3(0.42, 0.12, 0.055), vec3(0.66, 0.25, 0.075), vec3(0.42, 0.12, 0.055));
    const ground = mix(soil, heather, smoothstep(0.34, 0.46, up.add(jitter.mul(0.12))));

    // Five shades, chosen stitch by stitch from the ball's own shade and a slow drift.
    const own = select(tint.lessThan(0.5), float(0.5), select(tint.lessThan(1.5), float(0.8), float(0.2)));
    const drift = three(floor(clamp(own.add(n.x.mul(0.42)).add(jitter.mul(0.3)), 0, 0.999).mul(5)).div(4));

    // Flooded fields hold the sky: gold under the sun, then pink, then lilac at the sides.
    const aside = abs(p.x.div(p.y.add(1700))).div(spread);
    const mirror = floor(clamp(aside.mul(0.95).add(n.z.mul(0.2)).add(jitter.mul(0.3)), 0, 0.999).mul(6)).div(5);
    const calm = select(mirror.lessThan(0.5), mix(a, b, mirror.mul(2)), mix(b, c, mirror.sub(0.5).mul(2)));
    const water = select(cell.greaterThan(0.9), vec3(1, 0.93, 0.74), calm);

    const last = patterns.has(DRIFT) ? select(is(DRIFT), drift, a) : a;
    return [[WATER, water], [HEATHER, heather], [STRIPE, stripe], [ZIGZAG, zigzag], [GLOW, glow], [TINTS, tints], [GROUND, ground]]
      .filter(([kind]) => patterns.has(kind)).reduceRight((rest, [kind, colour]) => select(is(kind), colour, rest), last);
  }

  const edgeGlow = (N, power) => pow(float(1).sub(max(dot(N, positionViewDirection), 0)), power);

  const asIs = { point: (p) => p, turn: (d) => d };
  /** Without joints, the page itself moves a mesh. */
  const still = { place: (p) => p, face: transformNormalToView };

  /** `bent` moves points and directions, for cloth that changes its shape. Its colours keep to the shape it had. */
  function fabricMaterial(only, bent = null, pose = null) {
    const isSky = only === 'sky';
    const m = isSky ? new THREE.MeshBasicNodeMaterial({ fog: false }) : new THREE.MeshLambertNodeMaterial();
    const M = attribute('aM', 'vec4');
    const K = attribute('aK', 'vec4');
    const p = attribute('position', 'vec3');
    const normal = attribute('normal', 'vec3');
    const packed = varying(vec3(normal.z, rowHeights.element(int(M.w.add(0.5))), smoothParts.element(int(K.x.add(0.5)))));
    const knitted = float(1).sub(packed.z);
    const rowHeight = packed.y;
    const row = floor(M.z.div(rowHeight));
    const counted = textureLoad(rowCounts, ivec2(int(clamp(row, 0, 127)), int(M.w.add(0.5)))).mul(255).add(0.5).floor();
    const count = counted.r.add(counted.g.mul(256));
    const x = M.y.mul(count).add(row.mul(0.38)).add(random(vec3(row, M.w, 9)).mul(0.45));
    const y = M.z.div(rowHeight).sub(row);
    const deal = floor(random(vec3(row, M.w, 3)).mul(8));
    const gx = vec2(dFdx(M.y).mul(count), dFdx(M.z).div(rowHeight));
    const gy = vec2(dFdy(M.y).mul(count), dFdy(M.z).div(rowHeight));
    const uv = vec2(x.add(deal), mod(row.mul(3), 8).add(clamp(y, 0.01, 0.99))).div(8);
    const relief = texture(stitches, uv).grad(gx.div(8), gy.div(8));
    const cell = random(vec3(mod(floor(x), count), row, M.w));
    const colour = dyed(p, K.x, abs(fract(x).sub(0.5)).mul(2), cell, K.y, packed.x, only);
    const knit = colour
      .mul(mix(vec3(0.36, 0.3, 0.36), vec3(1.12, 1.1, 1.07), smoothstep(0, 0.95, relief.b)))
      .mul(cell.sub(0.5).mul(0.13).add(1));
    m.positionNode = pose ? pose.place(p) : bent ? bent.point(p) : p;
    if (isSky) {
      // Soft enough to read a headline on
      m.colorNode = colour.mul(mix(0.9, 1.03, smoothstep(0, 0.95, relief.b))).mul(cell.sub(0.5).mul(0.05).add(1));
      return m;
    }
    m.colorNode = mix(colour, knit, knitted).mul(shaded(M.x)).mul(mix(float(1), float(0.62), knitted));
    // The slope comes from the picture itself, so the stitches light correctly however a piece turns.
    const N = pose ? normalize(varying(pose.face(normal))) : bent ? normalize(varying(transformNormalToView(bent.turn(normal, p)))) : normalView;
    const a = cross(dFdy(positionView), N);
    const b = cross(N, dFdx(positionView));
    const T = a.mul(gx.x).add(b.mul(gy.x));
    const S = a.mul(gx.y).add(b.mul(gy.y));
    const scale = float(1).div(max(length(T), length(S)).add(1e-9));
    const d = relief.rg.sub(0.5).mul(1.75).mul(knitted);
    if (pose) m.colorNode = m.colorNode.mul(pose.freed(p, M.x, DARK));
    m.normalNode = normalize(N.sub(T.mul(scale).mul(d.x)).sub(S.mul(scale).mul(d.y)));
    m.emissiveNode = colour.mul(edgeGlow(N, 2.5)).mul(knitted).mul(0.2).mul(M.x).add(colour.mul(isSun(K.x)));
    return m;
  }

  const baths = [];
  /** The colour comes from a picture that `dip` paints once. */
  function dipped(material, paint) {
    const { read, bath, empty } = dyeBath();
    baths.push(empty);
    material.userData = { paint, bath };
    return read;
  }

  function stitchMaterial(bent = asIs, pose = still, dips = bent !== asIs) {
    const m = new THREE.MeshLambertNodeMaterial();
    const g = attribute('position', 'vec3');
    const place = attribute('sP', 'vec4');
    const [across, along, normal] = ['sU', 'sS', 'sN'].map((name) => {
      const v = attribute(name, 'vec4');
      return bent === asIs ? v : vec4(bent.turn(v.xyz, place.xyz), v.w);
    });
    // Water is worked tight and flat
    const isWater = float(1).sub(step(0.5, abs(place.w.sub(ids.indexOf('water')))));
    const thick = across.xyz.length().mul(float(0.36).sub(isWater.mul(0.2)));
    m.positionNode = pose.place(bent.point(place.xyz)
      .add(across.xyz.mul(g.x))
      .add(along.xyz.mul(g.y))
      .add(normal.xyz.mul(g.z.mul(thick))));
    const seed = random(place.xyz);
    const paint = dyed(place.xyz, place.w, float(0.5), seed, along.w, normal.z).mul(seed.sub(0.5).mul(0.16).add(1)).mul(shaded(normal.w));
    const colour = dips ? dipped(m, paint) : varying(paint);
    const tile = varying(vec2(
      g.x.add(0.5).add(floor(seed.mul(8))),
      float(0.5).sub(g.y).add(floor(fract(seed.mul(57)).mul(8)))
    ).div(8));
    const relief = texture(stitches, tile);
    const knit = colour.mul(mix(vec3(0.4, 0.34, 0.4), vec3(1.12, 1.1, 1.07), smoothstep(0, 0.9, relief.b)));
    m.colorNode = pose === still ? knit : knit.mul(pose.freed(place.xyz, normal.w, DARK));
    const N = normalize(varying(pose.face(normal.xyz)));
    const T = normalize(varying(pose.face(normalize(across.xyz))));
    const S = normalize(varying(pose.face(normalize(along.xyz))));
    const d = relief.rg.sub(0.5).mul(1.75);
    m.normalNode = normalize(N.sub(T.mul(d.x)).add(S.mul(d.y)));
    m.emissiveNode = colour.mul(edgeGlow(N, 1.9)).mul(0.32).add(knit.mul(varying(isSun(place.w))))
      .add(colour.mul(varying(isWater.mul(0.16))));
    return m;
  }

  /** Says which stitches are water, and when each one sparkles. */
  function sparkleMaterial() {
    const m = new THREE.MeshBasicNodeMaterial({ fog: false });
    m.positionNode = stitch.positionNode;
    const place = attribute('sP', 'vec4');
    m.colorNode = varying(vec3(random(place.xyz), float(1).sub(step(0.5, abs(place.w.sub(ids.indexOf('water'))))), 0));
    return m;
  }

  function fibreMaterial(bent = asIs, pose = still, dips = bent !== asIs) {
    const m = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide });
    const root = attribute('hP', 'vec4');
    const o = root.xyz;
    const normal = bent.turn(attribute('hN', 'vec3'), o);
    const d = bent.turn(attribute('hD', 'vec3'), o);
    const extra = attribute('hC', 'vec4');
    const g = attribute('position', 'vec3');
    const t = g.y;
    const size = d.length();
    const dir = d.div(size);
    const side = normalize(cross(normal, dir));
    const L = size;
    const paint = dyed(o, root.w, float(0.3), random(o), extra.z, normal.z).mul(extra.x);
    const colour = dips ? dipped(m, paint) : varying(paint);
    m.positionNode = pose.place(bent.point(o)
      .add(normal.mul(t.mul(1.25).sub(t.mul(t).mul(0.62)).mul(L).mul(0.8)))
      .add(dir.mul(t.mul(t).mul(L).mul(0.85)))
      .add(side.mul(sin(t.mul(3.4).add(size.mul(40))).mul(L).mul(0.16)))
      .add(side.mul(g.x).mul(L.mul(0.01).add(0.085)).mul(float(1).sub(t.mul(0.75)))));
    m.colorNode = colour.mul(t.mul(0.6).add(0.86)).mul(mix(vec3(0.3, 0.2, 0.36), vec3(1), varying(extra.y)));
    if (pose !== still) m.colorNode = m.colorNode.mul(pose.freed(o, extra.y, [0.3, 0.2, 0.36]));
    m.normalNode = pose === still ? transformNormalToView(normal) : varying(pose.face(normal));
    m.emissiveNode = colour.mul(t.mul(0.22).add(varying(isSun(root.w))));
    return m;
  }

  /**
   * Haze between the viewer and the hills. It is gold beside the sun, coral around that and violet at the sides, and it
   * lies thickest in the dip where the hills meet the fields. `middle` is where the sun is, as shares of the distance.
   */
  function haze(scene, middle) {
    const colour = (hex) => { const c = new THREE.Color(hex); return vec3(c.r, c.g, c.b); };
    const away = positionView.z.negate();
    const at = positionView.xy.div(away);
    const aside = length(at.sub(vec2(...middle)).mul(vec2(1, 1.25))).div(spread);
    const tint = mix(mix(colour(HAZE[0]), colour(HAZE[1]), smoothstep(0.15, 0.62, aside)), colour(HAZE[2]), smoothstep(0.5, 1.25, aside));
    const thick = smoothstep(15, 85, away).mul(0.58);
    const low = smoothstep(30, 48, away).mul(smoothstep(-0.085, 0, at.y).oneMinus()).mul(0.42);
    // The sun shines through.
    scene.fogNode = fog(tint, thick.add(low).mul(float(1).sub(smoothstep(86, 93, away))));
  }

  const stitch = stitchMaterial();
  return {
    haze,
    relief: stitches,
    fabric: fabricMaterial(),
    air: fabricMaterial('sky'),
    stitch,
    sparkle: sparkleMaterial(),
    fibre: fibreMaterial(),
    /** The same yarn on cloth that is bent on the graphics card */
    bent: (how) => ({ fabric: fabricMaterial(undefined, how), stitch: stitchMaterial(how), fibre: fibreMaterial(how) }),
    /** The same yarn on pieces that share one mesh. `matrices` and `turns` hold the place and the slope of every piece, and `of` is the number of the piece. `free` says for every piece how far it is from the body whose shadow lies on its lower back. Every mesh of stitches or hairs has a material of its own, as it has colours of its own. */
    posed({ matrices, turns, free, of }) {
      const mine = int(of.add(0.5));
      const pose = {
        place: (p) => matrices.element(mine).mul(vec4(p, 1)).xyz,
        face: (n) => turns.element(mine).mul(vec4(n, 0)).xyz.transformNormalByViewMatrix(cameraViewMatrix),
        freed: (p, light, dark) => {
          const there = smoothstep(16, 5, p.x).mul(smoothstep(14, 3, p.z)).mul(free.element(mine));
          const shade = (k) => mix(vec3(...dark), vec3(1), k);
          return varying(shade(mix(light, max(light, 0.93), there)).div(shade(light)));
        }
      };
      const bead = new THREE.MeshLambertNodeMaterial();
      bead.positionNode = pose.place(attribute('position', 'vec3'));
      bead.normalNode = normalize(varying(pose.face(attribute('normal', 'vec3'))));
      bead.colorNode = varying(attribute('tone', 'vec4').rgb);
      bead.emissiveNode = varying(attribute('tone', 'vec4').rgb.mul(attribute('tone', 'vec4').w));
      return { fabric: fabricMaterial(undefined, null, pose), stitch: () => stitchMaterial(asIs, pose, true), fibre: () => fibreMaterial(asIs, pose, true), bead };
    },
    dispose() {
      stitches.dispose();
      for (const empty of baths) empty.dispose();
      rowCounts.dispose();
    }
  };
}
