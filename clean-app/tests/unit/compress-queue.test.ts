import { beforeEach, expect, it } from 'vitest';
import { failure } from '../../src/engines/pdf-compress/failure';
import type { CompressPdfResult } from '../../src/engines/pdf-inspect-crypto';
import { CompressQueue, needsWork, type CompressSettings, type QueueWork } from '../../src/tools/pdf/compress-queue';

interface Job { name: string; settings: CompressSettings; signal: AbortSignal; finish: (size: number, kept?: boolean) => void; fail: (error: Error) => void; step: (done: number) => void }

const good: CompressSettings = { preset: 'ebook', removeHiddenNote: false };
const strong: CompressSettings = { preset: 'screen', removeHiddenNote: false };
let jobs: Job[];
let covers: string[];
let open: number;
let mostOpen: number;
let reads: string[];
let coverError: Error | undefined;
let queue: CompressQueue;

const begin = () => { open++; mostOpen = Math.max(mostOpen, open); };

function pdf(name: string, text = `%PDF- ${name}`): File {
  const file = new File([text], name);
  const bytes = new TextEncoder().encode(text);
  Object.assign(file, { arrayBuffer: async () => { reads.push(name); return bytes.slice().buffer; } });
  Object.assign(file, { slice: () => ({ text: async () => text }) });
  return file;
}

const work: QueueWork = {
  cover: async (bytes) => {
    begin();
    covers.push(new TextDecoder().decode(bytes));
    await new Promise((done) => { setTimeout(done, 1); });
    open--;
    if (coverError) throw coverError;
    return 'data:cover';
  },
  compress: (bytes, settings, { signal, onProgress }) => new Promise((resolve, reject) => {
    begin();
    signal.addEventListener('abort', () => { open--; reject(signal.reason); });
    jobs.push({
      name: new TextDecoder().decode(bytes).slice(6),
      settings,
      signal,
      step: (done) => onProgress({ stage: 'images', done, total: 4 }),
      finish: (size, keptOriginal = false) => { open--; resolve({ bytes: new Uint8Array(size), pageCount: 1, keptOriginal } as CompressPdfResult); },
      fail: (error) => { open--; reject(error); }
    });
  })
};

const settle = () => new Promise((done) => { setTimeout(done, 60); });
const states = () => queue.snapshot().files.map(({ file, state }) => `${file.name} ${state}`);

beforeEach(() => {
  jobs = [];
  covers = [];
  reads = [];
  coverError = undefined;
  open = 0;
  mostOpen = 0;
  queue = new CompressQueue(work);
});

it('makes a cover for every file before the visitor starts, one file at a time', async () => {
  queue.add([pdf('a.pdf'), pdf('b.pdf'), pdf('c.pdf')]);
  await settle();
  expect(covers).toHaveLength(3);
  expect(mostOpen).toBe(1);
  expect(jobs).toHaveLength(0);
});

it('compresses one file at a time and goes on after a locked or damaged one', async () => {
  queue.add(['a.pdf', 'locked.pdf', 'damaged.pdf', 'd.pdf'].map((name) => pdf(name)));
  queue.start(good);
  await settle();
  expect(jobs).toHaveLength(1);
  expect(new Set(reads)).toEqual(new Set(['a.pdf']));
  jobs[0].finish(3);
  await settle();
  jobs[1].fail(failure('LockedPdfError', 'locked'));
  await settle();
  jobs[2].fail(failure('DamagedPdfError', 'damaged'));
  await settle();
  jobs[3].finish(3);
  await settle();
  expect(states()).toEqual(['a.pdf done', 'locked.pdf failed', 'damaged.pdf failed', 'd.pdf done']);
  expect(queue.snapshot().files.map(({ reason }) => reason)).toEqual([undefined, 'restricted', 'damaged', undefined]);
  expect(queue.snapshot().running).toBe(false);
  expect(mostOpen).toBe(1);
});

it('shows a file that cannot be opened before the visitor starts, and never tries it', async () => {
  coverError = failure('LockedPdfError', 'locked');
  queue.add([pdf('locked.pdf')]);
  await settle();
  coverError = failure('InvalidPDFException', 'Invalid PDF structure.');
  queue.add([pdf('damaged.pdf')]);
  await settle();
  queue.add([pdf('photo.pdf', 'a photo')]);
  await settle();
  coverError = new Error('the page could not be drawn');
  queue.add([pdf('odd.pdf')]);
  await settle();
  expect(queue.snapshot().files.map(({ state, reason }) => `${state} ${reason}`)).toEqual(['failed locked', 'failed damaged', 'failed not-pdf', 'waiting undefined']);
  expect(queue.snapshot().files.map((item) => needsWork(item, strong))).toEqual([false, false, false, true]);
  queue.start(good);
  await settle();
  expect(jobs.map(({ name }) => name)).toEqual(['odd.pdf']);
});

