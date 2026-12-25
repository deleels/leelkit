import { expect, test } from 'vitest';
// @ts-expect-error the studio has no types
import { addYarns, IDS } from '../../studio/flowers/yarns.js';
// @ts-expect-error the valley has no types
import { SKY, YARN } from '../../src/valley/colours.js';

test('the flowers leave the yarn of the dawn sky as it is', () => {
  expect(YARN.sky).toEqual([SKY, '#ffefb4', '#fcc49a', '#f0a0ac', 1]);
  expect(IDS).not.toContain('sky');
});

test('a yarn cannot take a name that is in use', () => {
  const before = structuredClone(YARN);
  expect(() => addYarns({ snow: ['#fff', '#fff', '#fff'], cloud: ['#000', '#000', '#000'] })).toThrow('cloud');
  expect(YARN).toEqual(before);
});
