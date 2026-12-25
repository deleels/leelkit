// @vitest-environment node
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFString, StandardFonts, type PDFPage, type PDFRef } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { addPdfMargins, createNUpPdf, flattenPdfForms, organizePdfPages, resizePdfPages } from '../../src/engines/pdf-assembly';
import { createSolidSamplePngBytes } from '../../src/engines/pdf-convert';
import { applyDateStampToPdf, applyHeaderFooterToPdf, applyPageNumbersToPdf, applyWatermarkToPdf, bakePdfAnnotations } from '../../src/engines/pdf-editor-studio';
import { contentOf } from '../../src/engines/page-copy';

const key = (text: string) => PDFName.of(text);
const hex = (text: string) => Buffer.from(text, 'latin1').toString('hex').toUpperCase();

async function sharedSource(pages: number, notes: 'none' | 'own look' | 'fields' = 'none') {
  const doc = await PDFDocument.create();
  const { context } = doc;
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const text = context.register(context.stream('BT /F1 12 Tf 40 200 Td (Shared) Tj ET'));
  const contents = context.register(context.obj([text]));
  const fonts = context.register(context.obj({ F1: font.ref }));
  const resources = context.register(context.obj({ Font: fonts, XObject: context.register(context.obj({})), ExtGState: context.register(context.obj({})) }));
  const noNotes = context.register(context.obj([]));
  const fields: PDFRef[] = [];
  for (let n = 1; n <= pages; n++) {
    const page = doc.addPage([300, 300]);
    page.node.set(key('Contents'), contents);
    page.node.set(key('Resources'), resources);
    page.node.set(key('Annots'), noNotes);
    if (notes === 'none') continue;
    const look = context.register(context.stream(`BT /F1 12 Tf 5 5 Td (Look ${n}) Tj ET`, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 80, 20], Resources: { Font: { F1: font.ref } } }));
    const note = context.register(context.obj({
      Type: 'Annot', Subtype: notes === 'fields' ? 'Widget' : 'Stamp', Rect: [10, 10, 90, 30], P: page.ref, AP: { N: look },
      ...(notes === 'fields' && { FT: 'Tx', T: PDFString.of(`field ${n}`), V: PDFString.of(`Look ${n}`), DA: PDFString.of('/F1 12 Tf') })
    }));
    fields.push(note);
    page.node.set(key('Annots'), context.obj([note]));
  }
  if (notes === 'fields') doc.catalog.set(key('AcroForm'), context.obj({ Fields: fields, DR: { Font: { F1: font.ref } } }));
  return doc.save({ useObjectStreams: false });
}

function drawnBy(streams: unknown[], resources: PDFDict | undefined, depth = 0): string {
  const own = streams.map((stream) => (stream instanceof PDFRawStream ? Buffer.from(contentOf(stream)!).toString('latin1') : '')).join('\n');
  if (depth > 4) return own;
  const inside = [...own.matchAll(/\/(\S+) Do/g)].map(([, used]) => {
    const drawing = resources?.lookupMaybe(key('XObject'), PDFDict)?.lookup(key(used));
    return drawing instanceof PDFRawStream && drawing.dict.lookup(key('Subtype')) === key('Form') ? drawnBy([drawing], drawing.dict.lookupMaybe(key('Resources'), PDFDict), depth + 1) : '';
  });
  return [own, ...inside].join('\n');
}

function drawnOn({ node }: PDFPage): string {
  const contents = node.Contents();
  return drawnBy(contents instanceof PDFArray ? contents.asArray().map((_, n) => contents.lookup(n)) : [contents], node.Resources());
}

const pagesOf = async (bytes: Uint8Array) => (await PDFDocument.load(bytes)).getPages();
const countIn = (text: string, part: string) => text.split(part).length - 1;

