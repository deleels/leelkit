import { expect, it } from 'vitest';
import { formatBytes } from '../../src/utils/format-bytes';

it('writes a size with one decimal in the largest unit that fits', () => {
  expect([0, 298, 1024, 359_117, 1_048_570, 11_964_252, 2 ** 31].map(formatBytes)).toEqual(['0 B', '298 B', '1.0 KB', '350.7 KB', '1.0 MB', '11.4 MB', '2.0 GB']);
});
