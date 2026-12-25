import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import { startNewFile, useFilePick, useFileState } from '../../src/state/picked-file';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

async function show() {
  const seen = {} as { result: string; setResult: (value: string) => boolean } & ReturnType<typeof useFilePick>;
  const Probe = () => {
    const [result, setResult] = useFileState('none');
    Object.assign(seen, useFilePick(), { result, setResult });
    return null;
  };
  await act(async () => createRoot(document.createElement('div')).render(<Probe />));
  return seen;
}

it('drops a result, and a result that arrives after the next file was picked', async () => {
  const seen = await show();
  const setOld = seen.setResult;
  await act(async () => { setOld('old'); });
  expect(seen.result).toBe('old');
  await act(async () => { startNewFile(); });
  expect(seen.result).toBe('none');
  await act(async () => { expect(setOld('late')).toBe(false); });
  expect(seen.result).toBe('none');
});

it('shows only the file that was picked last, even when an earlier one opens or fails later', async () => {
  const seen = await show();
  const opened: string[] = [];
  let openSlow = (_: string) => {};
  let failSecond = (_: Error) => {};
  const slow = new Promise<string>((resolve) => { openSlow = resolve; });
  const failing = new Promise<string>((_, reject) => { failSecond = reject; });
  await act(async () => {
    void seen.pick(() => slow, (name) => void opened.push(name));
    void seen.pick(() => failing, (name) => void opened.push(name));
    await seen.pick(async () => 'last', (name) => void opened.push(name));
    openSlow('slow');
    failSecond(new Error('Too late'));
  });
  expect(opened).toEqual(['last']);
  expect(seen).toMatchObject({ error: null, loading: false });
});
