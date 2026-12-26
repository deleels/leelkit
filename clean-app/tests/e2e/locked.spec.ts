import fs from 'node:fs';
import { encryptPDF } from '@pdfsmaller/pdf-encrypt-lite';
import { PDFDocument } from 'pdf-lib';
import { LockedPdfError } from '../../src/engines/open-pdf';
import { TOOL_GROUPS, modesOf } from '../../src/tools/groups';
import { needsPassword, readImage, readPdf, readZip, saveWith } from '../features/files';
import { checkered, makePdf } from '../features/samples';
import { expect, test, type Page } from './guard';
import { TOOLS, refusedRow } from './tool-steps';

const file = (name: string) => ({ name: `${name}.pdf`, mimeType: 'application/pdf', buffer: fs.readFileSync(`tests/fixtures/locked/${name}.pdf`) });
const choose = (page: Page, ...names: string[]) => page.getByRole('main').locator('input[type=file]').first().setInputFiles(names.map(file));
const press = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name, exact: true }).first().click();

const UNLOCKERS = ['pdf-unlock', 'pdf-change-password'];
const READERS: Record<string, RegExp> = { 'pdf-to-images': /^Download ZIP/, 'pdf-images': /^Download /, 'pdf-to-text': /^Download .txt/ };
const ASKS_ON_START: Record<string, string> = { 'pdf-compress': 'Compress PDF' };
const pdfModes = TOOL_GROUPS.filter(({ category }) => category === 'pdf').flatMap(modesOf).filter((slug) => slug !== 'images-to-pdf');

for (const slug of pdfModes.filter((mode) => !UNLOCKERS.includes(mode) && !(mode in READERS))) {
  test(`${slug} refuses a locked PDF and saves nothing`, async ({ page }) => {
    await page.goto(`/tools/${slug}/`);
    await choose(page, 'web-rc4');
    if (slug in ASKS_ON_START) await press(page, ASKS_ON_START[slug]);
    const { message } = new LockedPdfError(slug === 'pdf-merge' ? 'web-rc4.pdf' : undefined);
    if (TOOLS[slug].namesFilesInRows) await expect(refusedRow(page, 'web-rc4.pdf')).toHaveText(`Not done. ${message}`);
    else await expect(page.getByRole('main').getByRole('alert')).toHaveText(message);
    await expect(page.getByRole('main').getByRole('button', { name: /download|export|save/i })).toHaveCount(0);
    await expect(page.getByTestId('continue-bar')).toBeHidden();
    await page.screenshot({ path: `test-results/locked/${slug}.png` });
  });
}

for (const [slug, button] of Object.entries(READERS)) {
  test(`${slug} reads a locked PDF that opens without a password, and names the lock when it needs one`, async ({ page }) => {
    await page.goto(`/tools/${slug}/`);
    const doc = await PDFDocument.load(await makePdf([{ text: 'LeelKit Local PDF Sample' }, { text: 'Two' }]));
    doc.getPage(1).drawImage(await doc.embedPng(checkered(80, 80)));
    const locked = await encryptPDF(await doc.save(), '', { ownerPassword: 'owner' });
    await page.getByRole('main').locator('input[type=file]').first().setInputFiles({ name: 'mine.pdf', mimeType: 'application/pdf', buffer: Buffer.from(locked) });
    const saved = await saveWith(page, button);
    if (slug === 'pdf-to-text') expect(Buffer.from(saved.bytes).toString('utf8')).toContain('LeelKit Local PDF Sample');
    else for (const image of saved.name.endsWith('zip') ? readZip(saved) : [saved]) expect((await readImage(page, image)).colours).toBeGreaterThan(1);
    await page.goto(`/tools/${slug}/`);
    await choose(page, 'pw-objstm');
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(new LockedPdfError().message);
    await expect(page.getByRole('main').getByRole('button', { name: /download/i })).toHaveCount(0);
  });
}

test('names the locked file among several PDFs to merge', async ({ page }) => {
  await page.goto('/tools/pdf-merge/');
  await press(page, 'Load Sample PDFs');
  await choose(page, 'web-aes');
  await expect(page.getByRole('main').getByRole('alert')).toHaveText(new LockedPdfError('web-aes.pdf').message);
  await expect(page.getByRole('button', { name: 'Merge 2 PDFs', exact: true })).toBeVisible();
});

for (const name of ['web-aes', 'rc4-40']) {
  test(`Unlock with an empty password box makes ${name} usable in the other tools`, async ({ page }) => {
    await page.goto('/tools/pdf-unlock/');
    await choose(page, name);
    await press(page, 'Unlock PDF');
    const open = await saveWith(page, 'Download Unlocked PDF');
    expect(await needsPassword(open)).toBe(false);
    await page.goto('/tools/pdf-reverse/');
    await page.getByRole('main').locator('input[type=file]').first().setInputFiles({ name: open.name, mimeType: 'application/pdf', buffer: Buffer.from(open.bytes) });
    await press(page, 'Reverse Page Order');
    expect((await readPdf(await saveWith(page, 'Download Output'))).pages.length).toBe((await readPdf(open)).pages.length);

    await page.goto('/tools/pdf-change-password/');
    await choose(page, name);
    await page.locator('#chg-new-pw').fill('new');
    await press(page, 'Change Password');
    expect(await needsPassword(await saveWith(page, 'Download Re-encrypted PDF'))).toBe(true);
  });
}
