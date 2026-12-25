import fs from 'node:fs';
import path from 'node:path';
import { appDir } from './tree-hash.mjs';

const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

export function writeProofPage() {
  const folder = path.join(appDir, 'test-results', 'proof');
  if (!fs.existsSync(folder)) return null;
  const entries = fs.readdirSync(folder).filter((name) => name.endsWith('.json')).sort()
    .map((name) => JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8')));
  if (entries.length === 0) return null;
  const cards = entries.map(({ slug, does, proof }) => `<article><h2>${escape(does)}</h2><p>${escape(proof)}.</p><a href="${slug}.png"><img loading="lazy" src="${slug}.png" alt="${escape(does)}"></a><small>/tools/${slug}/</small></article>`);
  const page = path.join(folder, 'index.html');
  fs.writeFileSync(page, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>LeelKit proof</title><style>body{font:16px/1.5 system-ui;margin:24px;background:#fff;color:#222}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:24px}article{border:1px solid #ccc;border-radius:8px;padding:16px}h2{font-size:18px;margin:0}img{width:100%;height:240px;object-fit:cover;object-position:top;border:1px solid #ddd}</style><h1>${entries.length} tools that passed</h1><main>${cards.join('')}</main></html>`);
  return page;
}
