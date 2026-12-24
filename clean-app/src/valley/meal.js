// How the buffalo eats: it stretches its neck to the tuft, sniffs, tears off three mouthfuls, and lifts its head to chew.
import * as THREE from 'three/webgpu';
import { cloth, ease, track } from './lick.js';

/** Seconds after it begins: when each mouthful comes off, when the tuft starts to grow again, and when it is done */
export const BITES = [2.15, 3.0, 3.85];
export const GROWS = 5.6;
export const DONE = 10.2;

const down = track([0, 0], [0.4, -0.1], [1.45, 1.03], [1.75, 1], [4.35, 1], [5.6, 0]);
const chews = track([5.1, 0], [5.6, 1], [9, 1], [9.7, 0]);
const sniffs = track([1.3, 0], [1.55, 1], [1.8, 1], [2.05, 0]);
const turns = track([5, 0], [6.1, 1], [8.6, 1], [9.8, 0]);
/** Pushes its nose in, then pulls back */
const bite = track([-0.34, 0], [-0.06, 1], [0.06, 1], [0.26, -1], [0.4, -0.85], [0.75, 0]);

/** Where its head goes: mm forwards and up, and degrees that it nods, rolls and turns */
export function mealAt(t) {
  if (t < 0 || t > DONE) return { x: 0, z: 0, nod: 0, roll: 0, look: 0, tear: 0 };
  const low = down(t);
  const [push, pull] = BITES.reduce((n, at, i) => {
    const b = bite(t - at);
    return [n[0] + Math.max(0, b), n[1] + Math.max(0, -b) * (i % 2 ? -1 : 1), n[2] + Math.max(0, -b)];
  }, [0, 0, 0]);
  const tear = Math.abs(pull);
  const sniff = sniffs(t) * Math.sin(t * 19);
  const grind = chews(t) + 0.35 * tear;
  return {
    x: 17 * low + 1.6 * push - 5 * tear + sniff + 5 * chews(t),
    z: -9 * low - 2.2 * push + 6 * tear + 3 * chews(t) + 0.5 * grind * Math.sin(t * 9.4),
    nod: -60 * low - 5 * push + 13 * tear + 2 * sniff + 1.5 * grind * Math.sin(t * 9.4),
    roll: 9 * pull + 3.4 * grind * Math.sin(t * 4.7),
    look: -30 * turns(t),
    tear
  };
}

/** The blades that hang out of its mouth. They get shorter while it chews. */
export function createMouthful({ joint, material, yarn, rows }) {
  const blades = Array.from({ length: 7 }, (_, i) => {
    const side = (i / 6) * 2 - 1;
    const long = 13 + ((i * 5) % 4) * 1.8;
    const mesh = new THREE.Mesh(cloth(10, 6, (u, v) => {
      const wide = 1.6 * Math.sqrt(1 - u * 0.96);
      const a = v * Math.PI * 2;
      return [2 * Math.sin(u * 2) + Math.cos(a) * wide * 0.7, side * (4 * u + u * u * 5) + Math.sin(a) * wide, -long * u * (0.55 + 0.45 * u)];
    }, { yarn, rows, row: (u) => u * long }), material);
    mesh.position.set(36.2 - 1.6 * side * side, side * 7.4, -7.6 + side * side * 1.2);
    mesh.frustumCulled = false;
    joint.add(mesh);
    return mesh;
  });
  return {
    meshes: blades,
    show(t, much) {
      const torn = ease((t - BITES[0] - 0.05) / 0.2);
      blades.forEach((blade, i) => {
        const eaten = ease((t - 5.4 - ((i * 3) % 7) * 0.38) / 1.3);
        blade.scale.setScalar(Math.max(0.001, torn * (1 - eaten) * much));
        blade.rotation.set(0.12 * Math.sin(t * 9.4 + i), 0.16 * Math.sin(t * 4.7 + i * 0.7), 0);
      });
    },
    dispose: () => blades.forEach((b) => b.geometry.dispose())
  };
}
