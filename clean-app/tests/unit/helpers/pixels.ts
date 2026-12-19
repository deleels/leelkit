import { nodeKernel } from '../../../scripts/bench/node-codecs';

// Pixel work for fixtures and checks, done by the same module the engine uses.

export interface Raster { data: Uint8Array; width: number; height: number; channels: 1 | 3 | 4 }

export function downscale(img: Raster, width: number, height: number): Raster {
  const k = nodeKernel();
  const data = k.job(() => k.read(k.downscale(k.load(img.data, img.width, img.height, img.channels), width, height)));
  return { data, width, height, channels: img.channels };
}

/** `ycck` writes CMYK the way Adobe software does. */
export function encodeJpeg(img: Raster, quality: number, subsample: '420' | '444' = '444', ycck = false): Uint8Array {
  const k = nodeKernel();
  return k.job(() => k.encodeJpeg(k.load(img.data, img.width, img.height, img.channels), quality, subsample, ycck));
}
