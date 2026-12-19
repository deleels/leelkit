/// <reference lib="webworker" />
import { browserCodecs, loadKernelModule } from '../engines/pdf-compress/browser-codecs';
import { setCodecLoader } from '../engines/pdf-compress/codecs';
import { compressDocument } from '../engines/pdf-compress/engine';
import type { FromWorker, KernelMessage, ToWorker } from '../engines/pdf-compress/protocol';
import { createTaskPool, poolSize } from '../engines/pdf-compress/task-pool';
import { setTaskRunner } from '../engines/pdf-compress/task-runner';

// Runs the compression engine off the main thread. pdf.js page rendering needs a
// canvas, so the worker asks the page to render the few images it cannot decode itself.

const scope = self as unknown as DedicatedWorkerGlobalScope;
const pendingRenders = new Map<number, (pages: Array<Uint8Array | null>) => void>();
let nextReq = 1;

const codecs = browserCodecs();
setCodecLoader(async () => codecs);

/** Sends the compiled kernel to a pool worker, which waits for it before its first job that needs it. */
function startTaskWorker(): Worker {
  const worker = new Worker(new URL('./compress-task.worker.ts', import.meta.url), { type: 'module', name: 'compress-task' });
  const send = (msg: KernelMessage) => worker.postMessage(msg);
  loadKernelModule().then(
    (kernel) => send({ kernel }),
    (err: Error) => send({ kernelError: { name: err.name, message: err.message } })
  );
  return worker;
}

// Browsers without nested workers keep the default and run every step in this worker.
const pool = typeof Worker === 'undefined' ? null : createTaskPool(poolSize(), startTaskWorker);
if (pool) setTaskRunner(pool);

function post(msg: FromWorker, transfer: Transferable[] = []): void {
  scope.postMessage(msg, transfer);
}

scope.onmessage = async (event: MessageEvent<ToWorker>) => {
  const msg = event.data;
  if (msg.type === 'warm') {
    pool?.warm();
    codecs.harfbuzz().catch(() => {});
    return;
  }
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
