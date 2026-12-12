/// <reference lib="webworker" />
import { compressDocument } from '../engines/pdf-compress/engine';
import type { FromWorker, ToWorker } from '../engines/pdf-compress/protocol';

// Runs the compression engine off the main thread. pdf.js page rendering needs a
// canvas, so the worker asks the page to render the few images it cannot decode itself.

const scope = self as unknown as DedicatedWorkerGlobalScope;
const pendingRenders = new Map<number, (pages: Array<Uint8Array | null>) => void>();
let nextReq = 1;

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
