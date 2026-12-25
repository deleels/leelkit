// @vitest-environment node
import { PDFDocument, PDFName } from 'pdf-lib';
import { beforeAll, expect, it } from 'vitest';
import { stripJpegMetadata, stripPngMetadata } from '../../src/engines/photo-details';
import { convertImagesToPdf } from '../../src/engines/pdf-convert';
import { removePdfMetadata } from '../../src/engines/pdf-inspect-crypto';
import { makePngChunk } from '../../src/engines/png-chunk';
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

it('removes the details of photos, pages and pictures from a PDF without changing its look', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([300, 300]);
  const picture = await doc.embedJpg(new Uint8Array(photo(1)));
  await picture.embed();
  page.drawImage(picture, { x: 20, y: 20, width: 260, height: 260 });
  const note = () => doc.context.register(doc.context.stream(`<x>${PLACE}</x>`, { Type: 'Metadata', Subtype: 'XML' }));
  page.node.set(PDFName.of('Metadata'), note());
  (doc.context.lookup(picture.ref) as unknown as { dict: Map<PDFName, unknown> }).dict.set(PDFName.of('Metadata'), note());
  const source = await doc.save({ useObjectStreams: false });
  expect(Buffer.from(source).toString('latin1').split(PLACE).length).toBeGreaterThan(4);
  const { bytes, removedFields } = await removePdfMetadata(source);
  expect(Buffer.from(bytes).toString('latin1')).not.toContain('Secret');
  expect(removedFields).toEqual(expect.arrayContaining(['Details of pages and pictures', 'Details inside photos']));
  const [[before], [after]] = [await drawPdf({ bytes: source }), await drawPdf({ bytes })];
  expect(Buffer.compare(after.toBuffer('image/png'), before.toBuffer('image/png'))).toBe(0);
});

it('removes every detail of a photo but keeps its colours', () => {
  const { cleaned, removedChunks } = stripJpegMetadata(new Uint8Array(photo(6)));
  const text = Buffer.from(cleaned).toString('latin1');
  expect(text).not.toContain('Secret');
  expect(text).not.toContain('Cam');
  expect(text).toContain('ICC_PROFILE');
  expect(text).toContain('Adobe');
  expect(removedChunks).toEqual(['APP1', 'APP2', 'APP1', 'APP0', 'TRAILER']);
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
