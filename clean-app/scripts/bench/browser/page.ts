import * as pdfjs from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { runCompression, warmCompression } from '../../../src/engines/pdf-compress/client';
import type { CompressLevel } from '../../../src/engines/pdf-compress/levels';

// Page side of the browser benchmark. It runs the engine the way the app does (workers and
// WASM from a production build) and scores the result by rendering both files with pdf.js.

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const kept = new Map<string, Uint8Array>();

async function load(name: string): Promise<Uint8Array> {
  let bytes = kept.get(name);
  if (!bytes) {
    bytes = new Uint8Array(await (await fetch(`/corpus/${encodeURIComponent(name)}`)).arrayBuffer());
    kept.clear();
    kept.set(name, bytes);
  }
  return bytes;
}

async function renderPage(doc: pdfjs.PDFDocumentProxy, index: number): Promise<ImageData> {
  const page = await doc.getPage(index);
  const viewport = page.getViewport({ scale: 100 / 72 });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  await page.render({ canvasContext: ctx, viewport }).promise;
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

async function textOf(doc: pdfjs.PDFDocumentProxy, index: number): Promise<string> {
  const content = await (await doc.getPage(index)).getTextContent();
  return content.items.map((i) => ('str' in i ? i.str : '')).join('');
}

/** Lowest PSNR over the first, middle and last page at 100 DPI, and whether text and page count match. */
async function score(a: Uint8Array, b: Uint8Array) {
  const [da, db] = await Promise.all([a, b].map((d) => pdfjs.getDocument({ data: d.slice(), verbosity: 0 }).promise));
  const n = da.numPages;
  let psnr = 99;
  let text = true;
  if (n === db.numPages) {
    for (const p of new Set([1, Math.ceil(n / 2), n])) {
      const ia = await renderPage(da, p);
      const ib = await renderPage(db, p);
      let se = 0;
      for (let i = 0; i < ia.data.length; i++) { const d = ia.data[i] - ib.data[i]; se += d * d; }
      if (se) psnr = Math.min(psnr, 10 * Math.log10((255 * 255 * ia.data.length * 0.75) / se));
      if ((await textOf(da, p)) !== (await textOf(db, p))) text = false;
    }
  }
  const pages = n === db.numPages;
  await Promise.all([da.destroy(), db.destroy()]);
  return { psnr: Math.round(psnr * 100) / 100, text, pages };
}

async function run(name: string, level: CompressLevel, withScore: boolean) {
  const src = await load(name);
  const stages: Record<string, number> = {};
  let stage = 'start';
  const t0 = performance.now();
  let at = t0;
  const mark = (next: string) => {
    const now = performance.now();
    stages[stage] = Math.round((stages[stage] ?? 0) + now - at);
    at = now;
    stage = next;
  };
  const res = await runCompression(src, { level }, { onProgress: (s) => { if (s !== stage) mark(s); } });
  mark('end');
  const ms = Math.round(performance.now() - t0);
  const out = res.bytes.length < src.length ? res.bytes : src;
  return { file: name, level, ms, stages, orig: src.length, out: out.length, ...(withScore ? await score(src, out) : {}) };
}

// The app does this when the Compress page opens.
warmCompression();

Object.assign(window, { benchRun: run, benchReady: true });
