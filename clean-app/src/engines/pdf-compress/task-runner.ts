import { localTasks, type ImageTasks } from './tasks';

export interface TaskRunner {
  tasks: ImageTasks;
  concurrency: number;
}

let runner: TaskRunner = { tasks: localTasks(), concurrency: 1 };

export function setTaskRunner(next: TaskRunner): void {
  runner = next;
}

export const getTaskRunner = (): TaskRunner => runner;