it('says why a file could not be done', async () => {
  const reason = async (file: File, error: Error) => {
    queue = new CompressQueue(work);
    queue.add([file]);
    queue.start(good);
    await settle();
    jobs.at(-1)!.fail(error);
    await settle();
    return queue.snapshot().files[0].reason;
  };
  expect(await reason(pdf('a.pdf', 'a photo'), failure('DamagedPdfError', 'x'))).toBe('not-pdf');
  expect(await reason(pdf('a.pdf'), new RangeError('Array buffer allocation failed'))).toBe('memory');
  for (const endless of [new RangeError('Maximum call stack size exceeded'), new Error('too much recursion')]) expect(await reason(pdf('a.pdf'), endless)).toBe('damaged');
  expect(await reason(pdf('a.pdf'), new RangeError('Invalid typed array length: 29999999400000000'))).toBe('unknown');
  expect(await reason(pdf('a.pdf'), new Error('odd'))).toBe('unknown');
  const refuse = { arrayBuffer: async () => { throw failure('NotReadableError', 'x'); } };
  const huge = Object.assign(pdf('huge.pdf'), refuse);
  const gone = Object.assign(pdf('gone.pdf'), refuse, { slice: () => ({ text: refuse.arrayBuffer }) });
  queue = new CompressQueue(work);
  queue.add([huge, gone]);
  queue.start(good);
  await settle();
  expect(queue.snapshot().files.map(({ reason }) => reason)).toEqual(['too-big', 'unreadable']);
});

it('keeps the original file and its name when the result is not smaller', async () => {
  const file = pdf('small.pdf');
  queue.add([file, pdf('big.pdf')]);
  queue.start(good);
  await settle();
  jobs[0].finish(99, true);
  await settle();
  jobs[1].finish(3);
  await settle();
  const [small, big] = queue.snapshot().files.map(({ result }) => result!);
  expect(small).toMatchObject({ name: 'small.pdf', keptOriginal: true });
  expect(small.blob).toBe(file);
  expect(big).toMatchObject({ name: 'big-compressed.pdf', keptOriginal: false });
});

it('cancel stops the work, keeps what is done, and start goes on with the rest', async () => {
  queue.add([pdf('a.pdf'), pdf('b.pdf'), pdf('c.pdf')]);
  queue.start(good);
  await settle();
  jobs[0].finish(3);
  await settle();
  queue.cancel();
  expect(jobs[1].signal.aborted).toBe(true);
  jobs[1].step(2);
  await settle();
  expect(states()).toEqual(['a.pdf done', 'b.pdf waiting', 'c.pdf waiting']);
  expect(queue.snapshot().files[1].step).toBeUndefined();
  expect(jobs).toHaveLength(2);
  queue.start(good);
  await settle();
  expect(jobs[2].name).toBe('b.pdf');
  expect(states()[0]).toBe('a.pdf done');
});

it('removes a waiting file and the file that is being worked on', async () => {
  queue.add([pdf('a.pdf'), pdf('b.pdf'), pdf('c.pdf')]);
  queue.start(good);
  await settle();
  const [a, b] = queue.snapshot().files;
  queue.remove(b.id);
  queue.remove(a.id);
  expect(jobs[0].signal.aborted).toBe(true);
  await settle();
  expect(jobs.map(({ name }) => name)).toEqual(['a.pdf', 'c.pdf']);
  jobs[1].finish(3);
  await settle();
  expect(states()).toEqual(['c.pdf done']);
});

it('also does the files that are added during the work', async () => {
  queue.add([pdf('a.pdf')]);
  queue.start(good);
  await settle();
  queue.add([pdf('late.pdf')]);
  jobs[0].finish(3);
  await settle();
  expect(states()).toEqual(['a.pdf done', 'late.pdf working']);
  jobs[1].finish(3);
  await settle();
  expect(states()).toEqual(['a.pdf done', 'late.pdf done']);
});

it('does finished files again only for another choice', async () => {
  queue.add([pdf('a.pdf')]);
  queue.start(good);
  await settle();
  jobs[0].finish(3);
  await settle();
  expect(needsWork(queue.snapshot().files[0], good)).toBe(false);
  expect(needsWork(queue.snapshot().files[0], strong)).toBe(true);
  queue.start(strong);
  await settle();
  expect(jobs[1].settings).toEqual(strong);
  expect(queue.snapshot().files[0].result).toBeUndefined();
});
