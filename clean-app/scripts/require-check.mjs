import fs from 'node:fs';
import { compressionProblem } from './bench/check/stamp.mjs';
import { git, stampFile, treeHash } from './tree-hash.mjs';

const input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
if (input.stop_hook_active) process.exit(0);

const isApp = (file) => file && !file.endsWith('.md');
const uncommitted = git(['status', '--porcelain', '--untracked-files=all', '--', '.']).split('\n').map((line) => line.trim().replace(/^\S+\s+/, ''));
let committed = [];
try {
  committed = git(['diff', '--name-only', 'origin/main...HEAD', '--', '.']).split('\n');
} catch {
  committed = [];
}
if (![...uncommitted, ...committed].some(isApp)) process.exit(0);

const passed = fs.existsSync(stampFile) ? fs.readFileSync(stampFile, 'utf8').trim() : '';
const compression = compressionProblem();
if (compression) console.error(compression);
if (passed === treeHash()) process.exit(compression ? 2 : 0);

console.error('The app has changes that "npm run check" has not passed yet. Run it in clean-app and fix what fails. It takes about two minutes. If you changed nothing in this session, say so and stop.');
process.exit(2);
