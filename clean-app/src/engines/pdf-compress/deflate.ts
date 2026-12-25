import { unzlibSync, zlibSync } from 'fflate';
import { CODEC_LOAD_ERROR } from './codecs';
import { getTaskRunner } from './task-runner';
import type { DeflateItem } from './tasks';

const BATCH_BYTES = 256 * 1024;

function inPlace({ bytes, deflated }: DeflateItem): Uint8Array | null {
  try { return zlibSync(deflated ? unzlibSync(bytes) : bytes, { level: 9, mem: 12 }); } catch { return null; }
}

export async function deflateAll(items: DeflateItem[], onProgress?: (done: number, total: number) => void): Promise<Array<Uint8Array | null>> {
  const { tasks } = getTaskRunner();
  const out = new Array<Uint8Array | null>(items.length);
  const batches: number[][] = [];
  let room = 0;
  items.forEach((item, i) => {
    if (room <= 0) { batches.push([]); room = BATCH_BYTES; }
    batches[batches.length - 1].push(i);
    room -= item.bytes.length * (item.deflated ? 4 : 1) + 1000;
  });
  let done = 0;
  await Promise.all(batches.map(async (batch) => {
    const group = batch.map((i) => items[i]);
    const packed = await tasks.deflate(group).catch((err: unknown) => {
      if (err instanceof Error && err.name === CODEC_LOAD_ERROR) return group.map(inPlace);
      throw err;
    });
    batch.forEach((i, k) => { out[i] = packed[k]; });
    done += batch.length;
    onProgress?.(done, items.length);
  }));
  return out;
}

export async function deflate(bytes: Uint8Array): Promise<Uint8Array> {
  return (await deflateAll([{ bytes, deflated: false }]))[0]!;
}
