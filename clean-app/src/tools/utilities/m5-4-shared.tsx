import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { useToolShell } from '../../components/shell/ToolShell';

export interface ExportSpec {
  content: string;
  filename: string;
  mime: string;
  isDataUrl?: boolean;
}

export function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsText(file);
  });
}

export function triggerDownload(spec: ExportSpec): void {
  const a = document.createElement('a');
  if (spec.isDataUrl) {
    a.href = spec.content;
    a.download = spec.filename;
    a.click();
    return;
  }
  const blob = new Blob([spec.content], { type: spec.mime });
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = spec.filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadSvgAsPng(
  svgString: string,
  filename: string,
  scale = 2
): Promise<void> {
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to rasterize SVG'));
      el.src = url;
    });
    const w = Math.max(1, (img.naturalWidth || 400) * scale);
    const h = Math.max(1, (img.naturalHeight || 160) * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const pngUrl = canvas.toDataURL('image/png');
    triggerDownload({ content: pngUrl, filename, mime: 'image/png', isDataUrl: true });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function useM54ShellSync(
  statusText: string,
  copyPayload: string,
  exportSpec: ExportSpec | null
) {
  const { setStatusText, setHeaderActions } = useToolShell();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyText = useCallback(async (text: string, key = 'main') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Clipboard API may be restricted in headless contexts
    }
  }, []);

  useEffect(() => {
    setStatusText(statusText);
  }, [statusText, setStatusText]);

  useEffect(() => {
    setHeaderActions(
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => void copyText(copyPayload, 'header')}
          disabled={!copyPayload}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          {copiedKey === 'header' ? (
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>{copiedKey === 'header' ? 'Copied' : 'Copy'}</span>
        </button>
        <button
          type="button"
          onClick={() => exportSpec && triggerDownload(exportSpec)}
          disabled={!exportSpec}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Export</span>
        </button>
      </div>
    );
    return () => setHeaderActions(null);
  }, [setHeaderActions, copyText, copyPayload, copiedKey, exportSpec]);

  return { copiedKey, copyText };
}
