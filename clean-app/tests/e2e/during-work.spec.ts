import fs from 'node:fs';
import { TOOL_GROUPS, modesOf } from '../../src/tools/groups';
import { checkered, makePdf } from '../features/samples';
import { expect, test, type Page } from './guard';
import { TOOLS, doAtOnce, finish, main, prepare, refusedRow, resultOf, settle, type PickedFile } from './tool-steps';

const PAGES = ['One', 'Two', 'Three', 'Four', 'Five', 'Six'].map((text) => ({ text }));
const ALL_TOOLS = TOOL_GROUPS.flatMap(modesOf);

async function good(slug: string, name: string, isLarge = false): Promise<PickedFile> {
  if (slug.startsWith('pdf')) return { name: `${name}.pdf`, mimeType: 'application/pdf', buffer: Buffer.from(await makePdf(isLarge ? PAGES : PAGES.slice(0, 1))) };
  return { name: `${name}.png`, mimeType: 'image/png', buffer: isLarge ? checkered(3000, 2000, 50) : checkered(60, 40) };
}

const countDownloads = (page: Page) => {
  const names: string[] = [];
  page.on('download', (download) => names.push(download.suggestedFilename()));
  return names;
};
const shownNames = async (page: Page) => (await main(page).evaluate((element: HTMLElement) => element.innerText)).match(/\b(first|second)(?=\.(pdf|png))/g) ?? [];

for (const slug of ALL_TOOLS) {
  const { steps, shows, changeNothingYet, startsByItself, namesFilesInRows } = TOOLS[slug];

  test(`${slug} takes two quick picks in the right way`, async ({ page }) => {
    await page.goto(`/tools/${slug}/`);
    const input = main(page).locator('input[type=file]').first();
    const isList = await input.evaluate((element: HTMLInputElement) => element.multiple);
    await doAtOnce(page, [{ pick: await good(slug, 'first', true) }, { pick: await good(slug, 'second') }]);
    if (slug === 'image-combine') await expect(main(page).getByRole('button', { name: /^Remove/ })).toHaveCount(2);
    else if (isList) await expect.poll(async () => [...new Set(await shownNames(page))], { timeout: 45_000 }).toEqual(['first', 'second']);
    await settle(page);
    await expect(main(page).getByRole('alert')).toBeHidden();
    if (!isList) expect(await shownNames(page)).not.toContain('first');
  });

  test(`${slug} keeps the good files of a pick and names every bad one`, async ({ page }) => {
    await page.goto(`/tools/${slug}/`);
    const input = main(page).locator('input[type=file]').first();
    test.skip(!await input.evaluate((element: HTMLInputElement) => element.multiple), 'This tool takes one file.');
    const isPdf = (await good(slug, 'x')).mimeType === 'application/pdf';
    const locked = fs.readFileSync('tests/fixtures/locked/pw-objstm.pdf');
    const wrong = { ...await good(isPdf ? 'image' : 'pdf', 'wrong') };
    const damaged = isPdf ? locked.subarray(0, 300) : Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const { mimeType, name } = await good(slug, 'damaged');
    await input.setInputFiles([
      await good(slug, 'first'), { name, mimeType, buffer: damaged }, wrong,
      ...(isPdf ? [{ name: 'locked.pdf', mimeType, buffer: locked }] : []), await good(slug, 'second')
    ]);
    const alert = main(page).getByRole('alert');
    const expectNamed = async () => {
      if (namesFilesInRows) {
        await expect(refusedRow(page, name)).toContainText('This PDF is damaged');
        await expect(refusedRow(page, wrong.name)).toContainText('This file is not a PDF.');
        await expect(refusedRow(page, 'locked.pdf')).toContainText('This PDF is locked with a password.');
        return;
      }
      await expect(alert).toContainText(`Could not open "${name}". The file is damaged.`);
      await expect(alert).toContainText(`Could not open "${wrong.name}". It is not a`);
      if (isPdf) await expect(alert).toContainText('"locked.pdf" is locked against changes.');
    };
    await expectNamed();
    if (slug === 'image-combine') await expect(main(page).getByRole('button', { name: /^Remove/ })).toHaveCount(2);
    else await expect.poll(async () => [...new Set(await shownNames(page))], { timeout: 45_000 }).toEqual(['first', 'second']);
    await settle(page);
    await expectNamed();
  });

  if (!steps) continue;
  test(`${slug} drops the work on a file when another is chosen`, async ({ page }) => {
    await page.goto(`/tools/${slug}/`);
    const downloads = countDownloads(page);
    const start = (await prepare(page, slug, true))!;
    await doAtOnce(page, [{ press: start }, { pick: await good(slug, 'second') }]);
    await settle(page);
    if (startsByItself) {
      await expect(main(page).getByTestId('pdf-result-summary')).toContainText('4 image(s)');
    } else {
      expect(await resultOf(page, shows).isVisible()).toBe(false);
      expect(await page.getByTestId('continue-bar').isVisible()).toBe(false);
    }
    expect(downloads).toEqual([]);
  });

  if (namesFilesInRows) continue;
  test(`${slug} never shows a result made with other settings`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto(`/tools/${slug}/`);
    const start = (await prepare(page, slug, true))!;
    await settle(page);
    const controls = main(page).locator('select, input:not([type=file])');
    const expectNoResult = async (when: string) => {
      await settle(page);
      expect.soft(await resultOf(page, shows).isVisible(), when).toBe(false);
      expect.soft(await page.getByTestId('continue-bar').isVisible(), when).toBe(false);
    };
    for (const control of await controls.all()) {
      if (!await control.isVisible() || !await control.isEnabled()) continue;
      const name = await control.evaluate((element: HTMLInputElement) => element.getAttribute('aria-label') ?? element.labels?.[0]?.textContent ?? element.placeholder);
      if (changeNothingYet?.test(name)) continue;
      await test.step(name, async () => {
        await doAtOnce(page, [{ press: start }, { change: control }]);
        await expectNoResult(`${name}, during the work`);
        await start.click();
        await expect(resultOf(page, shows)).toBeVisible();
        await doAtOnce(page, [{ change: control }]);
        await expectNoResult(`${name}, after the work`);
      });
    }
  });
}

