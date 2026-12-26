import type { CleanupOptions } from './cleanup';
import type { CompressLevel, EngineResult, EngineStage } from './engine';

export interface WorkerJobOptions {
  level: CompressLevel;
  dpi?: number;
  quality?: number;
  grayscale?: boolean;
  cleanup?: CleanupOptions;
}

export type ToWorker =
  | { type: 'compress'; id: number; bytes: Uint8Array; options: WorkerJobOptions }
  | { type: 'warm' }
  | { type: 'rendered'; reqId: number; pages: Array<Uint8Array | null> };

export type KernelMessage = { kernel: WebAssembly.Module } | { kernelError: { name: string; message: string } };

export type FromWorker =
  | { type: 'progress'; id: number; stage: EngineStage; done: number; total: number }
  | { type: 'render'; id: number; reqId: number; pdf: Uint8Array; quality: number }
  | { type: 'done'; id: number; result: EngineResult }
  | { type: 'error'; id: number; name: string; message: string };
