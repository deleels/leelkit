// @vitest-environment node
import path from 'node:path';
import { beforeAll, expect, it, vi } from 'vitest';
import { PDFDocument, PDFName, PDFString, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist';
import { extractPdfEmbeddedImages } from '../../src/engines/pdf-convert';
import { findTextRedactionMatches, loadPdfJsDocument } from '../../src/engines/pdf-editor-studio';
import { findOnPage } from '../../src/engines/text-positions';
import { drawPdf, pixelsOf } from '../features/pixels';

vi.mock('../../src/utils/assets', () => ({
  resolveAssetUrl: (name: string) => `${path.resolve(import.meta.dirname, '../../node_modules/pdfjs-dist', name.replace('/pdfjs/', '')).replaceAll('\\', '/')}/`
}));

beforeAll(async () => {
  // @ts-expect-error pdfjs-dist worker module has no bundled .d.ts declaration
  (globalThis as Record<string, unknown>).pdfjsWorker = await import('pdfjs-dist/build/pdf.worker.mjs');
});

async function pdfWith(content: string, { font = StandardFonts.Helvetica, turned = 0, inForm = false, height = 500 } = {}) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([500, height]);
  const { context } = doc;
  const Resources = context.obj({ Font: { F1: (await doc.embedFont(font)).ref } });
  let stream = context.stream(content);
  if (inForm) {
    const form = context.register(context.stream(content, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 500, 500], Matrix: [0.8, 0, 0, 0.8, 30, 40], Resources }));
    page.node.set(PDFName.of('Resources'), context.obj({ XObject: { X1: form } }));
    stream = context.stream('q 1 0 0 1 10 10 cm /X1 Do Q');
  } else {
    page.node.set(PDFName.of('Resources'), Resources);
  }
  page.node.set(PDFName.of('Contents'), context.register(stream));
  if (turned) page.node.set(PDFName.of('Rotate'), context.obj(turned));
  return doc.save();
}

const manyRows = `BT 3 Tr /F1 2 Tf ${Array.from({ length: 50 }, (_, n) => `1 0 0 1 1 ${n * 10 + 5} Tm (.) Tj`).join(' ')} ET `;
const show = (before: string, secret: string, after: string) => `(${before}) Tj ${secret} (${after}) Tj`;
const lines: Record<string, { setup: string; secret?: string; between?: string; mode?: number; word?: string; options?: Parameters<typeof pdfWith>[1] }> = {
  'letters of different widths': { setup: '/F1 20 Tf 40 250 Td' },
  'bold letters': { setup: '/F1 20 Tf 40 250 Td', options: { font: StandardFonts.HelveticaBold } },
  'slanted letters': { setup: '/F1 20 Tf 40 250 Td', options: { font: StandardFonts.TimesRomanItalic } },
  'large slanted letters that lean out of their place': { setup: '/F1 30 Tf 40 250 Td', secret: '(Jeff) Tj', word: 'jeff', options: { font: StandardFonts.TimesRomanItalic } },
  'small letters': { setup: '/F1 6 Tf 40 250 Td' },
  'letters moved closer in pairs': { setup: '/F1 20 Tf 40 250 Td', secret: '[(J) 90 (ef) -120 (fy)] TJ' },
  'extra space between letters and words': { setup: '/F1 16 Tf 2 Tc 9 Tw 40 250 Td' },
  'a little extra space between many letters': { setup: '/F1 20 Tf 0.5 Tc 40 250 Td', between: 'iiiillllii iiiillll ' },
  'outlined letters': { setup: '/F1 30 Tf 5 w 40 250 Td', mode: 1 },
  'stretched letters': { setup: '/F1 14 Tf 160 Tz 40 250 Td' },
  'raised letters': { setup: '/F1 20 Tf 6 Ts 40 250 Td' },
  'a large text matrix with a size of one': { setup: '/F1 1 Tf 18 0 0 18 40 250 Tm' },
  'text that is drawn upside down': { setup: '/F1 20 Tf -1 0 0 -1 460 250 Tm' },
  'text that runs up the page': { setup: '/F1 20 Tf 0 1 -1 0 250 40 Tm' },
  'diagonal text': { setup: '/F1 18 Tf 0.87 0.5 -0.5 0.87 60 100 Tm' },
  'a turned page': { setup: '/F1 20 Tf 40 250 Td', options: { turned: 90 } },
  'text inside a nested drawing': { setup: '/F1 20 Tf 40 250 Td', options: { inForm: true } },
  'a second line after a line break': { setup: '/F1 20 Tf 22 TL 40 300 Td (WWWW first line) Tj T*' },
  'a line that was placed in pieces': { setup: '/F1 20 Tf 40 250 Td', secret: '(Jef) Tj 26.7 0 Td (fy) Tj', between: '' }
};

