// The colour of a stitch or a hair never changes, and working it out takes most of the time of a point. So every colour is
// painted once, into one pixel of a small picture, and a point only looks it up.
import * as THREE from 'three/webgpu';
import { attribute, float, instanceIndex, int, ivec2, textureLoad, varying, vec2, vec4 } from 'three/tsl';

const WIDE = 1024;

/** Where the colours of one kind of yarn end up. `read` gives the colour to a point of the yarn. */
export function dyeBath() {
  const empty = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  empty.needsUpdate = true;
  const read = textureLoad(empty, ivec2(int(instanceIndex).mod(WIDE), int(instanceIndex).div(WIDE)));
  return { read: varying(read.rgb), bath: read, empty };
}

/** Paints the colours of all stitches or hairs of a mesh. Its material says how in `userData`. Returns the step that gives the picture back. */
export async function dip(renderer, mesh) {
  const { geometry, material: { userData: { paint, bath } } } = mesh;
  const count = geometry.instanceCount;
  const high = Math.ceil(count / WIDE);
  const target = new THREE.RenderTarget(WIDE, high, { depthBuffer: false, type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const dots = new THREE.InstancedBufferGeometry();
  dots.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3));
  dots.setIndex([0, 1, 2, 2, 1, 3]);
  for (const [name, values] of Object.entries(geometry.attributes)) if (name !== 'position') dots.setAttribute(name, values);
  dots.instanceCount = count;
  const brush = new THREE.MeshBasicNodeMaterial({ fog: false, blending: THREE.NoBlending, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  const cell = vec2(float(int(instanceIndex).mod(WIDE)), float(int(instanceIndex).div(WIDE))).add(attribute('position', 'vec3').xy).div(vec2(WIDE, high)).mul(2).sub(1);
  brush.vertexNode = vec4(cell.x, cell.y.negate(), 0.5, 1);
  brush.fragmentNode = vec4(varying(paint), 1);
  const board = new THREE.Scene();
  board.add(Object.assign(new THREE.Mesh(dots, brush), { frustumCulled: false }));
  const eye = new THREE.OrthographicCamera();
  renderer.setRenderTarget(target);
  const ready = renderer.compileAsync(board, eye);
  renderer.setRenderTarget(null);
  await ready;
  renderer.setRenderTarget(target);
  renderer.render(board, eye);
  renderer.setRenderTarget(null);
  bath.value = target.texture;
  brush.dispose();
  return () => target.dispose();
}
