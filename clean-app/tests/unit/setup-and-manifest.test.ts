import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { resolveAssetUrl } from '../../src/utils/assets';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

describe('Page list, extension manifest and assets', () => {
  it('lists 78 pages, 71 of them tools, and one extra language', () => {
    const routes: string[] = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'specs', 'routes.json'), 'utf8')
    );
    const locales: string[] = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'specs', 'locales.json'), 'utf8')
    );

    expect(routes).toHaveLength(78);
    expect(locales).toEqual(['id']);

    const routeToolSlugs = routes
      .filter((r) => r.startsWith('/tools/'))
      .map((r) => r.slice('/tools/'.length, -1))
      .sort();

    expect(routeToolSlugs).toHaveLength(71);
  });

  it('contains approved MV3 manifest with zero permissions and strict CSP', () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'ext', 'manifest.json'), 'utf8')
    );
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.name).toBe('LeelKit Offline');
    expect(manifest.permissions).toBeUndefined();
    expect(manifest.host_permissions).toBeUndefined();
    expect(manifest.sandbox).toBeUndefined();
    expect(manifest.content_security_policy.extension_pages).not.toContain('unsafe-inline');
    expect(manifest.background?.service_worker).toBe('background.js');
  });

  it('stages the PDF.js worker', () => {
    expect(fs.existsSync(path.join(rootDir, 'public', 'pdfjs', 'pdf.worker.min.mjs'))).toBe(true);
  });

  it('resolves asset URLs cleanly via BASE_URL', () => {
    expect(resolveAssetUrl('/logo.png')).toBe('/logo.png');
    expect(resolveAssetUrl('pdfjs/pdf.worker.min.mjs')).toBe('/pdfjs/pdf.worker.min.mjs');
  });
});
