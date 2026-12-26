import { encryptPDF } from '@pdfsmaller/pdf-encrypt-lite';
import { expect, type Page } from '@playwright/test';
import { everythingIn, formFieldCount, hideTextInPng, imageKind, needsPassword, readImage, readPdf, readZip, saveWith, type SavedFile } from './files';
import { blackOver, colourAt, cut, detail, drawImage, drawPdf, pixelsOf, shareOf, worstDifference, type Box, type Colour, type Picture } from './pixels';
import { PLACE, photo, photoTakenAt, upright, withTurnMark } from './photos';
import { changeBetween, expectAt, expectSame, onPaper, scaled, turnedRight, wordsOn } from './places';
import { checkered, makePdf, softPhoto, type SamplePage } from './samples';

export interface Feature {
  does: string;
  proof: string;
  run: (page: Page) => Promise<void>;
}

const press = (page: Page, name: string | RegExp) => page.getByRole('main').getByRole('button', { name, exact: true }).first().click();
const loadPdf = (page: Page) => press(page, 'Load Sample PDF');
const loadPdfs = (page: Page) => press(page, 'Load Sample PDFs');
const loadImage = (page: Page) => press(page, 'Load Sample Image');
const loadImages = (page: Page) => press(page, 'Load Sample Images');
const loadLocked = (page: Page) => press(page, 'Load Sample Encrypted PDF');
const choose = (page: Page, bytes: Uint8Array, name: string, mimeType: string) =>
  page.getByRole('main').locator('input[type=file]').first().setInputFiles({ name, mimeType, buffer: Buffer.from(bytes) });
const choosePdf = (page: Page, bytes: Uint8Array) => choose(page, bytes, 'mine.pdf', 'application/pdf');
const output = (page: Page) => saveWith(page, 'Download Output');

const png = (picture: Picture) => picture.toBuffer('image/png');

async function mine(page: Page, pages: SamplePage[]) {
  const bytes = await makePdf(pages);
  await choosePdf(page, bytes);
  await expect(page.getByRole('main')).toContainText('mine.pdf');
  return bytes;
}

const COLOURED: SamplePage[] = [{ text: 'Page 1', band: [0, 0.8, 0.8] }, { text: 'Page 2', band: [0.8, 0, 0.8] }, { text: 'Page 3', band: [0.4, 0.2, 0] }, { text: 'Page 4', band: [0.5, 0.5, 0.5] }];
const SHARP = COLOURED.slice(0, 3).map((page) => ({ ...page, pictures: [{ bytes: checkered(200, 200, 2), x: 150, y: 100, width: 100, height: 100 }, { bytes: photo(6), x: 290, y: 340, width: 96, height: 160 }] }));
const pageOf = (picture: Picture, x: number, y: number, width: number, height: number): [Picture, Box] => [picture, { x, y, width, height }];

async function cutEdges(page: Page) {
  const source = await mine(page, COLOURED);
  for (const [side, points] of [['top', 10], ['right', 20], ['bottom', 30], ['left', 40]] as const) await page.getByLabel(`${side} (pt)`).fill(String(points));
  return source;
}

const clickAt = async (page: Page, x: number, y: number) => {
  const stage = page.getByTestId('pdf-editor-stage');
  await stage.scrollIntoViewIfNeeded();
  const { width, height } = (await stage.boundingBox())!;
  await stage.click({ position: { x: width * x, y: height * y } });
};

async function pagesAfter(page: Page, ...buttons: string[]) {
  await loadPdf(page);
  for (const name of buttons) await press(page, name);
  return (await readPdf(await output(page))).pages;
}

const numbers = (pages: { text: string }[]) => pages.map(({ text }) => Number(/PAGE (\d+)/i.exec(text)?.[1]));
const sizes = (pages: { width: number; height: number }[]) => pages.map(({ width, height }) => `${width}x${height}`);

const BLACK: Colour = [0, 0, 0];
async function stamped(page: Page) {
  return (await readPdf(await saveWith(page, 'Download PDF'))).pages.map(({ text }) => text);
}

async function batch(page: Page): Promise<SavedFile[]> {
  await loadImage(page);
  await expect(page.getByTestId('batch-results')).toBeVisible();
  const files = readZip(await saveWith(page, 'Download ZIP (2)'));
  expect(files).toHaveLength(2);
  return files;
}

const TWO = [upright(), turnedRight(upright())];
async function chooseTwo(page: Page, pictures = TWO) {
  await press(page, 'Clear image');
  await page.getByRole('main').locator('input[type=file]').first().setInputFiles(pictures.map((picture, n) => ({ name: `mine-${n + 1}.png`, mimeType: 'image/png', buffer: png(picture) })));
  await expect(page.getByTestId('batch-results')).toContainText('mine-2.png');
}
async function batchOfTwo(page: Page, expected: Picture[]) {
  await chooseTwo(page);
  const files = readZip(await saveWith(page, 'Download ZIP (2)'));
  expect(files.map(({ name }) => name)).toEqual(['mine-1.webp', 'mine-2.webp']);
  for (const [n, file] of files.entries()) expectSame(await drawImage(file), expected[n], file.name);
}

