import { useCallback, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  downloadBlob(filename, blob);
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function rasterizeSvgToPngBlob(
  safeSvg: string,
  width: number,
  height: number,
  bgHex: string | null = null
): Promise<Blob> {
  const svgBlob = new Blob([safeSvg], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode SVG for PNG export.'));
      el.src = svgUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    if (bgHex) {
      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('PNG export failed.'));
      }, 'image/png');
    });
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

export function CopyButton({ text, label = 'Copy CSS' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }, [text]);

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
      style={{ borderRadius: 'var(--radius-sm)' }}
    >
      {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
      <span>{copied ? 'Copied!' : label}</span>
    </button>
  );
}

export function ActionButton({
  label,
  onClick,
  accent = 'var(--surface)'
}: {
  label: string;
  onClick: () => void;
  accent?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold jk-tactile-sm cursor-pointer"
      style={{
        backgroundColor: accent,
        color: accent === 'var(--surface)' ? 'var(--ink)' : '#111111',
        borderRadius: 'var(--radius-sm)'
      }}
    >
      <Download className="w-3.5 h-3.5" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

export function CodeOutputPanel({
  title = 'Generated Output',
  code,
  copyLabel = 'Copy Code',
  testId = 'm71-output',
  extraActions
}: {
  title?: string;
  code: string;
  copyLabel?: string;
  testId?: string;
  extraActions?: React.ReactNode;
}) {
  return (
    <div className="jk-surface p-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono-jk text-xs font-extrabold uppercase tracking-wider text-[var(--ink-muted)]">
          {title}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {extraActions}
          <CopyButton text={code} label={copyLabel} />
        </div>
      </div>
      <pre
        data-testid={testId}
        className="p-3 bg-[var(--bg-subtle)] font-mono-jk text-xs overflow-x-auto whitespace-pre-wrap break-all m-0"
        style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
      >
        {code}
      </pre>
    </div>
  );
}

export function SliderField({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (val: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <div className="flex items-center justify-between text-xs font-bold">
        <span>{label}</span>
        <span className="font-mono-jk text-[var(--ink-muted)]">
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full accent-[#5b7cfa] cursor-pointer"
      />
    </label>
  );
}

export function ColorPickerField({
  label,
  value,
  onChange
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  const safeHex = /^#[0-9a-f]{6}$/i.test(value.trim()) ? value.trim() : '#5b7cfa';
  return (
    <label className="block space-y-1">
      <span className="block text-xs font-bold">{label}</span>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label} picker`}
          value={safeHex}
          onChange={(e) => onChange(e.target.value)}
          className="w-10 h-9 p-0.5 bg-[var(--surface)] cursor-pointer shrink-0"
          style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}
        />
        <input
          type="text"
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="jk-input font-mono-jk text-xs"
        />
      </div>
    </label>
  );
}
