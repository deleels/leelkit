// @vitest-environment node
import { zlibSync } from 'fflate';
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { beforeAll, expect, it } from 'vitest';
import { stripJpegMetadata, stripPngMetadata } from '../../src/engines/photo-details';
import { convertImagesToPdf } from '../../src/engines/pdf-convert';
import { exportSecureRedactedPdf } from '../../src/engines/pdf-editor-studio';
import { protectPdf } from '../../src/engines/pdf-inspect-crypto';
import { inspectPdfMetadata, removePdfMetadata } from '../../src/engines/pdf-metadata';
import { makePngChunk } from '../../src/engines/png-chunk';
import { encryptPDF } from '@pdfsmaller/pdf-encrypt-lite';
import { drawPdf, worstDifference } from '../features/pixels';
import { PLACE, exif, photo, upright } from '../features/photos';

beforeAll(async () => {
  // @ts-expect-error pdfjs-dist worker module has no bundled .d.ts declaration
  (globalThis as Record<string, unknown>).pdfjsWorker = await import('pdfjs-dist/build/pdf.worker.mjs');
});

for (let orientation = 1; orientation <= 8; orientation++) {
  it(`shows a photo with turn mark ${orientation} upright in a PDF, also after its details are removed`, async () => {
    const original = photo(orientation, orientation % 2 === 0);
    const { cleaned } = stripJpegMetadata(new Uint8Array(original));
    for (const bytes of [new Uint8Array(original), cleaned]) {
      const { pdfBytes } = await convertImagesToPdf([{ name: 'photo.jpg', bytes, mime: 'image/jpeg' }], { pageSize: 'fit', orientation: 'auto', marginPt: 0 });
      expect(Buffer.from(pdfBytes).toString('latin1')).not.toContain('Secret');
      const [page] = await drawPdf({ bytes: pdfBytes });
      expect(worstDifference(page, upright(), [], { slip: 1 })).toBeLessThan(6);
    }
  });
}

const WRAPPED: Record<string, ((bytes: Uint8Array) => Uint8Array) | null> = {
  DCTDecode: null,
  FlateDecode: (bytes) => zlibSync(bytes),
  'FlateDecode in rows': (bytes) => zlibSync(Uint8Array.from({ length: Math.ceil(bytes.length / 8) * 9 }, (_, n) => (n % 9 ? bytes[Math.floor(n / 9) * 8 + (n % 9) - 1] ?? 0 : 0))),
  ASCIIHexDecode: (bytes) => new TextEncoder().encode(`${Buffer.from(bytes).toString('hex')}>`)
};

async function pdfWithPhoto(wrapper = 'DCTDecode') {
  const doc = await PDFDocument.create();
  const page = doc.addPage([300, 300]);
  const picture = await doc.embedJpg(new Uint8Array(photo(1)));
  await picture.embed();
  page.drawImage(picture, { x: 20, y: 20, width: 260, height: 260 });
  const note = () => doc.context.register(doc.context.stream(`<x>${PLACE}</x>`, { Type: 'Metadata', Subtype: 'XML' }));
  page.node.set(PDFName.of('Metadata'), note());
  const stream = doc.context.lookup(picture.ref) as PDFRawStream;
  stream.dict.set(PDFName.of('Metadata'), note());
  const wrap = WRAPPED[wrapper];
  if (wrap) {
    stream.dict.set(PDFName.of('Filter'), doc.context.obj([wrapper.split(' ')[0], 'DCTDecode']));
    stream.dict.set(PDFName.of('DecodeParms'), doc.context.obj([wrapper.endsWith('rows') ? { Predictor: 12, Columns: 8 } : null, { ColorTransform: 1 }]));
    doc.context.assign(picture.ref, PDFRawStream.of(stream.dict, wrap(stream.contents)));
  }
  return doc.save({ useObjectStreams: false });
}

const everythingIn = async (bytes: Uint8Array) => {
  const { context } = await PDFDocument.load(bytes);
  return context.enumerateIndirectObjects().map(([, object]) => Buffer.from(object instanceof PDFRawStream ? object.contents : new Uint8Array()).toString('latin1')).join(' ');
};

