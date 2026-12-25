// Takes the pictures of the valley again. Run it after a change to the stitches, the light or the layout of the scenery:
//   node scripts/bake-valley.mjs [wide] [tall]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const wanted = process.argv.slice(2);
const server = await createServer({ root, server: { host: '127.0.0.1', port: 5290 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--no-proxy-server'] });
try {
  for (const name of wanted.length ? wanted : ['wide', 'tall']) {
    const page = await browser.newPage();
    page.on('pageerror', (error) => console.error(error.stack));
    page.on('console', (m) => { if (m.type() === 'error') console.error(m.text()); });
    await page.goto(`${server.resolvedUrls.local[0]}studio/valley/index.html`);
    await page.waitForFunction(() => window.studio);
    const names = await page.evaluate(async (which) => {
      window.files = await window.studio.build(which);
      return Object.keys(window.files);
    }, name);
    for (const file of names) {
      const text = await page.evaluate(async (key) => {
        const reader = new FileReader();
        reader.readAsDataURL(window.files[key]);
        await new Promise((resolve) => { reader.onload = resolve; });
        return reader.result.slice(reader.result.indexOf(',') + 1);
      }, file);
      const bytes = Buffer.from(text, 'base64');
      fs.writeFileSync(path.join(root, 'src/assets/valley', file), bytes);
      console.log(`${file} ${Math.round(bytes.length / 1024)} KB`);
    }
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
