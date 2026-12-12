import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Node's built-in fetch ignores HTTPS_PROXY unless NODE_USE_ENV_PROXY=1 is set at startup.
// Behind a proxy, run this script again in a child process with that variable set.
const proxyUrl = process.env.HTTPS_PROXY || process.env.https_proxy;
if (proxyUrl && process.env.NODE_USE_ENV_PROXY !== '1') {
  const child = spawnSync(process.execPath, ['--no-warnings', ...process.argv.slice(1)], {
    stdio: 'inherit',
    env: { ...process.env, NODE_USE_ENV_PROXY: '1' }
  });
  process.exit(child.status ?? 1);
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const texDir = path.join(rootDir, 'public', 'tex');
const wasmDir = path.join(texDir, 'wasm');
const bundlesDir = path.join(texDir, 'bundles');

const SIGLUM_RELEASE_ID = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src', 'engines', 'siglum-release.json'), 'utf8')
).releaseId;
const SIGLUM_BASE_URL = `https://packages.siglum.org/releases/${SIGLUM_RELEASE_ID}`;
const MAX_FILE_BYTES = 100 * 1024 * 1024;

// Core TeX Live bundles covering pdfLaTeX, XeLaTeX, BibTeX, article, geometry,
// amsmath, amssymb, graphicx, booktabs, xcolor, tikz, hyperref, and Latin Modern/CM fonts.
const CORE_BUNDLES = [
  'amsmath',
  'babel',
  'bibtex',
  'core',
  'dvips',
  'extra',
  'extra-maps',
  'extra-xetex-lang',
  'fmt-pdflatex',
  'fmt-xelatex',
  'fonts-cm',
  'fonts-cmextra',
  'fonts-cyrillic',
  'fonts-euler',
  'fonts-lm-afm',
  'fonts-lm-otf',
  'fonts-lm-tfm',
  'fonts-lm-type1',
  'fonts-misc',
  'fonts-source',
  'fonts-symbols',
  'graphics',
  'hyperref',
  'l3',
  'tex-generic',
  'tex-latex-dev',
  'tex-latex-misc',
  'tex-plain',
  'tex-xelatex',
  'tex-xetex',
  'utils'
];

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function generateMv3SafeWorker() {
  const srcWorker = path.join(rootDir, 'node_modules', '@siglum', 'engine', 'src', 'worker.js');
  if (!fs.existsSync(srcWorker)) {
    throw new Error('Missing node_modules/@siglum/engine/src/worker.js. Run npm install first.');
  }
  let code = fs.readFileSync(srcWorker, 'utf8');

  // Replace blob-based importScripts(URL.createObjectURL(blob)) with same-origin importScripts(jsUrl)
  const blobLoaderPattern = /if \(!busytexScriptLoaded\) \{\s*const response = await fetch\(jsUrl\);\s*if \(!response\.ok\) throw new Error\(`Failed to fetch busytex\.js: \$\{response\.status\}`\);\s*const code = await response\.text\(\);\s*const blob = new Blob\(\[code\], \{ type: 'application\/javascript' \}\);\s*importScripts\(URL\.createObjectURL\(blob\)\);\s*busytexScriptLoaded = true;\s*\}/m;

  if (!blobLoaderPattern.test(code)) {
    throw new Error('Could not patch @siglum/engine worker.js: expected busytexScriptLoaded block not found.');
  }

  code = code.replace(
    blobLoaderPattern,
    `if (!busytexScriptLoaded) {\n        importScripts(jsUrl);\n        busytexScriptLoaded = true;\n    }`
  );

  // Skip DecompressionStream('gzip') when the HTTP server already sent Content-Encoding: br or gzip
  // (e.g., vite preview serves *.data.gz with Content-Encoding: gzip so fetch() already gunzips it).
  const contentEncodingPattern =
    /const encoding = response\.headers\.get\('Content-Encoding'\);\s*let decompressed;\s*if \(encoding === 'br'\) \{\s*\/\/[^\n]*\n\s*decompressed = compressed;\s*\} else \{/m;

  if (!contentEncodingPattern.test(code)) {
    throw new Error('Could not patch @siglum/engine worker.js: expected Content-Encoding block not found.');
  }

  code = code.replace(
    contentEncodingPattern,
    `const encoding = (response.headers.get('Content-Encoding') || '').trim().toLowerCase();\n    let decompressed;\n    if (encoding === 'br' || encoding === 'gzip') {\n        // Browser already decoded the response body when Content-Encoding is br or gzip\n        decompressed = compressed;\n    } else {`
  );

  if (/URL\.createObjectURL|new Worker\(/.test(code)) {
    throw new Error('Patched tex-worker.js still contains forbidden URL.createObjectURL or new Worker().');
  }

  fs.mkdirSync(texDir, { recursive: true });
  fs.writeFileSync(path.join(texDir, 'tex-worker.js'), code, 'utf8');
}

function pruneRawAndOversized(dir) {
  let totalBytes = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      totalBytes += pruneRawAndOversized(full);
    } else if (entry.name.endsWith('.raw')) {
      fs.unlinkSync(full);
    } else {
      const size = fs.statSync(full).size;
      if (size >= MAX_FILE_BYTES) {
        throw new Error(`Staged TeX asset exceeds 100 MB limit: ${full} (${size} bytes)`);
      }
      totalBytes += size;
    }
  }
  return totalBytes;
}

