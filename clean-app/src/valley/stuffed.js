// How a piece of a stuffed plant turns: a petal, the middle of a flower, or a ball in the crown of a tree. Its joint goes
// where the stem or the trunk goes, and the piece turns about it in depth. So near pieces slide past far ones.
import { atan, cos, mix, sin, step, vec3 } from 'three/tsl';

/** How much more a piece turns than the stem it is sewn to */
const EAGER = 1.35;
/** The same for a ball. More than this would stretch its stitches. */
const CALM = 0.65;

/** Turns `v` to the side, then towards the viewer, then on the page. Angles in radians. */
function turned(v, side, over, flat) {
  const a = vec3(v.x.mul(cos(side)).add(v.z.mul(sin(side))), v.y, v.z.mul(cos(side)).sub(v.x.mul(sin(side)))).toVar();
  const b = vec3(a.x, a.y.mul(cos(over)).sub(a.z.mul(sin(over))), a.z.mul(cos(over)).add(a.y.mul(sin(over)))).toVar();
  return vec3(b.x.mul(cos(flat)).add(b.y.mul(sin(flat))), b.y.mul(cos(flat)).sub(b.x.mul(sin(flat))), b.z);
}

/**
 * @param local  where a point is from its joint
 * @param round  the radius of a ball, or -1 for a piece with a face, such as a ring of petals
 * @param slope  the way the cloth faces. On a ball it is also the place on it, 1 at the outline.
 * @param slant  how far the stem leans there, to the side and towards the viewer
 * @param twist  how far the stem is turned there
 * @returns the new place from the joint, and how much brighter the turn makes it
 */
export function stuffed({ local, round, slope, slant, twist }) {
  const side = twist.mul(EAGER).clamp(-0.85, 0.85).toVar();
  const over = atan(slant.y).mul(EAGER).clamp(-0.75, 0.75).toVar();
  const flat = atan(slant.x).toVar();
  // A ball keeps its round outline. Its stitches run over the front and go away round the side.
  const front = slope.z;
  const rolled = slope.add(vec3(side.mul(front), over.mul(front).negate(), slope.x.mul(side).sub(slope.y.mul(over)).negate()).mul(front).mul(CALM)).normalize().mul(slope.length()).toVar();
  const isBall = step(0, round);
  const ball = local.add(rolled.sub(slope).mul(round));
  const still = side.mul(0);
  const place = mix(turned(local, side, over, flat), turned(ball, still, still, flat), isBall);
  const faces = mix(turned(slope, side, over, flat), rolled, isBall);
  return { place, light: faces.sub(slope).dot(vec3(-0.5, 0.75, 0.42)).mul(0.28) };
}
