import fs from 'node:fs';
import { croppedPdf, damagedPdf, endlessPdf, hugePagePdf, lockedAgainstChangesPdf, lockedPdf, photoPdf, smallPdf, turnedPdf, upload, type Upload } from '../features/compress-samples';
import { readPdf, readZip, saveWith } from '../features/files';
import { drawImage, drawPdf, shareOf } from '../features/pixels';
import { formatBytes } from '../../src/utils/format-bytes';
import { expect, test } from './guard';

type Page = Parameters<typeof saveWith>[0];

const rows = (page: Page) => page.getByTestId('pdf-row');
const row = (page: Page, name: string) => rows(page).filter({ hasText: name });
const button = (page: Page, name: string | RegExp) => page.getByRole('main').getByRole('button', { name, exact: true });
const choose = (page: Page, files: Upload[]) => page.locator('section input[type=file]').first().setInputFiles(files);
const compressWorkers = (page: Page) => page.workers().filter((worker) => /compress(-task)?\.worker/.test(worker.url())).length;

const finish = async (page: Page, text: string) => {
  await expect(button(page, 'Cancel')).toHaveCount(0, { timeout: 25_000 });
  await expect(page.getByTestId('compress-total')).toContainText(text);
};

test.beforeEach(async ({ page }) => { await page.goto('/tools/pdf-compress/'); });

test('a mixed batch does every good file and says why the others were not done', async ({ page }) => {
  const [first, second, small] = [await photoPdf('First', 1), await photoPdf('Second', 2), smallPdf()];
  await choose(page, [
    upload('report.pdf', first), upload('locked.pdf', await lockedPdf()), upload('damaged.pdf', await damagedPdf()),
    { name: 'photo.pdf', mimeType: 'application/pdf', buffer: Buffer.from('this is not a pdf') },
    upload('empty.pdf', new Uint8Array()), upload('report.pdf', second), upload('small.pdf', small)
  ]);
  await expect(row(page, 'locked.pdf')).toContainText('locked with a password');
  await expect(row(page, 'damaged.pdf')).toContainText('damaged');
  await expect(page.getByTestId('compress-total')).toHaveCount(0);
  await button(page, 'Compress 3 PDFs').click();
  await finish(page, '3 of 7 PDFs done');
  await expect(page.getByTestId('compress-total')).toContainText('4 could not be done');
  await expect(row(page, 'locked.pdf')).toContainText('locked with a password');
  await expect(row(page, 'damaged.pdf')).toContainText('damaged');
  await expect(row(page, 'photo.pdf')).toContainText('not a PDF');
  await expect(row(page, 'empty.pdf')).toContainText('not a PDF');
  await expect(row(page, 'small.pdf')).toContainText('your original file is kept');

  const files = readZip(await saveWith(page, 'Download all (ZIP)'));
  expect(files.map(({ name }) => name)).toEqual(['report-compressed.pdf', 'report-compressed-2.pdf', 'small.pdf']);
  expect(Buffer.from(files[2].bytes).equals(Buffer.from(small))).toBe(true);
  for (const [index, original] of [first, second].entries()) {
    expect(files[index].bytes.length).toBeLessThan(original.length * 0.6);
  }
  await expect(page.getByRole('status').filter({ hasText: 'done' })).toHaveText(/^3 of 7 PDFs done, .* saved\. 4 could not be done\.$/);
  await expect(page.getByText('finished')).toHaveCount(0);
});

