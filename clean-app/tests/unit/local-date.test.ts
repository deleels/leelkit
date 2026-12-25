// @vitest-environment node
import { PDFDocument } from 'pdf-lib';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { parseImageMetadata } from '../../src/engines/image-studio';
import { applyDateStampToPdf, applyHeaderFooterToPdf } from '../../src/engines/pdf-editor-studio';
import { readPdf } from '../features/files';

const usual = process.env.TZ;

beforeAll(() => {
  process.env.TZ = 'Asia/Jakarta';
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-25T18:00:00Z') });
});

afterAll(() => {
  vi.useRealTimers();
  if (usual === undefined) delete process.env.TZ;
  else process.env.TZ = usual;
});

async function onePage() {
  const doc = await PDFDocument.create();
  doc.addPage([400, 400]);
  return doc.save();
}

it('puts the date of the visitor on the page, also when it is still yesterday in London', async () => {
  expect(new Date().getHours()).toBe(1);
  expect((await applyDateStampToPdf(await onePage())).stampText).toBe('2026-12-26');
  const headed = await applyHeaderFooterToPdf(await onePage(), { headerRight: '{date}' });
  expect((await readPdf({ name: 'headed.pdf', bytes: headed })).pages[0].text).toContain('2026-12-26');
});

it('shows and exports the time a photo was taken as the camera wrote it', async () => {
  const fields: Array<[number, number, Buffer]> = [
    [0x0132, 2, Buffer.from('2024:06:01 03:04:05\0')],
    [0x9c9b, 1, Buffer.from('My photo', 'utf16le')]
  ];
  const head = Buffer.alloc(14 + fields.length * 12);
  head.write('II*\0', 0, 'latin1');
  head.writeUInt32LE(8, 4);
  head.writeUInt16LE(fields.length, 8);
  let end = head.length;
  fields.forEach(([tag, type, content], n) => {
    head.writeUInt16LE(tag, 10 + n * 12);
    head.writeUInt16LE(type, 12 + n * 12);
    head.writeUInt32LE(content.length, 14 + n * 12);
    head.writeUInt32LE(end, 18 + n * 12);
    end += content.length;
  });
  const photo = Buffer.concat([head, ...fields.map(([, , content]) => content)]);
  const { sections, exif } = await parseImageMetadata(new Uint8Array(photo), 'photo.tif', 'image/tiff');
  expect(sections.flatMap(({ entries }) => entries)).toContainEqual({ key: 'ModifyDate', value: '2024-06-01 03:04:05' });
  expect(sections.flatMap(({ entries }) => entries)).toContainEqual({ key: 'XPTitle', value: 'My photo' });
  expect(JSON.stringify(exif)).toContain('"ModifyDate":"2024-06-01 03:04:05"');
});
