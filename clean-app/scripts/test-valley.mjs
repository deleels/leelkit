import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { freePort } from './free-port.mjs';
import { appDir, treeHash } from './tree-hash.mjs';
import { HALVES, halvesNotPassed, installedPackagesMatch, valleyHash } from './valley-files.mjs';

const args = process.argv.slice(2);
const asked = args.join(' ').replace('=', ' ');
const halves = Object.values(HALVES).filter((half) => asked === '' || asked === half.args.join(' '));

function whyNotCounted() {
  if (halves.length === 0) return `Only a run without extra words, or with exactly ${Object.values(HALVES).map((half) => half.args.join(' ')).join(' or ')}, counts.`;
  if (process.env.VALLEY_URL) return 'VALLEY_URL is set, and that server may show other files than the ones in this folder.';
  if (!installedPackagesMatch()) return 'The installed three or vite is not the version in package-lock.json. Run npm ci first.';
  return '';
}

function playwright(extra, env) {
  const cli = path.join(appDir, 'node_modules', '@playwright', 'test', 'cli.js');
  return spawnSync(process.execPath, [cli, 'test', '-c', 'playwright.valley.config.ts', ...args, ...extra], { cwd: appDir, env: { ...process.env, ...env }, stdio: 'inherit' }).status ?? 1;
}

const port = { VALLEY_PORT: await freePort() };
const reason = whyNotCounted();
if (reason) {
  const status = playwright([], port);
  console.log(`[test:valley] This run does not count as proof that the 3D home page works. ${reason}`);
  process.exit(status);
}

for (const { stamp } of halves) fs.rmSync(stamp, { force: true });
const before = valleyHash(treeHash());
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'leelkit-valley-'));
const report = path.join(folder, 'report.json');
const status = playwright(['--forbid-only', '--reporter=list,json'], { ...port, PLAYWRIGHT_JSON_OUTPUT_FILE: report });
const stats = fs.existsSync(report) ? JSON.parse(fs.readFileSync(report, 'utf8')).stats : null;
fs.rmSync(folder, { recursive: true, force: true });

if (status !== 0) process.exit(status);
if (!stats?.expected || stats.unexpected || stats.flaky || stats.skipped) {
  console.error('[test:valley] Not every test ran and passed the first time. Skipped tests do not count.');
  process.exit(1);
}
if (valleyHash(treeHash()) !== before) {
  console.error('[test:valley] Files changed while the tests ran. Run it again.');
  process.exit(1);
}
for (const { stamp } of halves) fs.writeFileSync(stamp, before);
const left = halvesNotPassed(before);
console.log(left.length === 0 ? '[test:valley] Everything passed for these files.' : `[test:valley] This half passed. Still to run: ${left.map((half) => `npm run test:valley -- ${half.args[0]} "${half.args[1]}"`).join(' and ')}`);
