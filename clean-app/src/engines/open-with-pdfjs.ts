import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist';
import { resolveAssetUrl } from '../utils/assets';

export function openWithPdfJs(pdfBytes: Uint8Array, options: { password?: string; disableFontFace?: boolean } = {}) {
  if (typeof Worker !== 'undefined') GlobalWorkerOptions.workerSrc = resolveAssetUrl('/pdfjs/pdf.worker.min.mjs');
  const params = {
    ...options,
    data: pdfBytes.slice(0),
    cMapUrl: resolveAssetUrl('/pdfjs/cmaps/'),
    cMapPacked: true,
    standardFontDataUrl: resolveAssetUrl('/pdfjs/standard_fonts/'),
    wasmUrl: resolveAssetUrl('/pdfjs/wasm/'),
    isImageDecoderSupported: false
  };
  return getDocument(params);
}
