// Pictures the crocheted flowers and writes src/assets/valley/flowers.webp. Start the dev server first, then run
// `node studio/flowers/bake.mjs [address of the server]`.
import fs from 'node:fs';
import { chromium } from '@playwright/test';

const address = process.argv[2] ?? 'http://127.0.0.1:5173';
const QUALITY = 0.64;
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist', '--no-proxy-server'] });
const page = await browser.newPage({ viewport: { width: 1320, height: 640 } });
page.on('pageerror', (error) => console.error(error.stack));
page.on('console', (message) => message.type() === 'error' && console.error(message.text()));
await page.goto(`${address}/studio/flowers/index.html`);
const picture = await page.evaluate(async (quality) => (await window.flowers).toDataURL('image/webp', quality), QUALITY);
const file = new URL('../../src/assets/valley/flowers.webp', import.meta.url);
fs.writeFileSync(file, Buffer.from(picture.split(',')[1], 'base64'));
if (process.argv[3]) await page.screenshot({ path: process.argv[3] });
await browser.close();
console.log(`flowers.webp ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