test('cancel stops the worker, keeps finished files, and the rest can go on later', async ({ page }) => {
  await choose(page, [upload('one.pdf', await photoPdf('One', 1, 1)), upload('long.pdf', await photoPdf('Long', 2, 40)), upload('last.pdf', await photoPdf('Last', 3, 1))]);
  await button(page, 'Compress 3 PDFs').click();
  await expect(row(page, 'one.pdf')).toHaveAttribute('data-state', 'done');
  await expect(row(page, 'long.pdf').getByRole('progressbar')).toHaveAttribute('aria-valuenow', /[1-9]/);
  await expect.poll(() => compressWorkers(page)).toBeGreaterThan(1);
  await button(page, 'Cancel').click();
  await expect.poll(() => compressWorkers(page), { timeout: 10_000 }).toBe(0);
  await expect(button(page, 'Compress 2 PDFs')).toBeFocused();
  await expect(row(page, 'one.pdf')).toHaveAttribute('data-state', 'done');
  await expect(row(page, 'long.pdf')).toHaveAttribute('data-state', 'waiting');
  await page.waitForTimeout(500);
  await expect(row(page, 'last.pdf')).toHaveAttribute('data-state', 'waiting');
  await button(page, 'Remove long.pdf').click();
  await button(page, 'Compress 1 PDF').click();
  await finish(page, '2 of 2 PDFs done');
});

test('files can be removed and added while others are worked on', async ({ page }) => {
  await choose(page, [upload('long.pdf', await photoPdf('Long', 2, 40)), upload('waiting.pdf', await photoPdf('Waiting', 3, 1)), upload('next.pdf', await photoPdf('Next', 4, 1))]);
  await button(page, 'Compress 3 PDFs').click();
  await expect(row(page, 'long.pdf').getByRole('progressbar')).toBeVisible();
  await button(page, 'Remove waiting.pdf').click();
  await choose(page, [upload('late.pdf', await photoPdf('Late', 5, 1))]);
  await expect(rows(page)).toHaveCount(3);
  await button(page, 'Remove long.pdf').click();
  await expect(button(page, 'Remove next.pdf')).toBeFocused();
  await finish(page, '2 of 2 PDFs done');
  expect(readZip(await saveWith(page, 'Download all (ZIP)')).map(({ name }) => name)).toEqual(['next-compressed.pdf', 'late-compressed.pdf']);
});

test('the cover shows the first page as a reader does, also when it is turned or cropped', async ({ page }) => {
  await choose(page, [upload('turned.pdf', await turnedPdf()), upload('cropped.pdf', await croppedPdf()), upload('locked.pdf', await lockedPdf())]);
  const cover = async (name: string) => {
    const image = row(page, name).getByRole('img', { name: `First page of ${name}` });
    await expect(image).toBeVisible();
    const source = (await image.getAttribute('src'))!;
    return drawImage({ bytes: new Uint8Array(Buffer.from(source.split(',')[1], 'base64')) });
  };
  const turned = await cover('turned.pdf');
  expect(turned.width / turned.height).toBeCloseTo(1.5, 1);
  const part = turned.getContext('2d').getImageData(turned.width - 5, turned.height >> 1, 1, 1).data;
  expect(Array.from(part.slice(0, 3))).toEqual([255, 0, 0]);
  expect(shareOf(turned, [255, 0, 0])).toBeCloseTo(1 / 3, 1);
  const cropped = await cover('cropped.pdf');
  expect(cropped.width / cropped.height).toBeCloseTo(2, 1);
  expect(shareOf(cropped, [0, 0, 255])).toBeGreaterThan(0.95);
  await expect(row(page, 'locked.pdf').getByRole('img')).toHaveCount(0);
});

test('a single locked file says why at once and offers nothing to press', async ({ page }) => {
  await choose(page, [upload('locked.pdf', await lockedPdf())]);
  await expect(row(page, 'locked.pdf')).toContainText('Not done. This PDF is locked with a password');
  await expect(button(page, /^Compress/)).toHaveCount(0);
  await expect(page.getByRole('main')).toContainText('None of these files can be opened');
});

