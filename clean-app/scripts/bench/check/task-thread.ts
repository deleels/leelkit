import { parentPort } from 'node:worker_threads';

const scope = {
  onmessage: null as ((event: { data: unknown }) => void) | null,
  postMessage: (message: unknown, transfer: ArrayBuffer[]) => parentPort!.postMessage(message, transfer)
};
Object.assign(globalThis, { self: scope });
await import('../../../src/workers/compress-task.worker');
parentPort!.on('message', (data) => scope.onmessage!({ data }));
