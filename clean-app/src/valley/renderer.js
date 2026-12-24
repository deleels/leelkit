// The renderer of three.js with only what the valley uses. THREE.WebGPURenderer also brings every kind of material and
// light, and the WebGL half that a browser with WebGPU never runs. That half is loaded here only when it is needed.
import Renderer from 'three/src/renderers/common/Renderer.js';
import NodeLibrary from 'three/src/renderers/common/nodes/NodeLibrary.js';
import WebGPUBackend from 'three/src/renderers/webgpu/WebGPUBackend.js';
import { DirectionalLight, DirectionalLightNode, HemisphereLight, HemisphereLightNode } from 'three/webgpu';

DirectionalLight.registerNode(DirectionalLightNode);
HemisphereLight.registerNode(HemisphereLightNode);

export class ValleyRenderer extends Renderer {
  constructor(options) {
    super(new WebGPUBackend(options), options);
    this.options = options;
    this.library = new NodeLibrary();
  }

  async init() {
    try {
      return await super.init();
    } catch (error) {
      if (this.backend.isWebGLBackend) throw error;
      const { default: WebGLBackend } = await import('three/src/renderers/webgl-fallback/WebGLBackend.js');
      if (!this.backend.isWebGLBackend) {
        this.backend = new WebGLBackend(this.options);
        this._initPromise = null;
      }
      return super.init();
    }
  }
}
