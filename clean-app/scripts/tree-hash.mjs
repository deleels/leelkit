import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const appDir = path.resolve(import.meta.dirname, '..');
export const stampFile = path.join(appDir, 'node_modules', '.leelkit-last-check');

export function git(args, env = {}, folder = appDir) {
  return execFileSync('git', args, { cwd: folder, env: { ...process.env, ...env }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

export function treeHash() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'leelkit-index-'));
  const env = { GIT_INDEX_FILE: path.join(folder, 'index') };
  try {
    git(['read-tree', 'HEAD'], env);
    git(['add', '-A', '--', '.'], env);
    return git(['write-tree', `--prefix=${git(['rev-parse', '--show-prefix'])}`], env);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}
