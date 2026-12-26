import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import type { Page } from './guard';
import { expect, test as guarded } from './guard';

const ROOT = path.resolve('dist-web');
const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2'
};

const NEXT = '-next.js';
const SCRIPTS = new RegExp(fs.existsSync(ROOT) ? fs.readdirSync(path.join(ROOT, 'assets')).filter((file) => file.endsWith('.js')).map((file) => file.replaceAll('.', '\\.')).join('|') : '$^', 'g');

async function notStored(): Promise<string[]> {
  const urls = performance.getEntriesByType('resource').map((entry) => entry.name).filter((url) => /^https?:/.test(url));
  const found = await Promise.all(urls.map((url) => caches.match(url, { ignoreVary: true })));
  return urls.filter((_, n) => !found[n]);
}

async function missing(urls: string[]): Promise<string[]> {
  const found = await Promise.all(urls.map((url) => caches.match(url, { ignoreVary: true })));
  return urls.filter((_, n) => !found[n]);
}

async function visitIsStored(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(notStored), { message: 'files that are missing without a connection', timeout: 30_000 }).toEqual([]);
}

class Site {
  private isUpdated = false;
  private served = new Set<string>();
  private server = http.createServer((request, response) => {
    const asked = decodeURIComponent(new URL(request.url!, 'http://site').pathname);
    const found = this.read(asked);
    const [status, file, body] = found ?? ([404, '404.html', this.read('/404.html')![2]] as const);
    if (found && /^\/(assets|pdfjs|icons)\//.test(asked)) this.served.add(asked);
    response.writeHead(status, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'max-age=600' });
    response.end(body);
  });

  get url() { return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`; }

  private read(asked: string): readonly [200, string, Buffer] | null {
    const isScript = /\/assets\/.*\.js$/.test(asked);
    if (isScript && asked.endsWith(NEXT) !== this.isUpdated) return null;
    const original = isScript ? asked.replace(NEXT, '.js') : asked;
    const file = path.join(ROOT, original.endsWith('/') ? `${original}index.html` : original);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return null;
    const body = fs.readFileSync(file);
    return [200, file, this.isUpdated && /\.(html|js)$/.test(file) ? Buffer.from(body.toString('utf8').replace(SCRIPTS, (name) => name.replace('.js', NEXT)).replace("CACHE_NAME = 'leelkit-", "CACHE_NAME = 'leelkit-next-")) : body];
  }

  start() { return new Promise<void>((done) => { this.server.listen(0, '127.0.0.1', done); }); }

  stop() {
    return new Promise<void>((done) => {
      this.server.close(() => done());
      this.server.closeAllConnections();
    });
  }

  async goOffline(page: Page) {
    await visitIsStored(page);
    await expect.poll(() => page.evaluate(missing, [...this.served]), { message: 'files the site sent that are missing without a connection', timeout: 30_000 }).toEqual([]);
    await this.stop();
    await (await page.context().newCDPSession(page)).send('Network.clearBrowserCache');
  }

  publishUpdate() {
    this.isUpdated = true;
    this.served.clear();
  }
}

export const test = guarded.extend<{ site: Site }>({
  // eslint-disable-next-line no-empty-pattern
  site: async ({}, runTest) => {
    const site = new Site();
    await site.start();
    await runTest(site);
    await site.stop();
  },
  baseURL: async ({ site }, runTest) => runTest(site.url)
});

export { expect, type Page } from './guard';
