import { atan, cos, mix, sin, step, vec3 } from 'three/tsl';

const PIECE_TURN = 1.35;
const BALL_TURN = 0.65;

function turned(v, side, over, flat) {
  const a = vec3(v.x.mul(cos(side)).add(v.z.mul(sin(side))), v.y, v.z.mul(cos(side)).sub(v.x.mul(sin(side)))).toVar();
  const b = vec3(a.x, a.y.mul(cos(over)).sub(a.z.mul(sin(over))), a.z.mul(cos(over)).add(a.y.mul(sin(over)))).toVar();
  return vec3(b.x.mul(cos(flat)).add(b.y.mul(sin(flat))), b.y.mul(cos(flat)).sub(b.x.mul(sin(flat))), b.z);
}

export function stuffed({ local, round, slope, slant, twist }) {
  const side = twist.mul(PIECE_TURN).clamp(-0.85, 0.85).toVar();
  const over = atan(slant.y).mul(PIECE_TURN).clamp(-0.75, 0.75).toVar();
  const flat = atan(slant.x).toVar();
  const front = slope.z;
  const rolled = slope.add(vec3(side.mul(front), over.mul(front).negate(), slope.x.mul(side).sub(slope.y.mul(over)).negate()).mul(front).mul(BALL_TURN)).normalize().mul(slope.length()).toVar();
  const isBall = step(0, round);
  const ball = local.add(rolled.sub(slope).mul(round));
  const still = side.mul(0);
  const place = mix(turned(local, side, over, flat), turned(ball, still, still, flat), isBall);
  const faces = mix(turned(slope, side, over, flat), rolled, isBall);
  return { place, light: faces.sub(slope).dot(vec3(-0.5, 0.75, 0.42)).mul(0.28) };
}
