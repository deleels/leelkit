const LARGEST_ZIP = 0xffffffff;
const UTF8_NAMES = 0x0800;
const VERSION = 20;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, start) => {
  let value = start;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
  return ~crc >>> 0;
}

export function distinctNames(names: readonly string[]): string[] {
  const seen = new Set<string>();
  const key = (name: string) => name.normalize('NFC').toLowerCase();
  return names.map((name) => {
    const dot = name.lastIndexOf('.');
    const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
    let free = name;
    for (let n = 2; seen.has(key(free)); n++) free = `${stem}-${n}${ext}`;
    seen.add(key(free));
    return free;
  });
}

function record(size: number, fields: ReadonlyArray<readonly [bytes: 2 | 4, value: number]>): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  let at = 0;
  for (const [bytes, value] of fields) {
    if (bytes === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += bytes;
  }
  return out;
}

export async function createStoredZip(entries: ReadonlyArray<{ name: string; data: Blob }>, now = new Date()): Promise<Blob> {
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const names = distinctNames(entries.map(({ name }) => name)).map((name) => new TextEncoder().encode(name));
  const [files, directory]: BlobPart[][] = [[], []];
  let offset = 0;
  let directorySize = 0;
  for (const [index, { data }] of entries.entries()) {
    const name = names[index] as Uint8Array<ArrayBuffer>;
    const crc = crc32(new Uint8Array(await data.arrayBuffer()));
    const shared = [[2, VERSION], [2, UTF8_NAMES], [2, 0], [2, time], [2, date], [4, crc], [4, data.size], [4, data.size], [2, name.length], [2, 0]] as const;
    files.push(record(30, [[4, 0x04034b50], ...shared]), name, data);
    directory.push(record(46, [[4, 0x02014b50], [2, VERSION], ...shared, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]]), name);
    offset += 30 + name.length + data.size;
    directorySize += 46 + name.length;
    if (offset + directorySize > LARGEST_ZIP) throw new RangeError('A ZIP file can hold at most 4 GB.');
  }
  const end = record(22, [[4, 0x06054b50], [2, 0], [2, 0], [2, entries.length], [2, entries.length], [4, directorySize], [4, offset], [2, 0]]);
  return new Blob([...files, ...directory, end], { type: 'application/zip' });
}
