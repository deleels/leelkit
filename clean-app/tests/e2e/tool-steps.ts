import { expect, type Locator, type Page } from './guard';

export interface Finished {
  sample?: string;
  steps?: Array<string | RegExp>;
  shows: string | RegExp;
  keeps?: string;
  opensLocked?: true;
  leavesList?: string;
  changeNothingYet?: RegExp;
  startsByItself?: true;
  namesFilesInRows?: true;
}

export const EXPORTED = /^(Exported \d|.*B downloaded\.)/;
const reading = (shows: RegExp): Finished => ({ shows });
const pressing = (...steps: Array<string | RegExp>): Finished => ({ steps, shows: 'Download Output' });
const stamping: Finished = { steps: ['Download PDF'], shows: EXPORTED, keeps: 'sample-general.pdf' };
const batch: Finished = { shows: 'Download ZIP (2)', leavesList: 'Download ZIP (2)' };

export const TOOLS: Record<string, Finished> = {
  'pdf-compress': { steps: ['Compress PDF'], shows: 'Download PDF', namesFilesInRows: true },
  'pdf-organizer': { ...pressing(/^Export Organized PDF/), changeNothingYet: /^(Select card|Pages|Copies)/ },
  'pdf-delete-blank': { changeNothingYet: /^(Variance|Ink Ratio)/, ...pressing(/^Remove \d Blank/), sample: 'Load Sample w/ Blanks' },
  'pdf-extract': pressing(/^Extract \d Selected/),
  'pdf-reverse': pressing('Reverse Page Order'),
  'pdf-merge': { ...pressing('Merge 2 PDFs'), sample: 'Load Sample PDFs' },
  'pdf-split': { steps: ['Split PDF'], shows: 'Download All as ZIP' },
  'pdf-resize': pressing('Resize to A4'),
  'pdf-crop': pressing('Apply Crop'),
  'pdf-margins': pressing('Add Margins'),
  'pdf-n-up': pressing(/^Create 4-Up/),
  'pdf-flatten': { ...pressing('Flatten Form Fields'), sample: 'Load Sample Form PDF' },
  'pdf-editor': { changeNothingYet: /^/, steps: ['Add Text Box to Page', 'Download PDF'], shows: EXPORTED, keeps: 'sample-general.pdf' },
  'pdf-sign': { changeNothingYet: /^/, steps: ['Type', 'Generate & Use Signature', 'Place Signature on Page 1', 'Download Signed PDF'], shows: EXPORTED, keeps: 'sample-contract.pdf' },
  'pdf-redact': { changeNothingYet: /^(Find & Mark Text|Case-sensitive search|Box Fill)/, steps: ['Mark', 'Export Redacted PDF'], shows: /^Download Again/, keeps: 'sample-redact.pdf' },
  'pdf-header-footer': stamping,
  'pdf-page-numbers': stamping,
  'pdf-add-date': stamping,
  'pdf-watermark': stamping,
  'images-to-pdf': { startsByItself: true, sample: 'Load Sample Images', steps: ['Build PDF (3)'], shows: 'Download PDF' },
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
  'image-redact': { changeNothingYet: /^Fill Color/, steps: ['Add Sample Redaction Box', 'Export Redacted PNG'], shows: 'continue-bar', keeps: 'sample-dashboard.png' },
  'image-combine': { sample: 'Load Sample Images', steps: ['Export Composite'], shows: 'continue-bar', leavesList: 'Export Composite' },
  'image-metadata': reading(/^Export JSON/),
  'remove-metadata': reading(/^Download Clean Image/)
};

export const refusedRow = (page: Page, name: string) => page.getByTestId('pdf-row').filter({ hasText: name }).locator('p').filter({ hasText: 'Not done.' });
export const main = (page: Page) => page.getByRole('main');
export const resultOf = (page: Page, shows: string | RegExp) => {
  if (shows === 'continue-bar') return page.getByTestId('continue-bar');
  return shows === EXPORTED ? main(page).getByText(shows) : main(page).getByRole('button', { name: shows, exact: true }).first();
};

export async function prepare(page: Page, slug: string, isFirstTime: boolean) {
  const { sample = slug.startsWith('pdf') ? 'Load Sample PDF' : 'Load Sample Image', steps = [] } = TOOLS[slug];
  const loadSample = main(page).getByRole('button', { name: sample, exact: true });
  if (isFirstTime || await loadSample.isVisible()) await loadSample.click();
  if (slug === 'pdf-protect') await page.locator('#protect-pw').fill('new');
  if (slug === 'pdf-change-password') await page.locator('#chg-new-pw').fill('new');
  const buttons = steps.map((name) => main(page).getByRole('button', { name, exact: true }).first());
  for (const button of buttons.slice(0, -1)) await button.click();
  if (buttons.length > 0) await expect(buttons.at(-1)!).toBeEnabled();
  return buttons.at(-1);
}

export async function finish(page: Page, slug: string, isFirstTime: boolean) {
  await (await prepare(page, slug, isFirstTime))?.click();
  await expect(resultOf(page, TOOLS[slug].shows)).toBeVisible();
}

export interface PickedFile {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

type Action = { press: Locator } | { pick: PickedFile } | { change: Locator };

export async function doAtOnce(page: Page, actions: Action[]) {
  const steps = await Promise.all(actions.map(async (action) => {
    if ('press' in action) return { press: await action.press.elementHandle() };
    if ('change' in action) return { change: await action.change.elementHandle() };
    const { name, mimeType, buffer } = action.pick;
    return { pick: { name, mimeType, base64: buffer.toString('base64') } };
  }));
  await page.evaluate((all) => {
    const setValue = (element: Element, key: 'value' | 'checked' | 'files', value: unknown) => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), key)!.set!.call(element, value);
      element.dispatchEvent(new Event('input', { bubbles: true }));
      element.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const otherValue = (element: HTMLInputElement) => {
      if (element.type === 'color') return element.value === '#123456' ? '#654321' : '#123456';
      if (element.type === 'number' || element.type === 'range') {
        const step = Number(element.step) || 1;
        return String(Number(element.value) + (element.max !== '' && Number(element.value) + step > Number(element.max) ? -step : step));
      }
      if (element.type === 'date') return element.value === '2001-02-03' ? '2002-03-04' : '2001-02-03';
      return element.value === '1' ? '2' : '1';
    };
    for (const step of all) {
      if ('press' in step) (step.press as HTMLElement).click();
      if ('pick' in step) {
        const { name, mimeType, base64 } = step.pick!;
        const files = new DataTransfer();
        files.items.add(new File([Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0))], name, { type: mimeType }));
        setValue(document.querySelector('main input[type=file]')!, 'files', files.files);
      }
      if (!('change' in step)) continue;
      const element = step.change as HTMLInputElement | HTMLSelectElement;
      if (element instanceof HTMLSelectElement) setValue(element, 'value', [...element.options].find(({ value }) => value !== element.value)!.value);
      else if (element.type === 'checkbox' || element.type === 'radio') element.click();
      else setValue(element, 'value', otherValue(element));
    }
  }, steps);
}

export async function settle(page: Page) {
  const looks = () => page.locator('main').evaluate((element: HTMLElement) => element.innerText);
  let last = await looks();
  await expect.poll(async () => {
    const before = last;
    last = await looks();
    return before === last;
  }, { intervals: [600] }).toBe(true);
}
