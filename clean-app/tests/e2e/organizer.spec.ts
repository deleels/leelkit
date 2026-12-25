import { createCanvas } from '@napi-rs/canvas';
import { PDFDocument } from 'pdf-lib';
import { everythingIn, readPdf, saveWith } from '../features/files';
import { drawPdf, worstDifference, type Picture } from '../features/pixels';
import { makePdf } from '../features/samples';
import { expect, test, type Page } from './guard';

const PHONE = { width: 390, height: 844 };

async function open(page: Page, bytes: Uint8Array) {
  await page.goto('/tools/pdf-organizer/');
  await page.getByRole('main').locator('input[type=file]').first().setInputFiles({ name: 'mine.pdf', mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
  await expect(page.getByTestId('pdf-organizer-grid')).toBeVisible();
}

const button = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name, exact: true });
const pick = (page: Page, text: string) => page.getByRole('textbox', { name: 'Pages' }).fill(text);

async function save(page: Page, count: number) {
  await button(page, `Export Organized PDF (${count})`).click();
  return saveWith(page, 'Download Output');
}

function turned(picture: Picture, angle: number): Picture {
  const isSideways = angle % 180 !== 0;
  const canvas = createCanvas(isSideways ? picture.height : picture.width, isSideways ? picture.width : picture.height);
  const context = canvas.getContext('2d');
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((angle * Math.PI) / 180);
  context.drawImage(picture, -picture.width / 2, -picture.height / 2);
  return canvas;
}

test('turns, deletes and copies the right pages when some are already turned', async ({ page }) => {
  const source = await makePdf([
    { text: 'Alpha' }, { text: 'Bravo', turned: 90 }, { text: 'Charlie', secret: ' Zanzibar' }, { text: 'Delta', turned: 180 }, { text: 'Echo', turned: 270 }
  ]);
  expect(await everythingIn(source)).toContain('Zanzibar');
  await open(page, source);
  await pick(page, '1-2, 5');
  await button(page, 'Rotate selected pages left').click();
  await button(page, 'Rotate selected pages left').click();
  await button(page, 'Rotate selected pages left').click();
  await pick(page, '3');
  await button(page, 'Delete selected pages').click();
  await pick(page, '2, 4');
  await page.getByRole('spinbutton', { name: 'Copies' }).fill('2');
  await button(page, 'Duplicate selected pages').click();
  const file = await save(page, 8);

  const wanted = [[0, 90], [1, 90], [1, 90], [1, 90], [3, 0], [4, 90], [4, 90], [4, 90]];
  const { pages } = await readPdf(file);
  const names = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo'];
  expect(pages.map(({ text }) => text.trim())).toEqual(wanted.map(([index]) => names[index]));
  expect(pages.map(({ rotate }) => rotate)).toEqual([90, 180, 180, 180, 180, 0, 0, 0]);
  const [before, after] = [await drawPdf({ bytes: source }), await drawPdf(file)];
  wanted.forEach(([index, angle], n) => expect(worstDifference(after[n], turned(before[index], angle), [], { slip: 1 }), `page ${n + 1}`).toBeLessThan(12));
  const rest = await everythingIn(file.bytes);
  expect(rest).not.toContain('Zanzibar');
  expect(rest).not.toContain('Charlie');
});

test('keeps a form as it was when all pages are turned, and drops only the answers of deleted pages', async ({ page }) => {
  const doc = await PDFDocument.create();
  doc.setTitle('Application');
  for (const name of ['Ada', 'Grace', 'Edith']) {
    const field = doc.getForm().createTextField(`person.${name}`);
    field.setText(`Answer of ${name}`);
    field.addToPage(doc.addPage([300, 400]), { x: 30, y: 200, width: 200, height: 24 });
  }
  await open(page, await doc.save());
  await button(page, 'Select all').click();
  await button(page, 'Rotate selected pages right').click();
  const whole = await PDFDocument.load((await save(page, 3)).bytes);
  expect(whole.getTitle()).toBe('Application');
  expect(whole.getPages().map((p) => p.getRotation().angle)).toEqual([90, 90, 90]);
  expect(whole.getForm().getFields().map((field) => field.getName())).toEqual(['person.Ada', 'person.Grace', 'person.Edith']);

  await pick(page, '2');
  await button(page, 'Delete selected pages').click();
  const { bytes } = await save(page, 2);
  const trimmed = await PDFDocument.load(bytes);
  expect(trimmed.getForm().getFields().map((field) => field.getName())).toEqual(['person.Ada', 'person.Edith']);
  expect(trimmed.getForm().getTextField('person.Edith').getText()).toBe('Answer of Edith');
  expect(await everythingIn(bytes)).not.toContain('Grace');
});

test('changes many pages of a long file on a phone with a few taps', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page, await makePdf(Array.from({ length: 160 }, (_, n) => ({ text: `Sheet ${n + 1}.` }))));
  await pick(page, '2-100, 151-last');
  await expect(page.getByRole('status').filter({ hasText: 'selected' })).toHaveText('109 of 160 selected.');
  await button(page, 'Delete selected pages').click();
  await button(page, 'Select all').click();
  await button(page, 'Rotate selected pages right').click();
  await pick(page, 'first - 3');
  await page.getByLabel('Where the copies go').selectOption('end');
  await button(page, 'Duplicate selected pages').click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
  const { pages } = await readPdf(await save(page, 54));
  const kept = [1, ...Array.from({ length: 50 }, (_, n) => n + 101)];
  expect(pages.map(({ text }) => Number(/Sheet (\d+)\./.exec(text)?.[1]))).toEqual([...kept.slice(0, 3), ...kept.slice(0, 3), ...kept.slice(3)]);
  expect(pages.every(({ rotate }) => rotate === 90)).toBe(true);
});

