import fs from 'node:fs';
import path from 'node:path';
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

async function dropFromDisk(page: Page, target: string, files: string[]) {
  const box = (await page.locator(target).first().boundingBox())!;
  const at = { x: box.x + box.width / 2, y: box.y + 20 };
  const session = await page.context().newCDPSession(page);
  for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
    await session.send('Input.dispatchDragEvent', { type, ...at, data: { items: [], files, dragOperationsMask: 1 } });
  }
}

const NO_FOLDERS = 'Folders cannot be added, only files.';

for (const { at, target, shown, name } of [
  { at: '/tools/pdf-compress/', target: SHEET, shown: '[data-testid=pdf-row]', name: 'a.pdf' },
  { at: '/tools/pdf-compress/', target: OUTSIDE, shown: '[data-testid=pdf-row]', name: 'a.pdf' },
  { at: '/tools/pdf-split/', target: SHEET, shown: 'main', name: 'a.pdf' },
  { at: '/tools/batch-convert/', target: SHEET, shown: 'main', name: 'a.jpg' },
  { at: '/', target: 'header', shown: 'dialog[open]', name: 'a.pdf' }
]) {
  test(`a folder dropped on ${target} of ${at} is refused and the file beside it is added`, async ({ page }, info) => {
    const folder = info.outputPath('My folder');
    const file = info.outputPath(name);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, 'inside.pdf'), 'x');
    fs.writeFileSync(file, name.endsWith('.jpg') ? photo(1, 300, 200) : await photoPdf('a', 1, 1));
    await page.goto(at);
    if (at !== '/') await page.locator('section input[type=file]').first().waitFor({ state: 'attached' });
    await dropFromDisk(page, target, [folder]);
    await expect(page.getByRole('alert').filter({ hasText: NO_FOLDERS })).toBeVisible();
    await expect(page.locator('body')).not.toContainText('My folder');
    await dropFromDisk(page, target, [folder, file]);
    await expect(page.locator(shown).first()).toContainText(name);
    await expect(page.getByText(NO_FOLDERS)).toBeVisible();
    await expect(page.locator('body')).not.toContainText('My folder');
  });
}

for (const touch of [true, false]) {
  test(`dropping is ${touch ? 'not ' : ''}offered with ${touch ? 'a finger' : 'a mouse'}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 800 }, isMobile: touch, hasTouch: touch });
    const page = await context.newPage();
    for (const [at, text] of [['/tools/pdf-compress/', 'Drop one or more PDFs here'], ['/', 'Drop a file anywhere']]) {
      await page.goto(at);
      await expect(page.locator('main button', { hasText: /^Choose (PDFs|file)$/ })).toBeVisible();
      await expect(page.getByText(text)).toBeVisible({ visible: !touch });
    }
    await context.close();
  });
}
