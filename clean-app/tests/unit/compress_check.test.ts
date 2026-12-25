// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error a script without type declarations
import { comparePictures } from '../../scripts/bench/check/compare.mjs';
// @ts-expect-error a script without type declarations
import { LEVELS, judge } from '../../scripts/bench/check/judge.mjs';
// @ts-expect-error a script without type declarations
import { compressionProblem, fingerprint, isCompressionFile } from '../../scripts/bench/check/stamp.mjs';

const ENGINE = 'src/engines/pdf-compress/engine.ts';
const lock = (version: string, other = '1.0.0') => JSON.stringify({ packages: { 'node_modules/pdf-lib': { version }, 'node_modules/react': { version: other } } });

describe('the stamp of the difficult PDF files', () => {
  let app: string;
  let root: string;
  let stamp: string;
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'core.autocrlf=false', ...args], { cwd: app, stdio: 'pipe' });
  const put = (name: string, text: string) => {
    mkdirSync(path.dirname(path.join(app, name)), { recursive: true });
    writeFileSync(path.join(app, name), text);
  };
  const pass = () => writeFileSync(stamp, fingerprint(app));

  beforeAll(() => {
    root = mkdtempSync(path.join(tmpdir(), 'leelkit-stamp-'));
    app = path.join(root, 'clean-app');
    stamp = path.join(root, 'stamp');
    mkdirSync(app);
    git('init', '-q', root);
    put(ENGINE, 'export const quality = 1;\n');
    put('src/tools/pdf/merge.ts', 'export {};\n');
    put('native/README.md', 'Notes\n');
    put('package-lock.json', lock('1.17.1'));
    git('add', '.');
    git('commit', '-qm', 'Start');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  });
  afterEach(() => {
    git('reset', '-q', '--hard', 'origin/main');
    git('clean', '-qfd');
    rmSync(stamp, { force: true });
  });
  afterAll(() => { rmSync(root, { recursive: true, force: true, maxRetries: 5 }); });

  it('is not asked for when nothing or something unrelated changed', () => {
    expect(compressionProblem(app, stamp)).toBe('');
    put('src/tools/pdf/merge.ts', 'export const changed = 1;\n');
    put('native/README.md', 'Other notes\n');
    put('package-lock.json', lock('1.17.1', '2.0.0'));
    expect(compressionProblem(app, stamp)).toBe('');
  });

  it('is accepted, also after a commit and with other line endings', () => {
    put(ENGINE, 'export const quality = 2;\n');
    pass();
    expect(compressionProblem(app, stamp)).toBe('');
    git('commit', '-qam', 'Change the quality');
    put(ENGINE, 'export const quality = 2;\r\n');
    expect(compressionProblem(app, stamp)).toBe('');
  });

  it('is refused one byte later', () => {
    put(ENGINE, 'export const quality = 2;\n');
    pass();
    appendFileSync(path.join(app, ENGINE), ' ');
    expect(compressionProblem(app, stamp)).toContain('npm run test:compress');
  });

  it.each([
    ['a committed change', () => { put(ENGINE, 'export const quality = 3;\n'); git('commit', '-qam', 'Change the quality'); }],
    ['a new file', () => put('src/engines/pdf-compress/new.ts', 'export {};\n')],
    ['a deleted file', () => rmSync(path.join(app, ENGINE))],
    ['a new version of a library', () => put('package-lock.json', lock('1.18.0'))]
  ])('is asked for after %s', (_, change) => {
    change();
    expect(compressionProblem(app, stamp)).toContain('npm run test:compress');
  });

  it('covers every file that the compression code loads', () => {
    const SHARED = ['src/utils/assets.ts', 'src/engines/image-convert.ts'];
    const seen = new Set<string>();
    const visit = (file: string) => {
      if (seen.has(file) || SHARED.includes(file)) return;
      seen.add(file);
      const source = readFileSync(file, 'utf8').replace(/import type [^;]*;/g, '');
      for (const [, target] of source.matchAll(/(?:from |import\(|import |new URL\()'(\.[^']+)'/g)) {
        const base = path.posix.join(path.posix.dirname(file), target.replace(/\?.*$/, ''));
        const found = [base, `${base}.ts`, `${base}.tsx`].find((name) => existsSync(name));
        if (found?.endsWith('.ts')) visit(found);
        else if (found) seen.add(found);
        else throw new Error(`${file} loads ${target}, which this test cannot find.`);
      }
    };
    ['src/engines/pdf-inspect-crypto.ts', 'src/workers/compress.worker.ts', 'src/workers/image.worker.ts', 'src/engines/image-compress-client.ts'].forEach(visit);
    expect(seen.size).toBeGreaterThan(25);
    expect([...seen].filter((file) => !isCompressionFile(file))).toEqual([]);
  });
});

describe('the judge of compressed files', () => {
  const limit = { bytes: 100_000, psnr: 35, ssim: 0.98, region: 27 };
  const good = { ...limit, worstPage: 1, problems: [] as string[] };

  it('accepts the recorded result and refuses a worse one', () => {
    expect(judge(limit, good)).toEqual([]);
    expect(judge(limit, { ...good, bytes: 103_000 })[0]).toContain('The size is 103000 bytes');
    expect(judge(limit, { ...good, bytes: 50_000 })[0]).toContain('a part may be missing');
    expect(judge(limit, { ...good, psnr: 34.5 })[0]).toContain('picture quality');
    expect(judge(limit, { ...good, ssim: 0.97 })[0]).toContain('structure');
    expect(judge(limit, { ...good, region: 26 })[0]).toContain('worst small area');
    expect(judge(limit, { ...good, problems: ['The text on page 2 changed.'] })).toEqual(['The text on page 2 changed.']);
    expect(judge(limit, { failure: 'It did not finish.' })).toEqual(['It did not finish.']);
    expect(judge(limit, { refused: 'No' })).toHaveLength(1);
    expect(judge(undefined, good)).toHaveLength(1);
  });

  it('has a limit for every level of every small and every big file', () => {
    const limits = JSON.parse(readFileSync('scripts/bench/check/limits.json', 'utf8'));
    const { files } = JSON.parse(readFileSync('scripts/bench/check/corpus.json', 'utf8'));
    const small = readdirSync('tests/fixtures/compress').filter((name) => name.endsWith('.pdf'));
    expect(Object.keys(files)).toHaveLength(24);
    expect(Object.keys(limits).sort()).toEqual([...Object.keys(files), ...small].sort());
    for (const levels of Object.values(limits)) expect(Object.keys(levels as object)).toEqual(LEVELS);
  });
});

describe('the comparison of two pictures', () => {
  const white = () => ({ width: 800, height: 1100, data: Buffer.alloc(800 * 1100 * 4, 255) });

  it('finds a small ruined area on a white page that the whole page hides', () => {
    const [a, b] = [white(), white()];
    for (let y = 500; y < 532; y++) b.data.fill(120, (y * 800 + 300) * 4, (y * 800 + 332) * 4);
    const score = comparePictures(a, b);
    expect(score.psnr).toBeGreaterThan(34);
    expect(score.region).toBeLessThan(10);
  });

  it('gives the highest score to equal pictures and zero to another size', () => {
    expect(comparePictures(white(), white())).toEqual({ psnr: 99, ssim: 1, region: 99 });
    expect(comparePictures(white(), { width: 1, height: 1, data: Buffer.alloc(4) }).psnr).toBe(0);
  });
});
