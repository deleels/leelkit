import fs from 'node:fs';
import { upload, photoPdf, writtenPdf } from '../features/compress-samples';
import { readZip, saveWith } from '../features/files';
import { checkered } from '../features/samples';
import { expect, test } from './guard';

const STRANGE = [
  'a?b*', 'a_b_', 'A?B?', 'less<more>', 'quote"', 'pipe|', 'co:lon', 'back\\slash', 'sla/sh', 'tab\t', 'CON', 'nul.tar', 'Lpt1 ', 'end. ', ' ', '..',
  'R\u00e9sum\u00e9 \u{1f600}', '\u5831\u544a', 'x[1]', '100% & #1 (ok) {a} ~$', ' lead', 'lead', '\u3000wide', 'wide\u00a0', '\u00a0', 'aux\u00a0', '\u03c3', '\u03c2', `${'long?'.repeat(60)}`, `${'LONG*'.repeat(60)}`
];
const PICTURE = '/Type/XObject/Subtype/Image/Width 60/Height 60/BitsPerComponent 8/ColorSpace/DeviceGray/Length 3600';
const pdf = (n: number, pages = 2) => writtenPdf(`<</Type/Pages/Kids[${'3 0 R '.repeat(pages)}]/Count ${pages}>>`, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 9 9]/N ${n}/Contents 4 0 R/Resources<</XObject<</I 5 0 R>>>>>>`,
  '<</Length 21>>stream\n9 0 0 9 0 0 cm /I Do \nendstream', `<<${PICTURE}>>stream\n${'z'.repeat(3600)}\nendstream`);

const TOOLS = [
  { slug: 'pdf-compress', files: [...STRANGE.map((name, n) => upload(`${name}.pdf`, pdf(n))), upload('point.pdf.', pdf(90)), upload('space.pdf ', pdf(91))], start: /^Compress \d+ PDFs$/, save: 'Download all (ZIP)', count: STRANGE.length + 2 },
  { slug: 'pdf-split', files: [upload('a?b:c.pdf', pdf(1, 4))], start: 'Split PDF', save: 'Download All as ZIP', count: 2 },
  { slug: 'pdf-to-images', files: [upload('a?b:c.pdf', pdf(1))], save: 'Download ZIP (2)', count: 2 },
  { slug: 'pdf-images', files: [upload('a?b:c.pdf', pdf(1))], save: /^Download All ZIP/, count: 2 },
  ...['convert', 'compress', 'resize', 'crop', 'rotate'].map((name) => ({
    slug: `batch-${name}`, files: ['a?.png', 'A*.png', 'aux.png', 'sla\\sh.png'].map((file) => ({ name: file, mimeType: 'image/png', buffer: checkered(60, 40) })), save: 'Download ZIP (4)', count: 4
  }))
];

for (const { slug, files, start, save, count } of TOOLS) {
  test(`every file in the ZIP of ${slug} has a name that Windows accepts`, async ({ page }, info) => {
    await page.goto(`/tools/${slug}/`);
    if (slug === 'pdf-compress') files.push(upload('ph?oto.pdf', await photoPdf('Photo', 1, 1)));
    await page.getByRole('main').locator('input[type=file]').first().setInputFiles(files);
    if (start) await page.getByRole('main').getByRole('button', { name: start, exact: true }).first().click();
    const zip = await saveWith(page, save);
    fs.writeFileSync(info.outputPath('saved.zip'), zip.bytes);
    const names = readZip(zip).map(({ name }) => name);
    expect(names).toHaveLength(slug === 'pdf-compress' ? count + 1 : count);
    expect(new Set(names.map((name) => name.toUpperCase())).size).toBe(names.length);
    for (const name of names) {
      expect(name).toMatch(/^[^<>:"/\\|?*\p{Cc}]{1,200}\.(pdf|png|jpg|webp)$/u);
      expect(name).not.toMatch(/^(con|prn|aux|nul|com\d|lpt\d) *\./i);
    }
  });
}
