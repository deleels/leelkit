import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { appDir, git } from '../../tree-hash.mjs';

export const COMPRESSION_PATHS = [
  'src/engines/pdf-compress',
  'src/engines/pdf-inspect-crypto.ts',
  'src/engines/open-pdf.ts',
  'src/engines/page-view.ts',
  'src/engines/image-compress.ts',
  'src/engines/image-compress-client.ts',
  'src/workers/compress.worker.ts',
  'src/workers/compress-task.worker.ts',
  'src/workers/image.worker.ts',
  'src/engines/open-with-pdfjs.ts',
  'native',
  'scripts/bench',
  'tests/fixtures/compress'
];
const PACKAGES = ['pdf-lib', 'harfbuzzjs', 'fflate', 'pdfjs-dist', '@napi-rs/canvas'];
export const compressStamp = path.join(appDir, 'node_modules', '.leelkit-compress-check');

export const isCompressionFile = (file) => !file.endsWith('.md')
  && COMPRESSION_PATHS.some((start) => file === start || file.startsWith(`${start}/`));

const contentOf = (file) => /\.(wasm|pdf)$/.test(file) ? fs.readFileSync(file) : fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const lines = (text) => text.split('\n').filter(Boolean);
const versions = (lock) => PACKAGES.map((name) => `${name} ${JSON.parse(lock).packages[`node_modules/${name}`]?.version}`).join('\n');

export function fingerprint(folder = appDir) {
  const hash = createHash('sha256');
  const names = new Set(lines(git(['-c', 'core.quotePath=false', 'ls-files', '--cached', '--others', '--exclude-standard', '--', ...COMPRESSION_PATHS], {}, folder)));
  for (const name of [...names].filter(isCompressionFile).sort()) {
    const file = path.join(folder, name);
    if (fs.existsSync(file)) hash.update(`${name}\0`).update(createHash('sha256').update(contentOf(file)).digest());
  }
  return hash.update(versions(fs.readFileSync(path.join(folder, 'package-lock.json'), 'utf8'))).digest('hex');
}

function changedSince(base, folder) {
  const changed = lines(git(['-c', 'core.quotePath=false', 'diff', '--name-only', '--relative', base, '--', 'package-lock.json', ...COMPRESSION_PATHS], {}, folder));
  const added = lines(git(['-c', 'core.quotePath=false', 'ls-files', '--others', '--exclude-standard', '--', ...COMPRESSION_PATHS], {}, folder));
  if ([...changed, ...added].some(isCompressionFile)) return true;
  return changed.includes('package-lock.json') && versions(git(['show', `${base}:./package-lock.json`], {}, folder)) !== versions(fs.readFileSync(path.join(folder, 'package-lock.json'), 'utf8'));
}

function startOfBranch(folder) {
  try {
    return git(['merge-base', 'origin/main', 'HEAD'], {}, folder);
  } catch {
    return 'HEAD';
  }
}

export function compressionProblem(folder = appDir, stamp = compressStamp) {
  if (!changedSince(startOfBranch(folder), folder)) return '';
  const passed = fs.existsSync(stamp) ? fs.readFileSync(stamp, 'utf8').trim() : '';
  if (passed === fingerprint(folder)) return '';
  return 'The PDF compression code has changes that the difficult PDF files have not passed yet. Run "npm run test:compress" in clean-app and fix what fails. The first run downloads 240 MB.';
}
