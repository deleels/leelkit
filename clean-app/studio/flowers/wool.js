import * as THREE from 'three/webgpu';

const HAIRS = 9;

/** Darkens the stitches that others press against, as wool does where two pieces are sewn together. */
export function nestle(P, N) {
  const count = P.length / 4;
  const [reach, cells] = [5.5, new Map()];
  const key = (x, y, z) => `${x},${y},${z}`;
  const cell = (i) => [0, 1, 2].map((k) => Math.floor(P[i * 4 + k] / reach));
  for (let i = 0; i < count; i++) {
    const k = key(...cell(i));
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(i);
  }
  for (let i = 0; i < count; i++) {
    const [a, b, c] = cell(i);
    let covered = 0;
    for (let x = a - 1; x <= a + 1; x++) for (let y = b - 1; y <= b + 1; y++) for (let z = c - 1; z <= c + 1; z++) for (const j of cells.get(key(x, y, z)) ?? []) {
      const [dx, dy, dz] = [0, 1, 2].map((k) => P[j * 4 + k] - P[i * 4 + k]);
      const far = Math.hypot(dx, dy, dz);
      if (far < 0.4 || far > reach) continue;
      const over = (dx * N[i * 4] + dy * N[i * 4 + 1] + dz * N[i * 4 + 2]) / far;
      if (over > 0.18) covered += (over - 0.18) * (1 - far / reach) ** 1.2;
    }
    N[i * 4 + 3] *= 0.16 + 0.84 * Math.exp(-covered * 0.24);
  }
}

export function fuzz(any, { sP, sN, sU, sS }) {
  const [hP, hN, hD, hC] = [[], [], [], []];
  for (let i = 0; i < sP.length; i += 4) for (let k = 0; k < HAIRS; k++) {
    const [s, t, way] = [any(-0.5, 0.5), any(-0.5, 0.5), any(0, Math.PI * 2)];
    const long = any(0.5, 1) ** 2 * 1.5;
    const u = new THREE.Vector3(...sU.subarray(i, i + 3));
    const v = new THREE.Vector3(...sS.subarray(i, i + 3));
    const n = new THREE.Vector3(...sN.subarray(i, i + 3));
    const root = new THREE.Vector3(...sP.subarray(i, i + 3)).addScaledVector(u, s).addScaledVector(v, t).addScaledVector(n, u.length() * 0.26);
    const aim = u.normalize().multiplyScalar(Math.cos(way)).addScaledVector(v.normalize(), Math.sin(way)).normalize().multiplyScalar(long);
    hP.push(...root.toArray(), sP[i + 3]);
    hN.push(...n.toArray());
    hD.push(...aim.toArray());
    hC.push(any(0.92, 1.12), sN[i + 3], 0, 0);
  }
  return [['hP', hP, 4], ['hN', hN, 3], ['hD', hD, 3], ['hC', hC, 4]].map(([name, list, size]) => [name, new Float32Array(list), size]);
}
