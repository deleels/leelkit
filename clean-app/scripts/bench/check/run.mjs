import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { appDir } from '../../tree-hash.mjs';
import { corpusFiles } from './corpus.mjs';
import { LEVELS, isAsGood, judge, toLimit } from './judge.mjs';
import { compressStamp, fingerprint } from './stamp.mjs';

const args = process.argv.slice(2);
const has = (name) => args.includes(`--${name}`);
const only = args.find((arg) => arg.startsWith('--only='))?.slice(7);
const small = has('small');
const limitsFile = path.join(import.meta.dirname, 'limits.json');
const fixtures = path.join(appDir, 'tests', 'fixtures', 'compress');
const SECONDS = small ? 60 : 180;
const SLOTS = Math.max(2, Math.min(6, os.availableParallelism() - 1));
const HANGS_BEFORE_STOP = 3;

const before = fingerprint();
const started = Date.now();
const limits = JSON.parse(fs.readFileSync(limitsFile, 'utf8'));
const smallFiles = fs.readdirSync(fixtures).filter((name) => name.endsWith('.pdf')).sort().map((name) => path.join(fixtures, name));
const all = small ? smallFiles : [...smallFiles, ...await corpusFiles(args.find((arg) => !arg.startsWith('--')))];
const files = only ? all.filter((file) => path.basename(file).includes(only)) : all;

const built = fs.mkdtempSync(path.join(appDir, 'node_modules', '.leelkit-bench-'));
const results = fs.mkdtempSync(path.join(os.tmpdir(), 'leelkit-bench-'));
const running = new Set();
const cleanUp = () => {
  for (const child of running) child.kill('SIGKILL');
  for (const folder of [built, results]) fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
};
process.on('exit', cleanUp);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(1));

await build({
  configFile: false, logLevel: 'error', root: appDir, publicDir: false,
  ssr: { noExternal: true, external: ['pdfjs-dist', '@napi-rs/canvas', 'harfbuzzjs'] },
  build: {
    ssr: true, outDir: built, emptyOutDir: false, target: 'node22', minify: false,
    rollupOptions: {
      input: { 'compress-child': path.join(import.meta.dirname, 'compress-child.ts'), 'task-thread': path.join(import.meta.dirname, 'task-thread.ts') },
      output: { entryFileNames: '[name].mjs', chunkFileNames: '[name]-[hash].mjs' }
    }
  }
});

let hangs = 0;
let free = SLOTS;
const waiting = [];
async function runChild(script, childArgs) {
  if (free > 0) free--;
  else await new Promise((resolve) => { waiting.push(resolve); });
  try {
    if (hangs >= HANGS_BEFORE_STOP) return notRun;
    return await startChild(script, childArgs);
  } finally {
    if (waiting.length > 0) waiting.shift()();
    else free++;
  }
}

const notRun = { failure: `It was not run to the end, because ${HANGS_BEFORE_STOP} others did not finish.` };

function startChild(script, childArgs) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script, ...childArgs], { cwd: appDir, stdio: ['ignore', 'pipe', 'pipe'] });
    running.add(child);
    const out = [];
    const errors = [];
    let killed = false;
    const timer = setTimeout(() => { killed = true; child.kill('SIGKILL'); }, SECONDS * 1000);
    child.stdout.on('data', (chunk) => out.push(chunk));
    child.stderr.on('data', (chunk) => errors.push(chunk));
    child.on('close', (code) => {
      clearTimeout(timer);
      running.delete(child);
      if (killed) {
        hangs++;
        if (hangs >= HANGS_BEFORE_STOP) for (const other of running) other.kill('SIGKILL');
        resolve({ failure: `It did not finish in ${SECONDS} seconds and was stopped.` });
      } else if (hangs >= HANGS_BEFORE_STOP) resolve(notRun);
      else if (code !== 0) resolve({ failure: `It stopped with an error. ${Buffer.concat(errors).toString('utf8').trim().slice(-900)}` });
      else resolve(JSON.parse(Buffer.concat(out).toString('utf8').split('\n').at(-1)));
    });
  });
}

const found = {};

