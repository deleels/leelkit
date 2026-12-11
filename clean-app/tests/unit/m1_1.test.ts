import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { resolveAssetUrl } from '../../src/utils/assets';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

describe('M1.1 Clean-Room Workspace & Harness', () => {
  it('maps all 549 tool slugs 1-to-1 in specs/progress.json against specs/routes.json', () => {
    const routes: string[] = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'specs', 'routes.json'), 'utf8')
    );
    const locales: string[] = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'specs', 'locales.json'), 'utf8')
    );
    const progress = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'specs', 'progress.json'), 'utf8')
    );

    expect(routes).toHaveLength(568);
    expect(locales).toHaveLength(21);

    const routeToolSlugs = routes
      .filter((r) => r.startsWith('/tools/'))
      .map((r) => r.slice('/tools/'.length, -1))
      .sort();

    expect(routeToolSlugs).toHaveLength(549);
    expect(Object.keys(progress.tools).sort()).toEqual(routeToolSlugs);
    expect(progress.milestones['M1.1']).toBeDefined();
    expect(progress.milestones['M13.1']).toBeDefined();
  });

  it('contains approved MV3 manifest with zero permissions and strict CSP', () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'ext', 'manifest.json'), 'utf8')
    );
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.name).toBe('ToolBox-Jellykit Site Offline');
    expect(manifest.permissions).toBeUndefined();
    expect(manifest.host_permissions).toBeUndefined();
    expect(manifest.sandbox?.pages).toEqual(['playground.html']);
    expect(manifest.content_security_policy.extension_pages).not.toContain('unsafe-inline');
    expect(manifest.background?.service_worker).toBe('background.js');
  });

  it('stages BusyTeX MV3 worker without blob URLs or .raw duplicates', () => {
    const workerPath = path.join(rootDir, 'public', 'tex', 'tex-worker.js');
    expect(fs.existsSync(workerPath)).toBe(true);
    const workerSrc = fs.readFileSync(workerPath, 'utf8');
    expect(workerSrc).not.toContain('URL.createObjectURL');
    expect(workerSrc).toContain('importScripts(jsUrl)');
    expect(fs.existsSync(path.join(rootDir, 'public', 'pdfjs', 'pdf.worker.min.mjs'))).toBe(true);
  });

  it('resolves asset URLs cleanly via BASE_URL', () => {
    expect(resolveAssetUrl('/icon.svg')).toBe('/icon.svg');
    expect(resolveAssetUrl('pdfjs/pdf.worker.min.mjs')).toBe('/pdfjs/pdf.worker.min.mjs');
    expect(resolveAssetUrl('tex/tex-worker.js')).toBe('/tex/tex-worker.js');
  });
});
