// @vitest-environment node
import { deflateSync } from 'node:zlib';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFString, StandardFonts, type PDFContext, type PDFRef } from 'pdf-lib';
import { expect, it } from 'vitest';
import { deletePdfPages, extractPdfPages, mergePdfs, organizePdfPages, splitPdf } from '../../src/engines/pdf-assembly';
import { bakePdfAnnotations, exportSecureRedactedPdf } from '../../src/engines/pdf-editor-studio';
import { createSolidSamplePngBytes } from '../../src/engines/pdf-convert';
import { everythingIn } from '../features/files';

const SECRET = 'Zanzibar Seven';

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

async function filledForm() {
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
  return doc.save();
}

const nameOf = (doc: PDFDocument, ref: PDFRef) => doc.context.lookup(ref, PDFDict).lookup(PDFName.of('Name'), PDFString).asString();
const hiddenLayers = (doc: PDFDocument) => doc.catalog.lookup(PDFName.of('OCProperties'), PDFDict).lookup(PDFName.of('D'), PDFDict).lookup(PDFName.of('OFF'), PDFArray).asArray().map((ref) => nameOf(doc, ref as PDFRef));

it('keeps filled answers and hidden layers of the other pages', async () => {
  const bytes = await redactFirstPage(await filledForm());
  expect(await everythingIn(bytes)).not.toContain(SECRET);
  const saved = await PDFDocument.load(bytes);
  const fields = saved.getForm();
  expect(fields.getFields().map((field) => field.getName())).toEqual(['person_name', 'agreed']);
  expect(fields.getTextField('person_name').getText()).toBe('Typed answer');
  expect(fields.getCheckBox('agreed').isChecked()).toBe(true);
  expect(hiddenLayers(saved)).toEqual(['Draft']);
});

const removers: Record<string, (bytes: Uint8Array) => Promise<Uint8Array>> = {
  'delete pages': (bytes) => deletePdfPages(bytes, [0]),
  'organizer': (bytes) => organizePdfPages(bytes, [{ sourceIndex: 1, rotateDelta: 90 }]),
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

for (const [tool, remove] of Object.entries(removers)) {
  it(`${tool}: keeps filled answers and hidden layers of the page that stays`, async () => {
    const bytes = await remove(await filledForm());
    expect(await everythingIn(bytes)).not.toContain(SECRET);
    const saved = await PDFDocument.load(bytes);
    expect(saved.getForm().getFields().map((field) => field.getName())).toEqual(['person.name', 'agreed']);
    expect(saved.getForm().getTextField('person.name').getText()).toBe('Typed answer');
    expect(saved.getForm().getCheckBox('agreed').isChecked()).toBe(true);
    expect(hiddenLayers(saved)).toEqual(['Draft']);
  });
}

it('keeps field names, bookmarks, links and the title when pages are only turned', async () => {
  const doc = await PDFDocument.load(await filledForm());
  const { context } = doc;
  doc.setTitle('My title');
  const [first, second] = doc.getPages();
  second.node.Annots()!.push(context.register(context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [10, 10, 50, 50], Dest: [first.ref, 'Fit'] })));
  const outlines = context.nextRef();
  const chapter = context.register(context.obj({ Title: PDFString.of('Chapter one'), Parent: outlines, Dest: [second.ref, 'Fit'] }));
  context.assign(outlines, context.obj({ Type: 'Outlines', First: chapter, Last: chapter, Count: 1 }));
  doc.catalog.set(PDFName.of('Outlines'), outlines);
  const saved = await PDFDocument.load(await organizePdfPages(await doc.save(), [{ sourceIndex: 0, rotateDelta: 90 }, { sourceIndex: 1, rotateDelta: -90 }]));
  expect(saved.getPages().map((page) => page.getRotation().angle)).toEqual([90, 270]);
  expect(saved.getTitle()).toBe('My title');
  expect(saved.getForm().getFields().map((field) => field.getName())).toEqual(['person.name', 'person.secret', 'agreed']);
  const target = (dict: PDFDict) => dict.lookup(PDFName.of('Dest'), PDFArray).get(0);
  expect(target(saved.catalog.lookup(PDFName.of('Outlines'), PDFDict).lookup(PDFName.of('First'), PDFDict))).toBe(saved.getPage(1).ref);
  const notes = saved.getPage(1).node.Annots()!;
  expect(target(notes.lookup(notes.size() - 1, PDFDict))).toBe(saved.getPage(0).ref);
});