function inkBox(pixels: Uint8ClampedArray, width: number) {
  let [left, top, right, bottom] = [Infinity, Infinity, -1, -1];
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i] > 200) continue;
    const [x, y] = [(i / 4) % width, Math.floor(i / 4 / width)];
    [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x + 1), Math.max(bottom, y + 1)];
  }
  return { left, top, right, bottom };
}

for (const [name, { setup, secret = '(Jeffy) Tj', between, mode = 0, word = 'jeffy', options }] of Object.entries(lines)) {
  it(`marks the whole word and little else in ${name}`, async () => {
    const before = between ?? 'iiiillll ii ';
    const whole = await pdfWith(`${manyRows}BT ${mode} Tr ${setup} ${show(before, secret, ' WWMM')} ET`, options);
    const onlySecret = await pdfWith(`BT 3 Tr ${setup} (${before}) Tj ${mode} Tr ${secret} 3 Tr ( WWMM) Tj ET`, options);
    const [picture] = await drawPdf({ bytes: onlySecret }, 3);
    const ink = inkBox(pixelsOf(picture), picture.width);
    expect(ink.right).toBeGreaterThan(0);

    const marks = await findTextRedactionMatches(whole, word);
    expect(marks.length).toBeGreaterThan(0);
    const box = {
      left: Math.min(...marks.map(({ x }) => x)) * picture.width,
      top: Math.min(...marks.map(({ y }) => y)) * picture.height,
      right: Math.max(...marks.map(({ x, width }) => x + width)) * picture.width,
      bottom: Math.max(...marks.map(({ y, height }) => y + height)) * picture.height
    };
    expect(box.left).toBeLessThanOrEqual(ink.left);
    expect(box.top).toBeLessThanOrEqual(ink.top);
    expect(box.right).toBeGreaterThanOrEqual(ink.right);
    expect(box.bottom).toBeGreaterThanOrEqual(ink.bottom);
    const spare = 3 * 12;
    expect(ink.left - box.left).toBeLessThan(spare);
    expect(box.right - ink.right).toBeLessThan(spare);
    expect(ink.top - box.top).toBeLessThan(spare);
    expect(box.bottom - ink.bottom).toBeLessThan(spare);
  });
}

it('finds every match on a line and leaves out a different case when asked', async () => {
  const file = await pdfWith('BT /F1 12 Tf 40 250 Td (Secret ii SECRET WW secret) Tj ET');
  const all = await findTextRedactionMatches(file, 'secret');
  expect(all.map(({ label }) => label)).toEqual(['Secret', 'SECRET', 'secret']);
  expect(all[0].x + all[0].width).toBeLessThan(all[1].x);
  expect(all[1].x + all[1].width).toBeLessThan(all[2].x);
  expect((await findTextRedactionMatches(file, 'secret', { caseSensitive: true })).map(({ label }) => label)).toEqual(['secret']);
  expect(await findTextRedactionMatches(file, 'se.ret')).toEqual([]);
});

it.each([['room 11 1111 ok', '1111'], ['hi Jo Jojo ok', 'Jojo'], ['pin 12 1212 ok', '1212'], ['aaaa', 'aa']])('covers the whole word in "%s"', async (text, word) => {
  const file = await pdfWith(`BT /F1 20 Tf 40 250 Td (${text}) Tj ET`);
  const start = text.lastIndexOf(word);
  const until = await pdfWith(`BT /F1 20 Tf 40 250 Td 3 Tr (${text.slice(0, start)}) Tj 0 Tr (${word}) Tj ET`);
  const [picture] = await drawPdf({ bytes: until }, 3);
  const ink = inkBox(pixelsOf(picture), picture.width);
  const marks = await findTextRedactionMatches(file, word);
  expect(marks).toHaveLength(1);
  expect(marks[0].x * picture.width).toBeLessThanOrEqual(ink.left);
  expect((marks[0].x + marks[0].width) * picture.width).toBeGreaterThanOrEqual(ink.right);
});

