import { expect, type Page } from '@playwright/test';
import { photoPdf, smallPdf, upload } from './compress-samples';
import { allowedIn, formFieldCount, hideTextInPng, imageKind, needsPassword, readImage, readPdf, readZip, saveWith, type SavedFile } from './files';
import { blackOver, colourAt, cut, detail, drawImage, drawPdf, shareOf, worstDifference, type Colour } from './pixels';
import { photo } from './photos';
import { checkered, makePdf, type SamplePage } from './samples';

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

async function pagesAfter(page: Page, ...buttons: string[]) {
  await loadPdf(page);
  for (const name of buttons) await press(page, name);
  return (await readPdf(await output(page))).pages;
}

const numbers = (pages: { text: string }[]) => pages.map(({ text }) => Number(/PAGE (\d+)/i.exec(text)?.[1]));
const sizes = (pages: { width: number; height: number }[]) => pages.map(({ width, height }) => `${width}x${height}`);

const BLACK: Colour = [0, 0, 0];
const PERMISSIONS: Record<string, number> = {
  'Allow Printing': 4, 'High-Res Print': 2048, 'Modify Document': 8, 'Copy Content': 16,
  Annotations: 32, 'Fill Forms': 256, 'Accessibility Extract': 512, 'Page Assembly': 1024
};

async function tickOnly(page: Page, labels: string[]) {
  for (const label of Object.keys(PERMISSIONS)) {
    await page.getByRole('main').getByRole('checkbox', { name: label, exact: true }).setChecked(labels.includes(label));
  }
}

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

