export interface JpegPlanes {
  width: number;
  height: number;
  planes: Uint8Array[];
  adobe: { transformCode: number } | null;
  jfif: boolean;
}
export function decodeJpegPlanes(bytes: Uint8Array, maxMegapixels?: number): JpegPlanes;
