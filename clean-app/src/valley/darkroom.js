import * as THREE from 'three/webgpu';
import { attribute, cos, dot, exp, float, floor, Fn, fract, max, mix, sin, smoothstep, sRGBTransferOETF, texture, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';

export const LIVE_FILM = {
  samples: 4, type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace,
  storeMultisampledColorBuffer: false, storeMultisampledDepthBuffer: false, resolveDepthBuffer: false
};

const MOST_PHOTO_PIXELS = 14e6;

export function createDarkroom({ renderer, studio, everything, eyeHeight, sunAt, spread }) {
  const { backend } = renderer;
  const LARGEST = Math.min(8192, backend.device?.limits.maxTextureDimension2D ?? backend.gl.getParameter(backend.gl.MAX_TEXTURE_SIZE));
  let nearest = 1;
  const lens = new THREE.PerspectiveCamera();
  const edges = { l: -1, r: 1, t: 1, b: -1 };
  lens.position.set(0, eyeHeight, 0);
  lens.updateProjectionMatrix = function () {
    Object.assign(this, { near: nearest, far: 260 });
    this.projectionMatrix.makePerspective(...[edges.l, edges.r, edges.t, edges.b].map((v) => v * nearest), nearest, 260, this.coordinateSystem, this.reversedDepth);
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  };

  const hide = new THREE.MeshBasicNodeMaterial({ fog: false, colorWrite: false });
  hide.positionNode = attribute('position', 'vec3');

  const store = (width, height, options = {}) => new THREE.RenderTarget(
    Math.min(LARGEST, Math.max(8, Math.ceil(width))), Math.min(LARGEST, Math.max(8, Math.ceil(height))), options
  );
  const album = (width, height, options) => {
    const target = store(width, height, { depthBuffer: false, ...options });
    renderer.initRenderTarget(target);
    return target;
  };

  const darkroom = new THREE.MeshBasicNodeMaterial({ fog: false, transparent: true, blending: THREE.NoBlending, depthTest: false, depthWrite: false });
  const negative = texture(new THREE.Texture(), uv());
  const print = {
    part: uniform(new THREE.Vector2(1, 1)),
    grain: uniform(new THREE.Vector2()),
    size: uniform(new THREE.Vector2(8, 8)),
    from: uniform(new THREE.Vector2()),
    span: uniform(new THREE.Vector2()),
    hair: uniform(4),
    glow: uniform(1),
    dusk: uniform(1)
  };
  darkroom.colorNode = Fn(() => {
    const here = uv();
    const px = here.mul(print.size).add(print.grain);
    const look = (offset) => negative.sample(here.add(offset.div(print.size)).mul(print.part));
    const seen = look(vec2(0)).toVar();
    const inward = vec2(0).toVar();
    for (let i = 0; i < 8; i++) {
      const [x, y] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
      inward.addAssign(vec2(x, y).mul(look(vec2(x, y).mul(print.hair.mul(0.7))).a));
    }
    const wave = sin(px.x.mul(0.31).add(sin(px.y.mul(0.23)).mul(2.1))).add(sin(px.y.mul(0.37).add(sin(px.x.mul(0.19)).mul(2.6)))).mul(0.24);
    const aim = inward.add(vec2(0.0001, 0.0002)).normalize();
    const [c, s] = [cos(wave), sin(wave)];
    const along = vec2(aim.x.mul(c).sub(aim.y.mul(s)), aim.x.mul(s).add(aim.y.mul(c))).toVar();
    const speck = (p) => fract(fract(dot(floor(p), vec2(0.06711056, 0.00583715))).mul(52.9829189).add(sin(dot(floor(p), vec2(12.99, 78.23))).mul(437.58)));
    const smear = float(0).toVar();
    for (let i = -3; i <= 3; i++) smear.addAssign(speck(px.mul(1.35).add(along.mul(i * 1.1))));
    const hair = smear.div(7).sub(0.5).mul(9).toVar();
    const halo = vec4(0).toVar();
    [[0.25, 0.62], [0.5, 0.4], [0.75, 0.22], [1, 0.1]].forEach(([reach, dense]) => {
      const root = look(along.mul(print.hair.mul(reach)));
      halo.assign(max(halo, root.mul(smoothstep(-1.5, 1.6, hair).mul(dense))));
    });
    const toSun = vec2(...sunAt).sub(print.from.add(here.mul(print.span))).mul(vec2(1, -1)).normalize();
    const back = dot(along.negate(), toSun).mul(0.5).add(0.5).mul(0.55);
    halo.rgb.assign(mix(halo.rgb.mul(1.12), vec3(1, 0.72, 0.42).mul(halo.a), back.mul(print.glow)));
    const whole = seen.add(halo.mul(float(1).sub(seen.a))).toVar();
    const at = print.from.add(vec2(here.x, here.y).mul(print.span));
    const aside = at.sub(vec2(...sunAt)).mul(vec2(1, 0.8)).length().div(spread);
    const shade = smoothstep(0.3, 1.45, aside).mul(print.dusk);
    const light = whole.rgb.mul(mix(vec3(1.1, 1.05, 0.98), vec3(0.6, 0.5, 0.72), shade));
    const flare = vec3(1, 0.47, 0.13).mul(exp(aside.mul(aside).mul(-5.5))).mul(0.2).mul(print.glow).mul(whole.a);
    const lit = light.add(flare).div(max(whole.a, 0.004));
    return vec4(sRGBTransferOETF(lit.clamp(0, 1)).mul(whole.a), whole.a);
  })();
  const printer = new THREE.QuadMesh(darkroom);

  function paste(shown, bounds, swap, to, { x, y, width, height }, { hair = 0, glow = 1, dusk = 1, lit = bounds }) {
    const twice = Math.max(width, height) * 2 <= LARGEST && width * height * 4 <= MOST_PHOTO_PIXELS;
    const size = twice ? 2 : 1;
    const shot = store(width * size, height * size, { samples: 4, type: THREE.HalfFloatType });
    photograph(shot, shown, bounds, swap);
    develop(shot, to, { x, y, width, height }, bounds, { hair, glow, dusk, lit });
    shot.dispose();
  }

  function develop(shot, to, { x, y, width, height, part = [1, 1], grain = [0, 0] }, bounds, { hair, glow, dusk, lit = bounds }) {
    negative.value = shot.texture;
    print.part.value.set(...part);
    print.size.value.set(width, height);
    print.grain.value.set(...grain);
    print.from.value.set(lit.l, lit.t);
    print.span.value.set(bounds.r - bounds.l, bounds.b - bounds.t);
    Object.assign(print.hair, { value: hair });
    Object.assign(print.glow, { value: glow });
    Object.assign(print.dusk, { value: dusk });
    to.viewport.set(x, y, width, height);
    const { autoClear } = renderer;
    renderer.autoClear = false;
    renderer.setRenderTarget(to);
    printer.render(renderer);
    renderer.setRenderTarget(null);
    renderer.autoClear = autoClear;
  }

  function photograph(target, shown, bounds, swap, eye = null, close = 1) {
    nearest = close;
    lens.position.set(eye?.x ?? 0, eyeHeight + (eye?.y ?? 0), 0);
    Object.assign(edges, bounds);
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld();
    const wanted = new Set(shown);
    for (const m of everything) m.visible = wanted.has(m);
    const own = swap ? shown.map((m) => [m, m.material]) : [];
    for (const [m] of own) m.material = swap(m) ?? m.material;
    const clear = renderer.getClearColor(new THREE.Color());
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(target);
    renderer.render(studio, lens);
    renderer.setRenderTarget(null);
    renderer.setClearColor(clear, 1);
    for (const [m, material] of own) m.material = material;
  }

  return { LARGEST, store, album, paste, develop, photograph, hide, dispose: () => [hide, darkroom].forEach((m) => m.dispose()) };
}
