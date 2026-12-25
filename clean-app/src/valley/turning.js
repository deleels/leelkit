import { float, max, vec2 } from 'three/tsl';

export const TURN = 0.6;
const HALF = Math.PI / 2;
const STEPS = 4;
const STRETCHED = [1.2, 1.08];
export const SOFT = 0.1;
export const EDGE = [0.005, 0.035];
export function seamOf(turned) {
  const far = Math.max(0.001, Math.abs(turned));
  const stretched = STRETCHED[0] + (STRETCHED[1] - STRETCHED[0]) * Math.min(1, far / (0.75 * TURN)) ** 2;
  return Math.atan((1 / stretched - Math.cos(far)) / Math.sin(far)) - far;
}

const outline = (t) => 0.86 * (1 - t) ** 1.55 + 0.14 * (1 - 0.05 * t);

export function turning(cone) {
  const away = -cone.z;
  const front = Math.atan2(-cone.x, away);
  const radius = (y) => cone.wide * outline(Math.max(0, Math.min(1, (y - cone.y) / cone.rise)));
  const seen = (angle, y) => {
    const r = radius(y);
    const d = away - r * Math.cos(angle);
    return [(cone.x + r * Math.sin(angle)) / d, y / d];
  };
  const cloth = (a, v) => {
    let d = away;
    for (let i = 0; i < STEPS; i++) {
      const [k, half, r] = [a * a + 1, a * cone.x + away, radius(v * d)];
      d = (half - Math.sqrt(Math.max(0, half * half - k * (cone.x * cone.x + away * away - r * r)))) / k;
    }
    return [Math.atan2(a * d - cone.x, away - d), v * d];
  };
  return {
    seen, cloth, front,
    moved(a, v, turned) {
      const [angle, y] = cloth(a, v);
      const [from, to] = [seen(angle, y), seen(Math.max(front - HALF, Math.min(front + HALF, angle + turned)), y)];
      return [to[0] - from[0], to[1] - from[1]];
    }
  };
}

export function turningNodes(cone) {
  const away = -cone.z;
  const front = Math.atan2(-cone.x, away);
  const radius = (y) => {
    const t = y.sub(cone.y).div(cone.rise).clamp(0, 1);
    return t.oneMinus().max(0.0001).pow(1.55).mul(0.86).add(t.mul(-0.05).add(1).mul(0.14)).mul(cone.wide);
  };
  return {
    front,
    facing: (angle) => angle.clamp(front - HALF, front + HALF),
    seen(angle, y) {
      const r = radius(y).toVar();
      const d = float(away).sub(r.mul(angle.cos()));
      return vec2(r.mul(angle.sin()).add(cone.x), y).div(d);
    },
    cloth(at) {
      const d = float(away).toVar();
      const k = at.x.mul(at.x).add(1).toVar();
      const half = at.x.mul(cone.x).add(away).toVar();
      for (let i = 0; i < STEPS; i++) {
        const r = radius(at.y.mul(d));
        d.assign(half.sub(max(0, half.mul(half).sub(k.mul(float(cone.x * cone.x + away * away).sub(r.mul(r))))).sqrt()).div(k));
      }
      return vec2(at.x.mul(d).sub(cone.x).atan(float(away).sub(d)), at.y.mul(d));
    }
  };
}
