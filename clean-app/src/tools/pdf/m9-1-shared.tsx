import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Download, FileUp, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  generateSamplePdf,
  inspectPdfMetadata,
  renderPdfThumbnails,
  type PdfMetadataInfo,
  type PdfThumbnailItem,
  type SamplePdfVariant
} from '../../engines/pdf-assembly';
import { useOfferResult } from '../../state/tool-result';
import { FileDrop } from '../../components/shell/FileDrop';
import { tx } from '../../i18n/ui';

export interface LoadedPdfSession {
  fileName: string;
  bytes: Uint8Array;
  meta: PdfMetadataInfo;
  thumbnails: PdfThumbnailItem[];
}

export interface PdfOutputState {
  fileName: string;
  bytes: Uint8Array;
  pageCount: number;
  summary: string;
  mime?: string;
}

export function formatPdfBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function downloadPdfBytes(
  fileName: string,
  bytes: Uint8Array,
  mime = 'application/pdf'
): void {
  const blob = new Blob([new Uint8Array(bytes)], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export function deriveOutputName(inputName: string, suffix: string, ext = 'pdf'): string {
  const stem = (inputName || 'document').replace(/\.pdf$/i, '');
  return `${stem}-${suffix}.${ext}`;
}

export async function readFileBytes(file: File): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === 'function') {
    return new Uint8Array(await file.arrayBuffer());
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array((reader.result as ArrayBuffer) || new ArrayBuffer(0)));
    reader.onerror = () => reject(reader.error ?? new Error(tx('Failed to read file')));
    reader.readAsArrayBuffer(file);
  });
}

export async function buildPdfSession(
  bytes: Uint8Array,
  fileName: string,
  renderThumbs = true
): Promise<LoadedPdfSession> {
  const meta = await inspectPdfMetadata(bytes);
  let thumbnails: PdfThumbnailItem[] = [];
  if (renderThumbs && typeof document !== 'undefined') {
    try {
      thumbnails = await renderPdfThumbnails(bytes, { maxPages: 60, targetWidth: 160 });
    } catch {
      thumbnails = [];
    }
  }
  return { fileName, bytes, meta, thumbnails };
}

