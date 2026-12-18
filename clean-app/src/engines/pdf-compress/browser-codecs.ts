import encodeJpegWasm, { init as initEncoder } from '@jsquash/jpeg/encode';
import decodeJpegWasm, { init as initDecoder } from '@jsquash/jpeg/decode';
import initOxipng, { optimise } from '@jsquash/oxipng/codec/pkg/squoosh_oxipng.js';
import encoderUrl from '@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm?url';
import decoderUrl from '@jsquash/jpeg/codec/dec/mozjpeg_dec.wasm?url';
import oxipngUrl from '@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm?url';
import harfbuzzUrl from 'harfbuzzjs/dist/harfbuzz-subset.wasm?url';
import { CODEC_LOAD_ERROR, makeCodecs, type Codecs } from './codecs';

// Browser codecs. Each WASM file downloads on first use. A download that stops sending
// data is cancelled and retried, so a stalled connection cannot leave a job waiting forever.

// mozjpeg prints a warning for every trial encode at low quality.
// The package's types leave out the options argument of init().
const initQuietEncoder = initEncoder as (wasm: WebAssembly.Module, options: object) => Promise<void>;

const IDLE_MS = 10_000;
const ATTEMPTS = 3;

async function downloadOnce(url: string): Promise<Uint8Array<ArrayBuffer>> {
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Raced against the download because a stalled service worker may ignore the abort signal.
  let stalled: (err: Error) => void = () => {};
  const stall = new Promise<never>((_, reject) => { stalled = reject; });
  stall.catch(() => {});
  const touch = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { stalled(new Error('The download stopped.')); abort.abort(); }, IDLE_MS);
  };
  const read = async () => {
    const res = await fetch(url, { signal: abort.signal });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    const chunks: Uint8Array[] = [];
    let total = 0;
    const reader = res.body.getReader();
    for (;;) {
      touch();
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
    }
    const out = new Uint8Array(total);
    let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  };
  touch();
  try {
    return await Promise.race([read(), stall]);
  } finally {
    clearTimeout(timer);
  }
}

async function loadWasm(url: string): Promise<WebAssembly.Module> {
  let last: unknown;
  for (let i = 0; i < ATTEMPTS; i++) {
    try { return await WebAssembly.compile(await downloadOnce(url)); } catch (err) { last = err; }
  }
  const error = new Error(`Part of the compressor could not be downloaded (${last instanceof Error ? last.message : last}). Check your connection and try again.`);
  error.name = CODEC_LOAD_ERROR;
  throw error;
}

/** Runs the loader once and shares its result or failure, so later images do not wait for the retries again. */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let cached: Promise<T> | null = null;
  return () => (cached ??= load());
}

export function browserCodecs(): Codecs {
  const encoder = once(async () => initQuietEncoder(await loadWasm(encoderUrl), { printErr: () => {} }));
  const decoder = once(async () => initDecoder(await loadWasm(decoderUrl)));
  // The single-threaded build: the threaded one needs cross-origin isolation, which GitHub Pages lacks.
  const oxipng = once(async () => initOxipng(await loadWasm(oxipngUrl)));
  return makeCodecs({
    jpegEncode: async (data, opts) => { await encoder(); return encodeJpegWasm(data, opts); },
    loadJpegDecoder: decoder,
    jpegDecode: (data) => decodeJpegWasm(data),
    oxipng: async (data, opts) => { await oxipng(); return optimise(new Uint8Array(data), opts.level, false, false).buffer as ArrayBuffer; },
    harfbuzzWasm: async () => (await WebAssembly.instantiate(await loadWasm(harfbuzzUrl), {})).exports
  });
}