test('a cover is large, sharp, and fills its frame for a tiny page too', async ({ page }) => {
  await choose(page, [upload('tiny.pdf', smallPdf()), upload('normal.pdf', await photoPdf('Normal', 1, 1))]);
  for (const name of ['tiny.pdf', 'normal.pdf']) {
    const image = row(page, name).getByRole('img');
    await expect(image).toBeVisible();
    const size = await image.evaluate((el: HTMLImageElement) => ({ height: el.clientHeight, width: el.clientWidth, dots: el.naturalWidth }));
    expect(size.height).toBeGreaterThan(115);
    expect(size.dots).toBeGreaterThanOrEqual(size.width * 2);
  }
});

test('a damaged picture is never saved as an empty page, and the page says what to do', async ({ page }) => {
  await choose(page, [upload('album.pdf', fs.readFileSync('tests/fixtures/compress/damaged-picture.pdf'))]);
  await page.getByRole('radio', { name: 'Every page as one picture' }).check();
  await button(page, 'Compress PDF').click();
  await expect(row(page, 'album.pdf')).toContainText('A picture in this PDF is damaged');
  await expect(button(page, 'Download PDF')).toHaveCount(0);
  await page.getByRole('radio', { name: 'Good quality, smaller file' }).check();
  await button(page, 'Compress again').click();
  await expect(button(page, 'Download PDF')).toBeVisible();
});

test('says that a hidden note is still inside only when the file has one', async ({ page }) => {
  const plain = Buffer.from(smallPdf()).toString('latin1');
  const withNote = plain.replace('/Pages 2 0 R>>', '/Pages 2 0 R/Metadata 9 0 R>>').replace('xref\n', '9 0 obj<</Length 1>>stream\nx\nendstream endobj\nxref\n');
  await choose(page, [upload('plain.pdf', smallPdf()), upload('note.pdf', Buffer.from(withNote, 'latin1'))]);
  await page.getByText('More options').click();
  await page.getByRole('checkbox', { name: 'Remove the hidden note' }).check();
  await button(page, 'Compress 2 PDFs').click();
  await finish(page, '2 of 2 PDFs done');
  await expect(row(page, 'plain.pdf')).toContainText('your original file is kept.');
  await expect(row(page, 'plain.pdf')).not.toContainText('hidden note');
  await expect(row(page, 'note.pdf')).toContainText('your original file is kept. Its hidden note is still inside.');
});

test('a PDF that is locked only against changes says so', async ({ page }) => {
  await choose(page, [upload('read-only.pdf', await lockedAgainstChangesPdf())]);
  await button(page, 'Compress PDF').click();
  await expect(row(page, 'read-only.pdf')).toContainText('This PDF is locked against changes.');
  await expect(row(page, 'read-only.pdf')).toContainText('If it opens without a password, leave the password box there empty.');
  await expect(row(page, 'read-only.pdf')).not.toContainText('locked with a password');
});

test('a huge page can be turned into one picture', async ({ page }) => {
  await choose(page, [upload('huge.pdf', await hugePagePdf())]);
  await page.getByRole('radio', { name: 'Every page as one picture' }).check();
  await button(page, 'Compress PDF').click();
  await expect(row(page, 'huge.pdf')).toHaveAttribute('data-state', 'done', { timeout: 40_000 });
  await expect(row(page, 'huge.pdf')).not.toContainText('original file is kept');
  const saved = await saveWith(page, 'Download PDF');
  expect((await readPdf(saved)).pages.map(({ width, height }) => [width, height])).toEqual([[14000, 14000]]);
  expect(shareOf((await drawPdf(saved, 0.02))[0], [255, 0, 0])).toBeCloseTo(0.5, 1);
});

test('Automatic can be left with the slider and chosen again', async ({ page }) => {
  await choose(page, [upload('a.pdf', smallPdf())]);
  await page.getByText('More options').click();
  const automatic = page.getByRole('checkbox', { name: 'Automatic' });
  const slider = page.getByRole('slider', { name: 'Picture detail' });
  await expect(automatic).toBeChecked();
  await slider.press('ArrowLeft');
  await expect(automatic).not.toBeChecked();
  await expect(slider).toHaveAttribute('aria-valuetext', /%$/);
  await automatic.check();
  await expect(slider).toHaveAttribute('aria-valuetext', 'Automatic');
});

