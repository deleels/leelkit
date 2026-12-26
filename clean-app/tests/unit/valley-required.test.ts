import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, it } from 'vitest';

const appDir = path.resolve(__dirname, '../..');
const SCRIPTS = ['require-check.mjs', 'test-valley.mjs', 'valley-files.mjs', 'tree-hash.mjs', 'free-port.mjs', 'bench/check/stamp.mjs'];
const PASSED = { expected: 4, unexpected: 0, flaky: 0, skipped: 0 };
const FAKE_PLAYWRIGHT = `
const fs = require('node:fs');
const { exit, stats, during } = JSON.parse(process.env.FAKE);
fs.writeFileSync('node_modules/seen.json', JSON.stringify({ args: process.argv.slice(2), port: process.env.VALLEY_PORT }));
if (process.env.PLAYWRIGHT_JSON_OUTPUT_FILE && stats) fs.writeFileSync(process.env.PLAYWRIGHT_JSON_OUTPUT_FILE, JSON.stringify({ stats }));
if (during) fs.writeFileSync(during, 'changed during the run');
process.exit(exit);
`;
const lock = (three: string, vite: string, react: string) => JSON.stringify({ packages: { 'node_modules/three': { version: three }, 'node_modules/vite': { version: vite }, 'node_modules/react': { version: react } } });

let template = '';
const copies: string[] = [];

function run(command: string, args: string[], cwd: string, input: string | null = null, env: NodeJS.ProcessEnv = process.env) {
  return new Promise<{ status: number | null; stdout: string; stderr: string }>((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, stdio: [input === null ? 'ignore' : 'pipe', 'pipe', 'pipe'] });
    let [stdout, stderr] = ['', ''];
    child.stdout?.on('data', (chunk) => { stdout += chunk; });
    child.stderr?.on('data', (chunk) => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', (status) => resolve({ status, stdout, stderr }));
    child.stdin?.end(input);
  });
}

function project(folder: string) {
  const app = path.join(folder, 'clean-app');
  const environment = (extra: Record<string, string> = {}) => ({ ...process.env, VALLEY_URL: '', ...extra });
  const write = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(app, file)), { recursive: true });
    fs.writeFileSync(path.join(app, file), text);
  };
  return {
    app,
    write,
    git: (...args: string[]) => run('git', ['-c', 'user.name=t', '-c', 'user.email=t', '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', ...args], folder),
    async stop() {
      const { status, stderr } = await run(process.execPath, ['scripts/require-check.mjs'], app, '{}', environment());
      return { status, asksValley: stderr.includes('3D home page'), asksCompression: stderr.includes('"npm run test:compress"'), others: stderr.includes('--grep-invert "@alone"'), alone: stderr.includes('--grep "@alone"') };
    },
    runValley: (args: string[] = [], result: object = {}, env: Record<string, string> = {}) =>
      run(process.execPath, ['scripts/test-valley.mjs', ...args], app, null, environment({ FAKE: JSON.stringify({ exit: 0, stats: PASSED, ...result }), ...env })),
    async passCheck() {
      const { stdout } = await run(process.execPath, ['--input-type=module', '-e', "import { treeHash } from './scripts/tree-hash.mjs'; process.stdout.write(treeHash());"], app);
      write('node_modules/.leelkit-last-check', stdout);
    },
    async passCompression() {
      const { stdout } = await run(process.execPath, ['--input-type=module', '-e', "import { fingerprint } from './scripts/bench/check/stamp.mjs'; process.stdout.write(fingerprint());"], app);
      write('node_modules/.leelkit-compress-check', stdout);
    }
  };
}

function copy() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'leelkit-stop-'));
  copies.push(folder);
  fs.cpSync(template, folder, { recursive: true });
  return project(folder);
}

beforeAll(async () => {
  template = fs.mkdtempSync(path.join(os.tmpdir(), 'leelkit-stop-'));
  const { write, git } = project(template);
  await git('init', '-q');
  for (const name of SCRIPTS) write(`scripts/${name}`, fs.readFileSync(path.join(appDir, 'scripts', name), 'utf8'));
  write('.gitignore', 'node_modules\n');
  write('package.json', JSON.stringify({ dependencies: { three: '1.0.0', react: '1.0.0' }, devDependencies: { vite: '1.0.0' } }));
  write('package-lock.json', lock('1.0.0', '1.0.0', '1.0.0'));
  write('src/valley/scene.js', "import { still } from '../paint/scenes';\n");
  write('src/paint/scenes.ts', 'export const still = 1;\n');
  write('src/pages/Home.tsx', "import { scene } from '../valley/scene';\n");
  write('src/tools/merge.ts', 'export const merge = 1;\n');
  write('src/assets/valley/wide.bin', 'dots');
  write('studio/valley/wide.bin', 'dots');
  write('tests/valley/touch.spec.ts', 'export {};\n');
  write('node_modules/.package-lock.json', lock('1.0.0', '1.0.0', '1.0.0'));
  write('node_modules/@playwright/test/cli.js', FAKE_PLAYWRIGHT);
  await git('add', '-A');
  await git('commit', '-q', '-m', 'start');
  await git('update-ref', 'refs/remotes/origin/main', 'HEAD');
}, 60_000);

afterAll(() => [template, ...copies].forEach((folder) => fs.rmSync(folder, { recursive: true, force: true })));

