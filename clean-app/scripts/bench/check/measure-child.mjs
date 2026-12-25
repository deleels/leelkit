import fs from 'node:fs';
import { comparePictures, isBlank } from './compare.mjs';
import { drawPage, openPdf, pageText, pixelsOf } from './draw.mjs';

const SCALE = 100 / 72;
const [from, count, original, ...results] = process.argv.slice(2);
const firstPage = Number(from);
const before = await openPdf(fs.readFileSync(original));
const after = await Promise.all(results.map(async (file) => {
  const doc = await openPdf(fs.readFileSync(file));
  return { doc, psnr: 99, ssim: 1, region: 99, worstPage: firstPage, pages: doc.numPages, problems: [] };
}));
for (const result of after) {
  if (firstPage === 1 && result.pages !== before.numPages) result.problems.push(`It has ${result.pages} pages. The original has ${before.numPages}.`);
}

const shape = (page) => JSON.stringify([page.view, page.rotate, page.userUnit]);
const blank = [];
for (let number = firstPage; number <= Math.min(before.numPages, firstPage + Number(count) - 1); number++) {
  const page = await before.getPage(number);
  const picture = pixelsOf(await drawPage(page, SCALE));
  const text = await pageText(page);
  if (isBlank(picture)) blank.push(number);
  for (const result of after) {
    if (number > result.pages) continue;
    const other = await result.doc.getPage(number);
    if (shape(other) !== shape(page)) result.problems.push(`Page ${number} has the shape ${shape(other)}. The original has ${shape(page)}.`);
    if (await pageText(other) !== text) result.problems.push(`The text on page ${number} changed.`);
    const score = comparePictures(picture, pixelsOf(await drawPage(other, SCALE)));
    if (score.region < result.region) result.worstPage = number;
    for (const key of ['psnr', 'ssim', 'region']) result[key] = Math.min(result[key], score[key]);
    other.cleanup();
  }
  page.cleanup();
}
process.stdout.write(`\n${JSON.stringify({
  pages: before.numPages,
  blank,
  results: after.map(({ psnr, ssim, region, worstPage, problems }) => ({ psnr: +psnr.toFixed(2), ssim: +ssim.toFixed(4), region: +region.toFixed(2), worstPage, problems }))
})}`, () => process.exit(0));
