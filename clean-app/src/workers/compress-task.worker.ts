/// <reference lib="webworker" />
import { browserCodecs } from '../engines/pdf-compress/browser-codecs';
import { setCodecLoader } from '../engines/pdf-compress/codecs';
import { packForPost, type TaskReply, type TaskRequest } from '../engines/pdf-compress/task-pool';
import { localTasks } from '../engines/pdf-compress/tasks';

// One member of the compression pool: runs one image task at a time.

const scope = self as unknown as DedicatedWorkerGlobalScope;
setCodecLoader(async () => browserCodecs());
const tasks = localTasks();

scope.onmessage = async (event: MessageEvent<TaskRequest>) => {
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
