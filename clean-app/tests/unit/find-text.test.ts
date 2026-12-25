// @vitest-environment node
import path from 'node:path';
import { beforeAll, expect, it, vi } from 'vitest';
import { PDFDocument, PDFName, StandardFonts } from 'pdf-lib';
import { findTextRedactionMatches } from '../../src/engines/pdf-editor-studio';
import { drawPdf, pixelsOf } from '../features/pixels';

vi.mock('../../src/utils/assets', () => ({
  resolveAssetUrl: (name: string) => `${path.resolve(import.meta.dirname, '../../node_modules/pdfjs-dist', name.replace('/pdfjs/', '')).replaceAll('\\', '/')}/`
}));

beforeAll(async () => {
  // @ts-expect-error pdfjs-dist worker module has no bundled .d.ts declaration
  (globalThis as Record<string, unknown>).pdfjsWorker = await import('pdfjs-dist/build/pdf.worker.mjs');
});

async function pdfWith(content: string, { font = StandardFonts.Helvetica, turned = 0, inForm = false } = {}) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([500, 500]);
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
    const whole = await pdfWith(`BT ${mode} Tr ${setup} ${show(before, secret, ' WWMM')} ET`, options);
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