export const FEATURES: Record<string, Feature> = {
  'pdf-compress': {
    does: 'Makes a PDF smaller',
    proof: 'The saved PDF has the same pages and text, and the page reports a smaller size. A sharp colour picture is still sharp and coloured. Two JPEG photos, one in a rare colour format and with a turn mark, are much smaller and still look the same.',
    run: async (page) => {
      await loadPdf(page);
      await press(page, 'Compress PDF');
      await expect(page.getByTestId('size-chart')).toContainText('smaller');
      const { pages } = await readPdf(await saveWith(page, 'Download Compressed PDF'));
      expect(pages.length).toBeGreaterThan(0);
      expect(pages[0].text.length).toBeGreaterThan(20);

      const source = await mine(page, [{ text: '', size: [200, 150], pictures: [{ bytes: checkered(600, 400), x: 28, y: 27, width: 144, height: 96 }] }, { text: 'Last page', size: [200, 150] }]);
      await press(page, 'Compress PDF');
      const small = await saveWith(page, 'Download Compressed PDF');
      expect(small.bytes.length).toBeLessThan(source.length);
      expect((await readPdf(small)).pages.map(({ text }) => text)).toEqual(['', 'Last page']);
      const [before, after] = await Promise.all([source, small.bytes].map((bytes) => drawPdf({ bytes }, 300 / 72)));
      before.forEach((picture, n) => expectSame(after[n], picture, `page ${n + 1}`));

      const box = { x: 0, y: 0, width: 144, height: 96 };
      const heavy = await mine(page, [{ bytes: softPhoto(600, 400), ...box }, { bytes: withTurnMark(softPhoto(600, 400), 6), lab: true, ...box }].map((picture) => ({ text: '', bare: true, size: [144, 96] as [number, number], pictures: [picture] })));
      await press(page, 'Compress PDF');
      const light = await saveWith(page, 'Download Compressed PDF');
      expect(light.bytes.length).toBeLessThan(heavy.length / 2);
      const [photos, compressed] = await Promise.all([heavy, light.bytes].map((bytes) => drawPdf({ bytes }, 300 / 72)));
      console.log(heavy.length, light.bytes.length, photos.map((picture, n) => [worstDifference(picture, compressed[n]), worstDifference(picture, compressed[n], [], { slip: 1 })]));
      photos.forEach((picture, n) => expect(worstDifference(picture, compressed[n]), `photo ${n + 1}`).toBeLessThan(6));
    }
  },
  'pdf-organizer': {
    does: 'Turns, deletes, copies and moves pages, one by one or many at once',
    proof: 'Five saved PDFs. One has pages 3, 2 and 4. One has every page turned by 90 degrees. One is without page 4. One has page 1 twice. One has the whole file twice',
    run: async (page) => {
      const typed = page.getByRole('main').getByRole('textbox', { name: 'Pages' });
      const save = async (count: number) => {
        await press(page, `Export Organized PDF (${count})`);
        return (await readPdf(await output(page))).pages;
      };
      await loadPdf(page);
      await press(page, 'Delete card 1');
      await press(page, 'Move card 1 right');
      expect(numbers(await save(3))).toEqual([3, 2, 4]);

      await press(page, 'Undo all changes');
      await press(page, 'Select all');
      await press(page, 'Rotate selected pages right');
      const turned = await save(4);
      expect(numbers(turned)).toEqual([1, 2, 3, 4]);
      expect(turned.map(({ rotate }) => rotate)).toEqual([90, 90, 90, 90]);

      await press(page, 'Undo all changes');
      await typed.fill('4');
      await press(page, 'Delete selected pages');
      expect(numbers(await save(3))).toEqual([1, 2, 3]);

      await press(page, 'Undo all changes');
      await typed.fill('1');
      await press(page, 'Duplicate selected pages');
      expect(numbers(await save(5))).toEqual([1, 1, 2, 3, 4]);

      await press(page, 'Undo all changes');
      await press(page, 'Select all');
      await page.getByLabel('Where the copies go').selectOption('end');
      await press(page, 'Duplicate selected pages');
      expect(numbers(await save(8))).toEqual([1, 2, 3, 4, 1, 2, 3, 4]);
    }
  },
  'pdf-delete-blank': {
    does: 'Finds and deletes blank pages',
    proof: 'The saved PDF has the 2 pages with text, and neither blank page. A page with only a picture and a page with one word also stay.',
    run: async (page) => {
      await press(page, 'Load Sample w/ Blanks');
      await press(page, 'Remove 2 Blank Page(s)');
      const { pages } = await readPdf(await output(page));
      expect(pages).toHaveLength(2);
      for (const { text } of pages) expect(text.length).toBeGreaterThan(20);

      await mine(page, [{ text: 'First' }, { text: '' }, { text: '', bare: true }, { text: 'a', bare: true }]);
      await press(page, 'Remove 1 Blank Page(s)');
      expect((await readPdf(await output(page))).pages.map(({ text }) => text)).toEqual(['First', '', 'a']);
    }
  },
  'pdf-extract': {
    does: 'Saves chosen pages as a new PDF',
    proof: 'The saved PDF has pages 1 and 2 only. All 12 pages of a longer file come out in order, and typed pages 2 and 11 are those pages.',
    run: async (page) => {
      expect(numbers(await pagesAfter(page, 'Extract 2 Selected'))).toEqual([1, 2]);

      await mine(page, Array.from({ length: 12 }, (_, n) => ({ text: `Page ${n + 1}` })));
      await press(page, 'Select All');
      await press(page, 'Extract 12 Selected');
      expect(numbers((await readPdf(await output(page))).pages)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
      await page.getByRole('main').getByLabel('Pages:').fill('2, 11');
      await press(page, 'Extract 2 Selected');
      expect(numbers((await readPdf(await output(page))).pages)).toEqual([2, 11]);
    }
  },
  'pdf-reverse': {
    does: 'Puts the pages in reverse order',
    proof: 'The saved PDF has pages 4, 3, 2 and 1',
    run: async (page) => {
      expect(numbers(await pagesAfter(page, 'Reverse Page Order'))).toEqual([4, 3, 2, 1]);
    }
  },
  'pdf-merge': {
    does: 'Joins PDFs into one',
    proof: 'The saved PDF has all 3 pages of the first file, then all 3 of the second in their own order. With the files swapped and pages typed for each, it has only those pages.',
    run: async (page) => {
      await loadPdfs(page);
      await press(page, 'Merge 2 PDFs');
      expect(numbers((await readPdf(await output(page))).pages)).toEqual([1, 2, 3, 3, 2, 1]);

      await press(page, 'Move sample-part-1.pdf down');
      await page.getByLabel('Page range for sample-part-2.pdf').fill('1-2');
      await page.getByLabel('Page range for sample-part-1.pdf').fill('2');
      await press(page, 'Merge 2 PDFs');
      expect(numbers((await readPdf(await output(page))).pages)).toEqual([3, 2, 2]);
    }
  },
  'pdf-split': {
    does: 'Cuts a PDF into several files',
    proof: 'The saved ZIP has 2 PDFs, with pages 1 and 2 in the first and 3 and 4 in the second. A file of 5 pages gives a third PDF with page 5.',
    run: async (page) => {
      const split = async () => {
        await press(page, 'Split PDF');
        const files = readZip(await saveWith(page, 'Download All as ZIP'));
        return Promise.all(files.map(async (file) => numbers((await readPdf(file)).pages)));
      };
      await loadPdf(page);
      expect(await split()).toEqual([[1, 2], [3, 4]]);

      await mine(page, [1, 2, 3, 4, 5].map((n) => ({ text: `Page ${n}` })));
      expect(await split()).toEqual([[1, 2], [3, 4], [5]]);
    }
  },
  'pdf-resize': {
    does: 'Changes the paper size',
    proof: 'Every page of the saved PDF is A4. The whole page is on the paper, in its own shape and in the middle.',
    run: async (page) => {
      const pages = await pagesAfter(page, 'Resize to A4');
      expect(pages).toHaveLength(4);
      expect(new Set(sizes(pages))).toEqual(new Set(['595x842']));

      const before = await drawPdf({ bytes: await mine(page, COLOURED) });
      await press(page, 'Resize to A4');
      const after = await drawPdf(await output(page));
      expect(after).toHaveLength(4);
      after.forEach((picture, n) => expectSame(picture, onPaper(595, 842, pageOf(before[n], 17, 0, 561, 842)), `page ${n + 1}`));
    }
  },
  'pdf-crop': {
    does: 'Cuts the edges off pages',
    proof: 'Every page of the saved PDF is 540 by 720 points, smaller than the sample. With four different edges, each side loses its own part.',
    run: async (page) => {
      const pages = await pagesAfter(page, 'Apply Crop');
      expect(pages).toHaveLength(4);
      expect(new Set(sizes(pages))).toEqual(new Set(['540x720']));

      const before = await drawPdf({ bytes: await cutEdges(page) });
      await press(page, 'Apply Crop');
      const after = await drawPdf(await output(page));
      expect(after).toHaveLength(4);
      after.forEach((picture, n) => expectSame(picture, cut(before[n], { x: 40, y: 10, width: 340, height: 560 }), `page ${n + 1}`));
    }
  },
  'pdf-margins': {
    does: 'Adds white space around pages',
    proof: 'Every page of the saved PDF is 684 by 864 points, larger than the sample. With four different margins, each side gets its own, and the page keeps its size.',
    run: async (page) => {
      const pages = await pagesAfter(page, 'Add Margins');
      expect(pages).toHaveLength(4);
      expect(new Set(sizes(pages))).toEqual(new Set(['684x864']));

      const before = await drawPdf({ bytes: await cutEdges(page) });
      await press(page, 'Add Margins');
      const after = await drawPdf(await output(page));
      expect(after).toHaveLength(4);
      after.forEach((picture, n) => expectSame(picture, onPaper(460, 640, pageOf(before[n], 40, 10, 400, 600)), `page ${n + 1}`));
    }
  },
  'pdf-n-up': {
    does: 'Puts several pages on one sheet',
    proof: 'The saved PDF has 1 sheet that holds the text of all 4 pages. Pages 1 and 2 are at the top, 3 and 4 below, whole and in their own shape.',
    run: async (page) => {
      const pages = await pagesAfter(page, 'Create 4-Up (1 sheets)');
      expect(pages).toHaveLength(1);
      for (const n of [1, 2, 3, 4]) expect(pages[0].text).toMatch(new RegExp(`page ${n}`, 'i'));

      const before = await drawPdf({ bytes: await mine(page, COLOURED) }, 2);
      await press(page, 'Create 4-Up (1 sheets)');
      const [sheet] = await drawPdf(await output(page));
      expectSame(sheet, onPaper(612, 792, ...before.map((picture, n) => pageOf(picture, n % 2 ? 328 : 35, n < 2 ? 18 : 401, 249, 373))), 'the sheet');
    }
  },
  'pdf-editor': {
    does: 'Adds text, drawings and shapes to a PDF',
    proof: 'A text box is in the saved PDF exactly where the page was clicked, in dark ink, and the other page is unchanged',
    run: async (page) => {
      await loadPdf(page);
      await expect(page.getByTestId('pdf-editor-canvas')).toHaveAttribute('style', /width: 70\dpx/);
      const plain = await drawPdf(await saveWith(page, 'Bake & Download PDF'));
      await page.getByLabel('Text Box Content').fill('HHHHHHHHHH');
      await clickAt(page, 0.5, 0.7);
      const typed = await drawPdf(await saveWith(page, 'Bake & Download PDF'));
      expect(changeBetween(plain[1], typed[1])).toBeNull();
      const { left, top, right, bottom, strongest } = changeBetween(plain[0], typed[0])!;
      expect([left, right, bottom].map((at, n) => Math.abs(at - [307, 422, 568][n])), `${left} ${top} ${right} ${bottom}`).toEqual([expect.closeTo(0, -0.7), expect.closeTo(0, -0.7), expect.closeTo(0, -0.7)]);
      expect(strongest).toBeGreaterThan(150);

      await page.getByLabel('Text Box Content').fill('Approved locally');
      await press(page, 'Add Text Box to Page');
      await expect(page.getByTestId('pdf-editor-items')).toContainText('Approved locally');
      const { pages } = await readPdf(await saveWith(page, 'Bake & Download PDF'));
      expect(pages).toHaveLength(2);
      expect(pages[0].text).toContain('Approved locally');
    }
  },
  'pdf-sign': {
    does: 'Puts a signature on a PDF',
    proof: 'The saved PDF is larger than the same PDF saved without a signature, and keeps its text. A signature for page 2 is there in dark ink where the page was clicked, and page 1 is unchanged.',
    run: async (page) => {
      await loadPdf(page);
      const plain = await saveWith(page, 'Bake & Download PDF');
      await press(page, 'Type');
      await press(page, 'Generate & Use Signature');
      await press(page, 'Next page');
      await expect(page.getByRole('main').getByRole('button', { name: 'Place Signature on Page 2' })).toBeEnabled();
      await clickAt(page, 0.6, 0.4);
      const [before, after] = await Promise.all([plain, await saveWith(page, 'Bake & Download PDF')].map((file) => drawPdf(file)));
      expect(changeBetween(before[0], after[0])).toBeNull();
      const ink = changeBetween(before[1], after[1])!;
      expect(ink, 'the signature can be seen').not.toBeNull();
      const [insideX, insideY] = [ink.left >= 281 && ink.right <= 453, ink.top >= 281 && ink.bottom <= 353];
      expect([insideX, insideY, ink.right - ink.left > 50, ink.bottom - ink.top > 12, ink.strongest > 150], JSON.stringify(ink)).toEqual([true, true, true, true, true]);
      await press(page, 'Previous page');
      await press(page, 'Place Signature on Page 1');
      await expect(page.getByTestId('pdf-editor-items')).toContainText('signature');
      const signed = await saveWith(page, 'Bake & Download PDF');
      expect(signed.bytes.length).toBeGreaterThan(plain.bytes.length + 500);
      expect((await readPdf(signed)).pages[0].text).toContain('SERVICE AGREEMENT');
    }
  },
  'pdf-redact': {
    does: 'Permanently removes private text',
    proof: 'The marked words are completely black in the saved PDF, also on a turned and cropped page, the rest of the page is unchanged, and the words are nowhere in the raw file',
    run: async (page) => {
      const size: SamplePage['size'] = [400, 300];
      const pages: SamplePage[] = [
        { text: 'iiiillll ', secret: 'Jane Smith', after: ' WWMM Jane Smith WM', size, pictures: [{ bytes: photo(6), x: 90, y: 185, width: 60, height: 100 }] },
        { text: 'illi ', secret: 'jane smith', after: ' WWWWMM', size, turned: 90, visible: [50, 70, 330, 160] },
        { text: 'Nothing private here', size }
      ];
      const source = await makePdf(pages);
      await choosePdf(page, source);
      await page.locator('#redact-search-input').fill('Jane Smith');
      await press(page, 'Mark');
      await expect(page.getByTestId('pdf-redact-list')).toContainText('#3 P2');
      const covered = await saveWith(page, 'Export Secure Redacted PDF');
      const text = (await readPdf(covered)).pages.map((saved) => saved.text.trim());
      expect(text).toEqual(['', '', 'Nothing private here']);
      const [before, marks, after] = await Promise.all([source, await makePdf(pages, { paintSecret: true }), covered.bytes].map((bytes) => drawPdf({ bytes }, 2)));
      after.forEach((picture, n) => {
        const { uncovered, around } = blackOver(marks[n], picture);
        expect(uncovered, `uncovered dots on page ${n + 1}`).toBe(0);
        expect(worstDifference(before[n], picture, around, { slip: 1 }), `change next to the box on page ${n + 1}`).toBeLessThan(12);
      });

      await page.reload();
      await loadPdf(page);
      await press(page, 'Mark');
      await expect(page.getByTestId('pdf-redact-list')).toContainText('123-45-6789');
      const stage = page.getByTestId('pdf-redact-stage');
      await stage.scrollIntoViewIfNeeded();
      const place = (await stage.boundingBox())!;
      await page.mouse.move(place.x + place.width * 0.3, place.y + place.height * 0.5);
      await page.mouse.down();
      await page.mouse.move(place.x + place.width * 0.6, place.y + place.height * 0.6, { steps: 4 });
      await page.mouse.up();
      await expect(page.getByTestId('pdf-redact-list')).toContainText('#2 P1');
      const file = await saveWith(page, 'Export Secure Redacted PDF');
      const saved = await readPdf(file);
      expect(saved.pages[0].text.trim()).toBe('');
      expect(Buffer.from(file.bytes).toString('latin1')).not.toContain('123-45-6789');
      const [drawn] = await drawPdf(file);
      const number = { x: 219, y: 174, width: 72, height: 9 };
      expect(shareOf(cut(drawn, number), BLACK)).toBe(1);
      expect(shareOf(cut(drawn, { x: 190, y: 404, width: 171, height: 63 }), BLACK)).toBe(1);
      expect(colourAt(drawn, 60, 40)).toEqual([255, 216, 77]);
    }
  },
  'pdf-header-footer': {
    does: 'Adds a header and a footer to every page',
    proof: 'Every page of the saved PDF carries the header that was typed. Six different texts are each in their own corner or centre.',
    run: async (page) => {
      await loadPdf(page);
      const header = page.getByRole('main').getByRole('textbox').first();
      await header.fill('Header check 41');
      const pages = await stamped(page);
      expect(pages).toHaveLength(2);
      for (const text of pages) expect(text).toContain('Header check 41');

      const slots = [['header left', 'left', 36, 32], ['header center', 'middle', 306, 32], ['header right', 'right', 576, 32], ['footer left', 'left', 36, 768], ['footer center', 'middle', 306, 768], ['footer right', 'right', 576, 768]] as const;
      for (const [slot] of slots) await page.getByRole('main').getByLabel(slot).fill(`My ${slot}`);
      const saved = await wordsOn(await saveWith(page, 'Download PDF'));
      expect(saved).toHaveLength(2);
      for (const words of saved) for (const [slot, side, x, baseline] of slots) expectAt(words[`My ${slot}`], side, x, baseline);
    }
  },
  'pdf-page-numbers': {
    does: 'Numbers the pages',
    proof: 'In Roman numerals, the saved pages carry I and II, in the middle of the bottom edge, or in the right corner when that is chosen',
    run: async (page) => {
      await loadPdf(page);
      await page.locator('#pn-style').selectOption('roman-upper');
      const pages = await stamped(page);
      expect(pages[0]).toMatch(/\bI\b/);
      expect(pages[1]).toMatch(/\bII\b/);
      for (const [place, side, x] of [['Bot C', 'middle', 306], ['Bot R', 'right', 576]] as const) {
        await press(page, place);
        const saved = await wordsOn(await saveWith(page, 'Download PDF'));
        saved.forEach((words, n) => expectAt(words[`Page ${['I', 'II'][n]} of II`], side, x, 768));
      }
    }
  },
  'pdf-add-date': {
    does: 'Stamps a date on every page',
    proof: 'Every saved page carries the date shown in the preview. A chosen day is saved as that day, at the top right.',
    run: async (page) => {
      await loadPdf(page);
      const preview = page.getByTestId('date-preview');
      await expect(preview).toContainText('Signed:');
      const date = /\d{4}-\d{2}-\d{2}/.exec(await preview.innerText())![0];
      for (const text of await stamped(page)) expect(text).toContain(`Signed: ${date}`);
      await page.locator('#date-val').fill('2024-03-09');
      const saved = await wordsOn(await saveWith(page, 'Download PDF'));
      expect(saved).toHaveLength(2);
      for (const words of saved) expectAt(words['Signed: 2024-03-09'], 'right', 576, 33);
    }
  },
  'pdf-watermark': {
    does: 'Puts a watermark across every page',
    proof: 'Every saved page carries the word DRAFT',
    run: async (page) => {
      await loadPdf(page);
      await press(page, 'DRAFT');
      const pages = await stamped(page);
      expect(pages).toHaveLength(2);
      for (const text of pages) expect(text).toContain('DRAFT');
    }
  },
  'pdf-flatten': {
    does: 'Turns form fields into plain page content',
    proof: 'The saved PDF has no form fields left, and the answer and the tick are still on the page',
    run: async (page) => {
      await press(page, 'Load Sample Form PDF');
      await press(page, 'Flatten Form Fields');
      await expect(page.getByTestId('pdf-result-summary')).toContainText('Flattened 2');
      const file = await output(page);
      expect(await formFieldCount(file)).toBe(0);
      expect((await readPdf(file)).pages[0].text).toContain('Ada Lovelace');
      const [drawn] = await drawPdf(file);
      expect(shareOf(cut(drawn, { x: 67, y: 377, width: 14, height: 14 }), BLACK, 90)).toBeGreaterThan(0.05);
    }
  },
  'images-to-pdf': {
    does: 'Makes a PDF from images',
    proof: 'The saved PDF has 3 pages, one for each image. Two photos added after them are pages 4 and 5, upright, in their own shape and in the middle.',
    run: async (page) => {
      await loadImages(page);
      expect((await readPdf(await saveWith(page, 'Download PDF'))).pages).toHaveLength(3);

      await page.getByRole('main').locator('input[type=file]').first().setInputFiles(TWO.map((picture, n) => ({ name: `mine-${n + 1}.png`, mimeType: 'image/png', buffer: png(picture) })));
      await expect(page.getByTestId('pdf-result-summary')).toContainText('5 pages');
      const saved = await drawPdf(await saveWith(page, 'Download PDF'));
      expect(saved.slice(0, 3).map((picture) => colourAt(picture, 421, 297))).toEqual([[255, 216, 77], [110, 231, 183], [255, 107, 94]]);
      expectSame(saved[3], onPaper(842, 595, pageOf(TWO[0], 24, 59.5, 794, 476)), 'the wide photo', 20);
      expectSame(saved[4], onPaper(595, 842, pageOf(TWO[1], 59.5, 24, 476, 794)), 'the tall photo', 20);
    }
  },
  'pdf-to-images': {
    does: 'Saves each page as an image',
    proof: 'The saved ZIP has 2 PNG images, and neither is blank. Each page of another file is an image of 144 dots per inch that looks like that page, also with a photo that has a turn mark.',
    run: async (page) => {
      await loadPdf(page);
      const files = readZip(await saveWith(page, 'Download ZIP (2)'));
      expect(files).toHaveLength(2);
      for (const file of files) {
        const image = await readImage(page, file);
        expect(image.kind).toBe('png');
        expect(image.colours).toBeGreaterThan(5);
      }

      const source = await mine(page, SHARP);
      const pictures = readZip(await saveWith(page, 'Download ZIP (3)'));
      const expected = await drawPdf({ bytes: source }, 2);
      for (const [n, file] of pictures.entries()) expectSame(await drawImage(file), expected[n], file.name);
    }
  },
  'pdf-images': {
    does: 'Takes the pictures out of a PDF',
    proof: 'The saved ZIP has 2 PNG images, and neither is blank. Two pictures on one page and two JPEG photos on the next come out in their own size and colours, turned as the PDF shows them.',
    run: async (page) => {
      await loadPdf(page);
      const files = readZip(await saveWith(page, 'Download All ZIP (2)'));
      expect(files).toHaveLength(2);
      for (const file of files) {
        const image = await readImage(page, file);
        expect(image.kind).toBe('png');
        expect(image.colours).toBeGreaterThan(1);
      }

      const inside = [png(upright()), checkered(120, 80), photo(1), photo(6)];
      const SIZES: [number, number][] = [[160, 96], [120, 80], [160, 96], [96, 160]];
      const [first, second, jpeg, turned] = inside.map((bytes, n) => ({ bytes, x: 100, y: 100 + (n % 2) * 200, width: 160, height: 96 }));
      await mine(page, [{ text: 'Two', pictures: [first, second] }, { text: 'Photos', pictures: [jpeg, turned] }]);
      const pictures = readZip(await saveWith(page, 'Download All ZIP (4)'));
      for (const [n, file] of pictures.entries()) expectSame(await drawImage(file), (await drawPdf({ bytes: await makePdf([{ text: '', bare: true, size: SIZES[n], pictures: [{ bytes: inside[n], x: 0, y: 0, width: SIZES[n][0], height: SIZES[n][1] }] }]) }))[0], file.name);
    }
  },
  'pdf-to-text': {
    does: 'Takes the text out of a PDF',
    proof: 'The saved text file has the title of the sample. For another file, the whole text is there, line by line from top to bottom.',
    run: async (page) => {
      await loadPdf(page);
      await expect(page.getByTestId('pdf-text-stats')).toContainText('2 page(s)');
      const file = await saveWith(page, 'Download .txt');
      expect(Buffer.from(file.bytes).toString('utf8')).toContain('LeelKit Local PDF Sample');

      await mine(page, [{ text: 'Alpha one\nBeta two\nGamma three' }, { text: 'Delta four' }, { text: 'Last words' }]);
      await expect(page.getByTestId('pdf-text-stats')).toContainText('3 page(s)');
      const text = Buffer.from((await saveWith(page, 'Download .txt')).bytes).toString('utf8');
      expect(text.trim().split(/\s+/).join(' ')).toBe('--- Page 1 --- Alpha one Beta two Gamma three --- Page 2 --- Delta four --- Page 3 --- Last words');
    }
  },
  'pdf-protect': {
    does: 'Locks a PDF with a password',
    proof: 'The saved PDF does not open without the password, and opens with it. No password is suggested.',
    run: async (page) => {
      await loadPdf(page);
      await expect(page.locator('#protect-pw')).toHaveValue('');
      await expect(page.getByRole('button', { name: 'Encrypt & Protect PDF', exact: true })).toBeDisabled();
      await page.locator('#protect-pw').fill('my-own-password');
      await press(page, 'Encrypt & Protect PDF');
      const file = await saveWith(page, /^Download.*PDF$/);
      expect(await needsPassword(file)).toBe(true);
      expect((await readPdf(file, 'my-own-password')).pages.length).toBeGreaterThan(0);
    }
  },
  'pdf-unlock': {
    does: 'Removes a known password',
    proof: 'The saved PDF opens without a password. Every page of another locked file looks as sharp as before.',
    run: async (page) => {
      await loadLocked(page);
      await press(page, 'Unlock PDF');
      const file = await saveWith(page, 'Download Unlocked PDF');
      expect(await needsPassword(file)).toBe(false);
      expect((await readPdf(file)).pages.length).toBeGreaterThan(0);

      const source = await makePdf(SHARP.slice(0, 2));
      await choosePdf(page, await encryptPDF(source, 'my-own-password'));
      await expect(page.getByRole('main')).toContainText('mine.pdf');
      await page.locator('#unlock-pw').fill('my-own-password');
      await press(page, 'Unlock PDF');
      const [before, after] = await Promise.all([source, (await saveWith(page, 'Download Unlocked PDF')).bytes].map((bytes) => drawPdf({ bytes }, 2)));
      expect(after).toHaveLength(2);
      after.forEach((picture, n) => expectSame(picture, before[n], `page ${n + 1}`));
    }
  },
  'pdf-change-password': {
    does: 'Replaces the password',
    proof: 'The saved PDF opens with the new password and not with the old one',
    run: async (page) => {
      await loadLocked(page);
      await expect(page.locator('#chg-new-pw')).toHaveValue('');
      await expect(page.getByRole('button', { name: 'Change Password', exact: true })).toBeDisabled();
      await page.locator('#chg-new-pw').fill('my-new-password');
      await press(page, 'Change Password');
      const file = await saveWith(page, /^Download.*PDF$/);
      expect((await readPdf(file, 'my-new-password')).pages.length).toBeGreaterThan(0);
      await expect(readPdf(file, 'leelkit')).rejects.toThrow(/password/i);
    }
  },
  'pdf-remove-metadata': {
    does: 'Removes hidden details such as the author',
    proof: 'The saved PDF has no title, author, subject or keywords. The place inside a photo is gone too, and the page looks the same.',
    run: async (page) => {
      await loadPdf(page);
      await press(page, 'Remove All Metadata');
      const { info } = await readPdf(await saveWith(page, 'Download Cleaned PDF'));
      for (const key of ['Title', 'Author', 'Subject', 'Keywords']) expect(info[key] ?? '', key).toBe('');

      const source = await mine(page, [{ text: 'Photo', pictures: [{ bytes: photo(1), x: 100, y: 100, width: 160, height: 96 }] }]);
      expect(Buffer.from(source).toString('latin1')).toContain(PLACE);
      await press(page, 'Remove All Metadata');
      const cleaned = await saveWith(page, 'Download Cleaned PDF');
      expect(Buffer.from(cleaned.bytes).toString('latin1') + await everythingIn(cleaned.bytes)).not.toContain('Secret');
      const [[before], [after]] = await Promise.all([source, cleaned.bytes].map((bytes) => drawPdf({ bytes })));
      expectSame(after, before, 'the page', 1);
    }
  },
  'image-convert': {
    does: 'Changes the format of an image',
    proof: 'The saved file is a real WebP image of the same size, and is not blank. Another image keeps its look at 90%, and is less than half as large at 10%.',
    run: async (page) => {
      await loadImage(page);
      const image = await readImage(page, await saveWith(page, 'Download WEBP'));
      expect(image).toMatchObject({ kind: 'webp', width: 480, height: 320 });
      expect(image.colours).toBeGreaterThan(100);

      const source = checkered(500, 400);
      await choose(page, source, 'mine.png', 'image/png');
      await expect(page.getByTestId('convert-result')).toContainText('mine.webp');
      const good = await saveWith(page, 'Download WEBP');
      expectSame(await drawImage(good), await drawImage({ bytes: source }), 'the image at 90%', 35);
      await page.getByLabel('Output quality').fill('0.1');
      const small = await saveWith(page, 'Download WEBP');
      expect(small.bytes.length).toBeLessThan(good.bytes.length / 2);
    }
  },
  'image-compress': {
    does: 'Makes an image smaller',
    proof: 'The saved image keeps its size in pixels, is not blank, and is a smaller file. A small transparent icon also opens after compression, with every dot and the transparency unchanged.',
    run: async (page) => {
      await loadImage(page);
      await expect(page.getByTestId('compress-result')).toContainText('After compression');
      const file = await saveWith(page, /^Download \(/);
      const image = await readImage(page, file);
      expect(image).toMatchObject({ width: 480, height: 320 });
      expect(image.colours).toBeGreaterThan(100);
      expect(file.bytes.length).toBeLessThan(30_000);
      const icon = await page.evaluate(async () => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 16;
        const context = canvas.getContext('2d')!;
        for (let i = 0; i < 250; i++) {
          context.fillStyle = `rgb(${i} ${255 - i} ${(i * 7) % 256})`;
          context.fillRect(i % 16, Math.floor(i / 16), 1, 1);
        }
        const blob = await new Promise<Blob>((done) => { canvas.toBlob((made) => done(made!)); });
        return [...new Uint8Array(await blob.arrayBuffer())];
      });
      await page.getByRole('main').locator('input[type=file]').first().setInputFiles({ name: 'icon.png', mimeType: 'image/png', buffer: hideTextInPng(Uint8Array.from(icon), 'x'.repeat(5000)) });
      await expect(page.getByRole('main')).toContainText('icon.png');
      await press(page, 'Lossless');
      await expect(page.getByTestId('compress-result')).toContainText('After compression');
      const small = await saveWith(page, /^Download \(/);
      expect(small.name).toContain('icon');
      expect(await readImage(page, small)).toMatchObject({ width: 16, height: 16 });
      const drawn = await drawImage(small);
      expect(pixelsOf(drawn).at(-1), 'the last dot is transparent').toBe(0);
      expect(worstDifference(await drawImage({ bytes: Uint8Array.from(icon) }), drawn, [], { tile: 1 })).toBe(0);
    }
  },
  'batch-convert': {
    does: 'Changes the format of many images',
    proof: 'The saved ZIP has 2 real WebP images. Each looks like its own source.',
    run: async (page) => {
      expect((await batch(page)).map(imageKind)).toEqual(['webp', 'webp']);
      await batchOfTwo(page, TWO);
    }
  },
  'batch-compress': {
    does: 'Makes many images smaller',
    proof: 'The saved ZIP has 2 images that keep their size in pixels, each a smaller file. The level Strong makes both files smaller again, and they still look like their source.',
    run: async (page) => {
      for (const file of await batch(page)) {
        expect(await readImage(page, file)).toMatchObject({ width: 280, height: 200 });
        expect(file.bytes.length).toBeLessThan(2000);
      }

      const sources = await Promise.all([checkered(500, 400), checkered(300, 500, 10)].map((bytes) => drawImage({ bytes })));
      await chooseTwo(page, sources);
      const recommended = readZip(await saveWith(page, 'Download ZIP (2)'));
      await page.getByLabel('Compression level').selectOption('strong');
      const strong = readZip(await saveWith(page, 'Download ZIP (2)'));
      for (const [n, file] of strong.entries()) {
        expect(file.bytes.length).toBeLessThan(recommended[n].bytes.length * 0.9);
        expectSame(await drawImage(file), sources[n], file.name, 30);
      }
    }
  },
  'batch-resize': {
    does: 'Changes the size of many images',
    proof: 'Both images in the saved ZIP are 800 pixels wide. Two others are enlarged as a whole.',
    run: async (page) => {
      for (const file of await batch(page)) expect(await readImage(page, file)).toMatchObject({ width: 800, height: 571 });
      await batchOfTwo(page, [scaled(TWO[0], 800, 480), scaled(TWO[1], 800, 1333)]);
    }
  },
  'batch-crop': {
    does: 'Crops many images',
    proof: 'Both images in the saved ZIP are 200 by 200 pixels. Two others are the middle of their source.',
    run: async (page) => {
      for (const file of await batch(page)) expect(await readImage(page, file)).toMatchObject({ width: 200, height: 200 });
      await batchOfTwo(page, [cut(TWO[0], { x: 32, y: 0, width: 96, height: 96 }), cut(TWO[1], { x: 0, y: 32, width: 96, height: 96 })]);
    }
  },
  'batch-rotate': {
    does: 'Turns many images',
    proof: 'Both images in the saved ZIP have their width and height swapped. Two others have every corner turned to the right.',
    run: async (page) => {
      for (const file of await batch(page)) expect(await readImage(page, file)).toMatchObject({ width: 200, height: 280 });
      await batchOfTwo(page, TWO.map(turnedRight));
    }
  },
  'image-transform': {
    does: 'Resizes, crops, turns and flips an image',
    proof: 'The saved image is 240 by 160 pixels, then 160 by 240 after a turn. A part cut from another image is that part, and every corner turns to the right.',
    run: async (page) => {
      await loadImage(page);
      expect(await readImage(page, await saveWith(page, 'Download (240×160)'))).toMatchObject({ width: 240, height: 160 });
      await press(page, '+90°');
      expect(await readImage(page, await saveWith(page, 'Download (160×240)'))).toMatchObject({ width: 160, height: 240 });
      await press(page, '-90°');

      await choose(page, png(upright()), 'mine.png', 'image/png');
      await expect(page.getByRole('main')).toContainText('mine.png');
      for (const [label, value] of [['Crop X', 90], ['Crop Y', 30], ['Crop width', 70], ['Crop height', 60], ['Target width', 70]] as const) await page.getByLabel(label).fill(String(value));
      const part = cut(upright(), { x: 90, y: 30, width: 70, height: 60 });
      expectSame(await drawImage(await saveWith(page, 'Download (70×60)')), part, 'the part');
      await press(page, '+90°');
      expectSame(await drawImage(await saveWith(page, 'Download (60×70)')), turnedRight(part), 'the turned part');
    }
  },
  'image-watermark': {
    does: 'Puts text over an image',
    proof: 'The saved image changes when the watermark layout changes. On a white image the text is as faint as the slider says, and is in the chosen corner or the centre.',
    run: async (page) => {
      await loadImage(page);
      const tiled = await saveWith(page, 'Download Watermarked PNG');
      await press(page, 'center');
      const centred = await saveWith(page, 'Download Watermarked PNG');
      expect((await readImage(page, tiled)).kind).toBe('png');
      expect(Buffer.from(tiled.bytes).equals(Buffer.from(centred.bytes))).toBe(false);

      const white = onPaper(800, 500);
      await choose(page, png(white), 'mine.png', 'image/png');
      await expect(page.getByTestId('watermark-canvas')).toHaveAttribute('width', '800');
      const marked = async () => changeBetween(white, await drawImage(await saveWith(page, 'Download Watermarked PNG')))!;
      const middle = await marked();
      expect(Math.abs(middle.left + middle.right - 800) + Math.abs(middle.top + middle.bottom - 500)).toBeLessThan(20);
      expect(Math.abs(middle.strongest - 0.32 * (255 - 17))).toBeLessThan(4);
      await press(page, 'corner');
      const low = await marked();
      expect([low.left > 400, low.right > 760, low.top > 430, low.bottom > 460, low.right < 790], JSON.stringify(low)).toEqual([true, true, true, true, true]);
      await page.getByRole('main').getByRole('combobox').selectOption('tl');
      const high = await marked();
      expect([high.left > 10, high.left < 40, high.right < 400, high.top > 10, high.bottom < 70], JSON.stringify(high)).toEqual([true, true, true, true, true]);
    }
  },
  'image-redact': {
    does: 'Covers private parts of an image',
    proof: 'Every dot in the box has the cover colour and every dot outside is unchanged. Blur and pixelate remove the detail in the box.',
    run: async (page) => {
      const source = checkered(500, 400);
      await choose(page, source, 'mine.png', 'image/png');
      const before = await drawImage({ bytes: source });
      const box = { x: 210, y: 124, width: 220, height: 56 };
      for (const mode of ['solid', 'blur', 'pixelate']) {
        await press(page, mode);
        await press(page, 'Add Sample Redaction Box');
        await expect(page.getByTestId('redact-box-list')).toContainText(`#1 ${mode}`);
        const file = await saveWith(page, 'Export Redacted PNG');
        expect(imageKind(file)).toBe('png');
        const after = await drawImage(file);
        expect(worstDifference(before, after, [box]), `outside the ${mode} box`).toBe(0);
        const inside = cut(after, box);
        if (mode === 'solid') expect(shareOf(inside, [17, 17, 17], 0)).toBe(1);
        else expect(detail(inside)).toBeLessThan(detail(cut(before, box)) / 5);
        await press(page, 'Clear All');
      }
    }
  },
  'image-combine': {
    does: 'Joins images side by side, in a column or in a grid',
    proof: 'The saved image is wide when side by side, and tall in a column. All three pictures fit with the space between and around them.',
    run: async (page) => {
      await loadImages(page);
      await expect(page.getByTestId('stitch-canvas')).toBeVisible();
      const row = await readImage(page, await saveWith(page, 'Export Composite'));
      expect(row.width).toBeGreaterThan(row.height);
      expect(row).toMatchObject({ width: 20 + 640 + 16 + 640 + 16 + 640 + 20, height: 20 + 420 + 20 });
      await press(page, 'vertical');
      const column = await readImage(page, await saveWith(page, 'Export Composite'));
      expect(column.height).toBeGreaterThan(column.width);
      expect(column).toMatchObject({ width: 20 + 640 + 20, height: 20 + 420 + 16 + 420 + 16 + 420 + 20 });
    }
  },
  'image-metadata': {
    does: 'Shows the hidden details of an image',
    proof: 'The saved report has the right width and height. For a photo taken in Rio de Janeiro, it has that place, south and west.',
    run: async (page) => {
      await loadImage(page);
      await expect(page.getByTestId('metadata-report')).toContainText('PNG');
      const text = Buffer.from((await saveWith(page, 'Export JSON')).bytes).toString('utf8');
      JSON.parse(text);
      expect(text).toContain('960');
      expect(text).toContain('600');

      await choose(page, photoTakenAt(-22.9519, -43.2105), 'rio.jpg', 'image/jpeg');
      await expect(page.getByTestId('metadata-report')).toContainText('-43.2105');
      const report = JSON.parse(Buffer.from((await saveWith(page, 'Export JSON')).bytes).toString('utf8'));
      expect(report).toMatchObject({ format: 'JPEG', width: 160, height: 96 });
      expect(report.gps).toEqual({ latitude: expect.closeTo(-22.9519, 4), longitude: expect.closeTo(-43.2105, 4) });
    }
  },
  'remove-metadata': {
    does: 'Removes the hidden details of an image',
    proof: 'Place names hidden in a PNG and in a phone photo are not in the saved files, and the phone photo is still upright',
    run: async (page) => {
      await loadImage(page);
      await expect(page.getByTestId('remove-metadata-report')).toContainText('Stripped chunks');
      const clean = await saveWith(page, 'Download Clean Image');
      const tagged = hideTextInPng(clean.bytes, 'Private Street 5');
      await page.getByRole('main').locator('input[type=file]').first().setInputFiles({ name: 'tagged.png', mimeType: 'image/png', buffer: tagged });
      await expect(page.getByTestId('remove-metadata-report')).toContainText(`${tagged.length} B`);
      const cleaned = await saveWith(page, 'Download Clean Image');
      expect(Buffer.from(cleaned.bytes).toString('latin1')).not.toContain('Private Street');
      expect(await readImage(page, cleaned)).toMatchObject({ width: 960, height: 600 });
      await choose(page, photo(6), 'phone.jpg', 'image/jpeg');
      await expect(page.getByTestId('remove-metadata-report')).toContainText('jpeg');
      const shot = await saveWith(page, 'Download Clean Image');
      expect(Buffer.from(shot.bytes).toString('latin1')).not.toContain('Secret');
      expect(await readImage(page, shot)).toMatchObject({ kind: 'jpg', width: 160, height: 96 });
      expectSame(await drawImage(shot), upright(), 'the photo');
    }
  }
};
