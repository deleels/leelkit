// @vitest-environment node
import { createCanvas } from '@napi-rs/canvas';
import { PDFDocument, PDFString, degrees } from 'pdf-lib';
import { beforeAll, expect, it } from 'vitest';
import { addPdfMargins, createBookletPdf, createNUpPdf, cropPdfPages, inspectPdfMetadata, organizePdfPages, resizePdfPages } from '../../src/engines/pdf-assembly';
import {
  applyBatesNumberingToPdf, applyDateStampToPdf, applyHeaderFooterToPdf, applyPageNumbersToPdf, applyWatermarkToPdf, bakePdfAnnotations, type PdfAnnotationItem
} from '../../src/engines/pdf-editor-studio';
import { drawPdf, worstDifference } from '../features/pixels';
import { makePdf, type SamplePage } from '../features/samples';

beforeAll(async () => {
  // @ts-expect-error pdfjs-dist worker module has no bundled .d.ts declaration
  (globalThis as Record<string, unknown>).pdfjsWorker = await import('pdfjs-dist/build/pdf.worker.mjs');
});

const sides = { top: 10, right: 30, bottom: 50, left: 70 };
const signature = () => {
  const canvas = createCanvas(120, 40);
  const context = canvas.getContext('2d');
  context.fillStyle = '#7700aa';
  context.fillRect(0, 0, 60, 40);
  context.fillStyle = '#ddbb00';
  context.fillRect(60, 0, 60, 20);
  return new Uint8Array(canvas.toBuffer('image/png'));
};
const items = (pageIndex: number) => [
  { pageIndex, color: '#aa0077', id: 'a', type: 'text', x: 0.2, y: 0.2, text: 'Approved WWW', fontSize: 18, bgColor: '#ffee88' },
  { pageIndex, color: '#aa0077', id: 'b', type: 'ink', points: [{ x: 0.1, y: 0.7 }, { x: 0.3, y: 0.9 }, { x: 0.4, y: 0.7 }], strokeWidth: 6 },
  { pageIndex, color: '#aa0077', id: 'c', type: 'rect', x: 0.6, y: 0.1, width: 0.2, height: 0.1, strokeWidth: 5 },
  { pageIndex, color: '#aa0077', id: 'd', type: 'highlight', x: 0.3, y: 0.45, width: 0.3, height: 0.08, opacity: 0.5 },
  { pageIndex, color: '#aa0077', id: 'e', type: 'circle', x: 0.6, y: 0.3, width: 0.3, height: 0.1, strokeWidth: 5 },
  { pageIndex, color: '#aa0077', id: 'f', type: 'arrow', x1: 0.5, y1: 0.9, x2: 0.8, y2: 0.7, strokeWidth: 5 },
  { pageIndex, id: 'g', type: 'signature', x: 0.1, y: 0.3, width: 0.3, height: 0.08, pngBytes: signature() }
] as PdfAnnotationItem[];

const tools: Record<string, (bytes: Uint8Array) => Promise<Uint8Array>> = {
  'resize': (bytes) => resizePdfPages(bytes, { preset: 'A4' }),
  'resize to fill': (bytes) => resizePdfPages(bytes, { preset: 'A5', fit: 'cover' }),
  'resize and stretch': (bytes) => resizePdfPages(bytes, { preset: 'Letter', fit: 'stretch', orientation: 'landscape' }),
  'crop': (bytes) => cropPdfPages(bytes, sides),
  'crop and keep the paper': (bytes) => cropPdfPages(bytes, { ...sides, syncMediaBox: false }),
  'margins': (bytes) => addPdfMargins(bytes, sides),
  'two on a sheet': (bytes) => createNUpPdf(bytes, { nUp: 2, drawBorders: true }),
  'booklet': async (bytes) => (await createBookletPdf(bytes)).bytes,
  'blank page': (bytes) => organizePdfPages(bytes, [{ sourceIndex: 0 }, { sourceIndex: null }]),
  'watermark': (bytes) => applyWatermarkToPdf(bytes, { text: 'DRAFT', opacity: 1 }),
  'tiled watermark': (bytes) => applyWatermarkToPdf(bytes, { text: 'DRAFT', opacity: 1, layout: 'tiled', fontSize: 20, tileGap: 90 }),
  'page numbers': (bytes) => applyPageNumbersToPdf(bytes, { position: 'bottom-right', fontSize: 20 }),
  'header and footer': (bytes) => applyHeaderFooterToPdf(bytes, { headerLeft: 'Header', footerCenter: 'Footer', fontSize: 20, dividerLine: true }),
  'document number': async (bytes) => (await applyBatesNumberingToPdf(bytes, { fontSize: 18 })).bytes,
  'date': async (bytes) => (await applyDateStampToPdf(bytes, { dateValue: '2026-01-02', fontSize: 18, boxBorder: true })).bytes,
  'editor': (bytes) => bakePdfAnnotations(bytes, looks.flatMap((_, n) => items(n)))
};

