import { makePdf } from '../features/samples';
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
const pictures = (page: Page, order: 'stop-pictures' | 'go-on-with-pictures') => page.evaluate((name) => window.dispatchEvent(new Event(name)), order);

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
