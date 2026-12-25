import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const buildTarget = process.env.BUILD_TARGET === 'ext' ? 'ext' : 'web';

// Path the web app is served from, such as /leelkit/ for a GitHub Pages project site.
// CI sets BASE_PATH from the Pages configuration. Locally it defaults to /.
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
      const outDir = path.resolve(__dirname, buildTarget === 'ext' ? 'dist-ext' : 'dist-web');
      if (fs.existsSync(outDir)) {
        // Empty the folder instead of replacing it. Windows refuses to rename or delete a folder
        // that another program has open, such as Chrome with the unpacked extension loaded.
        for (const entry of fs.readdirSync(outDir)) {
          fs.rmSync(path.join(outDir, entry), { recursive: true, force: true, maxRetries: 8, retryDelay: 50 });
        }
      }
    }
  };
}

function copyExtFilesPlugin(): Plugin {
  return {
    name: 'leelkit-copy-ext-files',
    closeBundle() {
      if (buildTarget !== 'ext') return;
      const outDir = path.resolve(__dirname, 'dist-ext');
      const extDir = path.resolve(__dirname, 'ext');
      fs.mkdirSync(outDir, { recursive: true });
      fs.copyFileSync(path.join(extDir, 'manifest.json'), path.join(outDir, 'manifest.json'));
      fs.copyFileSync(path.join(extDir, 'background.js'), path.join(outDir, 'background.js'));
      // The picture for shared links is only for the website.
      fs.rmSync(path.join(outDir, 'og.png'), { force: true });
    }
  };
}

export default defineConfig({
  base: buildTarget === 'ext' ? './' : webBase,
  plugins: [cleanOutDirPlugin(), react(), tailwindcss(), copyExtFilesPlugin()],
  define: {
    __BUILD_TARGET__: JSON.stringify(buildTarget)
  },
  resolve: {
    // The ready-made files of three.js are one block each. Its sources leave out what nothing uses.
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
    // Every build makes the folder of pdf.js again. That sent the watcher round in circles, on more than one processor core.
    watch: { ignored: ['**/public/pdfjs/**', '**/dist-*/**', '**/.phone/**', '**/test-results/**', '**/playwright-report/**'] }
  },
  build: {
    outDir: buildTarget === 'ext' ? 'dist-ext' : 'dist-web',
    emptyOutDir: false,
    target: 'es2022'
  }
});
