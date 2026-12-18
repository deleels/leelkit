// Node codec loader for tests and the benchmark: same WASM codecs as the browser,
// loaded from node_modules instead of fetched URLs.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { makeCodecs, setCodecLoader } from '../../src/engines/pdf-compress/codecs';

const require = createRequire(import.meta.url);

function wasm(path: string): WebAssembly.Module {
  return new WebAssembly.Module(readFileSync(require.resolve(path)));
}

export function installNodeCodecs(): void {
  setCodecLoader(async () => {
    const enc = await import('@jsquash/jpeg/encode');
    const dec = await import('@jsquash/jpeg/decode');
    const oxi = await import('@jsquash/oxipng/optimise');
    await (enc.init as (w: WebAssembly.Module, o: object) => Promise<void>)(wasm('@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm'), { printErr: () => {} });
    await dec.init(wasm('@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm'));
    await oxi.init(wasm('@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm'));
    return makeCodecs({
      jpegEncode: (data, opts) => enc.default(data, opts),
      jpegDecode: (data) => dec.default(data),
      oxipng: (data, opts) => oxi.default(data, opts),
      harfbuzzWasm: async () => (await WebAssembly.instantiate(wasm('harfbuzzjs/dist/harfbuzz-subset.wasm'), {})).exports
    });
  });
}