it('stores a font and the content of copied pages once, and the copy of a form keeps its own answers', async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let n = 0; n < 20; n++) doc.addPage([300, 300]).drawText(`Page ${n}`, { font });
  const saved = await PDFDocument.load(await organizePdfPages(await doc.save(), Array.from({ length: 19 }, (_, n) => ({ sourceIndex: n + 1 }))));
  const fonts = saved.context.enumerateIndirectObjects().filter(([, object]) => object instanceof PDFDict && object.get(PDFName.of('Type')) === PDFName.of('Font'));
  expect(fonts).toHaveLength(1);

  const [once, often] = await Promise.all([1, 20].map(async (times) => organizePdfPages(await doc.save(), Array.from({ length: times }, () => ({ sourceIndex: 0 })))));
  const contents = (await PDFDocument.load(often)).getPages().map((page) => String(page.node.get(PDFName.of('Contents'))));
  expect(contents).toHaveLength(20);
  expect(new Set(contents).size).toBe(1);
  expect(often.length).toBeLessThan(once.length * 3);

  const copied = await PDFDocument.load(await organizePdfPages(await filledForm(), [{ sourceIndex: 1 }, { sourceIndex: 1 }]));
  expect(copied.getForm().getFields().map((field) => field.getName())).toEqual(['person.name', 'agreed', 'person_2.name', 'agreed_2']);
  expect(copied.getForm().getTextField('person_2.name').getText()).toBe('Typed answer');
});

it('keeps the answers of two merged forms apart', async () => {
  const bytes = await filledForm();
  const saved = await PDFDocument.load(await mergePdfs([{ bytes, pageRange: '2' }, { bytes, pageRange: '2' }]));
  expect(saved.getForm().getFields().map((field) => field.getName())).toEqual(['person.name', 'agreed', 'person_2.name', 'agreed_2']);
  expect(hiddenLayers(saved)).toEqual(['Draft', 'Draft']);
});

it('keeps pictures, fonts and colour profiles that a page uses, with names in any language', async () => {
  const names = ['Überschrift', 'Шрифт', '字体', 'voilà', 'plain', ''].map((text) => Buffer.from(text).toString('latin1'));
  const doc = await PDFDocument.create();
  const { context } = doc;
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const page of [doc.addPage([300, 300]), doc.addPage([300, 300])]) {
    page.node.set(PDFName.of('Contents'), context.register(context.stream(Buffer.from(names.map((text) => `/${text} Do BT /${text} 12 Tf ET`).join('\n'), 'latin1'))));
    page.node.set(PDFName.of('Resources'), context.obj({
      XObject: Object.fromEntries(names.map((text) => [text, drawing(context, font.ref, 'Shown')])), Font: Object.fromEntries(names.map((text) => [text, font.ref])),
      ColorSpace: { DefaultGray: 'DeviceGray', DefaultRGB: 'DeviceRGB', DefaultCMYK: 'DeviceCMYK', Unused: 'DeviceRGB' }
    }));
  }
  const source = await doc.save();
  const saved = [await deletePdfPages(source, [0]), await extractPdfPages(source, [1]), await mergePdfs([{ bytes: source }]), await bakePdfAnnotations(source, []), await redactFirstPage(source)];
  for (const bytes of saved) {
    const page = (await PDFDocument.load(bytes)).getPages().at(-1)!;
    for (const part of ['XObject', 'Font']) {
      expect(page.node.Resources()!.lookup(PDFName.of(part), PDFDict).keys().map(String).sort()).toEqual(names.map((text) => String(PDFName.of(text))).sort());
    }
    expect(page.node.Resources()!.lookup(PDFName.of('ColorSpace'), PDFDict).keys().map(String).sort()).toEqual(['/DefaultCMYK', '/DefaultGray', '/DefaultRGB']);
  }
});

