import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist-web');
// BASE_PATH is the path the site is served from, such as /leelkit/ for a GitHub Pages project
// site. It must match the BASE_PATH given to vite build.
const BASE = (() => {
  const trimmed = (process.env.BASE_PATH || '').trim().replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}/` : '/';
})();
const withBase = (p) => `${BASE}${p.replace(/^\/+/, '')}`;

// Public URL of the site, base path included, for canonical and og:image URLs.
// For example SITE_ORIGIN=https://you.github.io/leelkit. CI passes the GitHub Pages URL.
const SITE_ORIGIN = (process.env.SITE_ORIGIN || `http://localhost:4173${BASE}`).replace(/\/+$/, '');

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('[prerender] dist-web/index.html not found. Run vite build first.');
  process.exit(1);
}

const template = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
const routes = JSON.parse(fs.readFileSync(path.join(rootDir, 'specs', 'routes.json'), 'utf8'));

function loadEnglishToolMeta() {
  const toolsDir = path.join(rootDir, 'src', 'i18n', 'tools');
  const merged = {};
  if (!fs.existsSync(toolsDir)) return merged;
  for (const file of fs.readdirSync(toolsDir).sort()) {
    if (!file.endsWith('.json')) continue;
    const data = JSON.parse(fs.readFileSync(path.join(toolsDir, file), 'utf8'));
    Object.assign(merged, data);
  }
  return merged;
}

const texts = JSON.parse(fs.readFileSync(path.join(rootDir, 'src', 'i18n', 'locales', 'en.json'), 'utf8'));
const toolTexts = loadEnglishToolMeta();

function titleCaseSlug(slug) {
  return slug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getMetaForRoute(route) {
  if (route === '/') {
    return {
      title: texts.meta.homeTitle,
      description: texts.meta.homeDescription
    };
  }
  if (route.startsWith('/tools/')) {
    const slug = route.slice('/tools/'.length, -1);
    const toolEntry = toolTexts[slug];
    const name = toolEntry?.name || titleCaseSlug(slug);
    return {
      title: `${name} | LeelKit`,
      description:
        toolEntry?.shortDesc ||
        `Free offline ${name} running directly in your browser with LeelKit. Nothing leaves your device.`
    };
  }
  const page = route.replace(/^\/|\/$/g, '');
  const pageKey = ['recent', 'favorites'].includes(page) ? 'saved' : page;
  const label =
    texts.categories[pageKey]?.name ||
    texts.nav[pageKey] ||
    titleCaseSlug(pageKey);
  return {
    title: `${label} | LeelKit`,
    description: `${label} on LeelKit. Private tools that run in your browser.`
  };
}

const withoutLoader = (html) => html.replace(/\s*<!-- loader:[\s\S]*?<!-- \/loader -->/, '');

function renderShellHtml(route) {
  const canonicalUrl = `${SITE_ORIGIN}${route}`;
  const { title, description } = getMetaForRoute(route);

  let html = route === '/' ? template : withoutLoader(template);
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`);

  const seoBlock = [
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`,
    `<meta property="og:image" content="${SITE_ORIGIN}/og.png" />`
  ].join('\n    ');

  html = html.replace(/<meta\s+name="description"[^>]*>/gi, '');
  html = html.replace(/<link\s+rel="canonical"[^>]*>/gi, '');
  html = html.replace(/<\/head>/i, `    ${seoBlock}\n  </head>`);
  return html;
}

for (const route of routes) {
  const outFile = path.join(distDir, route, 'index.html');
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, renderShellHtml(route), 'utf8');
}

fs.writeFileSync(path.join(distDir, '404.html'), withoutLoader(fs.readFileSync(path.join(distDir, 'index.html'), 'utf8')), 'utf8');
fs.writeFileSync(path.join(distDir, '.nojekyll'), '', 'utf8');

const assetsDir = path.join(distDir, 'assets');
const allAssets = fs.existsSync(assetsDir)
  ? fs.readdirSync(assetsDir).sort().map((f) => `/assets/${f}`)
  : [];
const entryAssets = [...template.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g)].map((m) =>
  m[1].slice(m[1].indexOf('/assets/'))
);
const coreUrls = [
  '/',
  '/index.html',
  '/404.html',
  '/favicon.ico',
  '/manifest.webmanifest',
  ...new Set(entryAssets)
];
function listPublicFiles(rel) {
  const dir = path.join(distDir, rel);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => `/${rel}/${e.name}`)
    .sort();
}
const pdfjsUrls = [...listPublicFiles('pdfjs'), ...listPublicFiles('pdfjs/standard_fonts'), ...listPublicFiles('pdfjs/wasm')];
const fullUrls = [...new Set([...coreUrls, ...allAssets, ...pdfjsUrls])];
const coreRequestUrls = coreUrls.map(withBase);
const fullRequestUrls = fullUrls.map(withBase);

