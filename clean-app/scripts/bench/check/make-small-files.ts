import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PDFDocument, PDFName, PDFRawStream, StandardFonts, type PDFRef } from 'pdf-lib';
import { decodeGeneric } from '../../../src/engines/pdf-compress/pdf-objects';
import { nodeKernel } from '../node-codecs';

const [corpus, out] = process.argv.slice(2);
const N = PDFName.of;
const kernel = nodeKernel();
type Picture = { data: Uint8Array; w: number; h: number; c: 1 | 3 | 4 };

const open = (start: string) => {
  const name = readdirSync(corpus).find((file) => file.startsWith(start))!;
  return PDFDocument.load(readFileSync(join(corpus, name)), { updateMetadata: false });
};

async function images(start: string): Promise<PDFRawStream[]> {
  const doc = await open(start);
  const all = [...doc.context.enumerateIndirectObjects()].map(([, object]) => object);
  return all.filter((object): object is PDFRawStream => object instanceof PDFRawStream && object.dict.get(N('Subtype')) === N('Image'));
}

function crop({ data, w, c }: Picture, left: number, top: number, width: number, height: number): Picture {
  const cut = new Uint8Array(width * height * c);
  for (let y = 0; y < height; y++) cut.set(data.subarray(((top + y) * w + left) * c, ((top + y) * w + left + width) * c), y * width * c);
  return { data: cut, w: width, h: height, c };
}

const jpegPixels = (bytes: Uint8Array): Picture => kernel.job(() => {
  const img = kernel.decodeJpeg(bytes)!;
  return { data: kernel.read(img), w: img.w, h: img.h, c: img.c };
});
const toJpeg = ({ data, w, h, c }: Picture, quality: number) => kernel.job(() => kernel.encodeJpeg(kernel.load(data, w, h, c), quality, '444'));
const size = (image: PDFRawStream) => ['Width', 'Height'].map((key) => Number(image.dict.get(N(key))!.toString()));

async function flatPixels(image: PDFRawStream, c: 1 | 3): Promise<Picture> {
  const [w, h] = size(image);
  return { data: decodeGeneric(image, await PDFDocument.create())!, w, h, c };
}

const SPACES = { 1: 'DeviceGray', 3: 'DeviceRGB', 4: 'DeviceCMYK' };
const imageDict = ({ w, h, c }: Picture, more = {}) => ({ Type: 'XObject', Subtype: 'Image', Width: w, Height: h, ColorSpace: SPACES[c], BitsPerComponent: 8, ...more });

class Maker {
  constructor(readonly doc: PDFDocument) {}
  static async start() { return new Maker(await PDFDocument.create({ updateMetadata: false })); }
  jpeg(picture: Picture, quality: number, more = {}) { return this.doc.context.register(this.doc.context.stream(toJpeg(picture, quality), imageDict(picture, { Filter: 'DCTDecode', ...more }))); }
  flat(picture: Picture, more = {}) { return this.doc.context.register(this.doc.context.flateStream(picture.data, imageDict(picture, more))); }
  async page(width: number, height: number, draws: Array<{ ref: PDFRef; box: number[] }>, text: string[], before = '') {
    const page = this.doc.addPage([width, height]);
    const font = await this.doc.embedFont(StandardFonts.Helvetica);
    page.node.setFontDictionary(N('F1'), font.ref);
    let content = before;
    draws.forEach(({ ref, box: [x, y, w, h] }, index) => {
      page.node.setXObject(N(`Im${index}`), ref);
      content += `q ${w} 0 0 ${h} ${x} ${y} cm /Im${index} Do Q\n`;
    });
    text.forEach((line, index) => { content += `BT /F1 9 Tf 12 ${height - 14 - index * 12} Td (${line}) Tj ET\n`; });
    page.node.set(N('Contents'), this.doc.context.register(this.doc.context.stream(content)));
    return page;
  }
  async save(name: string, change: (bytes: Uint8Array) => Uint8Array = (bytes) => bytes) {
    const bytes = change(await this.doc.save({ useObjectStreams: false }));
    writeFileSync(join(out, name), bytes);
    console.log(name, bytes.length);
  }
}

