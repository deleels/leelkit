import { useEffect, useRef } from 'react';

type Receiver = (files: File[]) => void;

let receiver: Receiver | null = null;

export function givePageFiles(files: File[]): boolean {
  receiver?.(files);
  return receiver !== null;
}

export function usePageFiles(receive: Receiver): void {
  const latest = useRef(receive);
  useEffect(() => { latest.current = receive; });
  useEffect(() => {
    const mine: Receiver = (files) => latest.current(files);
    receiver = mine;
    return () => { if (receiver === mine) receiver = null; };
  }, []);
}
