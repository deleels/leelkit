// Builds the real stitches of the valley from the numbers that the worker unpacked. The studio builds everything, and
// the page builds only the animals.
import * as THREE from 'three/webgpu';

/** How high the viewer's eyes are above the nearest field. One unit is 100 mm. */
export const EYE_HEIGHT = 4.5;

/** One single crochet stitch: narrow at the foot, wide at the top. Far ones use fewer corners. */
export function stitchShape(far) {
  const across = far ? [-0.5, 0, 0.5] : [-0.5, -0.27, 0, 0.27, 0.5];
  const bulge = far ? [0.02, 0.95, 0.02] : [0.02, 0.94, 0.7, 0.94, 0.02];
  const along = [[-0.56, 0.12, 0.6], [-0.2, 0.88, 0.86], [0.2, 1, 1], [0.54, 0.42, 1.04]];
  const m = across.length;
  const points = [];
  const index = [];
  along.forEach(([y, z, w], j) => across.forEach((x, i) => {
    points.push(x * w * 1.03, y + (i % 2 ? 0 : -0.04), z * bulge[i]);
    if (!i || !j) return;
    const c = j * m + i;
    index.push(c - m - 1, c - m, c, c - m - 1, c, c - 1);
  }));
  return { position: new THREE.Float32BufferAttribute(points, 3), index };
}

export function instanced(shape, attributes, material) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', shape.position);
  g.setIndex(shape.index);
  for (const [name, values, size] of attributes) g.setAttribute(name, new THREE.InstancedBufferAttribute(values, size));
  g.instanceCount = attributes[0][1].length / attributes[0][2];
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return mesh;
}

export const FIBRE = {
  position: new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 0.5, 0, 1, 0.5, 0, 0, 1, 0], 3),
  index: [0, 1, 2, 2, 1, 3, 2, 3, 4]
};

