import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const progressPath = path.join(rootDir, 'specs', 'progress.json');
const progress = JSON.parse(fs.readFileSync(progressPath, 'utf8'));

let targetId = process.argv.slice(2).find((arg) => !arg.startsWith('-'));
if (!targetId) {
  const nextPending = Object.entries(progress.milestones || {}).find(([, m]) => m.status === 'pending');
  targetId = nextPending ? nextPending[0] : 'M1.1';
}

if (!progress.milestones?.[targetId]) {
  console.error(`[verify-milestone] Unknown milestone ID: ${targetId}`);
  process.exit(1);
}

const idUnderscore = targetId.toLowerCase().replace(/\./g, '_');

function run(cmd, args, label, extraEnv = {}) {
  console.log(`\n[verify-milestone:${targetId}] >>> ${label}: ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, {
    cwd: rootDir,
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv }
  });
}

// 1. TypeScript check
run('npx', ['tsc', '--noEmit'], 'Typecheck');

// 2. Unit tests (targeted milestone test if present, plus core tests)
const targetedUnit = path.join(rootDir, 'tests', 'unit', `${idUnderscore}.test.ts`);
if (fs.existsSync(targetedUnit)) {
  run('npx', ['vitest', 'run', `tests/unit/${idUnderscore}.test.ts`], `Unit tests (${targetId})`);
} else {
  run('npx', ['vitest', 'run'], 'Unit tests');
}

// 3. Build web target
run('npm', ['run', 'build:web'], 'Build web bundle + prerender shells');

// 4. Static artifact & size assertions
console.log(`\n[verify-milestone:${targetId}] >>> Static artifact & size assertions`);
const distWeb = path.join(rootDir, 'dist-web');
const publicTex = path.join(rootDir, 'public', 'tex');
const MAX_TEX_FILE = 100 * 1024 * 1024;
const MAX_DIST_WEB = 1024 * 1024 * 1024;

for (const reqFile of ['.nojekyll', '404.html', 'sw.js', 'playground.html', 'pdfjs/pdf.worker.min.mjs', 'tex/tex-worker.js']) {
  if (!fs.existsSync(path.join(distWeb, reqFile))) {
    throw new Error(`Missing required dist-web artifact: ${reqFile}`);
  }
}

const indexHtml = fs.readFileSync(path.join(distWeb, 'index.html'), 'utf8');
for (const m of indexHtml.matchAll(/<script\b([^>]*)>/gi)) {
  if (!/\bsrc\s*=/.test(m[1])) {
    throw new Error('Inline <script> found in dist-web/index.html');
  }
}

function auditTexDir(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      auditTexDir(full);
    } else {
      if (entry.name.endsWith('.raw')) {
        throw new Error(`Forbidden .raw duplicate in public/tex/: ${full}`);
      }
      const size = fs.statSync(full).size;
      if (size >= MAX_TEX_FILE) {
        throw new Error(`File in public/tex/ exceeds 100 MB limit: ${full} (${size} bytes)`);
      }
    }
  }
}
auditTexDir(publicTex);

let distWebBytes = 0;
function auditDistWeb(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      auditDistWeb(full);
    } else {
      distWebBytes += fs.statSync(full).size;
      if (/\.(js|mjs|css)$/.test(entry.name)) {
        const code = fs.readFileSync(full, 'utf8');
        if (/\.(js|mjs)$/.test(entry.name) && /new Worker\(\s*URL\.createObjectURL|importScripts\(\s*URL\.createObjectURL/.test(code)) {
          throw new Error(`Forbidden blob: worker instantiation in ${full}`);
        }
        if (/packages\.siglum\.org|fonts\.googleapis\.com/.test(code)) {
          throw new Error(`Forbidden CDN string in ${full}`);
        }
      }
    }
  }
}
auditDistWeb(distWeb);

if (distWebBytes >= MAX_DIST_WEB) {
  throw new Error(`dist-web/ exceeds 1 GB limit: ${distWebBytes} bytes`);
}
console.log(
  `[verify-milestone:${targetId}] Static audit passed (dist-web: ${(distWebBytes / (1024 * 1024)).toFixed(2)} MB, 0 blob: workers, 0 CDN strings).`
);

// 5. Targeted Playwright offline E2E
const e2eEnv = {
  NO_PROXY: '127.0.0.1,localhost',
  no_proxy: '127.0.0.1,localhost',
  HTTP_PROXY: '',
  HTTPS_PROXY: '',
  http_proxy: '',
  https_proxy: ''
};
const targetedE2e = path.join(rootDir, 'tests', 'e2e', `${idUnderscore}.spec.ts`);
if (fs.existsSync(targetedE2e)) {
  run('npx', ['playwright', 'test', `tests/e2e/${idUnderscore}.spec.ts`], `Playwright offline E2E (${targetId})`, e2eEnv);
} else {
  run('npx', ['playwright', 'test'], 'Playwright offline E2E', e2eEnv);
}

// 6. Mark milestone done in specs/progress.json
const updated = JSON.parse(fs.readFileSync(progressPath, 'utf8'));
updated.milestones[targetId].status = 'done';
updated.milestones[targetId].verifiedAt = new Date().toISOString();
for (const slug of updated.milestones[targetId].slugs || []) {
  if (updated.tools[slug]) {
    updated.tools[slug].status = 'done';
  }
}
fs.writeFileSync(progressPath, JSON.stringify(updated, null, 2) + '\n', 'utf8');
console.log(`\n[verify-milestone:${targetId}] PASSED and marked "${targetId}" as "done" in specs/progress.json.`);