async function pagesOf(start: string, pages: number[], name: string) {
  const maker = await Maker.start();
  for (const page of await maker.doc.copyPages(await open(start), pages)) maker.doc.addPage(page);
  await maker.save(name);
}

const photo = jpegPixels((await images('04'))[0].contents);
const photo2 = jpegPixels((await images('01'))[1].contents);

let maker = await Maker.start();
await maker.page(240, 260, [{ ref: maker.jpeg(crop(photo, 1200, 1500, 1000, 1000), 85), box: [20, 40, 200, 200] }], ['Photo with 360 pixels per inch']);
await maker.page(240, 260, [{ ref: maker.jpeg(crop(photo2, 700, 900, 600, 600), 90), box: [20, 40, 200, 200] }], ['Photo on the second page']);
await maker.save('photo-colour.pdf');

const pngPhoto = await flatPixels((await images('05'))[0], 3);
maker = await Maker.start();
await maker.page(200, 200, [{ ref: maker.flat(crop(pngPhoto, 600, 700, 330, 330)), box: [30, 20, 140, 140] }], ['Photo stored without loss']);
await maker.save('photo-png.pdf');

const greyScan = await flatPixels((await images('08'))[0], 1);
maker = await Maker.start();
await maker.page(200, 200, [{ ref: maker.flat(crop(greyScan, 300, 300, 700, 700)), box: [16, 16, 168, 168] }], ['Grey scan']);
await maker.save('scan-grey.pdf');

const colourScan = jpegPixels((await images('09'))[0].contents);
maker = await Maker.start();
await maker.page(240, 240, [{ ref: maker.jpeg(crop(colourScan, 300, 300, 850, 850), 80), box: [16, 16, 204, 204] }], ['Colour scan']);
await maker.save('scan-colour.pdf');

maker = await Maker.start();
for (const image of (await images('10')).slice(0, 2)) {
  const [w] = size(image);
  const row = Math.ceil(w / 8);
  const bits = decodeGeneric(image, maker.doc)!;
  const cut = { data: bits.slice(row * 300, row * 1500), w, h: 1200, c: 1 as const };
  await maker.page(595, 320, [{ ref: maker.flat(cut, { BitsPerComponent: 1 }), box: [0, 10, 595, 288] }], ['Black and white scan'], `BT 3 Tr /F1 12 Tf 40 200 Td (Hidden words of scan ${maker.doc.getPageCount()} for searching) Tj ET 0 Tr\n`);
}
await maker.save('scan-black-white.pdf');

const cmykImage = (await images('07'))[0];
const cmyk = jpegPixels(cmykImage.contents);
maker = await Maker.start();
const decode = cmykImage.dict.get(N('Decode'));
await maker.page(200, 220, [{ ref: maker.jpeg(crop(cmyk, 700, 900, 600, 600), 80, decode ? { Decode: [1, 0, 1, 0, 1, 0, 1, 0] } : {}), box: [16, 16, 168, 168] }], ['CMYK photo for a printer']);
await maker.save('photo-cmyk.pdf');

const seeThrough = await images('19');
const colour = seeThrough.find((image) => image.dict.has(N('SMask')))!;
const alpha = seeThrough.find((image) => !image.dict.has(N('SMask')))!;
maker = await Maker.start();
const reduce = (picture: Picture, w: number, h: number): Picture => ({ ...picture, w, h, data: kernel.job(() => kernel.read(kernel.downscale(kernel.load(picture.data, picture.w, picture.h, picture.c), w, h))) });
const mask = maker.flat(reduce(await flatPixels(alpha, 1), 400, 400));
const picture = maker.flat(reduce(await flatPixels(colour, 3), 400, 400), { SMask: mask });
await maker.page(200, 200, [{ ref: picture, box: [16, 8, 168, 168] }], ['Picture you can see through'], '0.2 0.6 0.9 rg 0 0 200 180 re f 0.95 0.8 0.1 rg 0 60 200 40 re f 0 g\n');
await maker.save('transparent.pdf');

const repeated = jpegPixels((await images('20'))[0].contents);
const banner = crop(repeated, 400, 300, 420, 200);
maker = await Maker.start();
for (let number = 1; number <= 6; number++) {
  await maker.page(300, 200, [{ ref: maker.jpeg(banner, 90), box: [20, 90, 170, 81] }, { ref: maker.jpeg(banner, 90), box: [200, 90, 84, 40] }], [`Page ${number} repeats one picture`]);
}
await maker.save('repeated-image.pdf');