it('does not join the end of one word to the start of the next', async () => {
  const file = await pdfWith('BT /F1 12 Tf 40 250 Td (He came with attention) Tj ET');
  expect(await findTextRedactionMatches(file, 'that')).toEqual([]);
  expect(await findTextRedactionMatches(file, 'with  attention')).toHaveLength(1);
});

it('finds a number that continues on the next line', async () => {
  const file = await pdfWith('BT /F1 12 Tf 14 TL 40 250 Td (Number 123-45-) Tj T* (6789) Tj ET');
  expect((await findTextRedactionMatches(file, '123-45-6789')).map(({ label }) => label)).toEqual(['123-45-', '6789']);
});

it('finds a number with hyphens that the PDF stores as invisible ones, and a word that is broken over two lines', async () => {
  const file = await pdfWith('BT /F1 12 Tf 14 TL 40 250 Td (Number 123\\25545\\2556789 of Mister Fin-) Tj T* (chley) Tj ET');
  expect(await findTextRedactionMatches(file, '123-45-6789')).toHaveLength(1);
  expect((await findTextRedactionMatches(file, 'Finchley')).map(({ label }) => label)).toEqual(['Fin-', 'chley']);
});

const widthsOf = (marks: Array<{ x: number; width: number }>) => ({ left: Math.min(...marks.map(({ x }) => x)) * 500, right: Math.max(...marks.map(({ x, width }) => x + width)) * 500 });
const heightsOf = (marks: Array<{ y: number; height: number }>) => ({ top: Math.min(...marks.map(({ y }) => y)) * 500, bottom: Math.max(...marks.map(({ y, height }) => y + height)) * 500 });

it.each([[8, 8], [-9, 0], [3, -6]])('covers a word and its shadow, moved %i and %i', async (across, up) => {
  const draw = (x: number, y: number, size = 40) => `BT /F1 ${size} Tf ${x} ${y} Td (ab Smith cd) Tj ET `;
  const both = await findTextRedactionMatches(await pdfWith(draw(60 + across, 250 + up) + draw(60, 250)), 'Smith');
  const [word, shadow] = await Promise.all([draw(60, 250), draw(60 + across, 250 + up)].map(async (text) => findTextRedactionMatches(await pdfWith(text), 'Smith')));
  const covered = { ...widthsOf(both), ...heightsOf(both) };
  for (const single of [word, shadow]) {
    expect(covered.left).toBeLessThanOrEqual(widthsOf(single).left + 0.5);
    expect(covered.right).toBeGreaterThanOrEqual(widthsOf(single).right - 0.5);
    expect(covered.top).toBeLessThanOrEqual(heightsOf(single).top + 0.5);
    expect(covered.bottom).toBeGreaterThanOrEqual(heightsOf(single).bottom - 0.5);
  }
});

it('finds a word with a space inside it that the PDF moves back over', async () => {
  const file = await pdfWith('BT /F1 20 Tf 40 250 Td (ab Smi) Tj [( ) 278 (th cd)] TJ ET');
  expect(await findTextRedactionMatches(file, 'Smith')).toHaveLength(1);
});

