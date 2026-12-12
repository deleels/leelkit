import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Download, FileUp, Lock, Sparkles } from 'lucide-react';
import {
  createSampleEncryptedPdf,
  createSamplePdf,
  formatBytes
} from '../../engines/pdf-inspect-crypto';

export interface LoadedPdfState {
  bytes: Uint8Array | null;
  fileName: string;
  sizeBytes: number;
  isLoading: boolean;
  error: string | null;
}

export function usePdfInput(
  initialFile?: File | null,
  onClearInitialFile?: () => void
) {
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState('document.pdf');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadedRef = useRef<File | null>(null);

  const loadFromFile = useCallback(async (file: File) => {
    setIsLoading(true);
    setError(null);
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      setBytes(buf);
      setFileName(file.name || 'document.pdf');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read PDF file.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadSample = useCallback(
    async (variant: 'report' | 'deck' | 'metadata' | 'modified' = 'report') => {
      setIsLoading(true);
      setError(null);
      try {
        const sampleBytes = await createSamplePdf(variant);
        setBytes(sampleBytes);
        setFileName(`sample-${variant}.pdf`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to build sample PDF.');
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const loadSampleEncrypted = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const encBytes = await createSampleEncryptedPdf('leelkit', 'leelkit-owner');
      setBytes(encBytes);
      setFileName('sample-protected.pdf');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build encrypted sample PDF.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialFile && initialFile !== loadedRef.current) {
      loadedRef.current = initialFile;
      void loadFromFile(initialFile).finally(() => onClearInitialFile?.());
    }
  }, [initialFile, loadFromFile, onClearInitialFile]);

  return {
    bytes,
    fileName,
    sizeBytes: bytes?.byteLength ?? 0,
    isLoading,
    error,
    setError,
    loadFromFile,
    loadSample,
    loadSampleEncrypted
  };
}

export interface PdfToolbarProps {
  onPickFile: (file: File) => void;
  onLoadSample: () => void;
  sampleLabel?: string;
  onLoadSampleEncrypted?: () => void;
  encryptedSampleLabel?: string;
  hasPdf: boolean;
  fileName?: string;
  sizeBytes?: number;
  onDownload?: () => void;
  downloadLabel?: string;
  extraActions?: ReactNode;
}

export function PdfUploadBar({
  onPickFile,
  onLoadSample,
  sampleLabel = 'Load Sample PDF',
  onLoadSampleEncrypted,
  encryptedSampleLabel = 'Load Sample Encrypted PDF',
  hasPdf,
  fileName,
  sizeBytes,
  onDownload,
  downloadLabel = 'Download PDF',
  extraActions
}: PdfToolbarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-[var(--surface)] jk-surface">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onPickFile(file);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FileUp className="w-4 h-4" aria-hidden="true" />
          <span>Choose PDF</span>
        </button>

        <button
          type="button"
          onClick={onLoadSample}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--bg-subtle)] text-[var(--ink)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{sampleLabel}</span>
        </button>

        {onLoadSampleEncrypted && (
          <button
            type="button"
            onClick={onLoadSampleEncrypted}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{encryptedSampleLabel}</span>
          </button>
        )}

        {hasPdf && fileName && (
          <span className="jk-pill bg-[var(--bg-subtle)] font-mono-jk text-[11px]">
            {fileName} {sizeBytes ? `· ${formatBytes(sizeBytes)}` : ''}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {extraActions}
        {onDownload && (
          <button
            type="button"
            disabled={!hasPdf}
            onClick={onDownload}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-50"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>{downloadLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
}

export function EmptyPdfDropPrompt({
  onPickFile,
  onLoadSample,
  onLoadSampleEncrypted,
  title = 'Drop a PDF file here or load a sample PDF to begin',
  sampleLabel = 'Load Sample PDF',
  encryptedSampleLabel = 'Load Sample Encrypted PDF'
}: {
  onPickFile: (file: File) => void;
  onLoadSample: () => void;
  onLoadSampleEncrypted?: () => void;
  title?: string;
  sampleLabel?: string;
  encryptedSampleLabel?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  return (
    <div
      data-drag-over={dragOver ? 'true' : 'false'}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer.files?.[0];
        if (file) onPickFile(file);
      }}
      className="p-8 text-center bg-[var(--bg-subtle)] jk-surface space-y-4"
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onPickFile(file);
          e.target.value = '';
        }}
      />
      <p className="text-sm font-extrabold">{title}</p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="px-4 py-2 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          Choose PDF File
        </button>
        <button
          type="button"
          onClick={onLoadSample}
          className="px-4 py-2 text-xs font-bold bg-[var(--surface)] text-[var(--ink)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          {sampleLabel}
        </button>
        {onLoadSampleEncrypted && (
          <button
            type="button"
            onClick={onLoadSampleEncrypted}
            className="px-4 py-2 text-xs font-bold bg-[var(--accent-danger)] text-[#111111] jk-tactile-sm cursor-pointer"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            {encryptedSampleLabel}
          </button>
        )}
      </div>
    </div>
  );
}
