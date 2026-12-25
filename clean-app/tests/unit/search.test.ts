import { describe, expect, it } from 'vitest';
import { searchToolHits } from '../../src/tools/registry';

const top = (q: string, n = 3) => searchToolHits(q, n).map((hit) => hit.mode);

describe('tool search', () => {
  it('matches multi-word queries in any word order', () => {
    expect(top('compress pdf')).toContain('pdf-compress');
    expect(top('pdf compress')).toContain('pdf-compress');
    expect(top('merge pdf')).toContain('pdf-merge');
    expect(top('pdf merge', 5)).toContain('pdf-merge');
  });

  it.each(['rotate', 'rotate pdf', 'rotate pages', 'delete pages', 'remove pages', 'delete page', 'delete pdf pages', 'remove pdf pages', 'rotate pdf pages', 'duplicate', 'duplicate pages', 'duplicate pdf pages', 'copy pages', '180', 'landscape'])(
    'opens the page organizer for "%s"',
    (query) => expect(top(query, 40)).toContain('pdf-organizer')
  );
});
