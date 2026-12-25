import { defineConfig } from '@playwright/test';

const port = process.env.VALLEY_PORT;
const url = process.env.VALLEY_URL ?? `http://127.0.0.1:${port ?? 5197}`;

export default defineConfig({
  testDir: './tests/valley',
  timeout: 120_000,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: url,
    channel: 'chrome',
    launchOptions: { args: ['--no-proxy-server', '--enable-unsafe-webgpu', '--enable-gpu', '--ignore-gpu-blocklist'] }
  },
  webServer: process.env.VALLEY_URL ? undefined : { command: `npx vite --host 127.0.0.1 --port ${port ?? 5197} --strictPort`, url, reuseExistingServer: !port }
});
