import { build } from 'vite';

const target = process.argv[2];
if (target !== 'web' && target !== 'ext') {
  console.error('[vite-build] Name the build to make: web or ext.');
  process.exit(1);
}
process.env.BUILD_TARGET = target;
await build();
