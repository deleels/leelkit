import fs from 'node:fs';
import { TOOL_GROUPS, modesOf } from '../../src/tools/groups';
import { FEATURES } from '../features/list';
import { expect, test } from './guard';

test('every tool mode is in the feature list, and nothing else is', () => {
  expect(Object.keys(FEATURES).sort()).toEqual(TOOL_GROUPS.flatMap(modesOf).sort());
});

for (const [slug, feature] of Object.entries(FEATURES)) {
  test(`${slug}: ${feature.does}`, async ({ page }) => {
    await page.goto(`/tools/${slug}/`);
    await feature.run(page);
    await page.evaluate(() => { window.scrollTo(0, 0); });
    await page.screenshot({ path: `test-results/proof/${slug}.png`, fullPage: true });
    fs.writeFileSync(`test-results/proof/${slug}.json`, JSON.stringify({ slug, does: feature.does, proof: feature.proof }));
  });
}
