import type { CleanupOptions } from './cleanup';
import type { CompressLevel, EngineResult, EngineStage } from './engine';

// Messages between the page and the compression worker.

export interface WorkerJobOptions {
  level: CompressLevel;
  dpi?: number;
  quality?: number;
  grayscale?: boolean;
  cleanup?: CleanupOptions;
}

export type ToWorker =
  | { type: 'compress'; id: number; bytes: Uint8Array; options: WorkerJobOptions }
  /** Starts the workers and loads the codecs, so the first job does not wait for them. */
  | { type: 'warm' }
  | { type: 'rendered'; reqId: number; pages: Array<Uint8Array | null> };

/** First message to a pool worker: the compiled kernel, or why it could not be loaded. */
export type KernelMessage = { kernel: WebAssembly.Module } | { kernelError: { name: string; message: string } };

export type FromWorker =
  | { type: 'progress'; id: number; stage: EngineStage; done: number; total: number }
  | { type: 'render'; id: number; reqId: number; pdf: Uint8Array; quality: number }
  | { type: 'done'; id: number; result: EngineResult }
  | { type: 'error'; id: number; message: string };
