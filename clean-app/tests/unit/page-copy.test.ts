// @vitest-environment node
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFString, StandardFonts, decodePDFRawStream, type PDFContext, type PDFRef } from 'pdf-lib';
import { expect, it } from 'vitest';
import { exportSecureRedactedPdf } from '../../src/engines/pdf-editor-studio';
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

const redactFirstPage = (source: Uint8Array) => exportSecureRedactedPdf(source, [{ id: 'a', pageIndex: 0, x: 0.1, y: 0.2, width: 0.5, height: 0.2, color: 'black' }], {
  customRasterizer: async () => ({ imageBytes: createSolidSamplePngBytes(), format: 'png', widthPt: 300, heightPt: 300 })
});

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

async function twoPages(fill: (doc: PDFDocument, font: PDFRef) => void) {
  const doc = await PDFDocument.create();
  const font = (await doc.embedFont(StandardFonts.Helvetica)).ref;
  doc.addPage([300, 300]);
  doc.addPage([300, 300]);
  fill(doc, font);
  return doc.save({ useObjectStreams: false });
}

it('keeps the drawings a page uses inside other drawings, and drops the ones it does not use', async () => {
  const source = await twoPages((doc, font) => {
    const { context } = doc;
    const outer = (extra: Record<string, unknown>) => context.register(context.stream('/Inner Do', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 200, 40], ...extra } as never));
    const own = outer({ Resources: { XObject: { Inner: drawing(context, font, 'Inside its own'), Unused: drawing(context, font, SECRET) } } });
    const page = doc.getPage(1);
    page.node.set(PDFName.of('Contents'), context.register(context.stream('/Own Do /Borrowed Do')));
    page.node.set(PDFName.of('Resources'), context.obj({ XObject: { Own: own, Borrowed: outer({}), Inner: drawing(context, font, 'Inside the page'), Unused: drawing(context, font, SECRET) } }));
  });
  const rest = await everythingIn(await redactFirstPage(source));
  expect(rest).toContain('Inside its own');
  expect(rest).toContain('Inside the page');
  expect(rest).not.toContain(SECRET);
});

it('keeps every drawing of a page whose content cannot be read', async () => {
  const source = await twoPages((doc, font) => {
    const { context } = doc;
    const page = doc.getPage(1);
    page.node.set(PDFName.of('Contents'), context.register(context.stream('unknown', { Filter: 'Crypt' })));
    page.node.set(PDFName.of('Resources'), context.obj({ XObject: { Shown: drawing(context, font, 'Open text') } }));
  });
  const doc = await PDFDocument.load(await redactFirstPage(source));
  expect(doc.getPage(1).node.Resources()!.lookup(PDFName.of('XObject'), PDFDict).keys()).toEqual([PDFName.of('Shown')]);
});

it('keeps filled answers and hidden layers of the other pages', async () => {
  const doc = await PDFDocument.create();
  const [first, second] = [doc.addPage([300, 300]), doc.addPage([300, 300])];
  const form = doc.getForm();
  const answer = form.createTextField('person.name');
  answer.setText('Typed answer');
  answer.addToPage(second, { x: 40, y: 180, width: 200, height: 24 });
  const secret = form.createTextField('person.secret');
  secret.setText(SECRET);
  secret.addToPage(first, { x: 40, y: 180, width: 200, height: 24 });
  const box = form.createCheckBox('agreed');
  box.addToPage(second, { x: 40, y: 130, width: 20, height: 20 });
  box.check();
  const { context } = doc;
  const [hidden, shown] = ['Draft', 'Final'].map((label) => context.register(context.obj({ Type: 'OCG', Name: PDFString.of(label) })));
  second.node.set(PDFName.of('Contents'), context.register(context.stream('/OC /Off BDC 0 0 50 50 re f EMC /OC /On BDC 60 0 50 50 re f EMC')));
  second.node.set(PDFName.of('Resources'), context.obj({ Properties: { Off: hidden, On: shown } }));
  doc.catalog.set(PDFName.of('OCProperties'), context.obj({ OCGs: [hidden, shown], D: { OFF: [hidden] } }));

  const bytes = await redactFirstPage(await doc.save());
  expect(await everythingIn(bytes)).not.toContain(SECRET);
  const saved = await PDFDocument.load(bytes);
  const fields = saved.getForm();
  expect(fields.getFields().map((field) => field.getName())).toEqual(['person_name', 'agreed']);
  expect(fields.getTextField('person_name').getText()).toBe('Typed answer');
  expect(fields.getCheckBox('agreed').isChecked()).toBe(true);
  const off = saved.catalog.lookup(PDFName.of('OCProperties'), PDFDict).lookup(PDFName.of('D'), PDFDict).lookup(PDFName.of('OFF'), PDFArray);
  expect(off.asArray().map((ref) => saved.context.lookup(ref, PDFDict).lookup(PDFName.of('Name'), PDFString).asString())).toEqual(['Draft']);
});
