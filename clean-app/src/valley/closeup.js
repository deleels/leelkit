// The canvas itself has no edge smoothing, because the pictures already have soft edges. What is drawn stitch by
// stitch goes to a smoothed target first: the animals to a small one, or the whole valley to one the size of the canvas.
import * as THREE from 'three/webgpu';
import { max, positionGeometry, screenCoordinate, sRGBTransferOETF, texture, uniform, uv, vec4 } from 'three/tsl';

/** The layer the animals are on while the rest is pictured */
export const HERD = 1;

/**
 * @param camera  the visitor's camera
 * @param edges   gives the sides of its view at a distance of 1, as { l, r, t, b }
 */
export function createCloseup({ renderer, camera, edges }) {
  const target = (width, height) => {
    const made = new THREE.RenderTarget(width, height, { samples: 4 });
    made.texture.colorSpace = THREE.SRGBColorSpace;
    return made;
  };
  const size = new THREE.Vector2();
  const corners = Array.from({ length: 8 }, () => new THREE.Vector3());
  const spot = new THREE.Vector3();
  const lens = new THREE.PerspectiveCamera();
  lens.layers.set(HERD);
  const crop = { l: -1, r: 1, t: 1, b: -1 };
  lens.updateProjectionMatrix = function () {
    Object.assign(this, { near: 1, far: 260 });
    this.projectionMatrix.makePerspective(crop.l, crop.r, crop.t, crop.b, 1, 260, this.coordinateSystem, this.reversedDepth);
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  };

  /** Where the animals are on the canvas, in pixels from the top left. */
  function place() {
    const { l, r, t, b } = edges();
    const at = { l: Infinity, r: -Infinity, t: Infinity, b: -Infinity };
    for (const c of corners) {
      spot.copy(c).sub(camera.position);
      const x = ((spot.x / -spot.z - l) / (r - l)) * size.x;
      const y = ((t - spot.y / -spot.z) / (t - b)) * size.y;
      Object.assign(at, { l: Math.min(at.l, x), r: Math.max(at.r, x), t: Math.min(at.t, y), b: Math.max(at.b, y) });
    }
    return at;
  }

  let herd = null;
  let whole = null;
  const corner = uniform(new THREE.Vector2());
  const extent = uniform(new THREE.Vector2(8, 8));
  const canvas = uniform(new THREE.Vector2(8, 8));
  const material = new THREE.MeshBasicNodeMaterial({
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    fog: false, depthTest: false, depthWrite: false
  });
  const across = positionGeometry.xy.add(0.5).mul(extent).add(corner).div(canvas);
  material.vertexNode = vec4(across.x.mul(2).sub(1), across.y.mul(-2).add(1), 0.5, 1);
  material.side = THREE.DoubleSide;
  const seen = texture(new THREE.Texture(), screenCoordinate.sub(corner).div(extent));
  material.colorNode = vec4(sRGBTransferOETF(seen.rgb.div(max(seen.a, 0.004))).mul(seen.a), seen.a);
  /** Shows the animals on the canvas, pixel for pixel. */
  const card = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
  card.frustumCulled = false;
  card.renderOrder = -35;

  const flat = new THREE.MeshBasicNodeMaterial({ fog: false, depthTest: false, depthWrite: false });
  const all = texture(new THREE.Texture(), uv());
  flat.colorNode = vec4(sRGBTransferOETF(all.rgb), 1);
  const sheet = new THREE.QuadMesh(flat);

  return {
    card,
    /** Makes room for the animals. `box` holds every place they can reach, `sway` how far the eye can move. */
    fit(box, sway) {
      renderer.getDrawingBufferSize(size);
      corners.forEach((c, i) => c.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
      const [x, y, z] = camera.position.toArray();
      let [w, h] = [0, 0];
      for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1], [0, 0]]) {
        camera.position.set(a * sway[0], y + b * sway[1], z);
        const at = place();
        [w, h] = [Math.max(w, at.r - at.l), Math.max(h, at.b - at.t)];
      }
      camera.position.set(x, y, z);
      herd?.dispose();
      herd = target(Math.ceil(w) + 2, Math.ceil(h) + 2);
      seen.value = herd.texture;
      extent.value.set(herd.width, herd.height);
      canvas.value.copy(size);
    },
    /** Draws the animals by themselves. */
    drawHerd(scene) {
      const at = place();
      const { l, r, t, b } = edges();
      const [x, y] = [Math.floor(at.l), Math.floor(at.t)];
      corner.value.set(x, y);
      const [px, py] = [(r - l) / size.x, (t - b) / size.y];
      Object.assign(crop, { l: l + x * px, r: l + (x + herd.width) * px, t: t - y * py, b: t - (y + herd.height) * py });
      lens.position.copy(camera.position);
      lens.updateProjectionMatrix();
      lens.updateMatrixWorld();
      renderer.setRenderTarget(herd);
      renderer.render(scene, lens);
      renderer.setRenderTarget(null);
    },
    /** The target for real stitches everywhere. It exists only while it is needed. */
    whole() {
      renderer.getDrawingBufferSize(size);
      if (whole?.width !== size.x || whole.height !== size.y) {
        whole?.dispose();
        whole = target(size.x, size.y);
        all.value = whole.texture;
      }
      return whole;
    },
    /** Puts that target on the canvas. */
    show() {
      sheet.render(renderer);
    },
    forget() {
      whole?.dispose();
      whole = null;
    },
    size: () => [herd, whole].reduce((n, t) => n + (t ? t.width * t.height * 36 : 0), 0),
    dispose() {
      herd?.dispose();
      whole?.dispose();
      card.geometry.dispose();
      material.dispose();
      flat.dispose();
    }
  };
}
