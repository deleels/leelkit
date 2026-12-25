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

export function saveAndOffer(data: Uint8Array | Blob, name: string, mime = data instanceof Blob ? data.type : 'application/pdf'): void {
  setToolResult({ name, bytes: data, mime });
  saveFile(data, name, mime);
}