const LISTS = [
  { slug: 'pdf-merge', sample: 'Load Sample PDFs', start: /^Merge/, remove: /^Remove/, result: 'Download Output' },
  { slug: 'images-to-pdf', sample: 'Load Sample Images', start: /^Build PDF/, remove: /^Remove/, result: 'Download PDF' },
  { slug: 'image-combine', sample: 'Load Sample Images', start: 'Export Composite', remove: /^Remove/, result: null }
];

for (const slug of ['pdf-merge', 'images-to-pdf', 'batch-convert', 'image-convert', 'pdf-redact']) {
  test(`${slug} opens no second file window that would lose its pick`, async ({ page }) => {
    await page.addInitScript(() => {
      const opened = new Promise((resolve) => window.addEventListener('let-files-open', resolve, { once: true }));
      const { arrayBuffer } = Blob.prototype;
      Blob.prototype.arrayBuffer = async function () {
        await opened;
        return arrayBuffer.call(this);
      };
      for (const name of ['readAsArrayBuffer', 'readAsDataURL'] as const) {
        const read = FileReader.prototype[name];
        FileReader.prototype[name] = function (blob: Blob) { void opened.then(() => read.call(this, blob)); };
      }
    });
    await page.goto(`/tools/${slug}/`);
    const choose = main(page).locator('button').and(page.getByRole('button', { name: /^(Add|Choose) (PDFs?|Images?)/ })).first();
    const pick = async (name: string) => {
      const [picker] = await Promise.all([page.waitForEvent('filechooser'), choose.click()]);
      await picker.setFiles(await good(slug, name));
    };
    await pick('first');
    await expect(choose).toBeDisabled();
    await page.evaluate(() => window.dispatchEvent(new Event('let-files-open')));
    await expect.poll(() => shownNames(page)).toContain('first');
    await pick('second');
    await expect.poll(() => shownNames(page)).toContain('second');
  });
}

