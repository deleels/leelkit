import { createRequire } from 'node:module';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const assets = path.dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json')).replaceAll('\\', '/');

export const openPdf = (bytes) => pdfjs.getDocument({
  data: new Uint8Array(bytes), isEvalSupported: false, useSystemFonts: false, verbosity: 0,
  standardFontDataUrl: `${assets}/standard_fonts/`, cMapUrl: `${assets}/cmaps/`, cMapPacked: true
}).promise;

export async function drawPage(page, scale) {
  const viewport = page.getViewport({ scale });
  const canvas = createCanvas(Math.max(1, Math.round(viewport.width)), Math.max(1, Math.round(viewport.height)));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  return canvas;
}

export const pixelsOf = (canvas) => ({ width: canvas.width, height: canvas.height, data: Buffer.from(canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.buffer) });

export async function pageText(page) {
  const { items } = await page.getTextContent();
  return items.map((item) => `${item.str ?? ''}${item.hasEOL ? '\n' : ''}`).join('');
}
