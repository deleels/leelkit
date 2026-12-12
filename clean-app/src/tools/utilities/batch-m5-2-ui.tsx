import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, Copy, Download } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import { useToolShell } from '../../components/shell/ToolShell';

const BatchM52UiA = lazy(() => import('./batch-m5-2-ui-a'));
const BatchM52UiB = lazy(() => import('./batch-m5-2-ui-b'));

export const M52_GROUP_A_SLUGS = new Set([
  'aspect-ratio',
  'bmi-calculator',
  'calorie-calculator',
  'pace-calculator',
  'percentage-calculator',
  'percentage-change',
  'proportion-calculator',
  'ratio-calculator',
  'scientific-calculator',
  'scientific-calculator-pro'
]);

export function readM52FileText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(typeof r.result === 'string' ? r.result : '');
    r.onerror = () => reject(r.error ?? new Error('Failed to read file'));
    r.readAsText(file);
  });
}

export function M52ErrorBox({ message }: { message: string }) {
  return (
    <div role="alert" className="p-3 bg-[var(--accent-danger)] text-[#111111] jk-surface flex items-center gap-2 text-xs font-bold">
      <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

export function useM52HeaderActions(slug: string, copyText: string, exportObj: unknown, status: string) {
  const { setStatusText, setHeaderActions } = useToolShell();
  const [copied, setCopied] = useState(false);

  useEffect(() => { setCopied(false); }, [slug]);
  useEffect(() => { setStatusText(status); }, [status, setStatusText]);

  const handleCopy = useCallback(async () => {
    if (!copyText) return;
    try { await navigator.clipboard.writeText(copyText); setCopied(true); window.setTimeout(() => setCopied(false), 1400); } catch { /* noop */ }
  }, [copyText]);

  const handleExport = useCallback(() => {
    if (!exportObj) return;
    const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [exportObj, slug]);

  useEffect(() => {
    setHeaderActions(
      <div className="flex items-center gap-1.5">
        <button type="button" onClick={() => void handleCopy()} disabled={!copyText} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45" style={{ borderRadius: 'var(--radius-sm)' }}>
          {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
        <button type="button" onClick={handleExport} disabled={!exportObj} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45" style={{ borderRadius: 'var(--radius-sm)' }}>
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Export</span>
        </button>
      </div>
    );
    return () => setHeaderActions(null);
  }, [setHeaderActions, handleCopy, copyText, copied, handleExport, exportObj]);
}

export default function BatchM52Ui(props: ToolComponentProps) {
  const isGroupA = M52_GROUP_A_SLUGS.has(props.tool.slug);
  return (
    <Suspense fallback={<div className="p-6 jk-surface font-mono-jk text-xs">Loading calculator...</div>}>
      {isGroupA ? <BatchM52UiA {...props} /> : <BatchM52UiB {...props} />}
    </Suspense>
  );
}
