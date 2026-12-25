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

it('shows the time a photo was taken as the camera wrote it', async () => {
  const taken = '2024:06:01 03:04:05\0';
  const photo = Buffer.alloc(26 + taken.length);
  photo.write('II*\0', 0, 'latin1');
  photo.writeUInt32LE(8, 4);
  photo.writeUInt16LE(1, 8);
  photo.writeUInt16LE(0x0132, 10);
  photo.writeUInt16LE(2, 12);
  photo.writeUInt32LE(taken.length, 14);
  photo.writeUInt32LE(26, 18);
  photo.write(taken, 26, 'latin1');
  const { sections } = await parseImageMetadata(new Uint8Array(photo), 'photo.tif', 'image/tiff');
  expect(sections.flatMap(({ entries }) => entries)).toContainEqual({ key: 'ModifyDate', value: '2024-06-01 03:04:05' });
});
