import { useEffect, useRef, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { detectFileType } from './file-handoff';
import { setToolResult } from './tool-result';

interface Picking {
  file: number;
  list: number;
  reading: number;
  refusal: string | null;
}

let now: Picking = { file: 0, list: 0, reading: 0, refusal: null };
let lastAdded: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();
const change = (next: Partial<Picking>) => {
  now = { ...now, ...next };
  for (const l of listeners) l();
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const currentFile = (): number => now.file;
export const useFileNumber = (): number => useSyncExternalStore(subscribe, currentFile, currentFile);
export const usePicking = (): Picking => useSyncExternalStore(subscribe, () => now, () => now);
export const clearRefusal = () => change({ refusal: null });

export function startOver(): void {
  setToolResult(null);
  change({ file: now.file + 1, list: now.list + 1, reading: 0, refusal: null });
}

const refuse = (reason: string) => change({ refusal: [now.refusal, reason].filter(Boolean).join(' ') });

async function read<T>(isWanted: () => boolean, open: () => Promise<T>, show: (opened: T) => void): Promise<void> {
  if (!isWanted()) return;
  try {
    const opened = await open();
    if (isWanted()) flushSync(() => show(opened));
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'This file could not be opened.';
    if (isWanted()) refuse(reason);
  } finally {
    if (isWanted()) change({ reading: now.reading - 1 });
  }
}

export function openFile<T>(open: () => Promise<T>, show: (opened: T) => void): Promise<void> {
  startOver();
  change({ reading: 1 });
  const { file } = now;
  return read(() => now.file === file, open, show);
}

export function addToList<T>(open: () => Promise<T>, show: (opened: T) => void): Promise<void> {
  setToolResult(null);
  change({ file: now.file + 1, reading: now.reading + 1, refusal: now.reading > 0 ? now.refusal : null });
  const { list } = now;
  lastAdded = lastAdded.then(() => read(() => now.list === list, open, show));
  return lastAdded;
}

const KINDS = {
  PDF: { kinds: ['pdf'], wrong: 'It is not a PDF.' },
  image: { kinds: ['png', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'bmp', 'ico'], wrong: 'It is not an image that this browser can open.' }
};

async function reasonFor(file: File, kind: keyof typeof KINDS, problem: unknown): Promise<string> {
  if (problem instanceof Error && problem.name === 'LockedPdfError') return problem.message;
  const { kinds, wrong } = KINDS[kind];
  const found = await detectFileType(file).catch(() => null);
  return `Could not open "${file.name}". ${found && !kinds.includes(found.kind) ? wrong : 'The file is damaged.'}`;
}

export function addFilesToList<T>(files: File[], kind: keyof typeof KINDS, open: (file: File) => Promise<T>, show: (opened: T[]) => void): Promise<void> {
  return addToList(async () => {
    const opened: T[] = [];
    const reasons: string[] = [];
    for (const file of files) {
      try {
        opened.push(await open(file));
      } catch (problem) {
        reasons.push(await reasonFor(file, kind, problem));
      }
    }
    return { opened, reasons };
  }, ({ opened, reasons }) => {
    if (opened.length > 0) show(opened);
    if (reasons.length > 0) refuse(reasons.join(' '));
  });
}

export function useOnChange<T>(value: T | null | undefined, act: (value: T) => void): void {
  const latest = useRef(act);
  latest.current = act;
  const seen = useRef<T | null | undefined>(null);
  useEffect(() => {
    if (seen.current === value) return;
    let isWanted = true;
    queueMicrotask(() => {
      if (!isWanted) return;
      seen.current = value;
      if (value !== null && value !== undefined) latest.current(value);
    });
    return () => { isWanted = false; };
  }, [value]);
}

export function useCarriedFile(file: File | null | undefined, onTaken: (() => void) | undefined, take: (file: File) => void): void {
  useOnChange(file, (carried) => {
    take(carried);
    onTaken?.();
  });
}
