import { createCanvas } from '@napi-rs/canvas';
import { decodePDFRawStream, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { saveWith } from '../features/files';
import { cut, drawPdf, shareOf, type Colour } from '../features/pixels';
import { expect, test } from './guard';

const [PINK, BLACK, WHITE]: Colour[] = [[255, 0, 200], [0, 0, 0], [255, 255, 255]];
const SIZE = 400;

async function pdfWithSeeThroughPicture(): Promise<Buffer> {
  const canvas = createCanvas(SIZE, SIZE);
  const context = canvas.getContext('2d');
  const dots = context.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) dots.data.set([...PINK, y < SIZE / 2 ? 128 : 1], (y * SIZE + x) * 4);
  }
  context.putImageData(dots, 0, 0);
  const doc = await PDFDocument.create();
  doc.addPage([SIZE, SIZE]).drawImage(await doc.embedPng(canvas.toBuffer('image/png')), { x: 0, y: 0, width: SIZE, height: SIZE });
  return Buffer.from(await doc.save());
}

test('Redact saves one solid picture, with nothing of a see-through picture under the box', async ({ page }) => {
  await page.goto('/tools/pdf-redact/');
  await page.getByRole('main').locator('input[type=file]').first().setInputFiles({ name: 'glass.pdf', mimeType: 'application/pdf', buffer: await pdfWithSeeThroughPicture() });
  await expect.poll(() => page.getByTestId('pdf-redact-canvas').evaluate((canvas: HTMLCanvasElement) => canvas.width)).toBeGreaterThan(300);
  const stage = page.getByTestId('pdf-redact-stage');
  await stage.scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await stage.boundingBox())!;
  await page.mouse.move(x + width * 0.2, y + height * 0.2);
  await page.mouse.down();
  await page.mouse.move(x + width * 0.8, y + height * 0.8, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByTestId('pdf-redact-list')).toContainText('#1 P1');
  const saved = await saveWith(page, 'Export Secure Redacted PDF');

  const doc = await PDFDocument.load(saved.bytes);
  const pictures = doc.context.enumerateIndirectObjects().flatMap(([, object]) =>
    (object instanceof PDFRawStream && object.dict.get(PDFName.of('Subtype')) === PDFName.of('Image') ? [object] : []));
  expect(pictures).toHaveLength(1);
  expect(pictures[0].dict.has(PDFName.of('SMask'))).toBe(false);
  expect(decodePDFRawStream(pictures[0]).decode().length).toBeGreaterThan(0);

  const [drawn] = await drawPdf(saved);
  expect(shareOf(cut(drawn, { x: 84, y: 84, width: 232, height: 232 }), BLACK, 0)).toBe(1);
  expect(shareOf(cut(drawn, { x: 10, y: 10, width: 380, height: 50 }), [255, 127, 227], 2)).toBe(1);
  expect(shareOf(cut(drawn, { x: 10, y: 340, width: 380, height: 50 }), WHITE, 2)).toBe(1);
});