export const FEATURES: Record<string, Feature> = {
  'pdf-compress': {
    does: 'Makes one or many PDFs smaller',
    proof: 'Four PDFs with two equal names are saved in one ZIP. Every file in it is opened: the pages, text and look are those of its own original, and it is smaller. A PDF that cannot shrink is the untouched original. A single PDF is saved on its own.',
    run: async (page) => {
      const originals = [
        { saved: 'report-compressed.pdf', ...upload('report.pdf', await photoPdf('Report', 1)) },
        { saved: 'report-compressed-2.pdf', ...upload('report.pdf', await photoPdf('Other report', 2, 3)) },
        { saved: 'slides-compressed.pdf', ...upload('slides.pdf', await photoPdf('Slides', 3, 1)) },
        { saved: 'small.pdf', ...upload('small.pdf', smallPdf()) }
      ];
      const same = async (file: SavedFile, original: Buffer) => {
        const before = { name: 'original', bytes: new Uint8Array(original) };
        expect((await readPdf(file)).pages).toEqual((await readPdf(before)).pages);
        const [old, now] = [await drawPdf(before), await drawPdf(file)];
        for (const [n, picture] of old.entries()) expect(worstDifference(picture, now[n]), `${file.name} page ${n + 1}`).toBeLessThan(15);
      };
      await loadPdf(page);
      await press(page, 'Compress PDF');
      await expect(page.getByTestId('size-chart')).toContainText('smaller');
      const alone = await saveWith(page, 'Download PDF');
      expect(alone.name).toBe('sample-report-compressed.pdf');
      expect((await readPdf(alone)).pages[0].text.length).toBeGreaterThan(20);
      await press(page, 'Remove sample-report.pdf');

      await page.locator('section input[type=file]').first().setInputFiles(originals.map(({ name, mimeType, buffer }) => ({ name, mimeType, buffer })));
      await press(page, 'Compress 4 PDFs');
      await expect(page.getByRole('button', { name: 'Download all (ZIP)' })).toBeEnabled({ timeout: 20_000 });
      const files = readZip(await saveWith(page, 'Download all (ZIP)'));
      expect(files.map(({ name }) => name)).toEqual(originals.map(({ saved }) => saved));
      for (const [index, file] of files.entries()) {
        const { buffer } = originals[index];
        await same(file, buffer);
        if (file.name === 'small.pdf') expect(Buffer.from(file.bytes).equals(buffer)).toBe(true);
        else expect(file.bytes.length).toBeLessThan(buffer.length * 0.6);
      }
      const third = await saveWith(page, 'Download slides-compressed.pdf');
      expect(Buffer.from(third.bytes).equals(Buffer.from(files[2].bytes))).toBe(true);
    }
  },
  'pdf-organizer': {
    does: 'Deletes, moves, turns and copies pages on one screen',
    proof: 'After deleting the first page and moving the next one, the saved PDF has pages 3, 2 and 4',
    run: async (page) => {
      expect(numbers(await pagesAfter(page, 'Delete card 1', 'Move card 1 right', 'Export Organized PDF (3)'))).toEqual([3, 2, 4]);
    }
  },
  'pdf-rotate': {
    does: 'Turns pages',
    proof: 'Every page of the saved PDF is turned by 90 degrees',
    run: async (page) => {
      const pages = await pagesAfter(page, 'Rotate All +90°', 'Save Rotated PDF');
      expect(pages.map(({ rotate }) => rotate)).toEqual([90, 90, 90, 90]);
    }
  },
  'pdf-delete-pages': {
    does: 'Deletes chosen pages',
    proof: 'The saved PDF has pages 1, 2 and 3, and not the marked page 4',
    run: async (page) => {
      expect(numbers(await pagesAfter(page, 'Delete 1 Selected'))).toEqual([1, 2, 3]);
    }
  },
  'pdf-delete-blank': {
    does: 'Finds and deletes blank pages',
    proof: 'The saved PDF has the 2 pages with text, and neither blank page',
    run: async (page) => {
      await press(page, 'Load Sample w/ Blanks');
      await press(page, 'Remove 2 Blank Page(s)');
      const { pages } = await readPdf(await output(page));
      expect(pages).toHaveLength(2);
      for (const { text } of pages) expect(text.length).toBeGreaterThan(20);
    }
  },
  'pdf-extract': {
    does: 'Saves chosen pages as a new PDF',
    proof: 'The saved PDF has pages 1 and 2 only',
    run: async (page) => {
      expect(numbers(await pagesAfter(page, 'Extract 2 Selected'))).toEqual([1, 2]);
    }
  },
  'pdf-extract-odd-even': {
    does: 'Saves only the odd or the even pages',
    proof: 'The saved PDF has pages 1 and 3 only',
    run: async (page) => {
      expect(numbers(await pagesAfter(page, 'Extract Odd (2)'))).toEqual([1, 3]);
    }
  },
  'pdf-duplicate': {
    does: 'Repeats pages',
    proof: 'The saved PDF has 5 pages, made from the 4 of the sample',
    run: async (page) => {
      const found = numbers(await pagesAfter(page, 'Build PDF (5 pages)'));
      expect(found).toHaveLength(5);
      expect(new Set(found)).toEqual(new Set([1, 2, 3, 4]));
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
    proof: 'The saved PDF has all 3 pages of the first file, then all 3 of the second in their own order',
    run: async (page) => {
      await loadPdfs(page);
      await press(page, 'Merge 2 PDFs');
      expect(numbers((await readPdf(await output(page))).pages)).toEqual([1, 2, 3, 3, 2, 1]);
    }
  },
  'pdf-interleave': {
    does: 'Mixes the pages of two PDFs, such as the fronts and backs of a scan',
    proof: 'The saved PDF takes pages from both files in turn, the second file from its end',
    run: async (page) => {
      await loadPdfs(page);
      await press(page, 'Interleave Pages');
      expect(numbers((await readPdf(await output(page))).pages)).toEqual([1, 1, 2, 2, 3, 3]);
    }
  },
  'pdf-split': {
    does: 'Cuts a PDF into several files',
    proof: 'The saved ZIP has 2 PDFs, with pages 1 and 2 in the first and 3 and 4 in the second',
    run: async (page) => {
      await loadPdf(page);
      await press(page, 'Split PDF');
      const files = readZip(await saveWith(page, 'Download All as ZIP'));
      const parts = await Promise.all(files.map(async (file) => numbers((await readPdf(file)).pages)));
      expect(parts).toEqual([[1, 2], [3, 4]]);
    }
  },
  'pdf-resize': {
    does: 'Changes the paper size',
    proof: 'Every page of the saved PDF is A4',
    run: async (page) => {
      const pages = await pagesAfter(page, 'Resize to A4');
      expect(pages).toHaveLength(4);
      expect(new Set(sizes(pages))).toEqual(new Set(['595x842']));
    }
  },
  'pdf-crop': {
    does: 'Cuts the edges off pages',
    proof: 'Every page of the saved PDF is 540 by 720 points, smaller than the sample',
    run: async (page) => {
      const pages = await pagesAfter(page, 'Apply Crop');
      expect(pages).toHaveLength(4);
      expect(new Set(sizes(pages))).toEqual(new Set(['540x720']));
    }
  },
  'pdf-margins': {
    does: 'Adds white space around pages',
    proof: 'Every page of the saved PDF is 684 by 864 points, larger than the sample',
    run: async (page) => {
      const pages = await pagesAfter(page, 'Add Margins');
      expect(pages).toHaveLength(4);
      expect(new Set(sizes(pages))).toEqual(new Set(['684x864']));
    }
  },
  'pdf-n-up': {
    does: 'Puts several pages on one sheet',
    proof: 'The saved PDF has 1 sheet that holds the text of all 4 pages',
    run: async (page) => {
      const pages = await pagesAfter(page, 'Create 4-Up (1 sheets)');
      expect(pages).toHaveLength(1);
      for (const n of [1, 2, 3, 4]) expect(pages[0].text).toMatch(new RegExp(`page ${n}`, 'i'));
    }
  },
  'pdf-booklet': {
    does: 'Arranges pages for a folded booklet',
    proof: 'The saved PDF has pages 4 and 1 on the first side, and 2 and 3 on the second',
    run: async (page) => {
      const sides = (await pagesAfter(page, 'Generate Booklet PDF')).map(({ text }) => text);
      expect(sides).toHaveLength(2);
      for (const [side, n] of [[0, 4], [0, 1], [1, 2], [1, 3]]) expect(sides[side]).toMatch(new RegExp(`page ${n}`, 'i'));
    }
  },
  'pdf-editor': {
    does: 'Adds text, drawings and shapes to a PDF',
    proof: 'The text box that was added is in the saved PDF',
    run: async (page) => {
      await loadPdf(page);
      await press(page, 'Add Text Box to Page');
      await expect(page.getByTestId('pdf-editor-items')).toContainText('Approved locally');
      const { pages } = await readPdf(await saveWith(page, 'Bake & Download PDF'));
      expect(pages).toHaveLength(2);
      expect(pages[0].text).toContain('Approved locally');
    }
  },
  'pdf-sign': {
    does: 'Puts a signature on a PDF',
    proof: 'The saved PDF is larger than the same PDF saved without a signature, and keeps its text',
    run: async (page) => {
      await loadPdf(page);
      const plain = await saveWith(page, 'Bake & Download PDF');
      await press(page, 'Type');
      await press(page, 'Generate & Use Signature');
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
        { text: 'iiiillll iiii ', secret: 'Jane Smith', after: ' WWWWMMMM', size },
        { text: 'illi ', secret: 'jane smith', after: ' WWWWMM', size, turned: 90, visible: [50, 70, 330, 160] },
        { text: 'Nothing private here', size }
      ];
      const source = await makePdf(pages);
      await choosePdf(page, source);
      await page.locator('#redact-search-input').fill('Jane Smith');
      await press(page, 'Mark');
      await expect(page.getByTestId('pdf-redact-list')).toContainText('#2 P2');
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
    proof: 'Every page of the saved PDF carries the header that was typed',
    run: async (page) => {
      await loadPdf(page);
      const header = page.getByRole('main').getByRole('textbox').first();
      await header.fill('Header check 41');
      const pages = await stamped(page);
      expect(pages).toHaveLength(2);
      for (const text of pages) expect(text).toContain('Header check 41');
    }
  },
  'pdf-page-numbers': {
    does: 'Numbers the pages',
    proof: 'In Roman numerals, the saved pages carry I and II',
    run: async (page) => {
      await loadPdf(page);
      await page.locator('#pn-style').selectOption('roman-upper');
      const pages = await stamped(page);
      expect(pages[0]).toMatch(/\bI\b/);
      expect(pages[1]).toMatch(/\bII\b/);
    }
  },
  'pdf-bates': {
    does: 'Adds running document numbers for legal files',
    proof: 'The saved pages carry EXHIBIT-0001 and EXHIBIT-0002',
    run: async (page) => {
      await loadPdf(page);
      const pages = await stamped(page);
      expect(pages[0]).toContain('EXHIBIT-0001');
      expect(pages[1]).toContain('EXHIBIT-0002');
    }
  },
  'pdf-add-date': {
    does: 'Stamps a date on every page',
    proof: 'Every saved page carries the date shown in the preview',
    run: async (page) => {
      await loadPdf(page);
      const preview = page.getByTestId('date-preview');
      await expect(preview).toContainText('Signed:');
      const date = /\d{4}-\d{2}-\d{2}/.exec(await preview.innerText())![0];
      for (const text of await stamped(page)) expect(text).toContain(`Signed: ${date}`);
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
    proof: 'The saved PDF has no form fields left',
    run: async (page) => {
      await press(page, 'Load Sample Form PDF');
      await press(page, 'Flatten Form Fields');
      await expect(page.getByTestId('pdf-result-summary')).toContainText('Flattened 2');
      expect(await formFieldCount(await output(page))).toBe(0);
    }
  },
  'images-to-pdf': {
    does: 'Makes a PDF from images',
    proof: 'The saved PDF has 3 pages, one for each image',
    run: async (page) => {
      await loadImages(page);
      expect((await readPdf(await saveWith(page, 'Download PDF'))).pages).toHaveLength(3);
    }
  },
  'pdf-to-images': {
    does: 'Saves each page as an image',
    proof: 'The saved ZIP has 2 PNG images, and neither is blank',
    run: async (page) => {
      await loadPdf(page);
      const files = readZip(await saveWith(page, 'Download ZIP (2)'));
      expect(files).toHaveLength(2);
      for (const file of files) {
        const image = await readImage(page, file);
        expect(image.kind).toBe('png');
        expect(image.colours).toBeGreaterThan(5);
      }
    }
  },
  'pdf-images': {
    does: 'Takes the pictures out of a PDF',
    proof: 'The saved ZIP has 2 PNG images, and neither is blank',
    run: async (page) => {
      await loadPdf(page);
      const files = readZip(await saveWith(page, 'Download All ZIP (2)'));
      expect(files).toHaveLength(2);
      for (const file of files) {
        const image = await readImage(page, file);
        expect(image.kind).toBe('png');
        expect(image.colours).toBeGreaterThan(1);
      }
    }
  },
  'pdf-to-text': {
    does: 'Takes the text out of a PDF',
    proof: 'The saved text file has the title of the sample',
    run: async (page) => {
      await loadPdf(page);
      await expect(page.getByTestId('pdf-text-stats')).toContainText('2 page(s)');
      const file = await saveWith(page, 'Download .txt');
      expect(Buffer.from(file.bytes).toString('utf8')).toContain('LeelKit Local PDF Sample');
    }
  },
  'pdf-protect': {
    does: 'Locks a PDF with a password',
    proof: 'The saved PDF does not open without the password, and opens with it. No password is suggested.',
    run: async (page) => {
      await loadPdf(page);
      await expect(page.locator('#protect-user-pw')).toHaveValue('');
      await expect(page.getByRole('button', { name: 'Encrypt & Protect PDF', exact: true })).toBeDisabled();
      await page.locator('#protect-user-pw').fill('my-own-password');
      await press(page, 'Encrypt & Protect PDF');
      const file = await saveWith(page, /^Download.*PDF$/);
      expect(await needsPassword(file)).toBe(true);
      expect((await readPdf(file, 'my-own-password')).pages.length).toBeGreaterThan(0);
    }
  },
  'pdf-unlock': {
    does: 'Removes a known password',
    proof: 'The saved PDF opens without a password',
    run: async (page) => {
      await loadLocked(page);
      await press(page, 'Unlock PDF');
      const file = await saveWith(page, 'Download Unlocked PDF');
      expect(await needsPassword(file)).toBe(false);
      expect((await readPdf(file)).pages.length).toBeGreaterThan(0);
    }
  },
  'pdf-change-password': {
    does: 'Replaces the password',
    proof: 'The saved PDF opens with the new password and not with the old one',
    run: async (page) => {
      await loadLocked(page);
      await expect(page.locator('#chg-new-user')).toHaveValue('');
      await expect(page.getByRole('button', { name: 'Change Password', exact: true })).toBeDisabled();
      await page.locator('#chg-new-user').fill('my-new-password');
      await press(page, 'Change Password');
      const file = await saveWith(page, /^Download.*PDF$/);
      expect((await readPdf(file, 'my-new-password')).pages.length).toBeGreaterThan(0);
      await expect(readPdf(file, 'leelkit')).rejects.toThrow(/password/i);
    }
  },
  'pdf-restrict': {
    does: 'Limits printing, copying and editing',
    proof: 'For every limit, the saved PDF allows exactly what was ticked. It opens without a password, and no owner password is suggested.',
    run: async (page) => {
      await loadPdf(page);
      await expect(page.locator('#restrict-owner-pw')).toHaveValue('');
      await expect(page.getByRole('button', { name: 'Apply Restrictions', exact: true })).toBeDisabled();
      await page.locator('#restrict-owner-pw').fill('my-owner-password');
      await tickOnly(page, ['Allow Printing', 'Copy Content']);
      for (const allowed of [...Object.keys(PERMISSIONS).map((label) => [label]), Object.keys(PERMISSIONS), []]) {
        await tickOnly(page, allowed);
        await press(page, 'Apply Restrictions');
        await expect(page.getByRole('main')).toContainText(`${allowed.length} / 8`);
        const file = await saveWith(page, /^Download.*PDF$/);
        expect(await needsPassword(file)).toBe(false);
        expect(await allowedIn(file), allowed.join(', ')).toEqual(allowed.map((label) => PERMISSIONS[label]).sort());
      }
    }
  },
  'pdf-remove-metadata': {
    does: 'Removes hidden details such as the author',
    proof: 'The saved PDF has no title, author, subject or keywords',
    run: async (page) => {
      await loadPdf(page);
      await press(page, 'Remove All Metadata');
      const { info } = await readPdf(await saveWith(page, 'Download Cleaned PDF'));
      for (const key of ['Title', 'Author', 'Subject', 'Keywords']) expect(info[key] ?? '', key).toBe('');
    }
  },
  'image-convert': {
    does: 'Changes the format of an image',
    proof: 'The saved file is a real WebP image of the same size, and is not blank',
    run: async (page) => {
      await loadImage(page);
      const image = await readImage(page, await saveWith(page, 'Download WEBP'));
      expect(image).toMatchObject({ kind: 'webp', width: 480, height: 320 });
      expect(image.colours).toBeGreaterThan(100);
    }
  },
  'image-compress': {
    does: 'Makes an image smaller',
    proof: 'The saved image keeps its size in pixels, is not blank, and is a smaller file. A small transparent icon also opens after compression.',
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
    }
  },
  'batch-convert': {
    does: 'Changes the format of many images',
    proof: 'The saved ZIP has 2 real WebP images',
    run: async (page) => {
      expect((await batch(page)).map(imageKind)).toEqual(['webp', 'webp']);
    }
  },
  'batch-compress': {
    does: 'Makes many images smaller',
    proof: 'The saved ZIP has 2 images that keep their size in pixels, each a smaller file',
    run: async (page) => {
      for (const file of await batch(page)) {
        expect(await readImage(page, file)).toMatchObject({ width: 280, height: 200 });
        expect(file.bytes.length).toBeLessThan(2000);
      }
    }
  },
  'batch-resize': {
    does: 'Changes the size of many images',
    proof: 'Both images in the saved ZIP are 800 pixels wide',
    run: async (page) => {
      for (const file of await batch(page)) expect(await readImage(page, file)).toMatchObject({ width: 800, height: 571 });
    }
  },
  'batch-crop': {
    does: 'Crops many images',
    proof: 'Both images in the saved ZIP are 200 by 200 pixels',
    run: async (page) => {
      for (const file of await batch(page)) expect(await readImage(page, file)).toMatchObject({ width: 200, height: 200 });
    }
  },
  'batch-rotate': {
    does: 'Turns many images',
    proof: 'Both images in the saved ZIP have their width and height swapped',
    run: async (page) => {
      for (const file of await batch(page)) expect(await readImage(page, file)).toMatchObject({ width: 200, height: 280 });
    }
  },
  'image-transform': {
    does: 'Resizes, crops, turns and flips an image',
    proof: 'The saved image is 240 by 160 pixels, then 160 by 240 after a turn',
    run: async (page) => {
      await loadImage(page);
      expect(await readImage(page, await saveWith(page, 'Download (240×160)'))).toMatchObject({ width: 240, height: 160 });
      await press(page, '+90°');
      expect(await readImage(page, await saveWith(page, 'Download (160×240)'))).toMatchObject({ width: 160, height: 240 });
    }
  },
  'image-watermark': {
    does: 'Puts text over an image',
    proof: 'The saved image changes when the watermark layout changes',
    run: async (page) => {
      await loadImage(page);
      const tiled = await saveWith(page, 'Download Watermarked PNG');
      await press(page, 'center');
      const centred = await saveWith(page, 'Download Watermarked PNG');
      expect((await readImage(page, tiled)).kind).toBe('png');
      expect(Buffer.from(tiled.bytes).equals(Buffer.from(centred.bytes))).toBe(false);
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
    proof: 'The saved image is wide when side by side, and tall in a column',
    run: async (page) => {
      await loadImages(page);
      await expect(page.getByTestId('stitch-canvas')).toBeVisible();
      const row = await readImage(page, await saveWith(page, 'Export Composite'));
      expect(row.width).toBeGreaterThan(row.height);
      await press(page, 'vertical');
      const column = await readImage(page, await saveWith(page, 'Export Composite'));
      expect(column.height).toBeGreaterThan(column.width);
    }
  },
  'image-metadata': {
    does: 'Shows the hidden details of an image',
    proof: 'The saved report has the right width and height',
    run: async (page) => {
      await loadImage(page);
      await expect(page.getByTestId('metadata-report')).toContainText('PNG');
      const text = Buffer.from((await saveWith(page, 'Export JSON')).bytes).toString('utf8');
      JSON.parse(text);
      expect(text).toContain('960');
      expect(text).toContain('600');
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
    }
  }
};
