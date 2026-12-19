// Compress benchmark in a real browser, with the workers and WASM files of a production build.
// Usage: node scripts/bench/browser/run.mjs <corpus-dir> <out.json> [--levels=recommended,strong]
//          [--against=dir of an older build] [--filter=regex] [--repeat=1] [--no-score] [--dist=dir] [--no-build] [--channel=chrome]
import { createReadStream, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from '@playwright/test';
import { build } from 'vite';

const args = process.argv.slice(2);
const flag = (name, fallback) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const [corpus, outFile] = args.filter((a) => !a.startsWith('--'));
const dist = resolve(flag('dist', join(tmpdir(), 'leelkit-bench')));
const levels = flag('levels', 'recommended').split(',');
const filter = new RegExp(flag('filter', '.'));
const repeat = Number(flag('repeat', '1'));

if (!args.includes('--no-build')) {
  await build({
    configFile: false, logLevel: 'warn', root: import.meta.dirname, worker: { format: 'es' },
    build: { outDir: dist, emptyOutDir: true, target: 'es2022' }
  });
}

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.pdf': 'application/pdf' };
const open = async (dist) => {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.startsWith('/corpus/') ? join(corpus, path.slice(8)) : join(dist, path === '/' ? 'index.html' : path);
    try {
      const { size } = statSync(file);
      res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'content-length': size, 'cache-control': 'max-age=3600' });
      createReadStream(file).pipe(res);
    } catch {
      res.writeHead(404).end();
    }
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction('window.benchReady');
  // Choosing a file takes a person longer than this.
  await page.waitForTimeout(2000);
  return { server, page };
};

const browser = await chromium.launch({ channel: flag('channel', 'chrome') });
const mine = await open(dist);
// The older build runs each file right after this one, so both meet the same clock speed.
const other = flag('against', '') && await open(resolve(flag('against', '')));

const rows = [];
for (const file of readdirSync(corpus).filter((f) => f.endsWith('.pdf') && filter.test(f)).sort()) {
  for (const level of levels) {
    let row;
    try {
      for (let i = 0; i < repeat; i++) {
        const score = i === repeat - 1 && !args.includes('--no-score');
        const bench = ({ page }, s) => page.evaluate(([f, l, s]) => window.benchRun(f, l, s), [file, level, s]);
        const got = await bench(mine, score);
        const old = other && await bench(other, score);
        if (old) got.old = { ms: Math.min(old.ms, row?.old.ms ?? Infinity), out: old.out, psnr: old.psnr };
        row = { ...got, ...(row && row.ms < got.ms ? { ms: row.ms, stages: row.stages } : {}) };
      }
    } catch (err) {
      row = { file, level, error: String(err) };
    }
    rows.push(row);
    console.log(row.error ? `${file} ${level} ERROR ${row.error}` : `${file.padEnd(44)} ${level.padEnd(11)} ${String(row.ms).padStart(6)} ms ${(row.orig / 1024).toFixed(0).padStart(7)} -> ${(row.out / 1024).toFixed(1).padStart(8)} KB  ${row.psnr ?? ''} dB text=${row.text} pages=${row.pages} ${row.old ? `old ${row.old.ms} ms ${(row.old.out / 1024).toFixed(1)} KB ${row.old.psnr ?? ''} dB, ${(row.old.ms / row.ms).toFixed(1)}x ` : ''}${JSON.stringify(row.stages)}`);
  }
}
if (outFile) writeFileSync(outFile, JSON.stringify(rows, null, 2));
console.log(`total ${rows.reduce((s, r) => s + (r.ms ?? 0), 0)} ms${other ? `, old ${rows.reduce((s, r) => s + (r.old?.ms ?? 0), 0)} ms` : ''}`);
await browser.close();
mine.server.close();
if (other) other.server.close();
