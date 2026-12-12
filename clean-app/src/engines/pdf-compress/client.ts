import type { EngineResult, EngineStage } from './engine';
import type { PageRenderer } from './images';
import type { FromWorker, ToWorker, WorkerJobOptions } from './protocol';

// Page-side entry to the compression engine. It runs the engine in a Web Worker
// when the platform has one, and in the calling thread otherwise (tests, Node).

export interface RunOptions {
  pageRenderer?: PageRenderer;
  onProgress?: (stage: EngineStage, done: number, total: number) => void;
}

let jobId = 1;

export async function runCompression(bytes: Uint8Array, options: WorkerJobOptions, run: RunOptions = {}): Promise<EngineResult> {
  if (typeof Worker === 'undefined' || typeof window === 'undefined' || import.meta.env?.MODE === 'test') {
    const { compressDocument } = await import('./engine');
    return compressDocument(bytes, { ...options, pageRenderer: run.pageRenderer, onProgress: run.onProgress });
  }
  const worker = new Worker(new URL('../../workers/compress.worker.ts', import.meta.url), { type: 'module', name: 'compress' });
  const id = jobId++;
  try {
    return await new Promise<EngineResult>((resolve, reject) => {
      worker.onerror = (e) => reject(new Error(e.message || 'The compression worker failed to start.'));
      worker.onmessage = async (event: MessageEvent<FromWorker>) => {
        const msg = event.data;
        if (msg.id !== id) return;
        if (msg.type === 'progress') run.onProgress?.(msg.stage, msg.done, msg.total);
        else if (msg.type === 'done') resolve(msg.result);
        else if (msg.type === 'error') reject(new Error(msg.message));
        else if (msg.type === 'render') {
          let pages: Array<Uint8Array | null> = [];
          try { pages = run.pageRenderer ? await run.pageRenderer(msg.pdf, msg.quality) : []; } catch { pages = []; }
          const reply: ToWorker = { type: 'rendered', reqId: msg.reqId, pages };
          worker.postMessage(reply, pages.filter((p): p is Uint8Array => !!p).map((p) => p.buffer));
        }
      };
      // The input is copied so the caller keeps its bytes for the before/after comparison.
      const copy = bytes.slice();
      const job: ToWorker = { type: 'compress', id, bytes: copy, options };
      worker.postMessage(job, [copy.buffer]);
    });
  } finally {
    worker.terminate();
  }
}