const visible: SamplePage['visible'] = [20, 15, 180, 270];
const looks: Partial<SamplePage>[] = [{ visible, turned: 90 }, {}, { turned: 90 }, { turned: 180 }, { turned: 270 }, { visible }, { visible, turned: 180 }, { visible, turned: 270 }];
let source: Uint8Array;
let twin: Uint8Array;

beforeAll(async () => {
  source = await makePdf(looks.map((look) => ({ text: 'Left to right', size: [240, 320], ...look })));
  const doc = await PDFDocument.create();
  for (const picture of await drawPdf({ bytes: source }, 3)) {
    const [width, height] = [picture.width / 3, picture.height / 3];
    doc.addPage([width, height]).drawImage(await doc.embedPng(picture.toBuffer('image/png')), { x: 0, y: 0, width, height });
  }
  twin = await doc.save();
});

for (const [name, change] of Object.entries(tools)) {
  it(`${name}: turned and cropped pages come out like upright pages that look the same`, async () => {
    const [found, wanted] = await Promise.all([source, twin].map(async (bytes) => drawPdf({ bytes: await change(bytes) })));
    expect(found.length).toBeGreaterThan(0);
    expect(found).toHaveLength(wanted.length);
    found.forEach((picture, n) => expect(worstDifference(picture, wanted[n], [], { slip: 1 }), `sheet ${n + 1}`).toBeLessThan(12));
  });
}

it('reports the size that is seen', async () => {
  const { pages } = await inspectPdfMetadata(source);
  const pictures = await drawPdf({ bytes: source });
  expect(pages.map(({ width, height }) => [width, height])).toEqual(pictures.map(({ width, height }) => [width, height]));
});

async function withAnswers(asPicture: boolean) {
  const doc = await PDFDocument.create();
  const filled = await PDFDocument.create();
  for (const turned of [0, 90]) {
    const page = filled.addPage([240, 320]);
    page.setRotation(degrees(turned));
    page.drawRectangle({ x: 10, y: 270, width: 60, height: 30 });
    const form = filled.getForm();
    const answer = form.createTextField(`name ${turned}`);
    answer.setText('Jane WWW');
    answer.addToPage(page, { x: 30, y: 200, width: 120, height: 24 });
    const box = form.createCheckBox(`yes ${turned}`);
    box.addToPage(page, { x: 30, y: 150, width: 20, height: 20 });
    box.check();
    const { context } = filled;
    const look = context.register(context.stream('0.8 0 0.4 rg 0 0 10 5 re f 0 0.5 0.8 rg 10 0 10 10 re f', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 20, 10], Matrix: [0, 1, -1, 0, 5, 7] }));
    const note = (extra: Record<string, number | number[]>) => context.register(context.obj({ Type: 'Annot', Subtype: 'Stamp', Contents: PDFString.of('x'), AP: { N: look }, ...extra }));
    const notes = page.node.Annots()!;
    notes.push(note({ Rect: [150, 40, 200, 140] }));
    notes.push(note({ Rect: [20, 20, 90, 90], F: 2 }));
  }
  if (!asPicture) return filled.save();
  for (const picture of await drawPdf({ bytes: await filled.save() }, 3)) {
    const [width, height] = [picture.width / 3, picture.height / 3];
    doc.addPage([width, height]).drawImage(await doc.embedPng(picture.toBuffer('image/png')), { x: 0, y: 0, width, height });
  }
  return doc.save();
}

for (const name of ['resize', 'margins', 'two on a sheet', 'booklet']) {
  it(`${name}: filled answers and notes stay on the page`, async () => {
    const [found, wanted] = await Promise.all([false, true].map(async (asPicture) => drawPdf({ bytes: await tools[name](await withAnswers(asPicture)) })));
    expect(found).toHaveLength(wanted.length);
    found.forEach((picture, n) => expect(worstDifference(picture, wanted[n], [], { slip: 1 }), `sheet ${n + 1}`).toBeLessThan(12));
  });
}

it.each(['resize', 'margins', 'crop', 'two on a sheet', 'booklet'])('%s: a page without anything on it does not stop the tool', async (name) => {
  const doc = await PDFDocument.create();
  doc.addPage([240, 320]);
  expect((await drawPdf({ bytes: await tools[name](await doc.save()) })).length).toBeGreaterThan(0);
});
