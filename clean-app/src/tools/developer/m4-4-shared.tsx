import { useState, type ReactNode } from 'react';
import { AlertTriangle, Check, Copy, Download } from 'lucide-react';

export const SM_RADIUS = { borderRadius: 'var(--radius-sm)' } as const;

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsText(file);
  });
}

export function readFileBytes(file: File): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === 'function') {
    return file.arrayBuffer().then((buf) => new Uint8Array(buf));
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) resolve(new Uint8Array(reader.result));
      else resolve(new Uint8Array());
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsArrayBuffer(file);
  });
}

export function CopyButton({
  text,
  label = 'Copy',
  className = ''
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!text) return;
    try {
      await navigator.clipboard?.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      disabled={!text}
      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45 ${className}`}
      style={SM_RADIUS}
    >
      {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
}

export function DownloadButton({
  filename,
  content,
  mime = 'text/plain;charset=utf-8',
  label = 'Download'
}: {
  filename: string;
  content: string;
  mime?: string;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => content && downloadTextFile(filename, content, mime)}
      disabled={!content}
      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
      style={SM_RADIUS}
    >
      <Download className="w-3.5 h-3.5" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

export function ActionBtn({
  onClick,
  disabled,
  bg = 'bg-[var(--surface)]',
  children
}: {
  onClick: () => void;
  disabled?: boolean;
  bg?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold ${bg} ${
        bg !== 'bg-[var(--surface)]' ? 'text-[#111111]' : ''
      } jk-tactile-sm cursor-pointer disabled:opacity-45`}
      style={SM_RADIUS}
    >
      {children}
    </button>
  );
}

export function ErrorBanner({ title = 'Error', message }: { title?: string; message: string }) {
  return (
    <div
      role="alert"
      className="p-3.5 bg-[var(--accent-danger)] text-[#111111] jk-surface flex items-start gap-2.5"
    >
      <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="space-y-0.5 min-w-0">
        <div className="text-xs font-extrabold uppercase">{title}</div>
        <div className="font-mono-jk text-xs break-words">{message}</div>
      </div>
    </div>
  );
}
