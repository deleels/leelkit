import { beforeEach } from 'vitest';
import { preloadAllLazyComponents } from '../src/utils/lazy-component';

// Dispatchers load each mode's code on demand. Unit tests render them synchronously,
// so load that code before each test.
beforeEach(async () => {
  await preloadAllLazyComponents();
});
