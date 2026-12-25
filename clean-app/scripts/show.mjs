import { spawnSync } from 'node:child_process';
import { writeProofPage } from './proof-page.mjs';
import { appDir } from './tree-hash.mjs';

const slugs = process.argv.slice(2);
if (slugs.length === 0 || slugs.some((slug) => !/^[a-z0-9-]+$/.test(slug))) {
  console.error('Name one or more tools, such as: npm run show pdf-merge image-convert');
  process.exit(1);
}
const run = spawnSync(`npm run bundle:web --silent && npx playwright test features.spec --grep "(${slugs.join('|')}):"`, { cwd: appDir, shell: true, stdio: 'inherit' });
const page = writeProofPage();
if (page) console.log(`Pictures: ${page}`);
process.exit(run.status ?? 1);
