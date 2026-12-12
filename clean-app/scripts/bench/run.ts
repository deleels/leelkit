// Benchmark runner: compresses every corpus PDF at each level with the same engine the app
// uses, scores the output (scripts/bench/score.py), and writes a JSON + Markdown report.
// Usage: npx vite-node scripts/bench/run.ts <corpus-dir> <out-dir> [levels] [file-filter]
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { installNodeCodecs } from './node-codecs';
import { compressDocument, type CompressLevel } from '../../src/engines/pdf-compress/engine';
import type { PageRenderer } from '../../src/engines/pdf-compress/images';

installNodeCodecs();

// iLovePDF reference sizes in KB (Recommended, Extreme, Less), from the user's run.
const ILOVE: Record<string, [number, number, number]> = {
  '01': [365, 154, 5007], '02': [420, 160, 1498], '03': [504, 173, 852], '04': [227, 95, 703], '05': [291, 116, 3547],
  '06': [310, 135, 5911], '07': [1052, 244, 12872], '08': [1286, 391, 14999], '09': [1224, 411, 8180], '10': [334, 93, 130],
  '11': [598, 198, 1636], '12': [1.6, 1.6, 1.6], '13': [119, 119, 119], '14': [89, 89, 89], '15': [17, 17, 17],
  '16': [739, 739, 739], '17': [136, 104, 245], '18': [969, 365, 3941], '19': [331, 129, 3157], '20': [60, 32, 329],
  '21': [123, 85, 153], '22': [3121, 1004, 6391], '23': [210, 99, 810], '24': [1.1, 1.1, 1.1]
};

/** Dev-only renderer for images no codec here decodes: poppler's pdftoppm. */
const popplerRenderer: PageRenderer = async (pdf, quality) => {
  const dir = mkdtempSync(join(tmpdir(), 'bench-render-'));
  try {
    writeFileSync(join(dir, 'in.pdf'), pdf);
    execFileSync('pdftoppm', ['-r', '72', '-jpeg', '-jpegopt', `quality=${Math.round(quality * 100)}`, join(dir, 'in.pdf'), join(dir, 'p')]);
    return readdirSync(dir).filter((f) => f.endsWith('.jpg')).sort().map((f) => new Uint8Array(readFileSync(join(dir, f))));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

const [corpus, outDir, levelArg, filter] = process.argv.slice(2);
const levels = (levelArg ?? 'lossless,recommended,strong').split(',') as CompressLevel[];
mkdirSync(outDir, { recursive: true });
const files = readdirSync(corpus).filter((f) => f.endsWith('.pdf') && (!filter || new RegExp(filter).test(f))).sort();
const results: Array<Record<string, unknown>> = [];
for (const f of files) {
  const src = new Uint8Array(readFileSync(join(corpus, f)));
  for (const level of levels) {
    const t = performance.now();
    let row: Record<string, unknown>;
    try {
      const res = await compressDocument(src, { level, pageRenderer: popplerRenderer });
      const keptOriginal = res.bytes.length >= src.length;
      const out = keptOriginal ? src : res.bytes;
      const outPath = join(outDir, `${f.replace('.pdf', '')}.${level}.pdf`);
      writeFileSync(outPath, out);
      const ms = Math.round(performance.now() - t);
      const score = JSON.parse(execFileSync('python3', [join(import.meta.dirname, 'score.py'), join(corpus, f), outPath]).toString());
      row = { file: f, level, ms, keptOriginal, ...score, images: res.images?.imagesRecompressed, fonts: res.fontsSubset, bilevel: res.bilevelImages };
    } catch (err) {
      row = { file: f, level, error: String(err) };
    }
    results.push(row);
    console.log(JSON.stringify(row));
  }
}
writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 2));

const kb = (b: number) => (b / 1024 < 10 ? (b / 1024).toFixed(1) : Math.round(b / 1024).toString());
const lines = ['| File | Original KB | Level | LeelKit KB | iLovePDF KB | PSNR dB | SSIM | Text | Pages | Time s |', '|---|---|---|---|---|---|---|---|---|---|'];
for (const r of results) {
  if (r.error) { lines.push(`| ${r.file} | | ${r.level} | error | | | | | | |`); continue; }
  const id = String(r.file).slice(0, 2);
  const ref = ILOVE[id];
  const refKb = ref ? (r.level === 'recommended' ? ref[0] : r.level === 'strong' ? ref[1] : ref[2]) : '';
  lines.push(`| ${String(r.file).replace('.pdf', '')} | ${kb(r.orig as number)} | ${r.level} | ${kb(r.out as number)} | ${refKb} | ${r.psnr} | ${r.ssim} | ${r.text_ok ? 'same' : 'CHANGED'} | ${r.pages_ok ? 'ok' : 'WRONG'} | ${((r.ms as number) / 1000).toFixed(1)} |`);
}
writeFileSync(join(outDir, 'results.md'), lines.join('\n') + '\n');
console.log(lines.join('\n'));
