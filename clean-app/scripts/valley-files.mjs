import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { appDir, git } from './tree-hash.mjs';

const FOLDERS = ['src/valley/', 'src/assets/valley/', 'studio/', 'tests/valley/'];
const FILES = ['index.html', 'src/styles/tokens.css', 'vite.config.ts', 'playwright.valley.config.ts', 'scripts/bake-valley.mjs'];
const PACKAGES = ['three', 'vite'];

const inFolders = (file) => FOLDERS.some((folder) => file.startsWith(folder));

export const HALVES = {
  others: { args: ['--grep-invert', '@alone'], stamp: path.join(appDir, 'node_modules', '.leelkit-valley-others') },
  alone: { args: ['--grep', '@alone'], stamp: path.join(appDir, 'node_modules', '.leelkit-valley-alone') }
};

function relativePaths(tree) {
  let found = '';
  try {
    found = git(['grep', '-I', '-o', '-E', '--full-name', '[^[:alnum:]_./-]\\.\\.?/[[:alnum:]_./-]+', tree, '--', ':/src', ':/studio', ':/tests/valley']);
  } catch {}
  return found.split('\n').filter(Boolean).map((line) => {
    const [, from, ...rest] = line.split(':');
    return { from, to: path.posix.join(path.posix.dirname(from), rest.join(':').slice(1)) };
  });
}

export function valleyFiles(tree) {
  const all = git(['ls-tree', '-r', '-z', '--full-tree', '--name-only', tree]).split('\0').filter(Boolean);
  const wanted = new Set(all.filter((file) => inFolders(file) || FILES.includes(file)));
  for (const { from, to } of relativePaths(tree)) {
    if (inFolders(to) && all.includes(from)) wanted.add(from);
    if (!inFolders(from) || inFolders(to)) continue;
    for (const file of all) if (file === to || file.startsWith(`${to}.`) || file.startsWith(`${to}/index.`)) wanted.add(file);
  }
  return [...wanted].sort();
}

function packageVersions(tree) {
  const read = (file) => git(['cat-file', 'blob', `${tree}:${file}`]);
  const [app, lock] = [read('package.json'), read('package-lock.json')];
  try {
    const { dependencies, devDependencies } = JSON.parse(app);
    const { packages } = JSON.parse(lock);
    const asked = { ...dependencies, ...devDependencies };
    return JSON.stringify(PACKAGES.map((name) => [name, asked[name], packages[`node_modules/${name}`]]));
  } catch {
    return app + lock;
  }
}

export function valleyHash(tree) {
  const wanted = new Set(valleyFiles(tree));
  const entries = git(['ls-tree', '-r', '-z', '--full-tree', tree]).split('\0').filter((entry) => wanted.has(entry.split('\t')[1]));
  return createHash('sha256').update(entries.join('\n')).update(packageVersions(tree)).digest('hex');
}

export function installedPackagesMatch() {
  const read = (file) => JSON.parse(fs.readFileSync(path.join(appDir, file), 'utf8')).packages;
  const [wanted, installed] = [read('package-lock.json'), read('node_modules/.package-lock.json')];
  return PACKAGES.every((name) => wanted[`node_modules/${name}`].version === installed[`node_modules/${name}`]?.version);
}

export function halvesNotPassed(hash) {
  return Object.values(HALVES).filter(({ stamp }) => !fs.existsSync(stamp) || fs.readFileSync(stamp, 'utf8').trim() !== hash);
}