test('says which typed pages do not exist and never deletes every page', async ({ page }) => {
  await open(page, await makePdf([{ text: 'One' }, { text: 'Two' }, { text: 'Three' }]));
  await expect(button(page, 'Delete selected pages')).toBeDisabled();
  await pick(page, '2, 9, x');
  await expect(page.getByText('1 of 3 selected. Not a page here, so left out: 9, x')).toBeVisible();
  await pick(page, 'all');
  await expect(button(page, 'Delete selected pages')).toBeDisabled();
  await button(page, 'Clear').click();
  await pick(page, '2-99');
  await expect(page.getByText('2 of 3 selected. This file has 3 pages.')).toBeVisible();
  await pick(page, 'last');
  await expect(page.getByText('1 of 3 selected.')).toBeVisible();
  await expect(page.getByLabel('Where the copies go')).toHaveCount(0);
  await button(page, 'Select all').click();
  await expect(page.getByLabel('Where the copies go')).toBeVisible();
  await expect(button(page, 'Select all')).toHaveCount(0);
  await button(page, 'Clear').click();
  await page.getByRole('checkbox', { name: 'Select card 3' }).check();
  await expect(page.getByRole('textbox', { name: 'Pages' })).toHaveValue('3');
  await button(page, 'Move card 3 left').click();
  await expect(page.getByRole('textbox', { name: 'Pages' })).toHaveValue('2');
});

const longFile = (length = 120) => makePdf(Array.from({ length }, (_, n) => ({ text: `Sheet ${n + 1}.` })));

test('locks the pages while a file is being saved, so the file is what the screen shows', async ({ page }) => {
  await open(page, await longFile(800));
  await button(page, 'Delete card 1').click();
  const remove = button(page, 'Delete card 2');
  await remove.scrollIntoViewIfNeeded();
  const box = (await remove.boundingBox())!;
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const save = page.getByRole('main').getByRole('button', { name: /^Export Organized PDF/ });
  expect(await remove.evaluate((el, { x, y }) => el.contains(document.elementFromPoint(x, y)), middle)).toBe(true);
  await save.evaluate((el: HTMLButtonElement) => el.click());
  await page.mouse.click(middle.x, middle.y);
  await expect(save).toBeDisabled();
  const { pages } = await readPdf(await saveWith(page, 'Download Output'));
  expect(pages).toHaveLength(799);
  await expect(save).toHaveText('Export Organized PDF (799)');
  await remove.click();
  await expect(page.getByTestId('pdf-result-summary')).toHaveCount(0);
});

test('drops a finished file when another one was opened during the save', async ({ page }) => {
  await open(page, await longFile(800));
  await button(page, 'Delete card 1').click();
  await page.evaluate(() => {
    (window as unknown as { seen: string[] }).seen = [];
    new MutationObserver(() => {
      const [result, source] = ['pdf-result-summary', 'pdf-source-meta'].map((id) => document.querySelector(`[data-testid=${id}]`)?.textContent ?? '');
      if (result && source.includes('other.pdf')) (window as unknown as { seen: string[] }).seen.push(result);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  const other = Buffer.from(await makePdf([{ text: 'Other' }])).toString('base64');
  await page.evaluate(async (base64) => {
    const input = document.querySelector<HTMLInputElement>('main input[type=file]')!;
    const files = new DataTransfer();
    files.items.add(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], 'other.pdf', { type: 'application/pdf' }));
    [...document.querySelectorAll('button')].find((b) => b.textContent?.startsWith('Export Organized'))!.click();
    input.files = files.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, other);
  await expect(page.getByTestId('pdf-source-meta')).toContainText('other.pdf');
  await expect(button(page, 'Export Organized PDF (1)')).toBeEnabled();
  await expect(page.getByTestId('pdf-result-summary')).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([]);
});

test('keeps the keyboard focus on a button after pages are deleted', async ({ page }) => {
  await open(page, await makePdf([{ text: 'One' }, { text: 'Two' }, { text: 'Three' }, { text: 'Four' }]));
  await pick(page, '1');
  await button(page, 'Delete selected pages').focus();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Select all')).toBeFocused();
  await button(page, 'Delete card 3').focus();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Delete card 2')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Select all')).toBeFocused();
});

test('shows the pages of a very long list when you scroll to them', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page, await longFile());
  await button(page, 'Select all').click();
  await page.getByRole('spinbutton', { name: 'Copies' }).fill('9');
  await button(page, 'Duplicate selected pages').click();
  const cards = page.getByTestId('pdf-organizer-grid').locator('> div');
  await expect(cards).toHaveCount(1200);
  await expect(button(page, 'Delete card 1200')).toHaveCount(0);
  await expect(page.getByRole('img', { name: 'Page 1200', exact: true })).toHaveCount(1);
  await cards.last().scrollIntoViewIfNeeded();
  await button(page, 'Delete card 1200').click();
  await expect(cards).toHaveCount(1199);
});