test('never shows a result made with other settings', async ({ page }) => {
  await choose(page, [upload('report.pdf', await photoPdf('Report', 1, 1))]);
  await page.getByText('More options').click();
  const group = page.getByRole('main').getByRole('group', { name: 'Quality' });
  const changes = [
    { role: 'radio', name: 'Smallest file, pictures less sharp' },
    { role: 'slider', name: 'Picture sharpness' },
    { role: 'slider', name: 'Picture detail' },
    { role: 'checkbox', name: 'Automatic' },
    { role: 'checkbox', name: 'Remove the hidden note' },
    { role: 'radio', name: 'No quality loss' },
    { role: 'radio', name: 'Every page as one picture' },
    { role: 'radio', name: 'Good quality, smaller file' }
  ] as const;
  await expect(group.locator('input')).toHaveCount(changes.length);
  const expectResult = async (isShown: boolean, name: string) => {
    for (const part of [button(page, 'Download PDF'), page.getByTestId('compress-result'), page.getByTestId('continue-bar')]) {
      await expect(part, name).toBeVisible({ visible: isShown });
    }
  };
  for (const { role, name } of changes) {
    await test.step(name, async () => {
      await button(page, /^Compress (PDF|again)$/).click();
      await expectResult(true, name);
      const control = group.getByRole(role, { name });
      if (role === 'slider') await control.press('ArrowLeft');
      else await control.check();
      await expectResult(false, name);
    });
  }
});

test('the settings cannot change while files are worked on', async ({ page }) => {
  await choose(page, [upload('long.pdf', await photoPdf('Long', 2, 40))]);
  await page.getByText('More options').click();
  await button(page, 'Compress PDF').click();
  await expect(row(page, 'long.pdf').getByRole('progressbar')).toBeVisible();
  for (const control of await page.getByRole('main').locator('fieldset input').all()) await expect(control).toBeDisabled();
});

test('every size on the page is that of the saved file, and every button saves its own file', async ({ page }) => {
  const originals = [upload('one.pdf', await photoPdf('One', 1, 1)), upload('two.pdf', await photoPdf('Two', 2, 3)), upload('three.pdf', await photoPdf('Three', 3, 2))];
  const sum = (sizes: number[]) => sizes.reduce((total, size) => total + size, 0);
  const chart = page.getByTestId('size-chart').getByRole('definition');
  await choose(page, originals);
  await button(page, 'Compress 3 PDFs').click();
  await finish(page, '3 of 3 PDFs done');
  const saved = [];
  for (const { name, buffer } of originals) {
    const file = await saveWith(page, `Download ${name.replace('.pdf', '-compressed.pdf')}`);
    saved.push(file);
    await expect(row(page, name)).toContainText(`${formatBytes(buffer.length)} before, ${formatBytes(file.bytes.length)} now`);
    expect((await readPdf(file)).pages[0].text).toContain(name.replace('.pdf', ' page 1').toLowerCase().replace(/^./, (letter) => letter.toUpperCase()));
  }
  const before = sum(originals.map(({ buffer }) => buffer.length));
  const after = sum(saved.map(({ bytes }) => bytes.length));
  await expect(chart).toHaveText([formatBytes(before), formatBytes(after)]);
  await expect(page.getByTestId('compress-total')).toHaveText(`3 of 3 PDFs done, ${formatBytes(before - after)} saved.`);
  const packed = readZip(await saveWith(page, 'Download all (ZIP)'));
  expect(packed.map(({ name }) => name)).toEqual(saved.map(({ name }) => name));
  for (const [index, { bytes }] of packed.entries()) expect(Buffer.from(bytes).equals(Buffer.from(saved[index].bytes))).toBe(true);
  for (const name of ['two.pdf', 'three.pdf']) await button(page, `Remove ${name}`).click();
  const alone = await saveWith(page, 'Download PDF');
  expect(Buffer.from(alone.bytes).equals(Buffer.from(saved[0].bytes))).toBe(true);
  await expect(chart).toHaveText([formatBytes(originals[0].buffer.length), formatBytes(alone.bytes.length)]);
});

