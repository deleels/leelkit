import fs from 'node:fs';
import { TOOL_GROUPS, modesOf } from '../../src/tools/groups';
import { expect, test } from './guard';
import { TOOLS, finish, main, refusedRow, resultOf } from './tool-steps';

const PDF = 'application/pdf';
const REFUSED_PDFS = [
  { kind: 'damaged', name: 'refused.pdf', mimeType: PDF, buffer: fs.readFileSync('tests/fixtures/locked/pw-objstm.pdf').subarray(0, 300) },
  { kind: 'wrong type', name: 'refused.pdf', mimeType: PDF, buffer: Buffer.from('Only words') },
  { kind: 'locked', name: 'refused.pdf', mimeType: PDF, buffer: fs.readFileSync('tests/fixtures/locked/pw-objstm.pdf') }
];
const REFUSED_IMAGES = [
  { kind: 'damaged', name: 'refused.png', mimeType: 'image/png', buffer: Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex') },
  { kind: 'wrong type', name: 'refused.png', mimeType: 'text/plain', buffer: Buffer.from('Only words') }
];

test('every PDF and image tool is in this list', () => {
  expect(Object.keys(TOOLS).sort()).toEqual(TOOL_GROUPS.flatMap(modesOf).sort());
});

for (const [slug, { shows, keeps, opensLocked, leavesList, namesFilesInRows }] of Object.entries(TOOLS)) {
  test(`${slug} removes the finished result when the next file does not open`, async ({ page }) => {
    await page.goto(`/tools/${slug}/`);
    for (const [round, { kind, ...refused }] of (slug.startsWith('pdf') ? REFUSED_PDFS : REFUSED_IMAGES).entries()) {
      await test.step(kind, async () => {
        if (namesFilesInRows) await page.goto(`/tools/${slug}/`);
        await finish(page, slug, round === 0 || Boolean(namesFilesInRows));
        await main(page).locator('input[type=file]').first().setInputFiles(refused);
        if (opensLocked && kind === 'locked') {
          await expect(main(page).getByText(refused.name)).toBeVisible();
        } else if (namesFilesInRows) {
          await expect(refusedRow(page, refused.name)).toContainText({ damaged: 'This PDF is damaged', 'wrong type': 'This file is not a PDF.', locked: 'This PDF is locked with a password.' }[kind]!);
        } else {
          await expect(main(page).getByRole('alert')).toBeVisible();
          await expect(main(page).locator('xpath=.//*[contains(text(), "refused.") and not(ancestor-or-self::*[@role="alert"])]')).toHaveCount(0);
        }
        if (leavesList) await expect(main(page).getByRole('button', { name: leavesList, exact: true })).toBeVisible();
        if (shows !== leavesList) await expect(resultOf(page, shows)).toBeHidden();
        await expect(page.getByTestId('continue-bar')).toBeHidden();
        await expect(main(page).getByText(/^Rendering page/)).toBeHidden();
        if (keeps) await expect(main(page).getByRole('alert')).toContainText(`"${keeps}" is still open with your changes.`);
        if (slug === 'pdf-editor') await expect(main(page).getByRole('button', { name: 'Undo', exact: true })).toBeEnabled();
        if (slug === 'pdf-merge') await expect(main(page).getByTestId('pdf-merge-queue').getByRole('textbox')).toHaveCount(2);
        await page.screenshot({ path: `test-results/next-file/${slug}-${kind}.png` });
      });
    }
  });
}
