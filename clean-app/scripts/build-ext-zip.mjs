import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distExt = path.join(rootDir, 'dist-ext');
const zipPath = path.join(rootDir, 'leelkit-ext.zip');
const MAX_ZIP_BYTES = 2 * 1024 * 1024 * 1024; // 2 GiB CWS max

if (!fs.existsSync(distExt)) {
  console.error('[build-ext-zip] dist-ext/ does not exist. Run npm run build:ext first.');
  process.exit(1);
}

const requiredFiles = [
  'manifest.json',
  'background.js',
  'index.html',
  'playground.html',
  'icons/16.png',
  'icons/32.png',
  'icons/48.png',
  'icons/128.png',
  'pdfjs/pdf.worker.min.mjs',
  'tex/tex-worker.js',
  'tex/xzwasm.js',
  'tex/wasm/busytex.wasm'
];

for (const rel of requiredFiles) {
  if (!fs.existsSync(path.join(distExt, rel))) {
    console.error(`[build-ext-zip] Missing required extension asset: dist-ext/${rel}`);
    process.exit(1);
  }
}

const manifest = JSON.parse(fs.readFileSync(path.join(distExt, 'manifest.json'), 'utf8'));
if (manifest.manifest_version !== 3) {
  console.error('[build-ext-zip] Manifest must be MV3.');
  process.exit(1);
}
if ((manifest.permissions && manifest.permissions.length) || (manifest.host_permissions && manifest.host_permissions.length)) {
  console.error('[build-ext-zip] MV3 manifest must declare zero permissions and zero host_permissions.');
  process.exit(1);
}
const extCsp = manifest.content_security_policy?.extension_pages || '';
if (/unsafe-inline|unsafe-eval(?!')/.test(extCsp.replace(/'wasm-unsafe-eval'/g, ''))) {
  console.error('[build-ext-zip] Invalid extension_pages CSP in manifest.json.');
  process.exit(1);
}

// Check zero inline scripts in dist-ext/index.html
const indexHtml = fs.readFileSync(path.join(distExt, 'index.html'), 'utf8');
const scriptTags = [...indexHtml.matchAll(/<script\b([^>]*)>/gi)];
for (const tag of scriptTags) {
  if (!/\bsrc\s*=/.test(tag[1])) {
    console.error('[build-ext-zip] Inline <script> detected in dist-ext/index.html (forbidden by MV3 CSP).');
    process.exit(1);
  }
}

// Scan JS/MJS files for forbidden patterns
function scanJs(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanJs(full);
    } else if (/\.(js|mjs)$/.test(entry.name)) {
      const code = fs.readFileSync(full, 'utf8');
      if (/new Worker\(\s*URL\.createObjectURL|importScripts\(\s*URL\.createObjectURL/.test(code)) {
        console.error(`[build-ext-zip] Forbidden blob: worker instantiation in ${full}`);
        process.exit(1);
      }
      // Remote code is forbidden in MV3. The LaTeX editor may download TeX package files (data) from
      // packages.siglum.org after the user agrees, so only a script or wasm URL on that host fails here.
      if (/fonts\.googleapis\.com|packages\.siglum\.org[^\s"'`]*\.(?:m?js|wasm)\b/.test(code)) {
        console.error(`[build-ext-zip] Forbidden external CDN string in ${full}`);
        process.exit(1);
      }
    }
  }
}
scanJs(distExt);

fs.rmSync(zipPath, { force: true });
execFileSync('zip', ['-rq', zipPath, '.'], { cwd: distExt, stdio: 'inherit' });

const entries = execFileSync('zipinfo', ['-1', zipPath], { encoding: 'utf8' })
  .split('\n')
  .filter(Boolean);
const manifests = entries.filter((e) => /(^|\/)manifest\.json$/.test(e));
if (manifests.length !== 1 || manifests[0] !== 'manifest.json') {
  console.error('[build-ext-zip] Single manifest.json invariant violated:', manifests);
  process.exit(1);
}

const zipSize = fs.statSync(zipPath).size;
if (zipSize >= MAX_ZIP_BYTES) {
  console.error(`[build-ext-zip] Extension zip exceeds 2 GiB limit: ${zipSize} bytes`);
  process.exit(1);
}

console.log(
  `[build-ext-zip] Packaged ${zipPath} (${(zipSize / (1024 * 1024)).toFixed(2)} MB, ${entries.length} entries, 1 manifest.json).`
);