async function measure(file, allOutputs) {
  const contents = allOutputs.map((output) => fs.readFileSync(output));
  const sameAs = contents.map((bytes) => contents.findIndex((other) => other.equals(bytes)));
  const outputs = allOutputs.filter((_, index) => sameAs[index] === index);
  const script = path.join(import.meta.dirname, 'measure-child.mjs');
  const step = fs.statSync(file).size > 5_000_000 ? 3 : 10;
  const part = (from) => runChild(script, [from, step, file, ...outputs]);
  const first = await part(1);
  if (first.failure) return first;
  const rest = await Promise.all(Array.from({ length: Math.ceil(first.pages / step) - 1 }, (_, index) => part((index + 1) * step + 1)));
  const parts = [first, ...rest];
  const broken = parts.find((one) => one.failure);
  if (broken) return broken;
  return {
    blank: parts.flatMap((one) => one.blank),
    results: sameAs.map((same) => {
      const scores = parts.map((one) => one.results[outputs.indexOf(allOutputs[same])]);
      const least = (key) => Math.min(...scores.map((score) => score[key]));
      return {
        psnr: least('psnr'), ssim: least('ssim'), region: least('region'),
        worstPage: scores.find((score) => score.region === least('region')).worstPage,
        problems: scores.flatMap((score) => score.problems)
      };
    })
  };
}

async function testFile(file) {
  const name = path.basename(file);
  const start = Date.now();
  const got = {};
  const output = path.join(results, name);
  await Promise.all((small ? [LEVELS] : LEVELS.map((level) => [level])).map(async (levels) => {
    const reply = await runChild(path.join(built, 'compress-child.mjs'), [file, output, ...levels]);
    for (const level of levels) got[level] = { ...(reply.failure ? reply : reply[level]), output: `${output}.${level}.pdf` };
  }));
  const done = LEVELS.filter((level) => got[level].bytes);
  if (done.length > 0) {
    const measured = await measure(file, done.map((level) => got[level].output));
    done.forEach((level, index) => {
      if (measured.failure) got[level].failure = `The pages could not be compared. ${measured.failure}`;
      else if (measured.blank.length > 0) got[level].failure = `The original shows nothing on page ${measured.blank.join(', ')}, so the test proves nothing.`;
      else Object.assign(got[level], measured.results[index]);
    });
  }
  found[name] = got;
  for (const level of LEVELS) {
    const problems = judge(limits[name]?.[level], got[level]);
    const { bytes, psnr, ssim, region } = got[level];
    const numbers = bytes ? `${bytes} bytes, ${psnr} dB, structure ${ssim}, worst area ${region} dB` : got[level].refused ? `refused: ${got[level].refused}` : '';
    console.log(`${problems.length > 0 ? 'FAIL' : 'ok  '} ${name} ${level}  ${numbers}`);
    for (const problem of problems.slice(0, 6)) console.log(`       ${problem}`);
    if (problems.length > 6) console.log(`       ${problems.length - 6} more problems.`);
    got[level].passed = problems.length === 0;
  }
  if (!small) console.log(`     ${name} took ${((Date.now() - start) / 1000).toFixed(1)} s`);
}

const queue = [...files].sort((a, b) => fs.statSync(b).size - fs.statSync(a).size);
await Promise.all(Array.from({ length: SLOTS }, async () => {
  while (queue.length > 0) await testFile(queue.shift());
}));

if (has('record') || has('replace')) {
  for (const [name, levels] of Object.entries(found)) {
    for (const level of LEVELS) {
      const got = levels[level];
      const old = limits[name]?.[level];
      if (got.failure || got.problems?.length > 0) continue;
      if (!old || has('replace') || isAsGood(old, got)) limits[name] = { ...limits[name], [level]: toLimit(got) };
    }
  }
  const sorted = Object.fromEntries(Object.entries(limits).sort(([a], [b]) => (a < b ? -1 : 1)));
  fs.writeFileSync(limitsFile, `${JSON.stringify(sorted, null, 1).replace(/\{\n\s+("(?:bytes|refused)[^}]*?)\n\s+\}/g, (_, inner) => `{ ${inner.replace(/\n\s+/g, ' ')} }`)}\n`);
  console.log('Limits written. Run the command again without --record or --replace to test them.');
  process.exit(0);
}

const failed = Object.values(found).flatMap((levels) => LEVELS.filter((level) => !levels[level].passed)).length;
console.log(`${files.length} files in ${LEVELS.length} levels took ${Math.round((Date.now() - started) / 1000)} s.`);
if (files.length === 0 || failed > 0) {
  console.error(`${failed} results failed. Fix the compression code. Do not loosen a limit without the owner's approval.`);
  process.exit(1);
}
if (small || only) process.exit(0);
if (fingerprint() !== before) {
  console.error('Compression files changed while the test ran. Run it again.');
  process.exit(1);
}
fs.writeFileSync(compressStamp, before);
console.log('Every difficult PDF passed.');