for (const { slug, sample, start, remove, result } of LISTS) {
  test(`${slug} never shows a result with a file that was removed`, async ({ page }) => {
    await page.goto(`/tools/${slug}/`);
    await main(page).getByRole('button', { name: sample, exact: true }).click();
    await settle(page);
    const downloads = countDownloads(page);
    const begin = main(page).getByRole('button', { name: start, exact: true });
    const removals = main(page).getByRole('button', { name: remove });
    const bar = page.getByTestId('continue-bar');
    const count = await removals.count();
    await doAtOnce(page, [{ press: begin }, { press: removals.first() }]);
    await expect(removals).toHaveCount(count - 1);
    await settle(page);
    await expect(bar).toBeHidden();
    if (result) await expect(main(page).getByRole('button', { name: result, exact: true })).toBeHidden();
    expect(downloads).toEqual([]);
    if (slug === 'pdf-merge') await main(page).locator('input[type=file]').first().setInputFiles(await good(slug, 'second'));
    await begin.click();
    await expect(bar).toBeVisible();
    await removals.first().click();
    await settle(page);
    await expect(bar).toBeHidden();
    if (result) await expect(main(page).getByRole('button', { name: result, exact: true })).toBeHidden();
  });
}

test('pdf-organizer never shows a result with a page that was removed', async ({ page }) => {
  await page.goto('/tools/pdf-organizer/');
  const start = (await prepare(page, 'pdf-organizer', true))!;
  const remove = main(page).getByRole('button', { name: 'Delete card 1', exact: true });
  await doAtOnce(page, [{ press: start }, { press: remove }]);
  await settle(page);
  await expect(resultOf(page, 'Download Output')).toBeHidden();
  await start.click();
  await expect(resultOf(page, 'Download Output')).toBeVisible();
  await remove.click();
  await expect(resultOf(page, 'Download Output')).toBeHidden();
});

for (const { slug, add } of [{ slug: 'pdf-redact', add: 'Mark' }, { slug: 'image-redact', add: 'Add Sample Redaction Box' }]) {
  test(`${slug} never offers the file without the box that was added last`, async ({ page }) => {
    await page.goto(`/tools/${slug}/`);
    await finish(page, slug, true);
    await expect(page.getByTestId('continue-bar')).toBeVisible();
    await main(page).getByRole('button', { name: add, exact: true }).click();
    await expect(page.getByTestId('continue-bar')).toBeHidden();
    await expect(main(page).getByRole('button', { name: /^Download Again/ })).toBeHidden();
  });
}

test('pdf-redact never puts the matches of one file on the next', async ({ page }) => {
  await page.goto('/tools/pdf-redact/');
  const long = { ...await good('pdf-redact', 'first'), buffer: Buffer.from(await makePdf(Array.from({ length: 150 }, () => ({ text: 'Confidential' })))) };
  await main(page).locator('input[type=file]').first().setInputFiles(long);
  await main(page).getByLabel('Find & Mark Text').fill('Confidential');
  await doAtOnce(page, [{ press: main(page).getByRole('button', { name: 'Mark', exact: true }) }, { pick: await good('pdf-redact', 'second') }]);
  await expect(main(page).getByText('second.pdf').first()).toBeVisible();
  await page.waitForTimeout(2000);
  await settle(page);
  await expect(main(page).getByRole('button', { name: 'Export Redacted PDF', exact: true })).toBeDisabled();
  await expect(main(page).getByText(/Marked \d+ text match/)).toBeHidden();
});