const swBody = `const BASE = ${JSON.stringify(BASE)};
const CORE_URLS = ${JSON.stringify(coreRequestUrls)};
const FULL_URLS = ${JSON.stringify(fullRequestUrls)};
const CACHEABLE_PREFIXES = ['assets/', 'pdfjs/', 'icons/'].map((p) => BASE + p);
const CACHEABLE_FILES = ['favicon.ico', 'manifest.webmanifest', 'logo.png'].map((p) => BASE + p);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_URLS)).then(() => self.skipWaiting())
  );
});

// Files under assets/ have a content hash in their name, so a copy cached by an older version is
// still correct. Move the ones this version still uses into the new cache before deleting old
// caches, so an update keeps the user's offline download and does not fetch unchanged files again.
const ASSET_PREFIX = BASE + 'assets/';
const FULL_URL_SET = new Set(FULL_URLS);

async function carryOverAssets(oldKeys) {
  const cache = await caches.open(CACHE_NAME);
  for (const key of oldKeys) {
    const old = await caches.open(key);
    for (const req of await old.keys()) {
      const pathname = new URL(req.url).pathname;
      if (!pathname.startsWith(ASSET_PREFIX) || !FULL_URL_SET.has(pathname)) continue;
      if (await cache.match(req, { ignoreVary: true })) continue;
      const res = await old.match(req, { ignoreVary: true });
      if (res) await cache.put(req, res);
    }
  }
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(async (keys) => {
        const oldKeys = keys.filter((k) => k !== CACHE_NAME && k.startsWith('leelkit-'));
        try {
          await carryOverAssets(oldKeys);
        } catch {
          // Carrying files over is an optimization. The worker fetches anything missing.
        }
        await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
      })
      .then(() => self.clients.claim())
  );
});

const isStatic = (pathname) => CACHEABLE_PREFIXES.some((p) => pathname.startsWith(p)) || CACHEABLE_FILES.includes(pathname);

async function cacheAll(port) {
  const cache = await caches.open(CACHE_NAME);
  let done = 0;
  let failed = 0;
  const queue = FULL_URLS.slice();
  async function worker() {
    while (queue.length > 0) {
      const url = queue.shift();
      try {
        if (!(await cache.match(url))) {
          const res = await fetch(url, { cache: 'no-cache' });
          if (!res.ok) throw new Error(String(res.status));
          await cache.put(url, res);
        }
      } catch {
        failed++;
      }
      done++;
      if (port) port.postMessage({ type: 'progress', done, total: FULL_URLS.length });
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));
  if (port) port.postMessage({ type: 'complete', done, failed, total: FULL_URLS.length });
}

async function cacheVisited(urls) {
  const cache = await caches.open(CACHE_NAME);
  await Promise.all(urls.map(async (url) => {
    const { origin, pathname } = new URL(url);
    if (origin !== self.location.origin || !isStatic(pathname) || (await cache.match(url, { ignoreVary: true }))) return;
    const res = await fetch(url);
    if (!res.ok) return;
    const loader = pathname.includes('.worker-') ? await res.clone().text() : '';
    await cache.put(url, res);
    const loaded = FULL_URLS.filter((file) => file.startsWith(ASSET_PREFIX) && loader.includes(file.slice(ASSET_PREFIX.length)));
    await cacheVisited(loaded.map((file) => self.location.origin + file));
  }));
}

async function cacheStatus(port) {
  const cache = await caches.open(CACHE_NAME);
  const keys = await cache.keys();
  const have = new Set(keys.map((r) => new URL(r.url).pathname));
  const cached = FULL_URLS.filter((u) => have.has(u)).length;
  port.postMessage({ type: 'status', cached, total: FULL_URLS.length });
}

self.addEventListener('message', (event) => {
  const data = event.data;
  const port = event.ports && event.ports[0];
  if (!data || typeof data.type !== 'string') return;
  if (data.type === 'cache-all') event.waitUntil(cacheAll(port));
  if (data.type === 'cache-visited') event.waitUntil(cacheVisited(data.urls));
  if (data.type === 'cache-status' && port) event.waitUntil(cacheStatus(port));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (isStatic(url.pathname)) {
    // Hashed or versioned files: serve from cache, fetch and store on a miss.
    // ignoreVary: a host that sends "Vary: Origin" would otherwise miss module scripts,
    // which the browser requests in CORS mode with an Origin header.
    event.respondWith(
      caches.match(req, { ignoreVary: true }).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok && res.type === 'basic') {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return res;
        });
      })
    );
    return;
  }

  if (req.mode !== 'navigate') return;

  // Pages: network first so a deploy shows up at once, cached shell when offline.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(req, { ignoreSearch: true, ignoreVary: true });
        if (cached) return cached;
        const shell = await caches.match(BASE + 'index.html', { ignoreVary: true });
        return shell || Response.error();
      })
  );
});
`;

// The cache name changes whenever the file list or the worker code changes.
const buildId = crypto.createHash('sha256').update(JSON.stringify(fullUrls)).update(swBody).digest('hex').slice(0, 12);
const swSource = `const CACHE_NAME = 'leelkit-${buildId}';\n` + swBody;
fs.writeFileSync(path.join(distDir, 'sw.js'), swSource, 'utf8');
const bytes = (list) =>
  list
    .filter((u) => u.startsWith('/assets/') || u.startsWith('/pdfjs/'))
    .reduce((sum, u) => sum + fs.statSync(path.join(distDir, u)).size, 0);
console.log(
  `[prerender] Emitted ${routes.length} HTML shells, 404.html, .nojekyll, and sw.js ` +
    `(core ${coreUrls.length} files, ${(bytes(coreUrls) / 1048576).toFixed(2)} MB; ` +
    `full ${fullUrls.length} files, ${(bytes(fullUrls) / 1048576).toFixed(2)} MB; cache leelkit-${buildId}; base ${BASE}).`
);
