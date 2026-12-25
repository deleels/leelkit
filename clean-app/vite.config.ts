import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function normalizeBase(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim().replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}/` : '/';
}
const webBase = normalizeBase(process.env.BASE_PATH);

function cleanOutDirPlugin(): Plugin {
  return {
    name: 'leelkit-clean-outdir',
    // Not for the dev server or unit tests, which would delete a finished build.
    apply: 'build',
    buildStart() {
      const outDir = path.resolve(__dirname, 'dist-web');
      if (fs.existsSync(outDir)) {
        // Empty the folder instead of replacing it. Windows refuses to rename or delete a folder
        // that another program has open.
        for (const entry of fs.readdirSync(outDir)) {
          fs.rmSync(path.join(outDir, entry), { recursive: true, force: true, maxRetries: 8, retryDelay: 50 });
        }
      }
    }
  };
}

export default defineConfig({
  base: webBase,
  plugins: [cleanOutDirPlugin(), react(), tailwindcss()],
  resolve: {
    alias: [
      { find: /^three\/webgpu$/, replacement: 'three/src/Three.WebGPU.js' },
      { find: /^three\/tsl$/, replacement: 'three/src/Three.TSL.js' }
    ]
  },
  worker: {
    format: 'es'
  },
  server: {
    // Without this, every build reloads the page of a running dev server.
    watch: { ignored: ['**/public/pdfjs/**', '**/dist-*/**', '**/.phone/**', '**/test-results/**', '**/playwright-report/**'] }
  },
  build: {
    outDir: 'dist-web',
    emptyOutDir: false,
    target: 'es2022'
  }
});