it('covers a form answer and a note that hold the word', async () => {
  const doc = await PDFDocument.load(await pdfWith('BT /F1 12 Tf 40 400 Td (Open) Tj ET'));
  const { context } = doc;
  const field = context.register(context.obj({ Type: 'Annot', Subtype: 'Widget', FT: 'Tx', T: PDFString.of('name'), V: PDFString.of('Jane Smith'), Rect: [100, 200, 300, 230] }));
  const note = context.register(context.obj({ Type: 'Annot', Subtype: 'FreeText', Contents: PDFString.of('call smith'), DA: PDFString.of('/Helv 12 Tf 0 g'), Rect: [50, 50, 150, 80] }));
  const other = context.register(context.obj({ Type: 'Annot', Subtype: 'FreeText', Contents: PDFString.of('call me'), DA: PDFString.of('/Helv 12 Tf 0 g'), Rect: [50, 100, 150, 130] }));
  doc.getPage(0).node.set(PDFName.of('Annots'), context.obj([field, note, other]));
  doc.catalog.set(PDFName.of('AcroForm'), context.obj({ Fields: [field] }));
  const marks = (await findTextRedactionMatches(await doc.save(), 'Smith')).sort((a, b) => a.y - b.y);
  expect(marks).toHaveLength(2);
  for (const [mark, [left, right]] of [[marks[0], [100, 300]], [marks[1], [50, 150]]] as const) {
    expect(mark.x * 500).toBeLessThanOrEqual(left);
    expect((mark.x + mark.width) * 500).toBeGreaterThanOrEqual(right);
  }
});

it.each(['Arial-Black', 'Calibri', 'SegoeScript', 'Brandname'])('leaves spare room when the PDF does not hold the font %s', async (family) => {
  const doc = await PDFDocument.load(await pdfWith('BT /F1 40 Tf 100 250 Td (Jeffy) Tj ET'));
  const known = await findTextRedactionMatches(await doc.save(), 'Jeffy');
  const fonts = doc.context.obj({ F1: { Type: 'Font', Subtype: 'TrueType', BaseFont: family, Encoding: 'WinAnsiEncoding', FirstChar: 32, LastChar: 126, Widths: Array.from({ length: 95 }, () => 500) } });
  doc.getPage(0).node.set(PDFName.of('Resources'), doc.context.obj({ Font: fonts }));
  const marks = widthsOf(await findTextRedactionMatches(await doc.save(), 'Jeffy'));
  expect(marks.left).toBeLessThanOrEqual(widthsOf(known).left - 10);
  expect(marks.right).toBeGreaterThanOrEqual(200 + 13);
});

