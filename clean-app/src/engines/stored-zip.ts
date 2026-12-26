import { Zip, ZipPassThrough, zipSync } from 'fflate';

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

const REFUSED_BY_WINDOWS = /[<>:"/\\|?*\p{Cc}\p{Cs}]/gu;
const KEPT_FOR_DEVICES = /^(con|prn|aux|nul|conin\$|conout\$|(com|lpt)[0-9\u00b9\u00b2\u00b3])\s*(\.|$)/i;

function forWindows(name: string): string {
  const safe = name.replace(REFUSED_BY_WINDOWS, '_').replace(/[.\s]+$/, '').replace(/^[.\s]+(?=\.[^.]*$)/, 'file').trimStart() || 'file';
  return KEPT_FOR_DEVICES.test(safe) ? `_${safe}` : safe;
}

function sameOnWindows(name: string): string {
  const capitals = Array.from(name.normalize('NFC'), (letter) => {
    const capital = letter.toUpperCase();
    return capital.length === letter.length ? capital : letter;
  });
  return capitals.join('').toLowerCase();
}

export function zipNames(names: readonly string[]): string[] {
  const seen = new Set<string>();
  return names.map((given) => {
    const name = forWindows(given);
    const dot = name.lastIndexOf('.');
    const [stem, ext] = dot > 0 && name.length - dot <= LONGEST_ENDING ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
    let free = shortened(stem, ext);
    for (let n = 2; seen.has(sameOnWindows(free)); n++) free = shortened(stem, `-${n}${ext}`);
    seen.add(sameOnWindows(free));
    return free;
  });
}

export function createZip(entries: ReadonlyArray<{ name: string; bytes: Uint8Array }>): Uint8Array {
  const names = zipNames(entries.map(({ name }) => name));
  return zipSync(Object.fromEntries(entries.map(({ bytes }, index) => [names[index], bytes])));
}

export async function createStoredZip(entries: ReadonlyArray<{ name: string; data: Blob }>): Promise<Blob> {
  const names = zipNames(entries.map(({ name }) => name));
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
