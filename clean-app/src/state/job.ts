import { useCallback, useEffect, useRef, useState } from 'react';
import { clearRefusal, currentFile, useFileNumber } from './picked-file';

export interface Step {
  isCurrent: () => boolean;
  report: (progress: string) => void;
}

interface Work<T> {
  busy: boolean;
  progress: string;
  result: T | null;
  error: string | null;
}

type Make<T> = (step: Step) => Promise<T>;

const IDLE = { busy: false, progress: '', result: null, error: null };

function useWork<T>(source: unknown, settings: readonly unknown[]) {
  const inputs = [useFileNumber(), source, ...settings];
  const latest = useRef(inputs);
  if (inputs.some((value, at) => !Object.is(value, latest.current[at]))) latest.current = inputs;
  const mine = latest.current;
  const [held, setHeld] = useState<{ inputs: unknown[]; work: Work<T> }>({ inputs: mine, work: IDLE });
  const [made, setMade] = useState<{ source: unknown; result: T } | null>(null);

  const start = useCallback(async (make: Make<T>, done?: (result: T) => void) => {
    const isCurrent = () => mine === latest.current && mine[0] === currentFile();
    const show = (work: Partial<Work<T>>) => { if (isCurrent()) setHeld({ inputs: mine, work: { ...IDLE, ...work } }); };
    show({ busy: true });
    try {
      const result = await make({ isCurrent, report: (progress) => show({ busy: true, progress }) });
      if (!isCurrent()) return;
      show({ result });
      setMade({ source: mine[1], result });
      done?.(result);
    } catch (err) {
      show({ error: err instanceof Error ? err.message : 'This did not work. Try again.' });
    }
  }, [mine]);

  const work: Work<T> = held.inputs === mine ? held.work : IDLE;
  return { ...work, last: made?.source === source ? made?.result ?? null : null, start };
}

export function useJob<T>(source: unknown, settings: readonly unknown[]) {
  const { start, ...work } = useWork<T>(source, settings);
  const run = useCallback((make: Make<T>, done?: (result: T) => void) => {
    clearRefusal();
    return start(make, done);
  }, [start]);
  return { ...work, start, run };
}

export function useAutoJob<T>(isReady: boolean, source: unknown, settings: readonly unknown[], make: Make<T>, done?: (result: T) => void) {
  const { start, ...work } = useWork<T>(source, settings);
  const latest = useRef({ make, done });
  latest.current = { make, done };
  const again = useCallback(() => start(latest.current.make, latest.current.done), [start]);
  useEffect(() => {
    if (isReady) void again();
  }, [isReady, again]);
  return { ...work, again };
}