test('a kept original that is gone or changed on the disk is refused with a message', async ({ page }, info) => {
  const [gone, changed] = ['gone.pdf', 'changed.pdf'].map((name) => info.outputPath(name));
  for (const file of [gone, changed]) fs.writeFileSync(file, smallPdf());
  await page.locator('section input[type=file]').first().setInputFiles([gone, changed]);
  await button(page, 'Compress 2 PDFs').click();
  await finish(page, '2 of 2 PDFs done');
  await saveWith(page, 'Download gone.pdf');
  const saved: string[] = [];
  page.on('download', (download) => saved.push(download.suggestedFilename()));
  fs.rmSync(gone);
  fs.writeFileSync(changed, 'something else');
  const message = 'The browser can no longer read this file. It was moved, changed or deleted. Add it again.';
  for (const name of ['gone.pdf', 'changed.pdf']) {
    await button(page, `Download ${name}`).click();
    await expect(row(page, name).getByRole('alert')).toHaveText(message);
  }
  await button(page, 'Remove changed.pdf').click();
  await button(page, 'Download PDF').click();
  await expect(page.getByTestId('compress-result').getByRole('alert')).toHaveText(message);
  expect(saved).toEqual([]);
});

test('a page list that leads to itself is called damaged', async ({ page }) => {
  await choose(page, [upload('loop.pdf', endlessPdf()), upload('good.pdf', smallPdf())]);
  await button(page, /^Compress [12] PDFs?$/).click();
  await finish(page, '1 of 2 PDFs done');
  await expect(row(page, 'loop.pdf')).toContainText('Not done. This PDF is damaged and cannot be opened.');
});

test('a press while the next file is still opening counts for that file', async ({ page }) => {
  await choose(page, [upload('first.pdf', await photoPdf('First', 1, 1))]);
  await button(page, 'Compress PDF').click();
  await expect(button(page, 'Download PDF')).toBeVisible();
  await page.evaluate(() => {
    const opened = new Promise((resolve) => { window.addEventListener('let-files-open', resolve, { once: true }); });
    const { arrayBuffer } = Blob.prototype;
    Blob.prototype.arrayBuffer = async function () {
      await opened;
      return arrayBuffer.call(this);
    };
  });
  await choose(page, [upload('next.pdf', await photoPdf('Next', 2, 1))]);
  await button(page, 'Compress 1 PDF').click();
  await expect(button(page, 'Cancel')).toBeVisible();
  await expect(row(page, 'next.pdf')).not.toHaveAttribute('data-state', 'done');
  await page.evaluate(() => window.dispatchEvent(new Event('let-files-open')));
  await finish(page, '2 of 2 PDFs done');
  expect((await readPdf(await saveWith(page, 'Download next-compressed.pdf'))).pages[0].text).toContain('Next page 1');
});

test('works by keyboard alone and fits a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await choose(page, [upload(`${'a_very_long_file_name_'.repeat(5)}.pdf`, await photoPdf('Long name', 1, 1)), upload('b.pdf', smallPdf())]);
  await page.getByRole('radio', { name: 'Good quality, smaller file' }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: 'Smallest file, pictures less sharp' })).toBeChecked();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('slider')).toHaveCount(2);
  await button(page, 'Compress 2 PDFs').focus();
  await page.keyboard.press('Enter');
  await finish(page, '2 of 2 PDFs done');
  await expect(button(page, 'Download all (ZIP)')).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
