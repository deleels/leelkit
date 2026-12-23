import type { ImageReply, ImageRequest } from '../workers/image.worker';
import type { ImageLevel, ImageTarget } from './image-compress';
import { encodeCanvasToFormat, encodePngWithUpng } from './image-convert';

export type CompressFormat = ImageTarget | 'webp';

export interface CanvasResult { bytes: Uint8Array; mime: string; actualFormat: string }

/** Canvas WebP quality for each level. The kernel has no WebP encoder. */
const WEBP_QUALITY: Record<ImageLevel, number> = { recommended: 0.8, strong: 0.6, lossless: 1 };

let worker: Worker | null = null;
let nextId = 0;
const waiting = new Map<number, { resolve: (r: Extract<ImageReply, { bytes: Uint8Array }>) => void; reject: (e: Error) => void }>();

function failAll(message: string): void {
  worker?.terminate();
  worker = null;
  for (const w of waiting.values()) w.reject(new Error(message));
  waiting.clear();
}

function start(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('../workers/image.worker.ts', import.meta.url), { type: 'module', name: 'image' });
  worker.onmessage = (event: MessageEvent<ImageReply>) => {
    const reply = event.data;
    const job = waiting.get(reply.id);
    waiting.delete(reply.id);
    if ('error' in reply) {
      job?.reject(new Error(reply.error));
      // A new worker downloads the kernel again after a failed download.
      if (waiting.size === 0) failAll(reply.error);
    } else job?.resolve(reply);
  };
  worker.onerror = () => failAll('The image compressor stopped. Try a smaller image.');
  return worker;
}

/** RGB samples of a canvas, and whether any pixel is transparent. */
function readPixels(canvas: HTMLCanvasElement): { rgba: Uint8ClampedArray; rgb: Uint8Array; transparent: boolean } {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const rgb = new Uint8Array(canvas.width * canvas.height * 3);
  let transparent = false;
  for (let i = 0, o = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3];
    if (a !== 255) transparent = true;
    // A JPEG shows transparent pixels over white.
    rgb[o++] = a === 255 ? rgba[i] : Math.round((rgba[i] * a + 255 * (255 - a)) / 255);
    rgb[o++] = a === 255 ? rgba[i + 1] : Math.round((rgba[i + 1] * a + 255 * (255 - a)) / 255);
    rgb[o++] = a === 255 ? rgba[i + 2] : Math.round((rgba[i + 2] * a + 255 * (255 - a)) / 255);
  }
  return { rgba, rgb, transparent };
}

export async function compressCanvas(canvas: HTMLCanvasElement, level: ImageLevel, format: CompressFormat): Promise<CanvasResult> {
  if (format === 'webp') return encodeCanvasToFormat(canvas, { format, quality: WEBP_QUALITY[level] });
  const { rgba, rgb, transparent } = readPixels(canvas);
  if (transparent && format !== 'jpg') {
    const colors = level === 'lossless' ? 0 : level === 'strong' ? 128 : 256;
    return { bytes: encodePngWithUpng(rgba, canvas.width, canvas.height, colors), mime: 'image/png', actualFormat: 'png' };
  }
  const id = nextId++;
  const out = await new Promise<Extract<ImageReply, { bytes: Uint8Array }>>((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    start().postMessage({ id, rgb, w: canvas.width, h: canvas.height, level, target: format } satisfies ImageRequest, [rgb.buffer]);
  });
  return { bytes: out.bytes, mime: out.format === 'jpg' ? 'image/jpeg' : 'image/png', actualFormat: out.format };
}
