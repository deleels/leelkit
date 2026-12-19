import type { Kernel } from './native/kernel';

// Codec access for the compression engine. The codecs are WASM modules that load on first use
// (see browser-codecs.ts); tests and the Node benchmark install their own loader with
// setCodecLoader().

export interface Codecs {
  /** JPEG, Flate and pixel work. One instance, shared by the jobs of this thread. */
  kernel(): Promise<Kernel>;
  /** Raw harfbuzz-subset.wasm instance exports. */
  harfbuzz(): Promise<WebAssembly.Exports>;
}

/** Name of the error thrown when a codec could not be downloaded. Fails the job instead of one image. */
export const CODEC_LOAD_ERROR = 'CodecLoadError';

export type CodecLoader = () => Promise<Codecs>;

let loader: CodecLoader | null = null;
let cached: Promise<Codecs> | null = null;

export function setCodecLoader(next: CodecLoader): void {
  loader = next;
  cached = null;
}

export function getCodecs(): Promise<Codecs> {
  if (!cached) {
    const l = loader ?? browserCodecLoader;
    cached = l().catch((err) => { cached = null; throw err; });
  }
  return cached;
}

const browserCodecLoader: CodecLoader = async () => (await import('./browser-codecs')).browserCodecs();