describe('an agent may stop only when the 3D home page has passed its own tests', { timeout: 60_000 }, () => {
  it('refuses a changed valley, accepts it after the whole suite, and refuses again after one more byte', async ({ expect }) => {
    const { write, git, stop, runValley, passCheck } = copy();
    write('src/valley/scene.js', 'export const scene = 2;\n');
    await passCheck();
    expect(await stop()).toEqual({ status: 2, asksValley: true, asksCompression: false, others: true, alone: true });
    expect((await runValley()).status).toBe(0);
    expect((await stop()).status).toBe(0);
    await git('add', '-A');
    await git('commit', '-q', '-m', 'the same files, committed');
    expect((await stop()).status).toBe(0);
    write('src/valley/scene.js', 'export const scene = 3;\n');
    await passCheck();
    expect(await stop()).toEqual({ status: 2, asksValley: true, asksCompression: false, others: true, alone: true });
  });

  it('refuses changed compression code until the difficult PDFs have passed', async ({ expect }) => {
    const { write, stop, passCheck, passCompression } = copy();
    write('src/engines/pdf-compress/engine.ts', 'export const engine = 2;\n');
    await passCheck();
    expect(await stop()).toMatchObject({ status: 2, asksValley: false, asksCompression: true });
    await passCompression();
    expect((await stop()).status).toBe(0);
    write('src/engines/pdf-compress/engine.ts', 'export const engine = 3;\n');
    await passCheck();
    expect(await stop()).toMatchObject({ status: 2, asksValley: false, asksCompression: true });
  });

  it('asks for the half that is missing, and accepts two halves of the same files', async ({ expect }) => {
    const { write, stop, runValley, passCheck } = copy();
    write('src/valley/scene.js', 'export const scene = 2;\n');
    await passCheck();
    await runValley(['--grep-invert', '@alone']);
    expect(await stop()).toEqual({ status: 2, asksValley: true, asksCompression: false, others: false, alone: true });
    await runValley(['--grep=@alone']);
    expect((await stop()).status).toBe(0);
  });

  it('does not join halves of different files', async ({ expect }) => {
    const { write, stop, runValley, passCheck } = copy();
    write('src/valley/scene.js', 'export const scene = 2;\n');
    await runValley(['--grep-invert', '@alone']);
    write('src/valley/scene.js', 'export const scene = 3;\n');
    await runValley(['--grep', '@alone']);
    await passCheck();
    expect(await stop()).toEqual({ status: 2, asksValley: true, asksCompression: false, others: true, alone: false });
  });

  it('does not ask for the valley after a change to a tool or another package', async ({ expect }) => {
    const { write, stop, passCheck } = copy();
    write('src/tools/merge.ts', 'export const merge = 2;\n');
    write('package-lock.json', lock('1.0.0', '1.0.0', '2.0.0'));
    expect(await stop()).toMatchObject({ status: 2, asksValley: false });
    await passCheck();
    expect((await stop()).status).toBe(0);
  });

  it.for([
    ['a file the valley imports', 'src/paint/scenes.ts', 'export const still = 2;\n'],
    ['the page that mounts it', 'src/pages/Home.tsx', "import { scene } from '../valley/scene'; scene;\n"],
    ['a baked file', 'src/assets/valley/wide.bin', 'dot'],
    ['a pattern', 'studio/valley/wide.bin', 'dot'],
    ['a new test', 'tests/valley/new.spec.ts', 'export {};\n'],
    ['the version of three', 'package-lock.json', lock('2.0.0', '1.0.0', '1.0.0')],
    ['the version of vite', 'package-lock.json', lock('1.0.0', '2.0.0', '1.0.0')]
  ])('asks for the valley after a change to %s', async ([, file, text], { expect }) => {
    const { write, stop } = copy();
    write(file, text);
    expect(await stop()).toMatchObject({ status: 2, asksValley: true });
  });

  it.for<[string, string[], object, Record<string, string>]>([
    ['another filter', ['--grep', 'sun'], {}, {}],
    ['a filter beside the half', ['--grep', '@alone', 'touch'], {}, {}],
    ['a failure', [], { exit: 1, stats: { ...PASSED, unexpected: 1 } }, {}],
    ['a skipped test', [], { stats: { ...PASSED, skipped: 1 } }, {}],
    ['a test that passed on the second try', [], { stats: { ...PASSED, flaky: 1 } }, {}],
    ['no tests', [], { stats: { ...PASSED, expected: 0 } }, {}],
    ['no report', [], { stats: null }, {}],
    ['a file that changed during the run', [], { during: 'src/valley/scene.js' }, {}],
    ['a server that may show other files', [], {}, { VALLEY_URL: 'http://127.0.0.1:1' }]
  ])('does not count a run with %s', async ([, args, result, env], { expect }) => {
    const { app, write, runValley } = copy();
    write('src/valley/scene.js', 'export const scene = 2;\n');
    await runValley(args, result, env);
    expect(fs.readdirSync(path.join(app, 'node_modules')).filter((name) => name.startsWith('.leelkit-valley'))).toEqual([]);
  });

  it('takes the proof away when the same files fail later, and does not count an old installed three', async ({ expect }) => {
    const { write, stop, runValley, passCheck } = copy();
    write('src/valley/scene.js', 'export const scene = 2;\n');
    await passCheck();
    await runValley();
    await runValley([], { exit: 1 });
    expect((await stop()).status).toBe(2);
    write('node_modules/.package-lock.json', lock('0.9.0', '1.0.0', '1.0.0'));
    await runValley();
    expect((await stop()).status).toBe(2);
  });

  it('refuses test.only and starts its own server on a free port', async ({ expect }) => {
    const { app, runValley } = copy();
    await runValley();
    const { args, port } = JSON.parse(fs.readFileSync(path.join(app, 'node_modules/seen.json'), 'utf8'));
    expect(args).toContain('--forbid-only');
    expect(Number(port)).toBeGreaterThan(0);
    expect(['4179', '4180', '5197', '5199']).not.toContain(port);
  });
});
