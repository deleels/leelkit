import { TOOL_GROUPS, modesOf } from '../../src/tools/groups';
import { checkered, makePdf } from '../features/samples';
import { expect, test, type Page } from './guard';
import { main, settle, type PickedFile } from './tool-steps';

const pdf = async (): Promise<PickedFile> => ({
  name: 'carried.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from(await makePdf(['One', 'Two', 'Three', 'Four', 'Five'].map((text) => ({ text }))))
});
const png = async (): Promise<PickedFile> => ({ name: 'carried.png', mimeType: 'image/png', buffer: checkered(60, 40) });

const GROUPS = TOOL_GROUPS.map((group) => ({ slug: group.slug, modes: modesOf(group), ...(group.slug.startsWith('pdf') ? { make: pdf, name: 'carried.pdf' } : { make: png, name: 'carried.png' }) }));

async function expectOpen(page: Page, name: string) {
  await expect(main(page).getByText(name.replace(/\..*/, '')).or(main(page).locator('canvas')).first()).toBeVisible();
  await expect(main(page).getByRole('alert')).toBeHidden();
  await expect(main(page).getByText(/^Drop .* here/)).toBeHidden();
  await settle(page);
  await page.evaluate(() => new Promise((resolve) => { requestAnimationFrame(resolve); }));
}

const MOST_READS = 4;

async function countReads(page: Page) {
  await page.addInitScript(() => {
    const counted = window as unknown as { reads: number };
    counted.reads = 0;
    const count = (file: unknown) => { if (file instanceof File) counted.reads++; };
    const { arrayBuffer } = Blob.prototype;
    Blob.prototype.arrayBuffer = function () { count(this); return arrayBuffer.call(this); };
    const { readAsDataURL, readAsArrayBuffer } = FileReader.prototype;
    FileReader.prototype.readAsDataURL = function (file) { count(file); readAsDataURL.call(this, file); };
    FileReader.prototype.readAsArrayBuffer = function (file) { count(file); readAsArrayBuffer.call(this, file); };
  });
}

const reads = (page: Page) => page.evaluate(() => (window as unknown as { reads: number }).reads);

async function goToTab(page: Page, slug: string) {
  await page.evaluate((path) => {
    (window as unknown as { reads: number }).reads = 0;
    history.pushState(null, '', path);
    dispatchEvent(new PopStateEvent('popstate'));
  }, `/tools/${slug}/`);
}

for (const { slug, make, name, modes } of GROUPS.filter((group) => group.modes.length > 1)) {
  test(`a ${name} moves to every tab of ${slug}`, async ({ page }) => {
    test.setTimeout(20_000 + modes.length * 10_000);
    const file = await make();
    await countReads(page);
    for (const [at, mode] of modes.entries()) {
      await test.step(mode, async () => {
        const before = modes.at(at - 1)!;
        await page.goto(`/tools/${before}/`);
        await main(page).locator('input[type=file]').first().setInputFiles(file);
        await expectOpen(page, name);
        await goToTab(page, mode);
        await expect.poll(() => reads(page)).toBeGreaterThan(0);
        await expectOpen(page, name);
        expect(await reads(page)).toBeLessThanOrEqual(MOST_READS);
      });
    }
  });
}

for (const { make, name } of [{ make: pdf, name: 'carried.pdf' }, { make: png, name: 'carried.png' }]) {
  test(`a ${name} chosen on the home page opens in every tool that is offered`, async ({ page }) => {
    test.setTimeout(150_000);
    const file = await make();
    const rows = page.getByRole('dialog', { name: 'Open a file' }).locator('.jk-dialog-row');
    const openDialog = async () => {
      await page.goto('/');
      await page.locator('input[type=file]').first().setInputFiles(file);
      await expect(rows.first()).toBeVisible();
    };
    await openDialog();
    const offered = await rows.allTextContents();
    expect(offered.length).toBeGreaterThan(3);
    for (const tool of offered) {
      await test.step(tool, async () => {
        await openDialog();
        await rows.getByText(tool, { exact: true }).click();
        await expectOpen(page, name);
      });
    }
  });
}

for (const { from, button, make } of [{ from: 'pdf-reverse', button: 'Reverse Page Order', make: pdf }, { from: 'image-convert', button: null, make: png }]) {
  test(`the result of ${from} opens in every tool of the bar "Continue with this file"`, async ({ page }) => {
    test.setTimeout(120_000);
    const file = await make();
    const next = page.getByTestId('continue-bar').getByRole('button');
    const work = async () => {
      await page.goto(`/tools/${from}/`);
      await main(page).locator('input[type=file]').first().setInputFiles(file);
      if (button) await main(page).getByRole('button', { name: button, exact: true }).click();
      await expect(next.first()).toBeVisible();
    };
    await work();
    const offered = await next.allTextContents();
    expect(offered.length).toBeGreaterThan(2);
    for (const tool of offered) {
      await test.step(tool, async () => {
        await work();
        await next.getByText(tool, { exact: true }).click();
        await expect(page).not.toHaveURL(new RegExp(`/${from}/$`));
        await expectOpen(page, 'carried');
      });
    }
  });
}
