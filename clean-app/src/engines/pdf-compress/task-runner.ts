import { localTasks, type ImageTasks } from './tasks';

// Where the engine's heavy steps run: in place by default, or in the worker pool that
// compress.worker.ts installs.

export interface TaskRunner {
  tasks: ImageTasks;
  /** Images worth working on at once. */
  concurrency: number;
}

let runner: TaskRunner = { tasks: localTasks(), concurrency: 1 };

export function setTaskRunner(next: TaskRunner): void {
  runner = next;
}

export const getTaskRunner = (): TaskRunner => runner;