for (const wrapper of Object.keys(WRAPPED)) {
  it(`removes the details of photos, pages and pictures from a PDF without changing its look (${wrapper})`, async () => {
    const source = await pdfWithPhoto(wrapper);
    expect((await everythingIn(source)).split(PLACE).length).toBeGreaterThan(wrapper === 'DCTDecode' ? 4 : 2);
    const { bytes, removedFields } = await removePdfMetadata(source);
    expect(await everythingIn(bytes)).not.toContain('Secret');
    expect(removedFields).toEqual(expect.arrayContaining(['Details of pages and pictures', 'Details inside photos']));
    const [plain, before, after] = (await Promise.all([await pdfWithPhoto(), source, bytes].map((file) => drawPdf({ bytes: file })))).map(([page]) => page.toBuffer('image/png'));
    expect([before.equals(plain), after.equals(plain)]).toEqual([true, true]);
  });
}

it('says that a PDF is locked instead of leaving its details in', async () => {
  const restricted = await encryptPDF(await pdfWithPhoto(), '', { ownerPassword: 'owner' });
  const [root] = /\/Root \d+ 0 R/.exec(Buffer.from(restricted).toString('latin1'))!;
  const forWeb = (more: string) => new Uint8Array(Buffer.concat([restricted, Buffer.from(`\n999 0 obj\n<< /Type /XRef /Size 1 /W [1 1 1] ${more} /Length 3 >>\nstream\n000\nendstream\nendobj\n`)]));
  expect((await PDFDocument.load(forWeb(root), { ignoreEncryption: true })).isEncrypted).toBe(false);
  const unreadable = new Uint8Array(Buffer.from(Buffer.from(forWeb('/Root 998 0 R')).toString('latin1').replace('/Type /Catalog', '/Type /Unknown'), 'latin1'));
  await expect(PDFDocument.load(unreadable, { ignoreEncryption: true }).then((doc) => doc.getPageCount())).rejects.toThrow();
  for (const locked of [await protectPdf(await pdfWithPhoto(), 'open'), restricted, forWeb(root), unreadable]) {
    for (const job of [inspectPdfMetadata(locked), removePdfMetadata(locked), exportSecureRedactedPdf(locked, [])]) await expect(job).rejects.toThrow('locked against changes');
  }
});

it('opens a PDF that only talks about locking', async () => {
  const doc = await PDFDocument.load(await pdfWithPhoto());
  doc.context.register(doc.context.stream('A locked file has /Encrypt 3 0 R in it.'));
  expect((await inspectPdfMetadata(await doc.save({ useObjectStreams: false }))).infoEntryCount).toBeGreaterThan(0);
});

it('leaves a photo in a damaged wrapping as it is', async () => {
  const source = Buffer.from(await pdfWithPhoto('ASCIIHexDecode')).toString('latin1').replace('ffd8ffe1', 'ffd8f#fe1');
  const { bytes } = await removePdfMetadata(new Uint8Array(Buffer.from(source, 'latin1')));
  expect(Buffer.from(bytes).toString('latin1')).toContain('ffd8f#fe1');
});

it('leaves no photo details on the pages of a redacted PDF without a mark', async () => {
  const redacted = await exportSecureRedactedPdf(await pdfWithPhoto(), []);
  expect(await everythingIn(redacted)).not.toContain('Secret');
});

it('removes every detail of a photo but keeps its colours', () => {
  const { cleaned, removedChunks } = stripJpegMetadata(new Uint8Array(photo(6)));
  const text = Buffer.from(cleaned).toString('latin1');
  expect(text).not.toContain('Secret');
  expect(text).not.toContain('Cam');
  expect(text).toContain('ICC_PROFILE');
  expect(text).toContain('Adobe');
  expect(removedChunks).toEqual(['APP1', 'APP2', 'APP1', 'APP0', 'APP13', 'COM', 'TRAILER']);
  expect(stripJpegMetadata(cleaned)).toMatchObject({ removedChunks: [], cleaned });
});

it('removes unknown details of a PNG but keeps its turn mark and colours', () => {
  const plain = upright().toBuffer('image/png');
  const add = (type: string, content: Buffer) => makePngChunk(type, new Uint8Array(content));
  const file = Buffer.concat([
    plain.subarray(0, 33), add('gAMA', Buffer.from([0, 0, 0xb1, 0x8f])), add('eXIf', exif(8)), add('caBX', Buffer.from(PLACE)), add('tEXt', Buffer.from(PLACE)), plain.subarray(33), Buffer.from(PLACE)
  ]);
  const { cleaned, removedChunks } = stripPngMetadata(new Uint8Array(file));
  expect(Buffer.from(cleaned).toString('latin1')).not.toContain('Secret');
  expect(Buffer.from(cleaned).toString('latin1')).toContain('gAMA');
  expect(removedChunks).toEqual(['eXIf', 'caBX', 'tEXt', 'TRAILER']);
  expect(stripPngMetadata(cleaned)).toMatchObject({ removedChunks: [], cleaned });
});