maker = await Maker.start();
const { context } = maker.doc;
const ttf = new Uint8Array(readFileSync('tests/fixtures/KaTeX_Main-Regular.ttf'));
for (const words of ['Hello from the first page', 'Second page, with other letters: QUICK fox', 'Third page 0123456789']) {
  const file = context.register(context.flateStream(ttf, { Length1: ttf.length }));
  const descriptor = context.register(context.obj({ Type: 'FontDescriptor', FontName: 'KaTeX_Main-Regular', Flags: 32, FontBBox: [0, -250, 1000, 750], ItalicAngle: 0, Ascent: 750, Descent: -250, CapHeight: 700, StemV: 80, FontFile2: file }));
  const font = context.register(context.obj({ Type: 'Font', Subtype: 'TrueType', BaseFont: 'KaTeX_Main-Regular', FirstChar: 32, LastChar: 126, Widths: Array.from({ length: 95 }, () => 520), Encoding: 'WinAnsiEncoding', FontDescriptor: descriptor }));
  const page = maker.doc.addPage([420, 160]);
  page.node.setFontDictionary(N('F1'), font);
  page.node.set(N('Contents'), context.register(context.stream(`BT /F1 18 Tf 20 90 Td (${words}) Tj 0 -30 Td (${[...words].reverse().join('')}) Tj ET`)));
}
await maker.save('embedded-fonts.pdf');

await pagesOf('16', [0, 1], 'vector-charts.pdf');
await pagesOf('17', [0], 'screenshot.pdf');
await pagesOf('13', Array.from({ length: 20 }, (_, index) => index), 'many-pages.pdf');

const simple = crop(photo, 2000, 3000, 420, 420);
const text = (bytes: Uint8Array) => Buffer.from(bytes).toString('latin1');
maker = await Maker.start();
await maker.page(200, 200, [{ ref: maker.jpeg(simple, 88), box: [30, 20, 140, 140] }], ['The index of this file is wrong']);
await maker.page(200, 200, [], ['Page two of a damaged file']);
await maker.save('damaged-index.pdf', (bytes) => {
  const whole = text(bytes);
  const broken = whole.replace(/startxref\s+\d+/, 'startxref\n99').replace(/\n\d{10} 00000 n/g, '\n0000000007 00000 n');
  return Buffer.from(`${broken}\nrubbish after the end\n`, 'latin1');
});

maker = await Maker.start();
await maker.page(200, 200, [{ ref: maker.flat(crop(pngPhoto, 200, 200, 200, 200)), box: [30, 20, 140, 140] }], ['This picture stops half way']);
for (const [ref, object] of maker.doc.context.enumerateIndirectObjects()) {
  if (object instanceof PDFRawStream && object.dict.get(N('Subtype')) === N('Image')) maker.doc.context.assign(ref, PDFRawStream.of(object.dict, object.contents.slice(0, object.contents.length >> 1)));
}
await maker.save('damaged-picture.pdf');

maker = await Maker.start();
const shared = maker.jpeg(simple, 88);
(await maker.page(200, 300, [{ ref: shared, box: [30, 60, 140, 140] }], ['Turned page'])).node.set(N('Rotate'), maker.doc.context.obj(90));
(await maker.page(300, 200, [{ ref: shared, box: [80, 20, 140, 140] }], ['Cropped page'])).setCropBox(40, 10, 200, 180);
(await maker.page(100, 100, [{ ref: shared, box: [20, 10, 60, 60] }], ['Page in large units'])).node.set(N('UserUnit'), maker.doc.context.obj(2));
await maker.page(150, 150, [], ['Picture inside the page text'], 'q 60 0 0 60 40 30 cm BI /W 4 /H 4 /BPC 8 /CS /G /F /AHx ID 00408000FF20C0106080A0E0F0305070> EI Q\n');
await maker.save('odd-page-shapes.pdf');

writeFileSync(join(out, 'not-a-pdf.pdf'), 'This file only has the name of a PDF.\n');
