import { beforeEach } from 'vitest';
import { preloadAllLazyComponents } from '../src/utils/lazy-component';

beforeEach(async () => {
  await preloadAllLazyComponents();
});
