import { photo, photoPdf, upload, type Upload } from '../features/compress-samples';
import type { saveWith } from '../features/files';
import { expect, test } from './guard';

type Page = Parameters<typeof saveWith>[0];

async function drop(page: Page, target: string, files: Upload[]) {
  const data = await page.evaluateHandle((list) => {
    const transfer = new DataTransfer();
    for (const { name, mimeType, base64 } of list) transfer.items.add(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], name, { type: mimeType }));
    return transfer;
  }, files.map(({ name, mimeType, buffer }) => ({ name, mimeType, base64: buffer.toString('base64') })));
  for (const type of ['dragenter', 'dragover', 'drop']) await page.dispatchEvent(target, type, { dataTransfer: data });
}

const SHEET = 'section .jk-file-drop';
const OUTSIDE = 'h1';
const pdfs = async (...names: string[]) => Promise.all(names.map(async (name, index) => upload(name, await photoPdf(name, index + 1, 1))));
const pictures = (...names: string[]): Upload[] => names.map((name, index) => ({ name, mimeType: 'image/jpeg', buffer: photo(index + 1, 300, 200) }));

test('Compress PDF adds every dropped file, inside and outside the sheet', async ({ page }) => {
  await page.goto('/tools/pdf-compress/');
  const rows = page.getByTestId('pdf-row');
  await drop(page, SHEET, await pdfs('a.pdf', 'b.pdf'));
  await expect(rows).toHaveCount(2);
  await drop(page, OUTSIDE, await pdfs('c.pdf', 'd.pdf', 'e.pdf'));
  await expect(rows).toHaveCount(5);
  await drop(page, '[data-testid=pdf-row]', await pdfs('f.pdf', 'g.pdf'));
  await expect(rows).toHaveCount(7);
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('Compress PDF opens the tool chooser for a file it cannot use', async ({ page }) => {
  await page.goto('/tools/pdf-compress/');
  await drop(page, OUTSIDE, pictures('photo.jpg'));
  await expect(page.getByRole('dialog')).toBeVisible();
});

for (const { slug, files, shown } of [
  { slug: 'pdf-merge', files: () => pdfs('a.pdf', 'b.pdf'), shown: ['a.pdf', 'b.pdf'] },
  { slug: 'pdf-interleave', files: () => pdfs('a.pdf', 'b.pdf'), shown: ['a.pdf', 'b.pdf'] },
  { slug: 'images-to-pdf', files: async () => pictures('a.jpg', 'b.jpg'), shown: ['a.jpg', 'b.jpg'] },
  { slug: 'image-combine', files: async () => pictures('a.jpg', 'b.jpg'), shown: ['a.jpg', 'b.jpg'] },
  { slug: 'batch-convert', files: async () => pictures('a.jpg', 'b.jpg'), shown: ['a.jpg', 'b.jpg'] }
]) {
  test(`${slug} adds every file that is dropped outside the sheet`, async ({ page }) => {
    await page.goto(`/tools/${slug}/`);
    await page.locator('section input[type=file]').first().waitFor({ state: 'attached' });
    await drop(page, OUTSIDE, await files());
    for (const name of shown) await expect(page.getByRole('main')).toContainText(name);
    await expect(page.getByRole('dialog')).toBeHidden();
  });
}

test('a tool for one file still opens the tool chooser', async ({ page }) => {
  await page.goto('/tools/pdf-split/');
  await page.locator('section input[type=file]').first().waitFor({ state: 'attached' });
  await drop(page, OUTSIDE, await pdfs('a.pdf', 'b.pdf'));
  await expect(page.getByRole('dialog')).toBeVisible();
});
