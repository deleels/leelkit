import { useState, type ReactNode } from 'react';
import { AlertTriangle, Check, Copy, Download, Eye, EyeOff, Info } from 'lucide-react';
import type { EntropyReport } from '../../engines/security-crypto';

export const SM_RADIUS = { borderRadius: 'var(--radius-sm)' } as const;

export function downloadTextFile(
  filename: string,
  content: string,
  mime = 'text/plain;charset=utf-8'
): void {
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

export function downloadBinaryFile(
  filename: string,
  bytes: Uint8Array,
  mime = 'application/octet-stream'
): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mime });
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

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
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
      {copied ? (
        <Check className="w-3.5 h-3.5" aria-hidden="true" />
      ) : (
        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
      )}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
}

export function DownloadTextBtn({
  filename,
  content,
  label = 'Download',
  mime = 'text/plain;charset=utf-8'
}: {
  filename: string;
  content: string;
  label?: string;
  mime?: string;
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

export function NoticeBanner({
  title = 'Notice',
  message,
  bg = 'bg-[var(--accent-primary)]'
}: {
  title?: string;
  message: string;
  bg?: string;
}) {
  return (
    <div
      role="status"
      className={`p-3.5 ${bg} text-[#111111] jk-surface flex items-start gap-2.5`}
    >
      <Info className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="space-y-0.5 min-w-0">
        <div className="text-xs font-extrabold uppercase">{title}</div>
        <div className="font-mono-jk text-xs break-words">{message}</div>
      </div>
    </div>
  );
}

export function PasswordInput({
  id,
  value,
  onChange,
  placeholder = 'Enter strong passphrase...',
  ariaLabel
}: {
  id?: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  ariaLabel: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative flex items-center flex-1 min-w-[200px]">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        className="jk-input py-1.5 pe-9 font-mono-jk text-xs"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className="absolute inset-e-2 p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
      >
        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}

export function EntropyMeter({ report }: { report: EntropyReport }) {
  const badgeColor =
    report.strength === 'Maximum' || report.strength === 'Very Strong'
      ? 'bg-[var(--accent-success)]'
      : report.strength === 'Strong'
        ? 'bg-[var(--accent-primary)]'
        : report.strength === 'Fair'
          ? 'bg-[var(--accent-orange)]'
          : 'bg-[var(--accent-danger)]';

  return (
    <div
      data-testid="entropy-meter"
      className="flex flex-wrap items-center gap-2 font-mono-jk text-xs"
    >
      <span className={`jk-pill ${badgeColor} text-[#111111]`}>
        {report.bits} bits · {report.strength}
      </span>
      <span className="text-[var(--ink-muted)]">Brute-force: {report.crackEstimate}</span>
    </div>
  );
}
