import { defineConfig } from '@playwright/test';

for (const name of ['HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy']) delete process.env[name];
process.env.NO_PROXY = '127.0.0.1,localhost';

const port = process.env.LEELKIT_PORT ?? '4179';
const url = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: '66%',
  reporter: 'list',
  use: {
    baseURL: url,
    trace: process.env.CI ? 'retain-on-failure' : 'off',
    launchOptions: {
      args: ['--no-proxy-server']
    }
  },
  webServer: {
    command: `npx vite preview --host 127.0.0.1 --port ${port} --strictPort`,
    url,
    reuseExistingServer: false
  }
});
