// @vitest-environment node
import { crc32 } from 'node:zlib';
import { unzipSync } from 'fflate';
import { expect, it } from 'vitest';
import { createStoredZip, distinctNames } from '../../src/engines/stored-zip';

const blob = (text: string) => new Blob([text]);

it('gives every file its own name, also where a computer ignores capital letters', () => {
  expect(distinctNames(['a.pdf', 'a.pdf', 'a-2.pdf', 'A.PDF', 'b', 'b'])).toEqual(['a.pdf', 'a-2.pdf', 'a-2-2.pdf', 'A-3.PDF', 'b', 'b-2']);
  expect(new Set(distinctNames(['caf\u00e9.pdf', 'cafe\u0301.pdf']).map((name) => name.normalize('NFC'))).size).toBe(2);
});

it('writes a ZIP that another program reads back, with the right checksums', async () => {
  const zip = await createStoredZip([{ name: 'a.pdf', data: blob('first') }, { name: 'a.pdf', data: blob('second one') }, { name: 'Lapor\u00e9.pdf', data: blob('') }]);
  const bytes = Buffer.from(await zip.arrayBuffer());
  const files = unzipSync(bytes);
  expect(Object.keys(files)).toEqual(['a.pdf', 'a-2.pdf', 'Lapor\u00e9.pdf']);
  expect(Buffer.from(files['a-2.pdf']).toString()).toBe('second one');
  expect(bytes.readUInt32LE(14)).toBe(crc32('first'));
});

it('says so when the files do not fit in one ZIP', async () => {
  const huge = { size: 3e9, arrayBuffer: async () => new ArrayBuffer(1) } as unknown as Blob;
  await expect(createStoredZip([{ name: 'a.pdf', data: huge }, { name: 'b.pdf', data: huge }])).rejects.toThrow('4 GB');
});
