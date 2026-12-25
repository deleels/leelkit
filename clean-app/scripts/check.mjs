import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import { writeProofPage } from './proof-page.mjs';
import { appDir, stampFile, treeHash } from './tree-hash.mjs';

const failed = [];

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(String(port)));
    });
  });
}

const env = { ...process.env, LEELKIT_PORT: process.env.LEELKIT_PORT ?? await freePort() };

function run(script) {
  const start = Date.now();
  return new Promise((resolve) => {
    const child = spawn(`npm run --silent ${script}`, { cwd: appDir, env, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const output = [];
    child.stdout.on('data', (chunk) => output.push(chunk));
    child.stderr.on('data', (chunk) => output.push(chunk));
    child.on('close', (code) => {
      const ok = code === 0;
      console.log(`${ok ? 'PASS' : 'FAIL'} ${script} (${Math.round((Date.now() - start) / 1000)} s)`);
      if (!ok) {
        failed.push(script);
        console.log(Buffer.concat(output).toString('utf8'));
      }
      resolve(ok);
    });
  });
}

const before = treeHash();
const staged = await run('stage:pdfjs');
const [web, ext] = await Promise.all([
  staged && run('bundle:web'),
  staged && run('bundle:ext'),
  run('check:types'),
  run('check:rules'),
  run('check:lint'),
  run('check:catalog'),
  run('check:i18n')
]);
await run('test:unit');
await run('check:compress');
if (web && ext) await run('test:e2e');
else console.log('SKIP test:e2e, because a build failed');

const page = writeProofPage();
if (page) console.log(`Pictures of every tool: ${page}`);

if (failed.length > 0) {
  console.error(`[check] Failed: ${failed.join(', ')}`);
  process.exit(1);
}
if (treeHash() !== before) {
  console.error('[check] Files changed while the check ran. Run it again.');
  process.exit(1);
}
fs.writeFileSync(stampFile, before);
console.log('[check] Everything passed.');