it('covers the right end of a Hebrew line that reads the same in both directions', async () => {
  const doc = await PDFDocument.load(await pdfWith('BT /F1 40 Tf 100 250 Td (iWMWi) Tj ET'));
  const codes = [['69', '05D0'], ['57', '05D1'], ['4D', '05D2']].map(([from, to]) => `<${from}> <${to}>`).join('\n');
  const letters = doc.context.register(doc.context.stream(`/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /X def /CMapType 2 def 1 begincodespacerange <00> <FF> endcodespacerange 3 beginbfchar\n${codes}\nendbfchar endcmap end end`));
  doc.getPage(0).node.set(PDFName.of('Resources'), doc.context.obj({ Font: { F1: { Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica', Encoding: 'WinAnsiEncoding', ToUnicode: letters } } }));
  const marks = widthsOf(await findTextRedactionMatches(await doc.save(), '\u05d0\u05d1'));
  expect(marks.right).toBeGreaterThanOrEqual(226);
});

it('covers words that only a stamp shows, and words that only shine through a gradient', async () => {
  const doc = await PDFDocument.load(await pdfWith('BT /F1 12 Tf 40 400 Td (Open) Tj ET /Soft gs 1 0 0 rg 0 0 500 500 re f'));
  const { context } = doc;
  const page = doc.getPage(0);
  const Resources = page.node.Resources()!;
  const look = context.register(context.stream('BT /F1 20 Tf 5 5 Td (seen by Jane Smith) Tj ET', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 200, 40], Resources }));
  page.node.set(PDFName.of('Annots'), context.obj([context.register(context.obj({ Type: 'Annot', Subtype: 'Stamp', Rect: [100, 200, 500, 280], AP: { N: look } }))]));
  const mask = context.register(context.stream('1 g BT /F1 40 Tf 60 300 Td (ab Smith cd) Tj ET', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 500, 500], Resources: { Font: Resources.get(PDFName.of('Font'))! }, Group: { S: 'Transparency', CS: 'DeviceGray' } }));
  Resources.set(PDFName.of('ExtGState'), context.obj({ Soft: { SMask: { Type: 'Mask', S: 'Luminosity', G: mask } } }));
  const marks = await findTextRedactionMatches(await doc.save(), 'smith');
  expect(marks.map(({ label }) => label).sort()).toEqual(['Smith', 'Smith']);
  const [shining, stamp] = marks.sort((a, b) => a.y - b.y).map((mark) => ({ left: mark.x * 500, right: (mark.x + mark.width) * 500, top: 500 - mark.y * 500, bottom: 500 - (mark.y + mark.height) * 500 }));
  const width = (text: string, size: number) => [...text].reduce((sum, letter) => sum + ({ m: 0.833, i: 0.222, t: 0.278, h: 0.556, S: 0.667, a: 0.556, b: 0.556, ' ': 0.278 } as Record<string, number>)[letter] * size, 0);
  const start = 60 + width('ab ', 40);
  expect(shining.left).toBeLessThan(start + 4);
  expect(shining.left).toBeGreaterThan(start - 10);
  expect(shining.right).toBeGreaterThan(start + width('Smith', 40) - 4);
  expect(shining.top).toBeGreaterThan(328);
  expect(shining.bottom).toBeLessThan(301);
  expect(stamp.right).toBeGreaterThan(460);
  expect(stamp.left).toBeGreaterThan(320);
  expect(stamp.top).toBeGreaterThan(238);
  expect(stamp.bottom).toBeLessThan(211);
});

it('does not mark a word that lies outside the page', async () => {
  expect(await findTextRedactionMatches(await pdfWith('BT /F1 20 Tf 40 700 Td (Smith) Tj ET'), 'Smith')).toEqual([]);
});

it('lets go of the pictures of each page before it opens the next one', async () => {
  const doc = await PDFDocument.create();
  for (let n = 0; n < 3; n++) doc.addPage([300, 300]).drawText('Smith', { x: 40, y: 200 });
  const bytes = await doc.save();
  const proxy = Object.getPrototypeOf(await (await getDocument({ data: bytes.slice(), verbosity: 0 }).promise).getPage(1));
  const letGo = vi.spyOn(proxy, 'cleanup');
  expect(await findTextRedactionMatches(bytes, 'Smith')).toHaveLength(3);
  expect(letGo.mock.results.filter(({ value }) => value === true).length).toBeGreaterThanOrEqual(3);
  letGo.mockClear();
  await extractPdfEmbeddedImages(bytes, 'a', { fallbackToPageSnapshot: false });
  expect(letGo.mock.results.filter(({ value }) => value === true).length).toBeGreaterThanOrEqual(3);
});

it('measures each letter shape once, and only when a word is found', async () => {
  const lines = Array.from({ length: 20 }, (_, n) => `1 0 0 1 40 ${450 - n * 20} Tm (invoice total invoice) Tj`).join(' ');
  const pdf = await loadPdfJsDocument(await pdfWith(`BT /F1 12 Tf ${lines} ET`), true);
  try {
    const page = await pdf.getPage(1);
    const readShape = vi.spyOn(page.commonObjs, 'get');
    const shapesRead = () => readShape.mock.calls.filter(([name]) => String(name).includes('_path_')).length;
    expect(await findOnPage(page, 'missing', false)).toEqual([]);
    expect(shapesRead()).toBe(0);
    expect(await findOnPage(page, 'invoice', false)).toHaveLength(40);
    expect(shapesRead()).toBe(new Set('invoice').size);
  } finally {
    await pdf.destroy();
  }
});

it('finds a word beside 130000 other letters on the same line', async () => {
  const file = await pdfWith(`${manyRows}BT /F1 12 Tf 40 250 Td (secret plan) Tj /F1 0.001 Tf 100 0 Td (${'i'.repeat(130000)}) Tj ET`);
  expect((await findTextRedactionMatches(file, 'secret')).length).toBeGreaterThan(0);
});

it('finds a word at a height too large to count in steps of ten', async () => {
  const pdf = await loadPdfJsDocument(await pdfWith(`${manyRows}BT /F1 12 Tf 1 0 0 1 40 200000000000000000 Tm (secret plan) Tj ET`, { height: 300000000000000000 }), true);
  try {
    expect((await findOnPage(await pdf.getPage(1), 'secret', false)).length).toBeGreaterThan(0);
  } finally {
    await pdf.destroy();
  }
});