async function fetchIfMissing(remoteUrl, destPath, expectedSha = null) {
  if (fs.existsSync(destPath)) {
    const existing = fs.readFileSync(destPath);
    if (existing.byteLength > 0 && (!expectedSha || sha256(existing) === expectedSha)) {
      return false;
    }
  }
  const res = await fetch(remoteUrl);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${remoteUrl}: HTTP ${res.status}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (expectedSha && sha256(buf) !== expectedSha) {
    throw new Error(`SHA-256 mismatch for ${remoteUrl}`);
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, buf);
  return true;
}

async function main() {
  fs.mkdirSync(wasmDir, { recursive: true });
  fs.mkdirSync(bundlesDir, { recursive: true });

  generateMv3SafeWorker();

  const runtimeManifestPath = path.join(texDir, 'runtime.json');
  await fetchIfMissing(`${SIGLUM_BASE_URL}/runtime.json`, runtimeManifestPath);
  const runtime = JSON.parse(fs.readFileSync(runtimeManifestPath, 'utf8'));
  const files = runtime.files || {};

  let downloaded = 0;

  // xzwasm.js decompresses packages fetched on demand. It is served from the app itself,
  // because the page's security policy runs scripts only from the app's own origin.
  for (const rel of ['wasm/busytex.js', 'wasm/busytex.wasm', 'xzwasm.js']) {
    const meta = files[rel];
    const didFetch = await fetchIfMissing(`${SIGLUM_BASE_URL}/${rel}`, path.join(texDir, rel), meta?.sha256);
    if (didFetch) downloaded++;
  }

  for (const rel of ['bundles.json', 'file-manifest.json', 'package-deps.json', 'bundle-deps.json']) {
    const meta = files[rel];
    const didFetch = await fetchIfMissing(
      `${SIGLUM_BASE_URL}/bundles/${rel}`,
      path.join(bundlesDir, rel),
      meta?.sha256
    );
    if (didFetch) downloaded++;
  }

  for (const bundle of CORE_BUNDLES) {
    const fileName = `${bundle}.data.gz`;
    const meta = files[fileName];
    if (!meta) continue;
    const didFetch = await fetchIfMissing(
      `${SIGLUM_BASE_URL}/bundles/${fileName}`,
      path.join(bundlesDir, fileName),
      meta.sha256
    );
    if (didFetch) downloaded++;
  }

  const totalBytes = pruneRawAndOversized(texDir);
  const mb = (totalBytes / (1024 * 1024)).toFixed(2);
  console.log(`[stage-tex] Ready (${downloaded} downloaded, total ${mb} MB, 0 .raw duplicates, MV3 worker patched).`);
}

main().catch((err) => {
  console.error('[stage-tex] ERROR:', err);
  process.exit(1);
});
