import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { resolveAssetUrl } from '../../src/utils/assets';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');

describe('Page list and assets', () => {
  it('lists 65 pages, 61 of them tools', () => {
    const routes: string[] = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'specs', 'routes.json'), 'utf8')
    );
    expect(routes).toHaveLength(65);

    const routeToolSlugs = routes
      .filter((r) => r.startsWith('/tools/'))
      .map((r) => r.slice('/tools/'.length, -1))
      .sort();

    expect(routeToolSlugs).toHaveLength(61);
  });

  it('stages the PDF.js worker', () => {
    expect(fs.existsSync(path.join(rootDir, 'public', 'pdfjs', 'pdf.worker.min.mjs'))).toBe(true);
  });

  it('resolves asset URLs cleanly via BASE_URL', () => {
    expect(resolveAssetUrl('/logo.png')).toBe('/logo.png');
    expect(resolveAssetUrl('pdfjs/pdf.worker.min.mjs')).toBe('/pdfjs/pdf.worker.min.mjs');
  });
});
