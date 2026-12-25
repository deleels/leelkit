import { expect, it } from 'vitest';
import { tx } from '../../src/i18n/ui';

it('fills in the values of a text', () => {
  expect(tx('Choose PDF')).toBe('Choose PDF');
  expect(tx('Page {pageNumber}', { pageNumber: 3 })).toBe('Page 3');
});
