import { readFileSync, writeFileSync } from 'node:fs';
import { Worker as Thread, type TransferListItem } from 'node:worker_threads';
import * as canvas from '@napi-rs/canvas';
import { createTaskPool } from '../../../src/engines/pdf-compress/task-pool';
import { setTaskRunner } from '../../../src/engines/pdf-compress/task-runner';
import { compressPdf } from '../../../src/engines/pdf-inspect-crypto';
import { installNodeCodecs, nodeKernelModule } from '../node-codecs';

const PRESETS = { lossless: 'lossless', recommended: 'ebook', strong: 'screen' } as const;
const { ImageData, Path2D, DOMMatrix } = canvas;
Object.assign(globalThis, { ImageData, Path2D, DOMMatrix, document: { createElement: () => canvas.createCanvas(1, 1) } });

const [input, output, ...levels] = process.argv.slice(2);
const kernel = nodeKernelModule();
let stopped = '';

function startThread(): Worker {
  const thread = new Thread(new URL('./task-thread.mjs', import.meta.url));
  const worker = {
    onmessage: null as ((event: { data: unknown }) => void) | null,
    onerror: null as (() => void) | null,
    postMessage: (message: unknown, transfer: TransferListItem[]) => thread.postMessage(message, transfer),
    terminate: () => void thread.terminate()
  };
  thread.on('message', (data) => worker.onmessage?.({ data }));
  thread.on('error', (err) => { stopped = String(err); worker.onerror?.(); });
  thread.postMessage({ kernel });
  return worker as unknown as Worker;
}

installNodeCodecs();
setTaskRunner(createTaskPool(2, startThread));

const replies: Record<string, { refused?: string; bytes?: number }> = {};
for (const level of levels) {
  try {
    const { bytes } = await compressPdf(new Uint8Array(readFileSync(input)), PRESETS[level as keyof typeof PRESETS]);
    writeFileSync(`${output}.${level}.pdf`, bytes);
    replies[level] = { bytes: bytes.length };
  } catch (err) {
    replies[level] = { refused: err instanceof Error ? err.message : String(err) };
  }
}
if (stopped) throw new Error(`A compression worker stopped: ${stopped}`);
process.stdout.write(`\n${JSON.stringify(replies)}`, () => process.exit(0));
