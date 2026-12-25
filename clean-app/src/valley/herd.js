// Puts all pieces of the animals into a few meshes, so a photograph of them takes a few draws and not one for each piece.
// Every point knows the number of its joint. Its place comes from there.
import * as THREE from 'three/webgpu';
import { attribute, uniformArray } from 'three/tsl';

const NOTHING = new THREE.Matrix4().makeScale(0, 0, 0);
/** Mixes the order, so the first part of the hairs is a thinner coat all over. Always the same way. */
function shuffle(geometry, names, count) {
  let seed = 7;
  const order = Uint32Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  for (const name of names) {
    const { array, itemSize } = geometry.attributes[name];
    const was = array.slice();
    order.forEach((from, to) => { for (let k = 0; k < itemSize; k++) array[to * itemSize + k] = was[from * itemSize + k]; });
  }
}
const copyOf = (list, size) => {
  const all = new Float32Array(list.reduce((n, { array }) => n + array.length, 0));
  let at = 0;
  for (const { array, itemSize } of list) {
    if (itemSize !== size) throw new Error(`A piece has ${itemSize} numbers for each point and not ${size}`);
    all.set(array, at);
    at += array.length;
  }
  return all;
};

/**
 * @param scene       where the new meshes go
 * @param everything  the meshes of the animals. The new ones take their place in it.
 * @param materials   gives the materials for pieces that share a mesh
 * @param simple      if given, [detailed, simple]: the shape of a stitch, and the one to draw in its place
 */
export function createHerd({ scene, everything, materials, simple = [] }) {
  const movers = []; // the node that carries each piece
  const numberOf = (node) => {
    const at = movers.indexOf(node);
    return at < 0 ? movers.push(node) - 1 : at;
  };
  const groups = new Map();
  const kinds = { bead: [], fabric: [] };
  for (const mesh of everything) {
    const { attributes, isInstancedBufferGeometry } = mesh.geometry;
    if (isInstancedBufferGeometry) {
      const shape = attributes.position === simple[0]?.position ? simple[1].position : attributes.position;
      if (!groups.has(shape)) groups.set(shape, []);
      groups.get(shape).push({ mesh, piece: numberOf(mesh.parent) });
    } else if (attributes.aM) kinds.fabric.push({ mesh, piece: numberOf(mesh.parent) });
    else kinds.bead.push({ mesh, piece: numberOf(mesh) });
  }
  const matrices = uniformArray(movers.map(() => new THREE.Matrix4()), 'mat4');
  const turns = uniformArray(movers.map(() => new THREE.Matrix4()), 'mat4');
  const free = uniformArray(movers.map(() => 0), 'float');
  const own = materials.posed({ matrices, turns, free, of: attribute('joint', 'float') });

  const meshes = [];
  let coat = null;
  const add = (geometry, material, like) => {
    const mesh = new THREE.Mesh(geometry, material);
    Object.assign(mesh, { frustumCulled: false, castShadow: like.castShadow, receiveShadow: like.receiveShadow, renderOrder: like.renderOrder });
    scene.add(mesh);
    meshes.push(mesh);
  };
  const joined = (list, names) => {
    const g = new THREE.BufferGeometry();
    for (const name of names) {
      const all = list.map(({ mesh }) => mesh.geometry.attributes[name]);
      g.setAttribute(name, new THREE.BufferAttribute(copyOf(all, all[0].itemSize), all[0].itemSize));
    }
    const count = g.attributes.position.count;
    const joint = new Float32Array(count);
    const index = [];
    let from = 0;
    for (const { mesh: { geometry }, piece } of list) {
      const next = from + geometry.attributes.position.count;
      joint.fill(piece, from, next);
      for (const i of geometry.index.array) index.push(from + i);
      from = next;
    }
    g.setAttribute('joint', new THREE.BufferAttribute(joint, 1));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1));
    return g;
  };
  add(joined(kinds.fabric, ['position', 'normal', 'aM', 'aK']), own.fabric, kinds.fabric[0].mesh);
  for (const [shape, list] of groups) {
    const [{ mesh: first }] = list;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', shape);
    g.setIndex(shape === simple[1]?.position ? simple[1].index : first.geometry.index);
    for (const [name, { itemSize }] of Object.entries(first.geometry.attributes)) {
      if (name !== 'position') g.setAttribute(name, new THREE.InstancedBufferAttribute(copyOf(list.map(({ mesh }) => mesh.geometry.attributes[name]), itemSize), itemSize));
    }
    g.instanceCount = list.reduce((n, { mesh }) => n + mesh.geometry.instanceCount, 0);
    const joint = new Float32Array(g.instanceCount);
    let from = 0;
    for (const { mesh, piece } of list) joint.fill(piece, from, (from += mesh.geometry.instanceCount));
    g.setAttribute('joint', new THREE.InstancedBufferAttribute(joint, 1));
    if (g.attributes.hP) {
      shuffle(g, Object.keys(g.attributes).filter((name) => name !== 'position'), g.instanceCount);
      coat = { g, all: g.instanceCount };
    }
    add(g, g.attributes.sP ? own.stitch() : own.fibre(), first);
  }
  const beads = joined(kinds.bead, ['position', 'normal']);
  beads.setAttribute('tone', new THREE.BufferAttribute(new Float32Array(kinds.bead.flatMap(({ mesh: { geometry, material: { color, emissiveIntensity } } }) => Array.from({ length: geometry.attributes.position.count }, () => [color.r, color.g, color.b, emissiveIntensity]).flat())), 4));
  add(beads, own.bead, kinds.bead[0].mesh);

  for (const { mesh } of [...kinds.fabric, ...[...groups.values()].flat()]) mesh.removeFromParent();
  for (const { mesh } of kinds.bead) mesh.visible = false; // Their places still move the beads in the shared mesh.
  everything.splice(0, everything.length, ...meshes);
  const steep = new THREE.Matrix3();
  return {
    meshes,
    /** Draws a part of the hairs, from 0 to 1. */
    thin(share) { coat.g.instanceCount = Math.round(coat.all * share); },
    /** Takes the shadow of the body off the lower back of a piece. `much` runs from 0 to 1. */
    free(node, much) { free.array[movers.indexOf(node)] = much; },
    /** Takes the places of all pieces from the scene. `shown` says whether a node can be seen. */
    follow(shown) {
      movers.forEach((node, i) => {
        if (!shown(node)) return void matrices.array[i].copy(NOTHING);
        matrices.array[i].copy(node.matrixWorld);
        turns.array[i].setFromMatrix3(steep.getNormalMatrix(node.matrixWorld));
      });
    }
  };
}
