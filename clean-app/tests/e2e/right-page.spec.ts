import fs from 'node:fs/promises';
import { makePdf } from '../features/samples';
import { readPdf } from '../features/files';
import { expect, test, type Page } from './guard';

const main = (page: Page) => page.getByRole('main');
const press = (page: Page, name: string) => main(page).getByRole('button', { name, exact: true }).first().dispatchEvent('click');
const isOnPage = (page: Page, number: number) => expect(page.getByTestId('pdf-page-indicator')).toHaveText(`Page ${number} / 3`);

async function open(page: Page, slug: string) {
  await page.addInitScript(() => {
    const draw = window.requestAnimationFrame.bind(window);
    let waiting: FrameRequestCallback[] | null = null;
    window.requestAnimationFrame = (callback) => (waiting ? waiting.push(callback) : draw(callback));
    window.addEventListener('stop-pictures', () => { waiting = []; });
    window.addEventListener('go-on-with-pictures', () => {
      const held = waiting ?? [];
      waiting = null;
      for (const callback of held) draw(callback);
    });
    const context = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, ...args: unknown[]) => RenderingContext | null;
    let isBroken = false;
    window.addEventListener('break-pictures', () => { isBroken = true; });
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
      if (isBroken && !this.isConnected) throw new Error('No picture');
      return context.apply(this, args);
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  await page.goto(`/tools/${slug}/`);
  const buffer = Buffer.from(await makePdf(['Private', 'Second', 'Needle'].map((text) => ({ text }))));
  await main(page).locator('input[type=file]').first().setInputFiles({ name: 'three.pdf', mimeType: 'application/pdf', buffer });
  await isOnPage(page, 1);
  await pictureChange(page, slug, blank);
}

const canvasOf = (page: Page, slug: string) => page.getByTestId(slug === 'pdf-redact' ? 'pdf-redact-canvas' : 'pdf-editor-canvas');
const blank = 'blank';
const pictureOf = (page: Page, slug: string) => canvasOf(page, slug).evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
const pictureChange = (page: Page, slug: string, before: string) => expect.poll(async () => {
  const canvas = canvasOf(page, slug);
  return before === blank ? canvas.evaluate((element: HTMLCanvasElement) => element.width > 300) : (await pictureOf(page, slug)) !== before;
}).toBe(true);
const pictures = (page: Page, order: 'stop-pictures' | 'go-on-with-pictures' | 'break-pictures') => page.evaluate((name) => window.dispatchEvent(new Event(name)), order);

async function stagePoint(page: Page, slug: string) {
  const box = (await page.getByTestId(slug === 'pdf-redact' ? 'pdf-redact-stage' : 'pdf-editor-stage').boundingBox())!;
  return (x: number, y: number): [number, number] => [box.x + box.width * x, box.y + Math.min(box.height, 400) * y];
}

const TOOLS = [
  { slug: 'pdf-redact', mode: null, made: /P1 · black/ },
  { slug: 'pdf-editor', mode: 'Rect', made: /P1 · rect/ },
  { slug: 'pdf-editor', mode: 'Ink', made: /P1 · ink/ }
];

for (const { slug, mode, made } of TOOLS) {
  const name = mode ? `${slug} (${mode})` : slug;

  test(`${name} keeps a drag on its page when the page changes midway`, async ({ page }) => {
    await open(page, slug);
    if (mode) await press(page, mode);
    const at = await stagePoint(page, slug);
    const first = await pictureOf(page, slug);
    await page.mouse.move(...at(0.2, 0.2));
    await page.mouse.down();
    await page.mouse.move(...at(0.3, 0.3));
    if (slug === 'pdf-redact') {
      await page.locator('#redact-search-input').fill('Needle');
      await press(page, 'Mark');
      await isOnPage(page, 3);
    } else {
      await press(page, 'Next page');
      await isOnPage(page, 2);
    }
    await page.mouse.move(...at(0.5, 0.5));
    await page.waitForTimeout(700);
    expect(await pictureOf(page, slug)).toBe(first);
    await page.mouse.up();
    await expect(main(page).getByRole('button', { name: made })).toHaveCount(1);
    await pictureChange(page, slug, first);
  });

  test(`${name} puts a mark on the page that is still on the screen`, async ({ page }) => {
    await open(page, slug);
    if (mode) await press(page, mode);
    const at = await stagePoint(page, slug);
    const first = await pictureOf(page, slug);
    await pictures(page, 'stop-pictures');
    await press(page, 'Next page');
    await isOnPage(page, 2);
    if (slug === 'pdf-redact') await expect(main(page).getByRole('button', { name: 'Add Sample Redaction Box' })).toBeDisabled();
    await page.mouse.move(...at(0.2, 0.2));
    await page.mouse.down();
    await page.mouse.move(...at(0.5, 0.5));
    await page.mouse.up();
    await expect(main(page).getByRole('button', { name: made })).toHaveCount(1);
    await pictures(page, 'go-on-with-pictures');
    await pictureChange(page, slug, first);
    if (slug === 'pdf-redact') await expect(main(page).getByRole('button', { name: 'Add Sample Redaction Box' })).toBeEnabled();
  });
}

test('pdf-editor puts a text on the page that is still on the screen, and none on a page that was just turned', async ({ page }) => {
  await open(page, 'pdf-editor');
  const at = await stagePoint(page, 'pdf-editor');
  await pictures(page, 'stop-pictures');
  await press(page, 'Next page');
  await isOnPage(page, 2);
  await page.mouse.click(...at(0.3, 0.3));
  await expect(main(page).getByRole('button', { name: /P1 · text/ })).toHaveCount(1);
  await press(page, 'Previous page');
  await isOnPage(page, 1);
  await press(page, 'Rotate');
  await page.mouse.click(...at(0.3, 0.5));
  await expect(main(page).getByRole('button', { name: /P\d · text/ })).toHaveCount(1);
  await pictures(page, 'go-on-with-pictures');
});

for (const { slug, mode, made } of TOOLS) {
  const name = mode ? `${slug} (${mode})` : slug;

  test(`${name} drops a drag that the system stops, and takes the next one`, async ({ page }) => {
    await open(page, slug);
    if (mode) await press(page, mode);
    const at = await stagePoint(page, slug);
    await page.mouse.move(...at(0.2, 0.2));
    await page.mouse.down();
    await page.mouse.move(...at(0.4, 0.4));
    await page.getByTestId(slug === 'pdf-redact' ? 'pdf-redact-stage' : 'pdf-editor-stage').dispatchEvent('pointercancel', { pointerId: 1 });
    await page.mouse.move(...at(0.5, 0.5));
    await page.mouse.up();
    await expect(main(page).getByRole('button', { name: made })).toHaveCount(0);
    await drag(page, at);
    await expect(main(page).getByRole('button', { name: made })).toHaveCount(1);
  });

  test(`${name} shows no old picture for a page that cannot be drawn`, async ({ page }) => {
    await open(page, slug);
    if (mode) await press(page, mode);
    const at = await stagePoint(page, slug);
    const first = await pictureOf(page, slug);
    await pictures(page, 'break-pictures');
    await press(page, 'Next page');
    await pictureChange(page, slug, first);
    await drag(page, at);
    await expect(main(page).getByRole('button', { name: new RegExp(made.source.replace('P1', 'P2')) })).toHaveCount(1);
  });
}

async function drag(page: Page, at: (x: number, y: number) => [number, number]) {
  await page.mouse.move(...at(0.2, 0.2));
  await page.mouse.down();
  await page.mouse.move(...at(0.35, 0.35));
  await page.mouse.move(...at(0.5, 0.5));
  await page.mouse.up();
}

const marks = (page: Page) => page.getByTestId('pdf-editor-items').getByRole('button', { name: /^#/ });

for (const mode of ['Rect', 'Circle', 'Highlight', 'Arrow', 'Ink']) {
  const startDrag = async (page: Page) => {
    await open(page, 'pdf-editor');
    await press(page, mode);
    const at = await stagePoint(page, 'pdf-editor');
    await page.mouse.move(...at(0.2, 0.2));
    await page.mouse.down();
    await page.mouse.move(...at(0.35, 0.35));
    return async () => {
      await page.mouse.move(...at(0.5, 0.5));
      await page.mouse.up();
    };
  };

  test(`a drag with ${mode} stays with its page when the page moves`, async ({ page }) => {
    const finish = await startDrag(page);
    await press(page, 'Move page later');
    await isOnPage(page, 2);
    await finish();
    await expect(marks(page)).toHaveText([new RegExp(`P2 · ${mode}`, 'i')]);
    const saving = page.waitForEvent('download');
    await press(page, 'Bake & Download PDF');
    const { pages } = await readPdf({ name: 'moved.pdf', bytes: new Uint8Array(await fs.readFile(await (await saving).path())) });
    expect(pages.map(({ text }) => text.trim())).toEqual(['Second', 'Private', 'Needle']);
  });

  for (const button of ['Rotate', 'Delete current page']) {
    test(`a drag with ${mode} leaves nothing after "${button}"`, async ({ page }) => {
      const finish = await startDrag(page);
      await press(page, button);
      await finish();
      await expect(marks(page)).toHaveCount(0);
    });
  }

  test(`a drag with ${mode} does not reach a newly opened file, and Undo stops it alone`, async ({ page }) => {
    const finish = await startDrag(page);
    await finish();
    await expect(marks(page)).toHaveCount(1);
    const at = await stagePoint(page, 'pdf-editor');
    await page.mouse.move(...at(0.6, 0.2));
    await page.mouse.down();
    await page.mouse.move(...at(0.7, 0.4));
    await press(page, 'Undo');
    await page.mouse.up();
    await expect(marks(page)).toHaveCount(1);
    await page.mouse.move(...at(0.6, 0.2));
    await page.mouse.down();
    await page.mouse.move(...at(0.7, 0.4));
    const buffer = Buffer.from(await makePdf([{ text: 'Other' }, { text: 'File' }]));
    await main(page).locator('input[type=file]').first().setInputFiles({ name: 'other.pdf', mimeType: 'application/pdf', buffer });
    await expect(page.getByTestId('pdf-page-indicator')).toHaveText('Page 1 / 2');
    await page.mouse.move(...at(0.8, 0.5));
    await page.mouse.up();
    await expect(marks(page)).toHaveCount(0);
  });
}

test('pdf-editor stays on a page that exists after Redo, and adds a text only when the page is drawn', async ({ page }) => {
  await open(page, 'pdf-editor');
  await press(page, 'Next page');
  await press(page, 'Next page');
  await isOnPage(page, 3);
  await press(page, 'Delete current page');
  await expect(page.getByTestId('pdf-page-indicator')).toHaveText('Page 2 / 2');
  await press(page, 'Undo');
  await press(page, 'Next page');
  await isOnPage(page, 3);
  await press(page, 'Redo');
  await expect(page.getByTestId('pdf-page-indicator')).toHaveText('Page 2 / 2');
  const add = main(page).getByRole('button', { name: 'Add Text Box to Page' });
  await expect(add).toBeEnabled();
  await pictures(page, 'stop-pictures');
  await press(page, 'Previous page');
  await expect(add).toBeDisabled();
  await pictures(page, 'go-on-with-pictures');
  await add.click();
  await expect(marks(page)).toHaveText([/P1 · text/]);
});

type Point = [number, number];

async function drawWithASecondTouch(page: Page, at: (x: number, y: number) => Point) {
  const session = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: Point[]) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  await touch('touchStart', at(0.2, 0.2));
  await touch('touchMove', at(0.3, 0.25));
  await touch('touchStart', at(0.3, 0.25), at(0.8, 0.05));
  await touch('touchMove', at(0.4, 0.3), at(0.85, 0.08));
  await touch('touchMove', at(0.5, 0.35));
  await touch('touchMove', at(0.6, 0.4));
  await touch('touchEnd');
}

for (const { slug, mode, made } of TOOLS) {
  const name = mode ? `${slug} (${mode})` : slug;

  test(`${name} keeps drawing with the first finger when a second one touches the page`, async ({ page }) => {
    await open(page, slug);
    if (mode) await press(page, mode);
    const at = await stagePoint(page, slug);
    await drawWithASecondTouch(page, at);
    await expect(main(page).getByRole('button', { name: made })).toHaveCount(1);
    const mark = page.locator(slug === 'pdf-redact' ? '[data-testid=pdf-redact-stage] > div' : `[data-testid=pdf-editor-stage] svg > ${mode === 'Ink' ? 'path' : 'rect'}`);
    await expect(mark).toHaveCount(1);
    const box = (await mark.boundingBox())!;
    const [left, top] = at(0.2, 0.2);
    const [right, bottom] = at(0.6, 0.4);
    for (const [found, wanted] of [[box.x, left], [box.y, top], [box.x + box.width, right], [box.y + box.height, bottom]]) expect(Math.abs(found - wanted)).toBeLessThan(8);
  });
}

test('the signature box draws one line when a second finger touches it', async ({ page }) => {
  await open(page, 'pdf-sign');
  const pad = page.getByTestId('signature-draw-canvas');
  await pad.scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await pad.boundingBox())!;
  await drawWithASecondTouch(page, (left, top) => [x + width * left, y + height * top]);
  const painted = await pad.evaluate((canvas: HTMLCanvasElement) => {
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    const rows = Array.from({ length: canvas.height }, (_, row) => row).filter((row) => data.subarray(row * canvas.width * 4, (row + 1) * canvas.width * 4).some(Boolean));
    return [rows[0] / canvas.height, rows[rows.length - 1] / canvas.height];
  });
  expect(painted[0]).toBeGreaterThan(0.15);
  expect(painted[1]).toBeGreaterThan(0.38);
  expect(painted[1]).toBeLessThan(0.45);
});

const inkIn = (page: Page) => page.getByTestId('signature-draw-canvas').evaluate((canvas: HTMLCanvasElement) =>
  canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data.reduce((count, value, n) => count + (n % 4 === 3 && value ? 1 : 0), 0));

test('the signature box takes the next finger after the box was closed during a stroke, and offers no empty signature', async ({ page }) => {
  await open(page, 'pdf-sign');
  const pad = page.getByTestId('signature-draw-canvas');
  const use = main(page).getByRole('button', { name: 'Use Drawn Signature' });
  const session = await page.context().newCDPSession(page);
  const touch = async (type: 'touchStart' | 'touchMove' | 'touchEnd', left?: number) => {
    const box = left === undefined ? null : (await pad.boundingBox())!;
    await session.send('Input.dispatchTouchEvent', { type, touchPoints: box ? [{ x: box.x + box.width * left!, y: box.y + box.height / 2 }] : [] });
  };
  await pad.scrollIntoViewIfNeeded();
  await touch('touchStart', 0.2);
  await touch('touchMove', 0.4);
  expect(await inkIn(page)).toBeGreaterThan(0);
  await press(page, 'Type');
  await expect(pad).toHaveCount(0);
  await touch('touchEnd');
  await press(page, 'Draw');
  await pad.scrollIntoViewIfNeeded();
  await expect(use).toBeDisabled();
  await touch('touchStart', 0.3);
  await touch('touchMove', 0.6);
  await touch('touchEnd');
  expect(await inkIn(page)).toBeGreaterThan(0);
  await expect(use).toBeEnabled();
});

test('the signature box draws only while the button is down, and takes a finger after the mouse', async ({ page }) => {
  await open(page, 'pdf-sign');
  const pad = page.getByTestId('signature-draw-canvas');
  await pad.scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await pad.boundingBox())!;
  const at = (left: number, top: number): Point => [x + width * left, y + height * top];
  await page.mouse.move(...at(0.2, 0.3));
  await page.mouse.down();
  await page.mouse.move(...at(0.4, 0.3));
  await page.mouse.up();
  const drawn = await inkIn(page);
  await page.mouse.move(...at(0.8, 0.8));
  expect(await inkIn(page)).toBe(drawn);
  await drawWithASecondTouch(page, at);
  expect(await inkIn(page)).toBeGreaterThan(drawn);
});
