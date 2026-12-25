import fs from 'node:fs';
import { compressionProblem } from './bench/check/stamp.mjs';
import { git, stampFile, treeHash } from './tree-hash.mjs';
import { halvesNotPassed, valleyHash } from './valley-files.mjs';

const input = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
if (input.stop_hook_active) process.exit(0);

const isApp = (file) => file && !file.endsWith('.md');
const uncommitted = git(['status', '--porcelain', '--untracked-files=all', '--', '.']).split('\n').map((line) => line.trim().replace(/^\S+\s+/, ''));
let committed = [];
let base = 'HEAD';
try {
  committed = git(['diff', '--name-only', 'origin/main...HEAD', '--', '.']).split('\n');
  base = git(['merge-base', 'origin/main', 'HEAD']);
} catch {
  committed = [];
}
if (![...uncommitted, ...committed].some(isApp)) process.exit(0);

const tree = treeHash();
const messages = [];
const passed = fs.existsSync(stampFile) ? fs.readFileSync(stampFile, 'utf8').trim() : '';
if (passed !== tree) messages.push('The app has changes that "npm run check" has not passed yet. Run it in clean-app and fix what fails. It takes about two minutes.');
const compression = compressionProblem();
if (compression) messages.push(compression);

const valley = valleyHash(tree);
if (valley !== valleyHash(git(['rev-parse', `${base}:./`]))) {
  const commands = halvesNotPassed(valley).map(({ args: [flag, tag] }) => `npm run test:valley -- ${flag} "${tag}"`);
  if (commands.length > 0) {
    messages.push(`The 3D home page has changes that its own tests have not passed yet. Run in clean-app, one after the other: ${commands.join(' and ')}. They need a real graphics card and Chrome. The tests with @alone measure real time, so run them when the computer is quiet. Any other change to these files makes both necessary again. If this computer has no graphics card, tell the owner that these tests did not run.`);
  }
}
if (messages.length === 0) process.exit(0);

console.error([...messages, 'If you changed nothing in this session, say so and stop.'].join('\n'));
process.exit(2);
