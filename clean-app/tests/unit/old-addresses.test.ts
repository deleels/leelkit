import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { OLD_ADDRESSES, currentAddress } from '../../src/utils/old-addresses';

const PAGES: string[] = JSON.parse(fs.readFileSync('specs/routes.json', 'utf8'));

describe('old addresses', () => {
  it('turns an old /id/ address into the English one', () => {
    expect(currentAddress('/id/tools/pdf-merge/')).toBe('/tools/pdf-merge/');
    expect(currentAddress('/id/')).toBe('/');
    expect(currentAddress('/id')).toBe('/');
    expect(currentAddress('/id//example.com/')).toBe('/example.com/');
    expect(currentAddress('/ideas/')).toBe('/ideas/');
    expect(currentAddress('/tools/id/')).toBe('/tools/id/');
  });

  it.each(['/favorites', '/favorites/', '/recent/', '/settings/', '/id/favorites/', '/id/recent', '/id/settings/'])(
    'opens the home page for %s',
    (old) => expect(currentAddress(old)).toBe('/')
  );

  it.each(['/tools/pdf-rotate', '/tools/pdf-delete-pages/', '/id/tools/pdf-duplicate/', '/id/tools/pdf-rotate'])(
    'opens the page organizer for %s',
    (old) => expect(currentAddress(old)).toBe('/tools/pdf-organizer/')
  );

  it.each(['/tools/pdf-bates', '/tools/pdf-bates/', '/id/tools/pdf-bates', '/id/tools/pdf-bates/'])(
    'opens the page numbers for %s',
    (old) => expect(currentAddress(old)).toBe('/tools/pdf-page-numbers/')
  );

  it('leads every address in the table from a page that is gone to a page that exists', () => {
    for (const [old, now] of Object.entries(OLD_ADDRESSES)) {
      expect(old).toMatch(/^\/.+\/$/);
      expect(PAGES, `${old} still exists`).not.toContain(old);
      expect(PAGES, `${old} leads to ${now}`).toContain(now);
    }
  });

  it('leaves the address of every page as it is', () => {
    for (const page of PAGES) expect(currentAddress(page)).toBe(page);
  });
});
