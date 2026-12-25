import type { Kernel } from './native/kernel';

export interface Codecs {
  kernel(): Promise<Kernel>;
  harfbuzz(): Promise<WebAssembly.Exports>;
}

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
