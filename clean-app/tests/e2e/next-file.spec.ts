import fs from 'node:fs';
import { TOOL_GROUPS, modesOf } from '../../src/tools/groups';
import { expect, test, type Page } from './guard';

interface Finished {
  sample?: string;
  steps?: Array<string | RegExp>;
  shows: string | RegExp;
  keeps?: string;
  opensLocked?: true;
  leavesList?: string;
}

const EXPORTED = /^(Exported \d|.*B downloaded\.)/;
const reading = (shows: RegExp): Finished => ({ shows });
const pressing = (...steps: Array<string | RegExp>): Finished => ({ steps, shows: 'Download Output' });
const stamping: Finished = { steps: ['Download PDF'], shows: EXPORTED, keeps: 'sample-general.pdf' };
const batch: Finished = { shows: 'Download ZIP (2)', leavesList: 'Download ZIP (2)' };

const TOOLS: Record<string, Finished> = {
  'pdf-compress': { steps: ['Compress PDF'], shows: 'Download Compressed PDF' },
  'pdf-organizer': pressing(/^Export Organized PDF/),
  'pdf-delete-blank': { ...pressing(/^Remove \d Blank/), sample: 'Load Sample w/ Blanks' },
  'pdf-extract': pressing('Extract 2 Selected'),
  'pdf-reverse': pressing('Reverse Page Order'),
  'pdf-merge': { ...pressing('Merge 2 PDFs'), sample: 'Load Sample PDFs' },
  'pdf-split': { steps: ['Split PDF'], shows: 'Download All as ZIP' },
  'pdf-resize': pressing('Resize to A4'),
  'pdf-crop': pressing('Apply Crop'),
  'pdf-margins': pressing('Add Margins'),
  'pdf-n-up': pressing(/^Create 4-Up/),
  'pdf-flatten': { ...pressing('Flatten Form Fields'), sample: 'Load Sample Form PDF' },
  'pdf-editor': { steps: ['Add Text Box to Page', 'Download PDF'], shows: EXPORTED, keeps: 'sample-general.pdf' },
  'pdf-sign': { steps: ['Type', 'Generate & Use Signature', 'Place Signature on Page 1', 'Download Signed PDF'], shows: EXPORTED, keeps: 'sample-contract.pdf' },
  'pdf-redact': { steps: ['Mark', 'Export Redacted PDF'], shows: /^Download Again/, keeps: 'sample-redact.pdf' },
  'pdf-header-footer': stamping,
  'pdf-page-numbers': stamping,
  'pdf-add-date': stamping,
  'pdf-watermark': stamping,
  'images-to-pdf': { sample: 'Load Sample Images', steps: ['Build PDF (3)'], shows: 'Download PDF' },
  'pdf-to-images': reading(/^Download ZIP/),
  'pdf-images': reading(/^Download All ZIP/),
  'pdf-to-text': reading(/^Download .txt/),
  'pdf-protect': { steps: ['Encrypt & Protect PDF'], shows: 'Download Protected PDF' },
  'pdf-unlock': { steps: ['Unlock PDF'], shows: 'Download Unlocked PDF', opensLocked: true },
  'pdf-change-password': { steps: ['Change Password'], shows: 'Download Re-encrypted PDF', opensLocked: true },
  'pdf-remove-metadata': { steps: ['Remove All Metadata'], shows: 'Download Cleaned PDF' },
  'image-convert': reading(/^Download/),
  'image-compress': reading(/^Download/),
  'image-transform': reading(/^Download/),
  'batch-convert': batch,
  'batch-compress': batch,
  'batch-resize': batch,
  'batch-crop': batch,
  'batch-rotate': batch,
  'image-watermark': { steps: ['Download Watermarked PNG'], shows: 'continue-bar', keeps: 'sample-photo.png' },
  'image-redact': { steps: ['Add Sample Redaction Box', 'Export Redacted PNG'], shows: 'continue-bar', keeps: 'sample-dashboard.png' },
  'image-combine': { sample: 'Load Sample Images', steps: ['Export Composite'], shows: 'continue-bar', leavesList: 'Export Composite' },
  'image-metadata': reading(/^Export JSON/),
  'remove-metadata': reading(/^Download Clean Image/)
};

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

const main = (page: Page) => page.getByRole('main');
const resultOf = (page: Page, shows: string | RegExp) => {
  if (shows === 'continue-bar') return page.getByTestId('continue-bar');
  return shows === EXPORTED ? main(page).getByText(shows) : main(page).getByRole('button', { name: shows, exact: true }).first();
};

async function finish(page: Page, slug: string, isFirstTime: boolean) {
  const { sample = slug.startsWith('pdf') ? 'Load Sample PDF' : 'Load Sample Image', steps = [], shows } = TOOLS[slug];
  const loadSample = main(page).getByRole('button', { name: sample, exact: true });
  if (isFirstTime || await loadSample.isVisible()) await loadSample.click();
  if (slug === 'pdf-protect') await page.locator('#protect-pw').fill('new');
  if (slug === 'pdf-change-password') await page.locator('#chg-new-pw').fill('new');
  for (const name of steps) await main(page).getByRole('button', { name, exact: true }).first().click();
  await expect(resultOf(page, shows)).toBeVisible();
}

test('every PDF and image tool is in this list', () => {
  expect(Object.keys(TOOLS).sort()).toEqual(TOOL_GROUPS.flatMap(modesOf).sort());
});

for (const [slug, { shows, keeps, opensLocked, leavesList }] of Object.entries(TOOLS)) {
  test(`${slug} removes the finished result when the next file does not open`, async ({ page }) => {
    await page.goto(`/tools/${slug}/`);
    for (const [round, { kind, ...refused }] of (slug.startsWith('pdf') ? REFUSED_PDFS : REFUSED_IMAGES).entries()) {
      await test.step(kind, async () => {
        await finish(page, slug, round === 0);
        await main(page).locator('input[type=file]').first().setInputFiles(refused);
        if (opensLocked && kind === 'locked') {
          await expect(main(page).getByText(refused.name)).toBeVisible();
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