export function useSinglePdfLoader(options: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
  sampleVariant?: SamplePdfVariant;
  sampleName?: string;
  renderThumbs?: boolean;
  onLoaded?: (session: LoadedPdfSession) => void;
}) {
  const {
    initialFile,
    onClearInitialFile,
    sampleVariant = 'standard',
    sampleName = 'sample.pdf',
    renderThumbs = true,
    onLoaded
  } = options;

  const [session, setSession] = useState<LoadedPdfSession | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadBytes = useCallback(
    async (bytes: Uint8Array, name: string) => {
      setLoading(true);
      setError(null);
      try {
        const next = await buildPdfSession(bytes, name, renderThumbs);
        setSession(next);
        onLoaded?.(next);
        return next;
      } catch (err) {
        const msg = err instanceof Error ? err.message : tx('Unable to parse PDF document.');
        setError(msg);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [onLoaded, renderThumbs]
  );

  const loadFile = useCallback(
    async (file: File) => {
      const bytes = await readFileBytes(file);
      return loadBytes(bytes, file.name || 'document.pdf');
    },
    [loadBytes]
  );

  const loadSample = useCallback(async () => {
    const bytes = await generateSamplePdf(sampleVariant);
    return loadBytes(bytes, sampleName);
  }, [loadBytes, sampleName, sampleVariant]);

  useEffect(() => {
    if (!initialFile) return;
    void loadFile(initialFile).then(() => onClearInitialFile?.());
  }, [initialFile, loadFile, onClearInitialFile]);

  return { session, loading, error, setError, loadFile, loadBytes, loadSample };
}

export function PdfSourceToolbar({
  session,
  loading,
  error,
  onPickFile,
  onLoadSample,
  sampleLabel = 'Load Sample PDF',
  extraActions
}: {
  session: LoadedPdfSession | null;
  loading: boolean;
  error: string | null;
  onPickFile: (file: File) => void;
  onLoadSample: () => void;
  sampleLabel?: string;
  extraActions?: ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  if (!session) {
    return (
      <div className="space-y-3" data-awaiting-file>
        <FileDrop
          title={tx('Drop a PDF here')}
          chooseLabel={tx('Choose PDF')}
          inputLabel={tx('Choose PDF file')}
          accept=".pdf,application/pdf"
          disabled={loading}
          onFiles={([file]) => onPickFile(file)}
          samples={[{ label: tx(sampleLabel), onClick: onLoadSample }]}
        />
        {error && <p role="alert" className="p-3 rounded-lg bg-[var(--accent-danger)] text-[0.8125rem]">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,application/pdf"
        aria-label={tx('Choose PDF file')}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onPickFile(file);
          e.target.value = '';
        }}
      />

      <div className="p-4 jk-surface flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          aria-label={tx('Choose PDF')}
          title={tx('Choose PDF')}
          onClick={() => inputRef.current?.click()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[0.8125rem] font-semibold bg-white text-[var(--ink)] jk-tactile-sm cursor-pointer disabled:opacity-60"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FileUp className="w-4 h-4" aria-hidden="true" />
        </button>

        <span
          data-testid="pdf-source-meta"
          className="jk-pill bg-[var(--bg-subtle)] text-[var(--ink)]"
        >
          {session.fileName} · {session.meta.pageCount} {tx('pages ·')} {formatPdfBytes(session.bytes.byteLength)}
        </span>

        {extraActions && <div className="ms-auto flex flex-wrap items-center gap-2">{extraActions}</div>}
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 bg-[var(--accent-danger)] text-[var(--ink)] text-xs font-medium flex items-center gap-2"
          style={{ border: 'var(--border-on-accent)', borderRadius: 'var(--radius-sm)' }}
        >
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

export function PdfOutputCard({
  output,
  testId = 'pdf-result-summary'
}: {
  output: PdfOutputState | null;
  testId?: string;
}) {
  useOfferResult(output?.bytes, output?.fileName ?? '', output?.mime ?? 'application/pdf');
  if (!output) return null;
  return (
    <div
      data-testid={testId}
      className="p-4 jk-surface bg-[var(--surface-raised)] flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex items-start gap-2.5">
        <CheckCircle2 className="w-5 h-5 shrink-0 text-[var(--ok-text)] mt-0.5" aria-hidden="true" />
        <div className="space-y-0.5">
          <div className="text-sm font-semibold">{output.fileName}</div>
          <div className="text-xs text-[var(--ink-muted)]">
            {output.summary} · {output.pageCount} {output.pageCount === 1 ? tx('page') : tx('pages')} ·{' '}
            {formatPdfBytes(output.bytes.byteLength)}
          </div>
        </div>
      </div>

      <button
        type="button"
        aria-label={tx('Download Output')}
        title={tx('Download Output')}
        onClick={() => downloadPdfBytes(output.fileName, output.bytes, output.mime ?? 'application/pdf')}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[0.8125rem] font-semibold bg-[var(--accent)] text-white jk-tactile-sm cursor-pointer"
        style={{ borderRadius: 'var(--radius-sm)' }}
      >
        <Download className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export function PdfPageThumbPreview({
  thumb,
  pageNumber,
  rotation = 0,
  badge
}: {
  thumb?: PdfThumbnailItem;
  pageNumber: number;
  rotation?: number;
  badge?: string;
}) {
  return (
    <div
      className="relative aspect-[3/4] w-full bg-white border border-[var(--line-strong)] flex items-center justify-center overflow-hidden"
      style={{ borderRadius: 'var(--radius-sm)' }}
    >
      {thumb?.dataUrl ? (
        <img
          src={thumb.dataUrl}
          alt={tx('Page {pageNumber}', { pageNumber })}
          className="max-w-full max-h-full object-contain transition-transform duration-150"
          style={{ transform: `rotate(${rotation}deg)` }}
        />
      ) : (
        <div
          className="text-xs font-semibold text-[var(--ink)] transition-transform duration-150"
          style={{ transform: `rotate(${rotation}deg)` }}
        >
          {tx('PAGE')} {pageNumber}
        </div>
      )}
      {badge && (
        <span className="absolute top-1.5 inset-inline-end-1.5 px-1.5 py-0.5 text-[10px] font-semibold bg-[var(--accent-primary)] text-[var(--ink)] border border-[var(--line-strong)] rounded">
          {badge}
        </span>
      )}
    </div>
  );
}
