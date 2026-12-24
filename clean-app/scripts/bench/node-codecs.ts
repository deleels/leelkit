// Node codec loader for tests and the benchmark: same WASM codecs as the browser, read from
// disk instead of fetched.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { setCodecLoader } from '../../src/engines/pdf-compress/codecs';
import { Kernel } from '../../src/engines/pdf-compress/native/kernel';

const require = createRequire(import.meta.url);
const compile = (path: string) => new WebAssembly.Module(readFileSync(path));

let kernel: Kernel | null = null;
export const nodeKernelModule = () => compile(`${import.meta.dirname}/../../src/engines/pdf-compress/native/kernel.wasm`);
export const nodeKernel = (): Kernel => (kernel ??= new Kernel(nodeKernelModule()));

export function installNodeCodecs(): void {
  setCodecLoader(async () => ({
    kernel: async () => nodeKernel(),
    harfbuzz: async () => (await WebAssembly.instantiate(compile(require.resolve('harfbuzzjs/dist/harfbuzz-subset.wasm')), {})).exports
  }));
}
