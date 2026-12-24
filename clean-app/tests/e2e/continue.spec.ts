import { expect, test } from '@playwright/test';
import { PDFDocument, rgb } from 'pdf-lib';

test('passes a merged PDF to Compress, then to page numbers, without a download', async ({ page }) => {
  await page.goto('/tools/pdf-merge/');
  await page.getByRole('button', { name: 'Load Sample PDFs', exact: true }).click();
  await page.getByRole('button', { name: 'Merge 2 PDFs', exact: true }).click();
  const bar = page.getByTestId('continue-bar');
  await expect(bar).toContainText('merged-document.pdf');

  await bar.getByRole('button', { name: 'Compress PDF' }).click();
  await expect(page).toHaveURL(/\/tools\/pdf-compress\/$/);
  await expect(page.getByText(/merged-document\.pdf/).first()).toBeVisible();
  await expect(bar).toBeHidden();
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await expect(bar).toContainText('merged-document-compressed.pdf');

  await bar.getByRole('button', { name: /page numbers/i }).click();
  await expect(page).toHaveURL(/\/tools\/pdf-page-numbers\/$/);
  await expect(page.getByText(/merged-document-compressed\.pdf/).first()).toBeVisible();
});

test('passes an edited image to another tab of the same tool', async ({ page }) => {
  await page.goto('/tools/image-resize/');
  await page.getByRole('button', { name: 'Load Sample Image' }).click();
  await expect(page.getByTestId('geometry-preview')).toContainText('240×160');
  await page.getByTestId('continue-bar').getByRole('button', { name: /watermark/i }).click();
  await expect(page).toHaveURL(/\/tools\/image-watermark\/$/);
  const width = () => page.getByTestId('watermark-canvas').evaluate((el: HTMLCanvasElement) => el.width);
  await expect.poll(width).toBe(240);
});

test('fits a large slide on the screen in the PDF editor tools', async ({ page }) => {
  const doc = await PDFDocument.create();
  doc.addPage([2880, 1620]).drawRectangle({ x: 100, y: 100, width: 900, height: 500, color: rgb(0.2, 0.4, 0.8) });
  const file = { name: 'slide.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 800 });
    for (const [slug, canvas] of [['pdf-sign', 'pdf-editor-canvas'], ['pdf-redact', 'pdf-redact-canvas'], ['pdf-watermark', 'pdf-stamp-canvas']]) {
      await page.goto(`/tools/${slug}/`);
      await page.locator('section input[type=file]').first().setInputFiles(file);
      const c = page.getByTestId(canvas);
      await expect.poll(async () => c.evaluate((el: HTMLCanvasElement) => el.width)).toBeGreaterThan(1000);
      const box = (await c.boundingBox())!;
      expect(box.width, `${slug} at ${width}`).toBeGreaterThan(200);
      expect(box.x + box.width, `${slug} at ${width}`).toBeLessThanOrEqual(width);
      expect(box.width / box.height).toBeCloseTo(16 / 9, 1);
    }
  }
});
