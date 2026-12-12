// Decodes every image XObject on the given pages with pdf.js (no canvas needed) and prints
// a hash per image, so two PDFs can be compared for decoded-sample identity.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const [file, ...pageArgs] = process.argv.slice(2);
const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), isEvalSupported: false, useSystemFonts: false, verbosity: 0 }).promise;
const pages = pageArgs.length ? pageArgs.map(Number) : Array.from({ length: doc.numPages }, (_, i) => i + 1);
for (const p of pages) {
  const page = await doc.getPage(p);
  const ops = await page.getOperatorList();
  const out = [];
  for (let i = 0; i < ops.fnArray.length; i++) {
    if (ops.fnArray[i] !== pdfjs.OPS.paintImageXObject && ops.fnArray[i] !== pdfjs.OPS.paintImageMaskXObject) continue;
    const arg = ops.argsArray[i][0];
    const img = typeof arg === 'string' ? await new Promise((r) => page.objs.get(arg, r)) : arg;
    const data = img.data;
    if (!data) { out.push(`${img.width}x${img.height}:bitmap`); continue; }
    // Normalize every pixel format to one gray byte per pixel.
    const n = img.width * img.height;
    const g = new Uint8Array(n);
    if (img.kind === 1) {
      const rowBytes = Math.ceil(img.width / 8);
      for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) g[y * img.width + x] = (data[y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1 ? 255 : 0;
    } else {
      const c = img.kind === 2 ? 3 : 4;
      for (let k = 0; k < n; k++) g[k] = data[k * c];
    }
    out.push(`${img.width}x${img.height}:${createHash('md5').update(g).digest('hex').slice(0, 12)}`);
  }
  console.log(p, out.join(' '));
}
