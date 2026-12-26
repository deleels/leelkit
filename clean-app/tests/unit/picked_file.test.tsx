import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import { addToList, openFile, startOver, usePicking } from '../../src/state/picked-file';
import { useAutoJob, useJob } from '../../src/state/job';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

async function show<T>(useSeen: () => T) {
  const seen = {} as { now: T; redraw: () => Promise<void> };
  const Probe = () => {
    seen.now = useSeen();
    return null;
  };
  const root = createRoot(document.createElement('div'));
  seen.redraw = () => act(async () => root.render(<Probe />));
  await seen.redraw();
  return seen;
}

function waiting<T>() {
  let resolve = (_: T) => {};
  let reject = (_: Error) => {};
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

it('shows only the file that was picked last, even when an earlier one opens or fails later', async () => {
  const seen = await show(usePicking);
  const opened: string[] = [];
  const slow = waiting<string>();
  const failing = waiting<string>();
  await act(async () => {
    void openFile(() => slow.promise, (name) => void opened.push(name));
    void openFile(() => failing.promise, (name) => void opened.push(name));
    await openFile(async () => 'last', (name) => void opened.push(name));
    slow.resolve('slow');
    failing.reject(new Error('Too late'));
  });
  expect(opened).toEqual(['last']);
  expect(seen.now).toMatchObject({ refusal: null, reading: 0 });
});

it('adds every pick to a list in the order of the picks, and names the one that failed', async () => {
  const seen = await show(usePicking);
  const added: string[] = [];
  const slow = waiting<string>();
  await act(async () => {
    void addToList(() => slow.promise, (name) => void added.push(name));
    void addToList(async () => { throw new Error('Could not open: b.'); }, () => undefined);
    void addToList(async () => 'c', (name) => void added.push(name));
  });
  expect(seen.now.reading).toBe(3);
  await act(async () => slow.resolve('a'));
  expect(added).toEqual(['a', 'c']);
  expect(seen.now).toMatchObject({ refusal: 'Could not open: b.', reading: 0 });
});

it('drops the picks of a list that was cleared', async () => {
  const seen = await show(usePicking);
  const added: string[] = [];
  const slow = waiting<string>();
  await act(async () => {
    void addToList(() => slow.promise, (name) => void added.push(name));
  });
  await act(async () => startOver());
  await act(async () => {
    slow.resolve('a');
    await addToList(async () => 'b', (name) => void added.push(name));
  });
  expect(added).toEqual(['b']);
  expect(seen.now.reading).toBe(0);
});

it('refuses a result when the file, the source or a setting changed while the job worked, and removes a finished one', async () => {
  const inputs = { source: 'a', setting: 1 };
  const seen = await show(() => useJob<string>(inputs.source, [inputs.setting]));
  const changes = [
    async () => { inputs.setting++; await seen.redraw(); },
    async () => { inputs.source += 'a'; await seen.redraw(); },
    async () => act(async () => startOver())
  ];
  for (const change of changes) {
    const late = waiting<string>();
    const done: string[] = [];
    await act(async () => void seen.now.run(() => late.promise, (name) => void done.push(name)));
    expect(seen.now.busy).toBe(true);
    await change();
    expect(seen.now.busy).toBe(false);
    await act(async () => late.resolve('late'));
    expect(seen.now.result).toBeNull();
    expect(done).toEqual([]);
    await act(async () => seen.now.run(async () => 'made'));
    expect(seen.now.result).toBe('made');
    await change();
    expect(seen.now.result).toBeNull();
  }
});

it('makes a new result by itself after a change and keeps the last picture of the same file only', async () => {
  const inputs = { source: 'a', setting: 1 };
  const jobs: Array<ReturnType<typeof waiting<string>>> = [];
  const seen = await show(() => useAutoJob<string>(true, inputs.source, [inputs.setting], () => {
    jobs.push(waiting<string>());
    return jobs.at(-1)!.promise;
  }));
  await act(async () => jobs[0].resolve('first'));
  expect(seen.now).toMatchObject({ result: 'first', last: 'first' });
  inputs.setting = 2;
  await seen.redraw();
  expect(seen.now).toMatchObject({ result: null, last: 'first', busy: true });
  inputs.source = 'b';
  await seen.redraw();
  expect(seen.now).toMatchObject({ result: null, last: null });
  await act(async () => { jobs[1].resolve('late'); jobs[2].resolve('second'); });
  expect(seen.now).toMatchObject({ result: 'second', last: 'second' });
});
