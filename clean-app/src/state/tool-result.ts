import { useEffect, useSyncExternalStore } from 'react';

/** The file a tool has just made, which the tool page offers to open in another tool. */
export interface ToolResult { name: string; bytes: Uint8Array | Blob; mime: string }

let current: ToolResult | null = null;
const listeners = new Set<() => void>();

export function setToolResult(next: ToolResult | null): void {
  if (current === next) return;
  current = next;
  for (const l of listeners) l();
}

export function toFile(result: ToolResult): File {
  const part = result.bytes instanceof Blob ? result.bytes : new Uint8Array(result.bytes);
  return new File([part], result.name, { type: result.mime });
}

export function useToolResult(): ToolResult | null {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => current,
    () => current
  );
}

/** Offers a result while the tool shows it. */
export function useOfferResult(bytes: Uint8Array | null | undefined, name: string, mime: string): void {
  useEffect(() => {
    if (!bytes) return;
    const mine: ToolResult = { name, bytes, mime };
    setToolResult(mine);
    return () => { if (current === mine) setToolResult(null); };
  }, [bytes, name, mime]);
}