it('gives every copy its own lists, so page numbers land once on each page', async () => {
  const source = await sharedSource(3);
  const copied = await organizePdfPages(source, [0, 0, 0, 1, 1, 1, 2, 2, 2].map((sourceIndex) => ({ sourceIndex })));
  const copies = await pagesOf(copied);
  for (const part of ['Contents', 'Annots', 'Resources']) {
    const values = copies.map(({ node }) => node.lookup(key(part)));
    expect(values.every(Boolean)).toBe(true);
    expect(new Set(values).size).toBe(9);
  }
  expect(new Set(copies.map(({ node }) => String((node.Contents() as PDFArray).get(0)))).size).toBe(1);

  const numbered = (await pagesOf(await applyPageNumbersToPdf(copied, { format: 'n-only' }))).map(drawnOn);
  expect(numbered).toHaveLength(9);
  numbered.forEach((text, n) => expect(text.match(/<[0-9A-F]+> Tj/g)).toEqual([`<${hex(String(n + 1))}> Tj`]));
});

describe('a file whose pages share one content list and one resource list', () => {
  const mark = (text: string) => async (bytes: Uint8Array) => {
    const pages = [0, 1, 2].map((pageIndex) => ({
      id: `${pageIndex}`, pageIndex, type: 'text' as const, x: 0.1, y: 0.5, text, fontSize: 12, color: '#000000'
    }));
    return bakePdfAnnotations(bytes, pages);
  };
  const tools: Array<[string, (bytes: Uint8Array) => Promise<Uint8Array>]> = [
    ['watermark', (bytes) => applyWatermarkToPdf(bytes, { text: 'Mark', layout: 'center' })],
    ['header and footer', (bytes) => applyHeaderFooterToPdf(bytes, { headerCenter: 'Mark' })],
    ['date', async (bytes) => (await applyDateStampToPdf(bytes, { customDateText: 'Mark', format: 'custom' })).bytes],
    ['text in the editor', mark('Mark')]
  ];
  it.each(tools)('%s: lands once on each page', async (_, tool) => {
    const texts = (await pagesOf(await tool(await sharedSource(3)))).map(drawnOn);
    expect(texts.map((text) => countIn(text, `<${hex('Mark')}>`))).toEqual([1, 1, 1]);
  });

  it('signing: the signature lands only on the page that was signed', async () => {
    const signed = await bakePdfAnnotations(await sharedSource(3), [{ id: 's', pageIndex: 1, type: 'signature', x: 0.1, y: 0.5, width: 0.3, height: 0.1, pngBytes: createSolidSamplePngBytes() } as never]);
    expect((await pagesOf(signed)).map((page) => countIn(drawnOn(page), ' Do'))).toEqual([0, 1, 0]);
  });

  it('editor: a page used twice in the plan keeps the text of each copy apart', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([300, 300]).drawText('Source');
    const plan = [0, 0].map((sourcePageIndex) => ({ sourcePageIndex, rotationDelta: 0 }));
    const saved = await bakePdfAnnotations(await doc.save(), [{ id: 't', pageIndex: 1, type: 'text', x: 0.1, y: 0.5, text: 'Mark', fontSize: 12, color: '#000000' } as never], plan as never);
    expect((await pagesOf(saved)).map((page) => countIn(drawnOn(page), `<${hex('Mark')}>`))).toEqual([0, 1]);
  });

  const placing: Array<[string, (bytes: Uint8Array) => Promise<Uint8Array>]> = [
    ['margins', (bytes) => addPdfMargins(bytes, { top: 10, right: 10, bottom: 10, left: 10 })],
    ['page size', (bytes) => resizePdfPages(bytes, { preset: 'A4' })]
  ];
  it.each(placing)('%s: each page keeps only its own stamp', async (_, tool) => {
    const texts = (await pagesOf(await tool(await sharedSource(3, 'own look')))).map(drawnOn);
    expect(texts.map((text) => text.match(/Look \d/g))).toEqual([['Look 1'], ['Look 2'], ['Look 3']]);
  });

  it('pages per sheet: each stamp is drawn once', async () => {
    const [sheet] = await pagesOf(await createNUpPdf(await sharedSource(2, 'own look'), { nUp: 2 }));
    expect(drawnOn(sheet).match(/Look \d/g)).toEqual(['Look 1', 'Look 2']);
  });

  it('flattening a form: each answer stays on its own page', async () => {
    const { bytes, flattenedFieldCount } = await flattenPdfForms(await sharedSource(3, 'fields'));
    expect(flattenedFieldCount).toBe(3);
    expect((await pagesOf(bytes)).map((page) => countIn(drawnOn(page), ' Do'))).toEqual([1, 1, 1]);
  });
});
