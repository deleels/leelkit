import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Download, FileUp } from 'lucide-react';
import {
  createSampleEncryptedPdf,
  createSamplePdf,
  formatBytes
} from '../../engines/pdf-inspect-crypto';
import { useFilePick } from '../../state/picked-file';
import { FileDrop } from '../../components/shell/FileDrop';

export function usePdfInput(
  initialFile: File | null | undefined,
  onClearInitialFile: (() => void) | undefined,
  check: (bytes: Uint8Array) => Promise<unknown>
) {
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState('document.pdf');
  const { error, setError, pick } = useFilePick();
  const loadedRef = useRef<File | null>(null);

  const load = useCallback((read: () => Promise<Uint8Array>, name: string) =>
    pick(async () => {
      const next = await read();
      await check(next);
      return next;
    }, (next) => {
      setBytes(next);
      setFileName(name);
    }), [pick, check]);

  const loadFromFile = useCallback(
    (file: File) => load(async () => new Uint8Array(await file.arrayBuffer()), file.name || 'document.pdf'),
    [load]
  );
  const loadSample = useCallback(
    (variant: 'report' | 'deck' | 'metadata' | 'modified' = 'report') => load(() => createSamplePdf(variant), `sample-${variant}.pdf`),
    [load]
  );
  const loadSampleEncrypted = useCallback(() => load(() => createSampleEncryptedPdf('leelkit'), 'sample-protected.pdf'), [load]);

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
          aria-label="Choose PDF"
          title="Choose PDF"
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FileUp className="w-4 h-4" aria-hidden="true" />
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
            aria-label={downloadLabel}
            title={downloadLabel}
            type="button"
            disabled={!hasPdf}
            onClick={onDownload}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer disabled:opacity-50"
            style={{ borderRadius: 'var(--radius-sm)' }}
          >
            <Download className="w-4 h-4" aria-hidden="true" />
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
      title="Drop a PDF here"
      chooseLabel="Choose PDF"
      accept="application/pdf,.pdf"
      onFiles={([file]) => onPickFile(file)}
      samples={[
        { label: sampleLabel, onClick: onLoadSample },
        ...(onLoadSampleEncrypted ? [{ label: encryptedSampleLabel, onClick: onLoadSampleEncrypted }] : [])
      ]}
    />
  );
}
