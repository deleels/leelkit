import type { EngineResult, EngineStage } from './engine';
import type { PageRenderer } from './images';
import type { FromWorker, ToWorker, WorkerJobOptions } from './protocol';

export interface RunOptions {
  pageRenderer?: PageRenderer;
  onProgress?: (stage: EngineStage, done: number, total: number) => void;
}

let jobId = 1;

const KEEP_MS = 60_000;
let spare: { worker: Worker; timer: ReturnType<typeof setTimeout> } | null = null;

const inWorker = () => typeof Worker !== 'undefined' && typeof window !== 'undefined' && import.meta.env?.MODE !== 'test';

function takeWorker(): Worker {
  if (!spare) return new Worker(new URL('../../workers/compress.worker.ts', import.meta.url), { type: 'module', name: 'compress' });
  clearTimeout(spare.timer);
  const { worker } = spare;
  spare = null;
  return worker;
}

function keepWorker(worker: Worker): void {
  if (spare) { worker.terminate(); return; }
  worker.onmessage = null;
  const drop = () => {
    if (spare?.worker !== worker) return;
    clearTimeout(spare.timer);
    spare = null;
    worker.terminate();
  };
  worker.onerror = drop;
  spare = { worker, timer: setTimeout(drop, KEEP_MS) };
}

export function warmCompression(): void {
  if (!inWorker() || spare) return;
  try {
    const worker = takeWorker();
    worker.postMessage({ type: 'warm' } satisfies ToWorker);
    keepWorker(worker);
  } catch {  }
}

export async function runCompression(bytes: Uint8Array, options: WorkerJobOptions, run: RunOptions = {}): Promise<EngineResult> {
  if (!inWorker()) {
    const { compressDocument } = await import('./engine');
    return compressDocument(bytes, { ...options, pageRenderer: run.pageRenderer, onProgress: run.onProgress });
  }
  const worker = takeWorker();
  const id = jobId++;
  try {
    const result = await new Promise<EngineResult>((resolve, reject) => {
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
      const copy = bytes.slice();
      const job: ToWorker = { type: 'compress', id, bytes: copy, options };
      worker.postMessage(job, [copy.buffer]);
    });
    keepWorker(worker);
    return result;
  } catch (err) {
    worker.terminate();
    throw err;
  }
}
