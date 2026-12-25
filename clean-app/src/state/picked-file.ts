import { useCallback, useState, useSyncExternalStore } from 'react';
import { setToolResult } from './tool-result';

let picked = 0;
const listeners = new Set<() => void>();

export const currentFile = (): number => picked;

export function startNewFile(): number {
  picked++;
  setToolResult(null);
  for (const l of listeners) l();
  return picked;
}

export function useFileNumber(): number {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    currentFile,
    currentFile
  );
}

function useHeld<T>(empty: T) {
  const file = useFileNumber();
  const [none] = useState(() => empty);
  const [held, setHeld] = useState({ file, value: empty });
  const setFor = useCallback((owner: number, value: T): boolean => {
    if (owner !== currentFile()) return false;
    setHeld({ file: owner, value });
    return true;
  }, []);
  return { file, value: held.file === file ? held.value : none, setFor };
}

export function useFileState<T>(empty: T): readonly [T, (value: T) => boolean] {
  const { file, value, setFor } = useHeld(empty);
  const set = useCallback((next: T) => setFor(file, next), [file, setFor]);
  return [value, set];
}

export function useFilePick() {
  const loading = useHeld(false);
  const error = useHeld<string | null>(null);
  const { file, setFor: setLoadingFor } = loading;
  const { setFor: setErrorFor } = error;

  const pick = useCallback(async <T,>(open: () => Promise<T>, show: (opened: T) => Promise<void> | void) => {
    const mine = startNewFile();
    setLoadingFor(mine, true);
    try {
      const opened = await open();
      if (mine === currentFile()) await show(opened);
    } catch (err) {
      setErrorFor(mine, err instanceof Error ? err.message : 'This file could not be opened.');
    } finally {
      setLoadingFor(mine, false);
    }
  }, [setLoadingFor, setErrorFor]);

  const setLoading = useCallback((next: boolean) => setLoadingFor(file, next), [file, setLoadingFor]);
  const setError = useCallback((next: string | null) => setErrorFor(file, next), [file, setErrorFor]);
  return { loading: loading.value, error: error.value, setLoading, setError, pick };
}
