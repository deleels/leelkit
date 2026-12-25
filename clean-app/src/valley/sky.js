import * as THREE from 'three/webgpu';
import { abs, atan, attribute, cos, dot, floor, fract, length, min, mix, mod, sin, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';

const ROUND = 0.0108;
const WIDE = 0.0118;
const TURN = Math.PI * 2;

const yarnOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

const along = (stops) => (at) => stops.slice(1).reduce((before, [to, hex], i) => mix(before, vec3(...yarnOf(hex)), at.sub(stops[i][0]).div(to - stops[i][0]).clamp(0, 1)), vec3(...yarnOf(stops[0][1])));

export function createSky({ season, tall, sunAt, relief, knitted, over }) {
  const kind = tall ? 'tall' : 'wide';
  const reach = season.reach[kind];
  const { cools, warms, lights } = season.swing[kind];
  const phases = season.waves.map((_, i) => uniform(0.35 + i * 0.4));
  const strength = uniform(1);
  const turned = uniform(0);
  const clock = uniform(0);
  const blur = uniform(1);
  const colourAt = along(season.rounds);

  const from = attribute('slope', 'vec3').xy.sub(vec2(...sunAt));
  const bentAt = (far, angle, i) => sin(angle.mul(2 + i).add(i * 1.7).add(sin(clock.mul(0.043 + i * 0.017)).mul(1.4))).mul(0.12)
    .add(sin(angle.mul(5 - i).sub(clock.mul(0.031)).add(far.mul(7))).mul(0.06));
  const passing = (since) => {
    const s = fract(since);
    const risen = smoothstep(0, 0.045, s);
    return { warm: risen.mul(smoothstep(0.1, 0.75, s).oneMinus()), crest: risen.mul(smoothstep(0.05, 0.2, s).oneMinus()) };
  };
  const wavesAt = (far, bent, early) => season.waves.map(({ long, strong }, i) => {
    const { warm, crest } = passing(phases[i].sub(far.div(long)).add(bent[i]).add(early));
    return { warm: warm.mul(strong), crest: crest.mul(strong) };
  }).reduce((a, b) => ({ warm: a.warm.add(b.warm), crest: a.crest.add(b.crest) }));

  const material = new THREE.MeshBasicNodeMaterial({ ...over, depthTest: false, depthWrite: false });
  {
    const far = length(from);
    const angle = atan(from.x, from.y);
    const { last, pale, half } = season.title;
    const above = smoothstep(half[kind] * 0.75, half[kind] * 1.3, abs(from.x)).oneMinus().mul(smoothstep(0.1, 0.3, from.y));
    const out = far.div(reach).sub(above.mul(pale));
    const kept = (at) => colourAt(mix(at, min(at, last), above));
    const cool = kept(out.add(strength.mul(cools))).toVarying();
    const warm = kept(out.sub(strength.mul(warms))).toVarying();
    const bent = vec2(...season.waves.map((_, i) => bentAt(far, angle, i))).toVarying();
    const spun = angle.sub(turned);
    const rib = cos(spun.mul(season.rays.many)).add(cos(spun.mul(2).add(0.7)).mul(0.35)).add(cos(spun.mul(5).add(2)).mul(0.25)).sub(0.25).toVarying();

    const at = attribute('slope', 'vec3').xy.toVarying().sub(vec2(...sunAt)).toVar();
    const rounds = length(at).div(ROUND).toVar();
    const row = floor(rounds).toVar();
    const count = floor(row.add(0.5).mul((TURN * ROUND) / WIDE).add(0.5)).toVar();
    const x = atan(at.x, at.y).div(TURN).add(0.5).mul(count).add(fract(row.mul(0.7548))).toVar();
    const own = fract(fract(dot(vec2(mod(floor(x), count), row), vec2(0.06711056, 0.00583715))).mul(52.9829189)).toVar();
    const shared = fract(row.mul(0.6180340).add(sin(row.mul(1.3)).mul(0.4))).toVar();
    const spot = vec2(x.add(floor(shared.mul(8))), mod(row.mul(3), 8).add(fract(rounds).clamp(0.02, 0.98))).div(8);
    const stitch = texture(relief, spot).level(blur).toVar();

    const lit = wavesAt(row.add(0.5).mul(ROUND), [bent.x, bent.y], own.sub(0.5).mul(0.08).add(shared.sub(0.5).mul(0.04)));
    const edge = rib.add(own.sub(0.5).mul(0.22)).toVar();
    const raised = smoothstep(-0.05, 0.05, edge).toVar();
    const beside = smoothstep(-0.5, -0.1, edge).mul(raised.oneMinus());
    const height = smoothstep(0, 1.05, stitch.b);
    const slant = stitch.g.sub(0.5).mul(-0.2).add(stitch.r.sub(0.5).mul(0.24)).mul(raised.mul(0.7).add(1));
    const shade = mix(mix(vec3(0.95, 0.86, 0.88), vec3(0.95, 0.83, 0.8), raised), vec3(1.02, 1.01, 1), height)
      .mul(slant.add(own.sub(0.5).mul(0.05)).add(1).add(lit.crest.mul(lights)).sub(beside.mul(0.045)));
    const heather = own.sub(0.5).mul(0.3).add(shared.sub(0.5).mul(0.16));
    const plain = mix(cool, warm, lit.warm.add(heather).clamp(0, 1));
    const yarn = mix(plain, vec3(...yarnOf(season.rays.yarn)), raised.mul(season.rays.shows)).mul(shade);
    material.positionNode = attribute('position', 'vec3');
    material.colorNode = knitted(vec4(yarn, 1), attribute('pin', 'vec4').y.toVarying(), attribute('across', 'float').toVarying(), vec2(x.sub(row.mul(0.5)), rounds));
  }

  let [angle, quick] = [0, 0];
  return {
    material,
    sharpen(pixels) {
      blur.value = Math.max(0, Math.log2(relief.image.width / 8 / (WIDE * pixels)) - 0.35);
    },
    step(dt, speed, atRest) {
      const extra = Math.min(1, Math.max(0, Math.abs(speed) - atRest) / 60);
      quick += (extra - quick) * (1 - Math.exp(-dt / (extra > quick ? 0.8 : season.calm)));
      strength.value = 1 + quick * 0.5;
      angle += speed * dt * (Math.PI / 180);
      turned.value += (angle - turned.value) * (1 - Math.exp(-dt / season.lag));
      if (Math.abs(turned.value) > TURN) {
        const whole = Math.trunc(turned.value / TURN) * TURN;
        turned.value -= whole;
        angle -= whole;
      }
      clock.value += dt;
      season.waves.forEach(({ every }, i) => { phases[i].value = (phases[i].value + (dt / every) * (1 + quick * 1.5)) % 1; });
    },
    dispose: () => material.dispose()
  };
}