/** Puts every piece under the node it belongs to. Groups in it move by themselves. */
export function createStitches({ data, materials }) {
  const scene = new THREE.Scene();
  scene.matrixWorldAutoUpdate = false;
  const root = new THREE.Group();
  root.rotation.x = -Math.PI / 2;
  root.scale.setScalar(0.01);
  scene.add(root);
  const group = (matrix, parent = root) => {
    const g = new THREE.Group();
    if (matrix) g.applyMatrix4(new THREE.Matrix4().fromArray(matrix));
    parent.add(g);
    return g;
  };
  const joints = {};
  for (const [name, j] of Object.entries(data.joints)) {
    const g = new THREE.Group();
    g.position.set(...j.o);
    joints[name] = { g, axis: new THREE.Vector3(...j.a).normalize(), rest: j };
  }
  const buffalo = group(data.base);
  for (const { g, rest } of Object.values(joints)) (rest.up ? joints[rest.up].g : buffalo).add(g);
  const turn = (name, degrees) => joints[name].g.quaternion.setFromAxisAngle(joints[name].axis, (degrees * Math.PI) / 180);
  for (const name in joints) turn(name, joints[name].rest.r);
  const rest = new THREE.Group();
  root.add(rest);
  const nodes = {};
  for (const [name, matrix] of Object.entries(data.nodes)) nodes[name] = group(matrix, rest);
  data.clouds.forEach((_, i) => { nodes[`cloud${i}`] = group(null, rest); });
  data.trees.forEach((matrix, i) => { nodes[`tree${i + 1}`] = group(matrix, rest); });

  const everything = [];
  const parts = {};
  const blades = {};
  const keep = (mesh, node, kind, sheet) => {
    everything.push(mesh);
    (parts[sheet === undefined ? kind ?? node : `${kind}${sheet}`] ??= []).push(mesh);
  };
  const cloth = ({ index, position, normal, M, K }, material) => {
    const g = new THREE.BufferGeometry();
    for (const [name, values, size] of [['position', position, 3], ['aM', M, 4], ['aK', K, 4], ['normal', normal, 3]]) {
      g.setAttribute(name, new THREE.BufferAttribute(values, size));
    }
    g.setIndex(new THREE.BufferAttribute(index, 1));
    return new THREE.Mesh(g, material);
  };
  for (const piece of data.pieces) {
    const { node, kind, sheet, fibres } = piece;
    const parent = nodes[node] ?? joints[node].g;
    const mesh = cloth(piece, node === 'sky' ? materials.air : materials.fabric);
    parent.add(mesh);
    mesh.receiveShadow = true;
    mesh.castShadow = !/cloud|sky|sun|range|foothills|volcano|grove/.test(node);
    keep(mesh, node, kind, sheet);
    if (piece.blades) blades[`${kind}${sheet}`] = piece.blades;
    if (!fibres) continue;
    const fuzz = instanced(FIBRE, fibres, materials.fibre);
    parent.add(fuzz);
    keep(fuzz, node, kind, sheet);
  }
  const shapes = { near: stitchShape(false), far: stitchShape(true) };
  for (const { node, kind, sheet, far, arrays } of data.stitches) {
    const mesh = instanced(far ? shapes.far : shapes.near, arrays, materials.stitch);
    mesh.renderOrder = -1;
    (nodes[node] ?? joints[node].g).add(mesh);
    keep(mesh, node, kind, sheet);
  }

  // Eyes with a bright glint, and nostrils
  const bead = (who, hex, x, y, z, radius) => {
    const material = new THREE.MeshLambertNodeMaterial({ color: hex, emissive: hex, emissiveIntensity: hex === '#ffffff' ? 0.6 : 0.08 });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 14), material);
    ball.position.set(x, y, z);
    joints[who].g.add(ball);
    keep(ball, who);
    return ball;
  };
  const out = ([x, y, z, a, b, c], d) => [x + a * d, y + b * d, z + c * d];
  data.face.egret.forEach((e) => {
    bead('ehead', '#ffc21f', ...out(e, 0.35), 1.75);
    bead('ehead', '#1b1420', ...out(e, 0.95), 1.41);
    const [x, y, z] = out(e, 2.15);
    bead('ehead', '#ffffff', x + 0.35, y, z + 0.6, 0.45);
  });
  const eyes = data.face.eyes.map((e) => {
    const white = bead('head', '#fff0d8', ...out(e, 0.1), 3.5);
    const pupil = bead('head', '#1b1420', ...out(e, 1.5), 2.9);
    const [x, y, z] = out(e, 3.9);
    return { at: white.position.clone(), out: new THREE.Vector3(...e.slice(3)).normalize(), white, pupil, glint: bead('head', '#ffffff', x + 0.9, y, z + 1.1, 0.85) };
  });
  const nose = data.face.nose.map((e) => bead('head', '#7a3f55', ...out(e, 0.9), 1.3));
  return {
    scene, root, buffalo, joints, nodes, parts, blades, everything, shapes, eyes, nose, group, cloth, keep, turn,
    part: (name) => data.ids.indexOf(name),
    dispose: () => scene.traverse((o) => o.geometry?.dispose())
  };
}

/** The low sun behind the hills, and a weaker light in front that keeps faces readable */
export function createLight(scene, wide) {
  scene.add(new THREE.HemisphereLight('#ffd3cf', '#6b4a9c', 1.45));
  const front = new THREE.DirectionalLight('#ffd9d0', 0.95);
  front.position.set(-6, 7, 8);
  scene.add(front);
  const sun = new THREE.DirectionalLight('#ffb765', 4.4);
  sun.target.position.set(0, 0, -19);
  sun.position.set(-10, 10, -34);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -wide, right: wide, top: 11, bottom: -11, near: 1, far: 45 });
  Object.assign(sun.shadow, { normalBias: 0.05, bias: -0.0006, radius: 3, autoUpdate: false });
  scene.add(sun, sun.target);
  return sun;
}
