import { Zip, ZipPassThrough } from 'fflate';

const LARGEST_ZIP = 0xffffffff;
const LONGEST_NAME = { characters: 200, bytes: 255 };
const LONGEST_ENDING = 10;
const AROUND_FILE = 30 + 16 + 46;
const END = 22;

const size = (text: string) => new TextEncoder().encode(text).length;

const fits = (name: string) => name.length <= LONGEST_NAME.characters && size(name) <= LONGEST_NAME.bytes;

function shortened(stem: string, end: string): string {
  if (fits(stem + end)) return stem + end;
  const letters = [...stem];
  let kept = letters.length - 1;
  const cut = () => `${letters.slice(0, Math.ceil(kept / 2)).join('')}...${letters.slice(letters.length - Math.floor(kept / 2)).join('')}${end}`;
  while (kept > 0 && !fits(cut())) kept--;
  return cut();
}

export function distinctNames(names: readonly string[]): string[] {
  const seen = new Set<string>();
  const key = (name: string) => name.normalize('NFC').toLowerCase();
  return names.map((name) => {
    const dot = name.lastIndexOf('.');
    const [stem, ext] = dot > 0 && name.length - dot <= LONGEST_ENDING ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
    let free = shortened(stem, ext);
    for (let n = 2; seen.has(key(free)); n++) free = shortened(stem, `-${n}${ext}`);
    seen.add(key(free));
    return free;
  });
}

export async function createStoredZip(entries: ReadonlyArray<{ name: string; data: Blob }>): Promise<Blob> {
  const names = distinctNames(entries.map(({ name }) => name));
  const total = entries.reduce((sum, { data }, index) => sum + data.size + AROUND_FILE + 2 * size(names[index]), END);
  if (total > LARGEST_ZIP) throw new RangeError('A ZIP file can hold at most 4 GB.');
  const parts: BlobPart[] = [];
  let current: { bytes: Uint8Array; data: Blob } | undefined;
  const zip = new Zip((error, chunk) => {
    if (error) throw error;
    parts.push(chunk === current?.bytes ? current.data : chunk as Uint8Array<ArrayBuffer>);
  });
  for (const [index, { data }] of entries.entries()) {
    current = { bytes: new Uint8Array(await data.arrayBuffer()), data };
    const file = new ZipPassThrough(names[index]);
    zip.add(file);
    file.push(current.bytes, true);
  }
  zip.end();
  return new Blob(parts, { type: 'application/zip' });
}
