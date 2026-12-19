import type { TaskRunner } from './task-runner';
import { localTasks, type ImageTasks } from './tasks';

// Runs ImageTasks in a pool of workers. Workers start when there is work for them. When one
// cannot start or crashes, its job runs in place and the pool goes on without it.

type Method = keyof ImageTasks;
export type TaskRequest = { method: Method; args: unknown[] };
export type TaskReply = { ok: true; value: unknown } | { ok: false; name: string; message: string };

/**
 * Copies typed arrays that are views into a larger buffer (posting one would copy the whole
 * buffer) and collects the buffers that are safe to transfer: the copies, and with
 * `transferAll` every buffer.
 */
export function packForPost(value: unknown, transfers: Set<ArrayBuffer>, transferAll: boolean): unknown {
  if (value instanceof Uint8Array) {
    const view = value.byteLength !== value.buffer.byteLength;
    const out = view ? value.slice() : value;
    if (view || transferAll) transfers.add(out.buffer as ArrayBuffer);
    return out;
  }
  if (Array.isArray(value)) return value.map((v) => packForPost(v, transfers, transferAll));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, packForPost(v, transfers, transferAll)]));
  return value;
}

interface Job extends TaskRequest {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
}

/** Leaves a core for the page, and stays small where memory is short. */
export function poolSize(): number {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = (nav.hardwareConcurrency || 2) - 1;
  return Math.max(1, Math.min(cores, (nav.deviceMemory ?? 8) <= 4 ? 2 : 8));
}

/** `warm` starts the workers before there is work for them. */
export function createTaskPool(size: number, spawn: () => Worker): TaskRunner & { warm(): void } {
  const local = localTasks();
  const queue: Job[] = [];
  const idle: Worker[] = [];
  let alive = 0;
  let broken = false;

  const runLocal = (job: Job) => {
    const fn = local[job.method] as (...args: unknown[]) => Promise<unknown>;
    fn(...job.args).then(job.resolve, job.reject);
  };

  const pump = () => {
    while (queue.length) {
      let worker = idle.pop();
      if (!worker && !broken && alive < size) {
        try { worker = spawn(); alive++; } catch { broken = true; }
      }
      if (!worker) {
        if (alive === 0) { runLocal(queue.shift()!); continue; }
        return;
      }
      start(worker, queue.shift()!);
    }
  };

  const start = (worker: Worker, job: Job) => {
    worker.onmessage = (event: MessageEvent<TaskReply>) => {
      const reply = event.data;
      if (reply.ok) job.resolve(reply.value); else job.reject(Object.assign(new Error(reply.message), { name: reply.name }));
      idle.push(worker);
      pump();
    };
    worker.onerror = () => {
      worker.terminate();
      alive--;
      broken = true;
      runLocal(job);
      pump();
    };
    const transfers = new Set<ArrayBuffer>();
    const args = packForPost(job.args, transfers, false) as unknown[];
    worker.postMessage({ method: job.method, args } satisfies TaskRequest, [...transfers]);
  };

  const call = (method: Method) => (...args: unknown[]) =>
    new Promise<unknown>((resolve, reject) => { queue.push({ method, args, resolve, reject }); pump(); });

  const tasks = Object.fromEntries((Object.keys(local) as Method[]).map((m) => [m, call(m)])) as unknown as ImageTasks;
  const warm = () => {
    while (!broken && alive < size) {
      try { idle.push(spawn()); alive++; } catch { broken = true; }
    }
  };
  return { tasks, concurrency: size, warm };
}
