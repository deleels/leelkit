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
    buildStart() {
      const outDir = path.resolve(__dirname, buildTarget === 'ext' ? 'dist-ext' : 'dist-web');
      if (fs.existsSync(outDir)) {
        const staleDir = `${outDir}.old-${Date.now()}`;
        fs.renameSync(outDir, staleDir);
        try {
          fs.rmSync(staleDir, { recursive: true, force: true, maxRetries: 8, retryDelay: 50 });
        } catch {
          // Best-effort cleanup if Finder holds .DS_Store transiently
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
    }
  };
}

function patchSiglumEnginePlugin(): Plugin {
  const compilerIdPattern = /@siglum[/\\]engine[/\\]src[/\\]compiler\.js$/;
  const bundlesIdPattern = /@siglum[/\\]engine[/\\]src[/\\]bundles\.js$/;
  const fallbackPattern =
    /if\s*\(\s*!workerUrl\s*\)\s*\{[\s\S]*?new URL\(\s*['"]\.\/worker\.js['"]\s*,\s*import\.meta\.url\s*\)[\s\S]*?URL\.createObjectURL\([^)]*\)\s*;?\s*\}/;
  const bundleEncodingPattern =
    /const contentEncoding = response\.headers\.get\('Content-Encoding'\);\s*const format = contentEncoding === 'br' \? 'none' : 'gzip';/;

  return {
    name: 'leelkit-patch-siglum-engine',
    enforce: 'pre',
    transform(code, id) {
      const cleanId = id.split('?')[0];
      if (compilerIdPattern.test(cleanId)) {
        if (!fallbackPattern.test(code)) return null;
        return {
          code: code.replace(
            fallbackPattern,
            "if (!workerUrl) { throw new Error('workerUrl is required for offline MV3 CSP compliance'); }"
          ),
          map: null
        };
      }
      if (bundlesIdPattern.test(cleanId)) {
        if (!bundleEncodingPattern.test(code)) return null;
        return {
          code: code.replace(
            bundleEncodingPattern,
            "const contentEncoding = (response.headers.get('Content-Encoding') || '').trim().toLowerCase();\n        const format = (contentEncoding === 'br' || contentEncoding === 'gzip') ? 'none' : 'gzip';"
          ),
          map: null
        };
      }
      return null;
    }
  };
}

export default defineConfig({
  base: buildTarget === 'ext' ? './' : webBase,
  plugins: [cleanOutDirPlugin(), patchSiglumEnginePlugin(), react(), tailwindcss(), copyExtFilesPlugin()],
  resolve: {
    alias: {
      'blake3-wasm/browser.js': path.resolve(__dirname, 'src/utils/blake3-shim.ts')
    }
  },
  define: {
    __BUILD_TARGET__: JSON.stringify(buildTarget)
  },
  worker: {
    format: 'es'
  },
  build: {
    outDir: buildTarget === 'ext' ? 'dist-ext' : 'dist-web',
    emptyOutDir: false,
    target: 'es2022'
  }
});
