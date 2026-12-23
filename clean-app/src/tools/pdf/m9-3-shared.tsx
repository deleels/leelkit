import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Download, FileUp } from 'lucide-react';
import {
  createSampleEncryptedPdf,
  createSamplePdf,
  formatBytes
} from '../../engines/pdf-inspect-crypto';
import { FileDrop } from '../../components/shell/FileDrop';
import { tx } from '../../i18n/ui';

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
      setError(err instanceof Error ? err.message : tx('Unable to read PDF file.'));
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
        setError(err instanceof Error ? err.message : tx('Failed to build sample PDF.'));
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
      setError(err instanceof Error ? err.message : tx('Failed to build encrypted sample PDF.'));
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
  hasPdf: boolean;
  fileName?: string;
  sizeBytes?: number;
  onDownload?: () => void;
  downloadLabel?: string;
  extraActions?: ReactNode;
}

export function PdfUploadBar({
  onPickFile,
  hasPdf,
  fileName,
  sizeBytes,
  onDownload,
  downloadLabel = 'Download PDF',
  extraActions
}: PdfToolbarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  // Without a file the drop area below does this job.
  if (!hasPdf) return null;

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
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FileUp className="w-4 h-4" aria-hidden="true" />
          <span>{tx('Choose PDF')}</span>
        </button>

        {hasPdf && fileName && (
          <span className="jk-pill bg-[var(--bg-subtle)] text-[11px]">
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
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer disabled:opacity-50"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>{tx(downloadLabel)}</span>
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
  sampleLabel = 'Load Sample PDF',
  encryptedSampleLabel = 'Load Sample Encrypted PDF'
}: {
  onPickFile: (file: File) => void;
  onLoadSample: () => void;
  onLoadSampleEncrypted?: () => void;
  sampleLabel?: string;
  encryptedSampleLabel?: string;
}) {
  return (
    <FileDrop
      title={tx('Drop a PDF here')}
      chooseLabel={tx('Choose PDF')}
      accept="application/pdf,.pdf"
      onFiles={([file]) => onPickFile(file)}
      samples={[
        { label: tx(sampleLabel), onClick: onLoadSample },
        ...(onLoadSampleEncrypted ? [{ label: tx(encryptedSampleLabel), onClick: onLoadSampleEncrypted }] : [])
      ]}
    />
  );
}
