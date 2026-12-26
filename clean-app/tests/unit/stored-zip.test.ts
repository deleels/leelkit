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

it('shortens the middle of a name that is too long for a computer to save, and keeps the names apart', () => {
  const long = (middle: string) => `Start ${middle} end-compressed.pdf`;
  const names = distinctNames([long('a'.repeat(300)), long('a'.repeat(301)), long('\u{1f600}'.repeat(80)), 'short.pdf']);
  for (const name of names.slice(0, 3)) {
    expect(name).toMatch(/^Start .*\.\.\..* end-compressed(-2)?\.pdf$/u);
    expect(Buffer.from(name).toString()).toBe(name);
    expect(name.length).toBeGreaterThan(120);
    expect(name.length).toBeLessThanOrEqual(200);
    expect(Buffer.byteLength(name)).toBeLessThanOrEqual(255);
  }
  expect(new Set(names).size).toBe(4);
  expect(names[3]).toBe('short.pdf');
});

it('writes a ZIP that another program reads back, with the right checksums', async () => {
  const zip = await createStoredZip([{ name: 'a.pdf', data: blob('first') }, { name: 'a.pdf', data: blob('second one') }, { name: 'Lapor\u00e9.pdf', data: blob('') }]);
  const bytes = Buffer.from(await zip.arrayBuffer());
  const files = unzipSync(bytes);
  expect(Object.keys(files)).toEqual(['a.pdf', 'a-2.pdf', 'Lapor\u00e9.pdf']);
  expect(Buffer.from(files['a-2.pdf']).toString()).toBe('second one');
  expect(bytes.readUInt32LE(bytes.indexOf(Buffer.from([0x50, 0x4b, 1, 2])) + 16)).toBe(crc32('first'));
});

it('says so when the files do not fit in one ZIP', async () => {
  const huge = { size: 3e9, arrayBuffer: async () => new ArrayBuffer(1) } as unknown as Blob;
  await expect(createStoredZip([{ name: 'a.pdf', data: huge }, { name: 'b.pdf', data: huge }])).rejects.toThrow('4 GB');
});
