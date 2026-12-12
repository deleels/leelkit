import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, Copy, Download, FileSearch, Play } from 'lucide-react';
import { inspectFileDetails, type FileInspectorReport } from '../../engines/zip-binary-engine';
import { useToolShell } from '../../components/shell/ToolShell';

function createSamplePdfFile(): File {
  const bytes = new TextEncoder().encode('%PDF-1.7\n%âãÏÓ\n1 0 obj\n<< /Type /Catalog >>\nendobj\n');
  return new File([bytes], 'sample.pdf', { type: 'application/pdf' });
}

export function FileInspectorTool({ initialFile, onClearInitialFile }: { initialFile?: File | null; onClearInitialFile?: () => void }) {
  const { setStatusText } = useToolShell();
  const fileRef = useRef<HTMLInputElement>(null);
  const [report, setReport] = useState<FileInspectorReport | null>(null);
  const [copied, setCopied] = useState(false);

  const runInspect = useCallback(async (target: File) => {
    const res = await inspectFileDetails(target);
    setReport(res);
    setStatusText(`Inspected ${res.name} · ${res.sizeFormatted} · Entropy ${res.entropyBitsPerByte} bits/byte`);
  }, [setStatusText]);

  useEffect(() => {
    if (!initialFile) return;
    void runInspect(initialFile).then(() => onClearInitialFile?.());
  }, [initialFile, runInspect, onClearInitialFile]);

  const copySha = async () => {
    if (!report) return;
    await navigator.clipboard?.writeText(report.sha256).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const downloadJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.name}-inspection.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      <input
        ref={fileRef}
        type="file"
        aria-label="Upload file to inspect"
        className="sr-only"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) void runInspect(picked);
          e.target.value = '';
        }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FileSearch className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Inspect File</span>
        </button>

        <button
          type="button"
          onClick={() => void runInspect(createSamplePdfFile())}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Load Sample</span>
        </button>

        {report && (
          <button
            type="button"
            onClick={downloadJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer ms-auto"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export JSON</span>
          </button>
        )}
      </div>

      {report ? (
        <div data-testid="file-inspector-report" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 jk-surface space-y-2.5">
            <h2 className="font-mono-jk text-xs font-extrabold uppercase pb-2" style={{ borderBlockEnd: 'var(--border)' }}>File Summary</h2>
            <dl className="grid grid-cols-2 gap-2 text-xs font-mono-jk">
              <dt className="text-[var(--ink-muted)]">Filename</dt><dd className="font-bold text-end break-all">{report.name}</dd>
              <dt className="text-[var(--ink-muted)]">Size</dt><dd className="font-bold text-end">{report.sizeFormatted} ({report.size} B)</dd>
              <dt className="text-[var(--ink-muted)]">Declared MIME</dt><dd className="font-bold text-end">{report.declaredMime}</dd>
              <dt className="text-[var(--ink-muted)]">Detected Type</dt><dd className="font-bold text-end">{report.magic.formatName}</dd>
              <dt className="text-[var(--ink-muted)]">Modified</dt><dd className="font-bold text-end">{report.lastModifiedIso}</dd>
            </dl>
          </div>

          <div className="p-4 jk-surface space-y-2.5">
            <h2 className="font-mono-jk text-xs font-extrabold uppercase pb-2" style={{ borderBlockEnd: 'var(--border)' }}>Byte & Hash Metrics</h2>
            <dl className="grid grid-cols-2 gap-2 text-xs font-mono-jk">
              <dt className="text-[var(--ink-muted)]">Shannon Entropy</dt><dd className="font-bold text-end">{report.entropyBitsPerByte} / 8.00 bits/B</dd>
              <dt className="text-[var(--ink-muted)]">Printable ASCII</dt><dd className="font-bold text-end">{report.printableRatioPct}%</dd>
              <dt className="text-[var(--ink-muted)]">Null Bytes</dt><dd className="font-bold text-end">{report.nullByteRatioPct}%</dd>
              {report.lineCountSample !== null && (
                <>
                  <dt className="text-[var(--ink-muted)]">Lines (sample)</dt>
                  <dd className="font-bold text-end">{report.lineCountSample}</dd>
                </>
              )}
            </dl>
            <div className="pt-2 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-mono-jk text-[11px] text-[var(--ink-muted)] uppercase">SHA-256</span>
                <button type="button" onClick={() => void copySha()} className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer">
                  {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <div className="p-2 bg-[var(--bg-subtle)] rounded font-mono-jk text-[11px] break-all flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#047857]" aria-hidden="true" />
                <span>{report.sha256}</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-8 jk-surface text-center text-sm text-[var(--ink-muted)]">
          Select a file or click Load Sample to inspect magic signatures, Shannon entropy, printable ratio, and SHA-256 digest.
        </div>
      )}
    </div>
  );
}
