import { checkered, makePdf } from '../features/samples';
import { expect, test, type Page } from './guard';

interface Marks {
  sample?: string;
  mark: (page: Page) => Promise<void>;
  read: (page: Page) => Promise<unknown>;
  marked: unknown;
  fresh: unknown;
  closesOnRefusal?: true;
}

const main = (page: Page) => page.getByRole('main');
const button = (page: Page, name: string | RegExp) => main(page).getByRole('button', { name, exact: true }).first();
const pagesBox = (page: Page) => main(page).getByLabel(/^Pages/).first();
const canUndo = (page: Page) => button(page, 'Undo').isEnabled();
const typedPages = (typed: string, fresh: string): Marks => ({
  mark: (page) => pagesBox(page).fill(typed),
  read: (page) => pagesBox(page).inputValue(),
  marked: typed,
  fresh
});
const stampedPages: Marks = {
  mark: (page) => page.locator('#stamp-range').fill('2'),
  read: (page) => page.locator('#stamp-range').inputValue(),
  marked: '2',
  fresh: 'all'
};

const TOOLS: Record<string, Marks> = {
  'image-redact': {
    mark: async (page) => {
      await main(page).getByLabel('Fill Color').fill('#aa0000');
      await button(page, 'Add Sample Redaction Box').click();
    },
    read: async (page) => [await main(page).getByTestId('redact-box-list').getByRole('button').count(), await main(page).getByLabel('Fill Color').inputValue()],
    marked: [1, '#aa0000'],
    fresh: [0, '#aa0000']
  },
  'image-transform': {
    mark: async (page) => {
      await button(page, '+90°').click();
      await button(page, 'Flip Horizontal').click();
      await main(page).getByLabel('Crop width').fill('9');
    },
    read: async (page) => [
      await main(page).getByLabel('Rotation angle').inputValue(),
      await button(page, 'Flip Horizontal').getAttribute('aria-pressed'),
      await main(page).getByLabel('Crop width').inputValue()
    ],
    marked: ['90', 'true', '9'],
    fresh: ['0', 'false', '60'],
    closesOnRefusal: true
  },
  'pdf-redact': { mark: (page) => button(page, 'Mark').click(), read: (page) => button(page, 'Export Redacted PDF').isEnabled(), marked: true, fresh: false },
  'pdf-editor': { mark: (page) => button(page, 'Add Text Box to Page').click(), read: canUndo, marked: true, fresh: false },
  'pdf-sign': {
    mark: async (page) => { for (const name of ['Type', 'Generate & Use Signature', 'Place Signature on Page 1']) await button(page, name).click(); },
    read: canUndo,
    marked: true,
    fresh: false
  },
  'pdf-watermark': stampedPages,
  'pdf-add-date': stampedPages,
  'pdf-organizer': {
    mark: (page) => button(page, 'Delete card 1').click(),
    read: (page) => button(page, /^Export Organized/).textContent(),
    marked: 'Export Organized PDF (3)',
    fresh: 'Export Organized PDF (5)'
  },
  'pdf-delete-blank': {
    sample: 'Load Sample w/ Blanks',
    mark: (page) => expect(button(page, 'Remove 2 Blank Page(s)')).toBeVisible(),
    read: (page) => button(page, /^Remove \d/).textContent(),
    marked: 'Remove 2 Blank Page(s)',
    fresh: 'Remove 0 Blank Page(s)'
  },
  'pdf-extract': typedPages('3', '1, 2'),
  'pdf-split': {
    mark: async (page) => {
      await button(page, 'Custom Ranges').click();
      await main(page).getByLabel('Ranges:').fill('4');
    },
    read: (page) => main(page).getByLabel('Ranges:').inputValue(),
    marked: '4',
    fresh: '1-2, 3-4'
  },
  'pdf-crop': {
    mark: async (page) => {
      await pagesBox(page).fill('2');
      await button(page, 'mm').click();
      await main(page).getByLabel('left (mm)').fill('99');
    },
    read: async (page) => [await pagesBox(page).inputValue(), await main(page).getByLabel(/^left/).inputValue()],
    marked: ['2', '99'],
    fresh: ['all', '36']
  },
  'pdf-margins': {
    mark: async (page) => {
      await pagesBox(page).fill('2');
      await main(page).getByLabel(/^left/).fill('99');
    },
    read: async (page) => [await pagesBox(page).inputValue(), await main(page).getByLabel(/^left/).inputValue()],
    marked: ['2', '99'],
    fresh: ['all', '99']
  },
  'pdf-to-images': { ...typedPages('2', ''), closesOnRefusal: true },
  'pdf-images': { ...typedPages('2', ''), closesOnRefusal: true },
  'pdf-to-text': { ...typedPages('2', ''), closesOnRefusal: true }
};

for (const [slug, { sample, mark, read, marked, fresh, closesOnRefusal }] of Object.entries(TOOLS)) {
  test(`${slug} opens the next file without the marks of the last one`, async ({ page }) => {
    const isPdf = slug.startsWith('pdf');
    const [name, mimeType] = isPdf ? ['next.pdf', 'application/pdf'] : ['next.png', 'image/png'];
    const pick = (buffer: Buffer) => main(page).locator('input[type=file]').first().setInputFiles({ name, mimeType, buffer });
    const state = () => expect.poll(() => read(page));

    await page.goto(`/tools/${slug}/`);
    await button(page, sample ?? (isPdf ? 'Load Sample PDF' : 'Load Sample Image')).click();
    await mark(page);
    await state().toEqual(marked);
    if (!closesOnRefusal) {
      await pick(Buffer.from('Only words'));
      await expect(main(page).getByRole('alert')).toBeVisible();
      await state().toEqual(marked);
    }
    await pick(isPdf ? Buffer.from(await makePdf(['One', 'Two', 'Three', 'Four', 'Five'].map((text) => ({ text })))) : checkered(60, 40));
    await expect(main(page).getByRole('alert')).toBeHidden();
    await state().toEqual(fresh);
  });
}
