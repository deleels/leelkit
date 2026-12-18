/// <reference lib="webworker" />
import { browserCodecs } from '../engines/pdf-compress/browser-codecs';
import { setCodecLoader } from '../engines/pdf-compress/codecs';
import { compressDocument } from '../engines/pdf-compress/engine';
import type { FromWorker, ToWorker } from '../engines/pdf-compress/protocol';
import { createTaskPool, poolSize } from '../engines/pdf-compress/task-pool';
import { setTaskRunner } from '../engines/pdf-compress/task-runner';

// Runs the compression engine off the main thread. pdf.js page rendering needs a
// canvas, so the worker asks the page to render the few images it cannot decode itself.

const scope = self as unknown as DedicatedWorkerGlobalScope;
const pendingRenders = new Map<number, (pages: Array<Uint8Array | null>) => void>();
let nextReq = 1;

setCodecLoader(async () => browserCodecs());
// Browsers without nested workers keep the default and run every step in this worker.
if (typeof Worker !== 'undefined') {
  setTaskRunner(createTaskPool(poolSize(), () => new Worker(new URL('./compress-task.worker.ts', import.meta.url), { type: 'module', name: 'compress-task' })));
}

function post(msg: FromWorker, transfer: Transferable[] = []): void {
  scope.postMessage(msg, transfer);
}

scope.onmessage = async (event: MessageEvent<ToWorker>) => {
  const msg = event.data;
  if (msg.type === 'rendered') {
    pendingRenders.get(msg.reqId)?.(msg.pages);
    pendingRenders.delete(msg.reqId);
    return;
  }
  const { id, bytes, options } = msg;
  try {
    const result = await compressDocument(bytes, {
      ...options,
      onProgress: (stage, done, total) => post({ type: 'progress', id, stage, done, total }),
      pageRenderer: (pdf, quality) =>
        new Promise((resolve) => {
          const reqId = nextReq++;
          pendingRenders.set(reqId, resolve);
          post({ type: 'render', id, reqId, pdf, quality }, [pdf.buffer]);
        })
    });
    post({ type: 'done', id, result }, [result.bytes.buffer]);
  } catch (err) {
    post({ type: 'error', id, message: err instanceof Error ? err.message : String(err) });
  }
};