it('keeps what a stamp, a mask, a pattern or an incomplete drawing borrows from its page', async () => {
  const doc = await PDFDocument.create();
  const { context } = doc;
  const font = (await doc.embedFont(StandardFonts.Helvetica)).ref;
  const text = (used: string, more = {}) => context.register(context.stream(`BT /${used} 12 Tf 5 5 Td (Shown) Tj ET`, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 200, 40], ...more }));
  for (const page of [doc.addPage([300, 300]), doc.addPage([300, 300])]) {
    const incomplete = text('ByDrawing', { Resources: { Font: {} } });
    page.node.set(PDFName.of('Contents'), context.register(context.stream('/Soft gs /Outer Do /Second Do /Third Do /Pattern cs /Tiles scn 0 0 50 50 re f')));
    page.node.set(PDFName.of('Annots'), context.obj([context.register(context.obj({ Type: 'Annot', Subtype: 'Stamp', Rect: [0, 0, 200, 40], AP: { N: text('ByStamp') } }))]));
    page.node.set(PDFName.of('Resources'), context.obj({
      Font: Object.fromEntries(['ByStamp', 'ByMask', 'ByPattern', 'ByDrawing', 'Unused'].map((key) => [key, font])),
      ExtGState: { Soft: { SMask: { Type: 'Mask', S: 'Luminosity', G: text('ByMask') } } },
      Pattern: { Tiles: context.register(context.stream('BT /ByPattern 12 Tf (Shown) Tj ET', { PatternType: 1, PaintType: 1, TilingType: 1, BBox: [0, 0, 9, 9], XStep: 9, YStep: 9 })) },
      XObject: Object.fromEntries(['Outer', 'Second', 'Third'].map((key) => [key, context.register(context.stream('/Inner Do', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 200, 40], Resources: { XObject: { Inner: incomplete }, Font: key === 'Second' ? {} : { ByDrawing: font } } }))]))
    }));
  }
  const source = await doc.save();
  for (const bytes of [await deletePdfPages(source, [0]), await mergePdfs([{ bytes: source }]), await redactFirstPage(source)]) {
    const page = (await PDFDocument.load(bytes)).getPages().at(-1)!;
    expect(page.node.Resources()!.lookup(PDFName.of('Font'), PDFDict).keys().map(String).sort()).toEqual(['/ByDrawing', '/ByMask', '/ByPattern', '/ByStamp']);
  }
});

it.each<[string, { filter?: string[]; settings: object; columns?: number; step?: number; isRemoved?: boolean }]>([
  ['the default settings of LZW', { settings: { EarlyChange: 1 } }],
  ['a predictor that does nothing', { settings: { Predictor: 1 } }],
  ['a predictor', { settings: { Predictor: 12, Columns: 8 }, columns: 8 }],
  ['a list of settings', { filter: ['FlateDecode'], settings: [{ Predictor: 12, Columns: 8 }], columns: 8 }],
  ['more than one colour', { settings: { Predictor: 11, Columns: 3, Colors: 3 }, columns: 9, step: 3 }],
  ['a row that is far wider than the page', { settings: { Predictor: 12, Columns: 1_000_000_000_000_000 }, columns: 99 }],
  ['far more colours than the page has bytes', { settings: { Predictor: 12, Colors: 1_000_000_000_000_000 }, columns: 99, step: 99 }],
  ['a predictor below another filter', { filter: ['FlateDecode', 'ASCIIHexDecode'], settings: [{ Predictor: 12, Columns: 8 }, null], columns: 8, isRemoved: false }],
  ['two bytes for each colour', { settings: { Predictor: 12, Columns: 99, BitsPerComponent: 16 }, columns: 198, step: 2, isRemoved: false }],
  ['a TIFF predictor', { settings: { Predictor: 2, Columns: 99 }, isRemoved: false }]
])('keeps shown parts, and removes hidden parts it can tell apart, when the page is stored with %s', async (_, { filter = [], settings, columns = 0, step = 1, isRemoved = true }) => {
  const doc = await PDFDocument.create();
  const { context } = doc;
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const resources = context.register(context.obj({ XObject: { Hidden: drawing(context, font.ref, SECRET), Shown: drawing(context, font.ref, 'Open text') } }));
  for (const text of ['q Q /Hidden Do', 'q Q /Shown Do']) {
    const page = doc.addPage([300, 300]);
    const content = Buffer.from(filter.includes('ASCIIHexDecode') ? `${Buffer.from(text).toString('hex')}>` : text);
    const rows: Buffer[] = [];
    for (let at = 0; columns > 0 && at < content.length; at += columns) {
      const row = content.subarray(at, at + columns);
      rows.push(Buffer.from([1, ...row.map((byte, n) => byte - (n < step ? 0 : row[n - step]))]));
    }
    const dict = context.obj({ Filter: filter.length > 0 ? filter : 'FlateDecode', DecodeParms: settings as never });
    page.node.set(PDFName.of('Contents'), context.register(PDFRawStream.of(dict, deflateSync(columns > 0 ? Buffer.concat(rows) : content))));
    page.node.set(PDFName.of('Resources'), resources);
  }
  const source = await doc.save({ useObjectStreams: false });
  expect(await everythingIn(source)).toContain(SECRET);
  for (const bytes of [await redactFirstPage(source), await deletePdfPages(source, [0])]) {
    const rest = await everythingIn(bytes);
    expect(rest.includes(SECRET)).toBe(!isRemoved);
    expect(rest).toContain('Open text');
  }
});
