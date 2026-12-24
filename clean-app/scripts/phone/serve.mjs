// Serves dist-web on the home network for a real phone, over HTTPS because tilt and WebGPU need that, and writes what
// the phone measures to .phone/measure.jsonl. The measuring script is added here, so the published site never has it.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const site = path.join(root, 'dist-web');
const store = path.join(root, '.phone');
const PORT = Number(process.env.PORT ?? 4180);
const MOST = 200_000;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.wasm': 'application/wasm',
  '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json'
};
const addresses = Object.values(os.networkInterfaces()).flat().filter((a) => a.family === 'IPv4' && !a.internal).map((a) => a.address);

fs.mkdirSync(store, { recursive: true });
const [key, cert] = ['key.pem', 'cert.pem'].map((name) => path.join(store, name));
if (!fs.existsSync(cert)) {
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '365', '-keyout', key, '-out', cert, '-subj', '/CN=leelkit',
    '-addext', `subjectAltName=${['127.0.0.1', ...addresses].map((a) => `IP:${a}`).join()}`], { env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
}

function find(url) {
  const wanted = path.join(site, decodeURIComponent(new URL(url, 'https://x').pathname));
  if (wanted !== site && !wanted.startsWith(site + path.sep)) return null;
  for (const file of [wanted, path.join(wanted, 'index.html')]) if (fs.statSync(file, { throwIfNoEntry: false })?.isFile()) return file;
  return path.extname(wanted) ? null : path.join(site, 'index.html');
}

https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (request, response) => {
  if (request.url === '/__measure') {
    let body = '';
    request.on('data', (part) => { if (body.length < MOST) body += part; });
    request.on('end', () => {
      try {
        fs.appendFileSync(path.join(store, 'measure.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), ...JSON.parse(body) })}\n`);
        response.writeHead(204).end();
      } catch {
        response.writeHead(400).end();
      }
    });
    return;
  }
  const file = request.url === '/__measure.js' ? path.join(root, 'scripts/phone/measure.js') : find(request.url);
  if (!file) return response.writeHead(404).end();
  const type = TYPES[path.extname(file)] ?? 'application/octet-stream';
  response.setHeader('content-type', type);
  response.setHeader('cache-control', /-[\w-]{8}\.\w+$/.test(file) ? 'max-age=31536000, immutable' : 'no-store');
  if (!type.startsWith('text/html')) return fs.createReadStream(file).pipe(response);
  response.end(fs.readFileSync(file, 'utf8').replace('<head>', '<head><script src="/__measure.js"></script>'));
}).listen(PORT, '0.0.0.0', () => console.log(addresses.map((a) => `https://${a}:${PORT}`).join('\n')));
