/// <reference lib="webworker" />
import { compressRgb, type ImageLevel, type ImageTarget } from '../engines/image-compress';
import { loadKernelModule } from '../engines/pdf-compress/browser-codecs';
import { Kernel } from '../engines/pdf-compress/native/kernel';

export interface ImageRequest { id: number; rgb: Uint8Array; w: number; h: number; level: ImageLevel; target: ImageTarget }
export type ImageReply = { id: number } & ({ bytes: Uint8Array; format: 'jpg' | 'png' } | { error: string });

const scope = self as unknown as DedicatedWorkerGlobalScope;
const kernel = loadKernelModule().then((m) => new Kernel(m));
kernel.catch(() => undefined);

scope.onmessage = async (event: MessageEvent<ImageRequest>) => {
  const { id, rgb, w, h, level, target } = event.data;
  try {
    const out = compressRgb(await kernel, rgb, w, h, level, target);
    scope.postMessage({ id, ...out } satisfies ImageReply, [out.bytes.buffer]);
  } catch (err) {
    scope.postMessage({ id, error: err instanceof Error ? err.message : String(err) } satisfies ImageReply);
  }
};
