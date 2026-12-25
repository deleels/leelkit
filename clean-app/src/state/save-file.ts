import { useCallback } from 'react';
import { currentFile, useFileNumber } from './picked-file';
import { setToolResult } from './tool-result';

const RELEASE_AFTER_MS = 10_000;

export function saveFile(data: Uint8Array | Blob, name: string, mime = data instanceof Blob ? data.type : 'application/pdf'): void {
  const blob = data instanceof Blob ? data : new Blob([new Uint8Array(data)], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), RELEASE_AFTER_MS);
}

export function useSaveAndOffer() {
  const file = useFileNumber();
  return useCallback((data: Uint8Array | Blob, name: string, mime = data instanceof Blob ? data.type : 'application/pdf') => {
    if (file === currentFile()) setToolResult({ name, bytes: data, mime });
    saveFile(data, name, mime);
  }, [file]);
}
