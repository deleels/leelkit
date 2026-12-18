// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { installNodeCodecs } from '../../scripts/bench/node-codecs';
import { recompressBilevel } from '../../src/engines/pdf-compress/bilevel';
import { browserCodecs } from '../../src/engines/pdf-compress/browser-codecs';
import { CODEC_LOAD_ERROR } from '../../src/engines/pdf-compress/codecs';
import { createTaskPool, packForPost, type TaskReply, type TaskRequest } from '../../src/engines/pdf-compress/task-pool';
import { localTasks } from '../../src/engines/pdf-compress/tasks';

installNodeCodecs();

const gray = (seed: number) => {
  const data = new Uint8Array(64 * 64).map((_, i) => (i * seed) % 251);
  return { data, width: 64, height: 64, channels: 1 as const };
};

/** Stands in for a Worker: runs tasks in place, or fails the way a crashed worker does. */
function fakeWorker(crash: boolean): Worker {
  const w = {
    onmessage: null as ((e: { data: TaskReply }) => void) | null,
    onerror: null as (() => void) | null,
    terminate: () => {},
    postMessage(msg: TaskRequest) {
      if (crash) { setTimeout(() => w.onerror?.()); return; }
      const fn = localTasks()[msg.method] as (...a: unknown[]) => Promise<unknown>;
      void fn(...msg.args).then(
        (value) => w.onmessage?.({ data: { ok: true, value } }),
        (err: Error) => w.onmessage?.({ data: { ok: false, name: err.name, message: err.message } })
      );
    }
  };
  return w as unknown as Worker;
}

describe('pdf-compress task pool', () => {
  it('returns each job its own result and starts no more workers than its size', async () => {
    let spawned = 0;
    const { tasks } = createTaskPool(3, () => { spawned++; return fakeWorker(false); });
    const images = Array.from({ length: 10 }, (_, i) => gray(i + 1));
    const got = await Promise.all(images.map((i) => tasks.losslessPng(i, 1)));
    const want = await Promise.all(images.map((i) => localTasks().losslessPng(i, 1)));
    expect(got).toEqual(want);
    expect(spawned).toBe(3);
  });

  it('finishes every job when workers crash or cannot start', async () => {
    for (const spawn of [() => fakeWorker(true), () => { throw new Error('no workers'); }]) {
      const { tasks } = createTaskPool(2, spawn);
      const got = await Promise.all([1, 2, 3, 4, 5].map((i) => tasks.losslessPng(gray(i), 1)));
      expect(got.every((p) => p.length > 0)).toBe(true);
    }
  });

  it('posts only the viewed part of a larger buffer', () => {
    const transfers = new Set<ArrayBuffer>();
    const whole = new Uint8Array(1000).fill(7);
    const [view, same] = packForPost([whole.subarray(10, 20), whole], transfers, false) as Uint8Array[];
    expect(view.buffer.byteLength).toBe(10);
    expect(same).toBe(whole);
    expect([...transfers]).toEqual([view.buffer]);
  });
});

describe('recompressBilevel', () => {
  it('handles scans in groups, in order, and reports progress', async () => {
    const doc = await PDFDocument.create();
    const refs = Array.from({ length: 19 }, (_, i) => {
      const bits = new Uint8Array(32 * 256).map((_, k) => ((k * (i + 3)) % 17 < 3 ? 0x0f : 0xff));
      return doc.context.register(doc.context.flateStream(bits, { Type: 'XObject', Subtype: 'Image', Width: 256, Height: 256, ColorSpace: 'DeviceGray', BitsPerComponent: 1 }));
    });
    const groups: number[] = [];
    const tasks = {
      ...localTasks(),
      bilevelGroup: async (pages: Array<{ samples: Uint8Array }>) => {
        groups.push(pages.length);
        // Later groups finish first; each result carries a byte that identifies its image.
        await new Promise((r) => setTimeout(r, 30 - groups.length * 10));
        return { globals: null, symbol: false, images: pages.map((p) => ({ data: new Uint8Array([p.samples.reduce((a, b) => (a + b) & 0xff, 0)]), kind: 'g4' as const })) };
      }
    };
    const want = refs.map((_, i) => new Uint8Array(32 * 256).map((_, k) => ((k * (i + 3)) % 17 < 3 ? 0x0f : 0xff)).reduce((a, b) => (a + b) & 0xff, 0));
    const progress: number[] = [];
    const stats = await recompressBilevel(doc, { tasks, concurrency: 3, onProgress: (d) => progress.push(d) });
    expect(stats.images).toBe(19);
    expect(groups).toEqual([8, 8, 3]);
    expect(refs.map((r) => (doc.context.lookup(r) as PDFRawStream).contents[0])).toEqual(want);
    expect((doc.context.lookup(refs[0]) as PDFRawStream).dict.get(PDFName.of('Filter'))?.toString()).toBe('/CCITTFaxDecode');
    expect(progress.at(-1)).toBe(19);
  });
});

describe('codec downloads', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('gives up on a download that never answers instead of waiting forever', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(() => new Promise<Response>(() => {}));
    vi.stubGlobal('fetch', fetchMock);
    const failed = browserCodecs().harfbuzz().catch((err: Error) => err);
    await vi.advanceTimersByTimeAsync(31_000);
    expect((await failed as Error).name).toBe(CODEC_LOAD_ERROR);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
