import { describe, expect, it } from 'vitest';
import { searchToolHits } from '../../src/tools/registry';
import { loadLocaleBundle } from '../../src/i18n';

const top = (q: string, n = 3) => searchToolHits(q, n).map((hit) => hit.mode);

describe('tool search', () => {
  it('matches multi-word queries in any word order', () => {
    expect(top('compress pdf')).toContain('pdf-compress');
    expect(top('pdf compress')).toContain('pdf-compress');
    expect(top('merge pdf')).toContain('pdf-merge');
  });

  it('matches Indonesian names with the Indonesian interface and still matches English', async () => {
    await loadLocaleBundle('id');
    document.documentElement.lang = 'id';
    try {
      expect(top('gabung pdf', 5)).toContain('pdf-merge');
      expect(top('merge pdf', 5)).toContain('pdf-merge');
    } finally {
      document.documentElement.lang = 'en';
    }
  });
});
