// @vitest-environment node
import { PDFDocument, PDFName, PDFRawStream, PDFString, StandardFonts, decodePDFRawStream, type PDFContext, type PDFRef } from 'pdf-lib';
import { expect, it } from 'vitest';
import { deletePdfPages, extractPdfPages, mergePdfs, splitPdf } from '../../src/engines/pdf-assembly';
import { bakePdfAnnotations, exportSecureRedactedPdf } from '../../src/engines/pdf-editor-studio';
import { createSolidSamplePngBytes } from '../../src/engines/pdf-convert';

const SECRET = 'Zanzibar Seven';

async function everythingIn(bytes: Uint8Array): Promise<string> {
  const doc = await PDFDocument.load(bytes);
  const parts = doc.context.enumerateIndirectObjects().map(([, object]) =>
    object.toString() + (object instanceof PDFRawStream && !object.dict.get(PDFName.of('Width')) ? Buffer.from(decodePDFRawStream(object).decode()).toString('latin1') : ''));
  const text = parts.join('\n');
  return text + [...text.matchAll(/<([0-9a-f]+)>/gi)].map(([, hex]) => Buffer.from(hex, 'hex').toString('latin1')).join('\n');
}

const drawing = (context: PDFContext, font: PDFRef, text: string) =>
  context.register(context.stream(`BT /F1 12 Tf 5 5 Td (${text}) Tj ET`, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 200, 40], Resources: { Font: { F1: font } } }));

async function linkedPages() {
  const doc = await PDFDocument.create();
  const { context } = doc;
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const [first, second] = [doc.addPage([300, 300]), doc.addPage([300, 300])];
  first.drawText(SECRET, { x: 40, y: 200, font, size: 12 });
  const resources = context.register(context.obj({ XObject: { Hidden: drawing(context, font.ref, SECRET), Shown: drawing(context, font.ref, 'Open text') } }));
  for (const [page, picture] of [[first, 'Hidden'], [second, 'Shown']] as const) {
    if (page === second) page.node.set(PDFName.of('Contents'), context.register(context.stream(`q 1 0 0 1 20 100 cm /${picture} Do Q`)));
    if (page === second) page.node.set(PDFName.of('Resources'), resources);
  }
  const group = context.nextRef();
  const field = (page: typeof first, value: string) => context.register(context.obj({
    Type: 'Annot', Subtype: 'Widget', FT: 'Tx', T: PDFString.of('field'), V: PDFString.of(value), Rect: [20, 20, 120, 40], Parent: group, P: page.ref
  }));
  const [hidden, open] = [field(first, SECRET), field(second, 'Open answer')];
  context.assign(group, context.obj({ T: PDFString.of('form'), Kids: [hidden, open] }));
  const link = context.register(context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [10, 10, 50, 50], Dest: [first.ref, 'Fit'] }));
  const jump = context.register(context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [60, 10, 90, 50], A: { S: 'GoTo', D: [first.ref, 'Fit'] } }));
  const web = context.register(context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [60, 60, 90, 90], A: { S: 'URI', URI: PDFString.of('https://example.org/') } }));
  first.node.set(PDFName.of('Annots'), context.obj([hidden]));
  second.node.set(PDFName.of('Annots'), context.obj([open, link, jump, web]));
  second.node.set(PDFName.of('PieceInfo'), context.obj({ Editor: { Private: PDFString.of(SECRET) } }));
  return doc.save({ useObjectStreams: false });
}

it('keeps nothing of a redacted page in the saved file, also when other pages point to it', async () => {
  const source = await linkedPages();
  expect(await everythingIn(source)).toContain(SECRET);
  const saved = await exportSecureRedactedPdf(source, [{ id: 'a', pageIndex: 0, x: 0.1, y: 0.2, width: 0.5, height: 0.2, color: 'black' }], {
    customRasterizer: async () => ({ imageBytes: createSolidSamplePngBytes(), format: 'png', widthPt: 300, heightPt: 300 })
  });
  const rest = await everythingIn(saved);
  expect(rest).not.toContain(SECRET);
  expect(rest).toContain('Open text');
  expect(rest).toContain('Open answer');
  expect(rest).toContain('https://example.org/');
  expect((await PDFDocument.load(saved)).getPageCount()).toBe(2);
});

const removers: Record<string, (bytes: Uint8Array) => Promise<Uint8Array>> = {
  'delete pages': (bytes) => deletePdfPages(bytes, [0]),
  'extract pages': (bytes) => extractPdfPages(bytes, [1]),
  'split': async (bytes) => (await splitPdf(bytes, { mode: 'single' }))[1].bytes,
  'merge a range': (bytes) => mergePdfs([{ bytes, pageRange: '2' }]),
  'editor': (bytes) => bakePdfAnnotations(bytes, [], [{ sourcePageIndex: 1, rotationDelta: 0 }])
};

for (const [tool, remove] of Object.entries(removers)) {
  it(`${tool}: keeps nothing of the page that was left out`, async () => {
    const saved = await remove(await linkedPages());
    const rest = await everythingIn(saved);
    expect(rest).not.toContain(SECRET);
    expect(rest).toContain('Open text');
    expect(rest).toContain('Open answer');
    expect((await PDFDocument.load(saved)).getPageCount()).toBe(1);
  });
}
