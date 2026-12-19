/// <reference lib="webworker" />
import { browserCodecs } from '../engines/pdf-compress/browser-codecs';
import { setCodecLoader } from '../engines/pdf-compress/codecs';
import type { KernelMessage } from '../engines/pdf-compress/protocol';
import { packForPost, type TaskReply, type TaskRequest } from '../engines/pdf-compress/task-pool';
import { localTasks } from '../engines/pdf-compress/tasks';

// One member of the compression pool: runs one task at a time. The worker that owns the pool
// compiles the kernel once and sends it here.

const scope = self as unknown as DedicatedWorkerGlobalScope;
let gotKernel: (msg: KernelMessage) => void;
const kernel = new Promise<KernelMessage>((resolve) => { gotKernel = resolve; });
const codecs = browserCodecs(async () => {
  const msg = await kernel;
  if ('kernel' in msg) return msg.kernel;
  throw Object.assign(new Error(msg.kernelError.message), { name: msg.kernelError.name });
});
setCodecLoader(async () => codecs);
const tasks = localTasks();

scope.onmessage = async (event: MessageEvent<TaskRequest | KernelMessage>) => {
  if (!('method' in event.data)) { gotKernel(event.data); return; }
  const { method, args } = event.data;
  let reply: TaskReply;
  const transfers = new Set<ArrayBuffer>();
  try {
    const value = await (tasks[method] as (...a: unknown[]) => Promise<unknown>)(...args);
    reply = { ok: true, value: packForPost(value, transfers, true) };
  } catch (err) {
    reply = { ok: false, name: err instanceof Error ? err.name : 'Error', message: err instanceof Error ? err.message : String(err) };
  }
  scope.postMessage(reply, [...transfers]);
};
