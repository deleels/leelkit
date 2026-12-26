// @vitest-environment node
import { crc32 } from 'node:zlib';
import { unzipSync } from 'fflate';
import { expect, it } from 'vitest';
import { createStoredZip, zipNames } from '../../src/engines/stored-zip';

const blob = (text: string) => new Blob([text]);

it('gives every file its own name, also where a computer ignores capital letters', () => {
  expect(zipNames(['a.pdf', 'a.pdf', 'a-2.pdf', 'A.PDF', 'b', 'b'])).toEqual(['a.pdf', 'a-2.pdf', 'a-2-2.pdf', 'A-3.PDF', 'b', 'b-2']);
  expect(new Set(zipNames(['caf\u00e9.pdf', 'cafe\u0301.pdf']).map((name) => name.normalize('NFC'))).size).toBe(2);
});

it('gives every file a name that Windows accepts, and leaves good names alone', () => {
  const changed = {
    'a<b>c:d"e/f\\g|h?i*.pdf': 'a_b_c_d_e_f_g_h_i_.pdf',
    'tab\tline\n\u007f.pdf': 'tab_line__.pdf',
    'half \ud83d.pdf': 'half _.pdf',
    'dot.pdf.': 'dot.pdf',
    'space.pdf ': 'space.pdf',
    '  lead.pdf': 'lead.pdf',
    '\u3000wide\u00a0.pdf\u00a0': 'wide\u00a0.pdf',
    'many .. .': 'many',
    'CON.pdf': '_CON.pdf',
    'nul': '_nul',
    'Com1.tar.pdf': '_Com1.tar.pdf',
    'LPT\u00b9 .pdf': '_LPT\u00b9 .pdf',
    '': 'file',
    ' . ': 'file',
    ' ..pdf': 'file.pdf'
  };
  for (const [name, safe] of Object.entries(changed)) expect(zipNames([name]), JSON.stringify(name)).toEqual([safe]);
  const good = ['R\u00e9sum\u00e9 \u{1f468}\u200d\u{1f469}\u200d\u{1f467}.pdf', '\u5831\u544a.pdf', '\u062a\u0642\u0631\u064a\u0631.pdf', 'e\u0301.pdf', 'console.pdf', 'COM10.pdf', 'a.con.pdf', '[1] {2} & 100% #~$\'.pdf', '.pdf'];
  expect(zipNames(good)).toEqual(good);
});

it('keeps files apart whose names become equal on Windows', () => {
  expect(zipNames(['a?.pdf', 'a*.pdf', 'A_.PDF', 'con.pdf', '_CON.pdf', 'b.pdf.', ' b.pdf'])).toEqual(['a_.pdf', 'a_-2.pdf', 'A_-3.PDF', '_con.pdf', '_CON-2.pdf', 'b.pdf', 'b-2.pdf']);
  expect(zipNames(['\u03c3.pdf', '\u03c2.pdf', '\u03a3.pdf'])).toEqual(['\u03c3.pdf', '\u03c2-2.pdf', '\u03a3-3.pdf']);
  const long = zipNames([`${'x?'.repeat(200)}.pdf`, `${'X*'.repeat(200)}.pdf`, 'y'.repeat(300) + '. ']);
  expect(long[0]).toMatch(/^(x_)+x?\.\.\._?(x_)+\.pdf$/);
  expect(long[1]).toMatch(/^(X_)+X?\.\.\._?(X_)+X?-2\.pdf$/);
  for (const name of long) expect(name.length).toBeLessThanOrEqual(200);
});

it('shortens the middle of a name that is too long for a computer to save, and keeps the names apart', () => {
  const long = (middle: string) => `Start ${middle} end-compressed.pdf`;
  const names = zipNames([long('a'.repeat(300)), long('a'.repeat(301)), long('\u{1f600}'.repeat(80)), 'short.pdf']);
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
