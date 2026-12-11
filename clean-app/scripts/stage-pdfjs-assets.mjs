import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcBase = path.join(rootDir, 'node_modules', 'pdfjs-dist');
const destBase = path.join(rootDir, 'public', 'pdfjs');

if (!fs.existsSync(srcBase)) {
  console.error('[stage-pdfjs] Missing node_modules/pdfjs-dist. Run npm install first.');
  process.exit(1);
}

fs.mkdirSync(destBase, { recursive: true });

const workerSrc = path.join(srcBase, 'build', 'pdf.worker.min.mjs');
if (!fs.existsSync(workerSrc)) {
  console.error('[stage-pdfjs] Missing pdf.worker.min.mjs in pdfjs-dist/build.');
  process.exit(1);
}
fs.copyFileSync(workerSrc, path.join(destBase, 'pdf.worker.min.mjs'));

for (const dirName of ['cmaps', 'standard_fonts']) {
  const from = path.join(srcBase, dirName);
  const to = path.join(destBase, dirName);
  if (!fs.existsSync(from)) {
    console.error(`[stage-pdfjs] Missing ${dirName}/ in pdfjs-dist.`);
    process.exit(1);
  }
  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(from, to, { recursive: true });
}

const wasmFrom = path.join(srcBase, 'wasm');
const wasmTo = path.join(destBase, 'wasm');
fs.rmSync(wasmTo, { recursive: true, force: true });
if (fs.existsSync(wasmFrom)) {
  fs.cpSync(wasmFrom, wasmTo, { recursive: true });
} else {
  fs.mkdirSync(wasmTo, { recursive: true });
}

console.log('[stage-pdfjs] Staged pdf.worker.min.mjs, cmaps/, standard_fonts/, and wasm/ into public/pdfjs/.');
