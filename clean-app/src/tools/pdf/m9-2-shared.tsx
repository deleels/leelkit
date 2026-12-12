import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Download, FileUp, Play } from 'lucide-react';
import {
  createSamplePdfBytes,
  formatFileBytes,
  renderPdfPagesToImages,
  type RenderedPdfPageImage
} from '../../engines/pdf-convert';
import { downloadPdfBytes, readFileBytes } from './m9-1-shared';

export interface LoadedPdfDoc {
  fileName: string;
  bytes: Uint8Array;
}

export interface BuiltPdfPreview {
  fileName: string;
  bytes: Uint8Array;
  pageCount: number;
  summary: string;
  thumbs: RenderedPdfPageImage[];
}

export function revokeThumbs(thumbs: RenderedPdfPageImage[]) {
  thumbs.forEach((t) => URL.revokeObjectURL(t.previewUrl));
}

export async function buildPreviewFromPdfBytes(
  fileName: string,
  bytes: Uint8Array,
  pageCount: number,
  summary: string
): Promise<BuiltPdfPreview> {
  let thumbs: RenderedPdfPageImage[] = [];
  if (typeof document !== 'undefined') {
    try {
      const rendered = await renderPdfPagesToImages(bytes, fileName, {
        format: 'png',
        scale: 0.9,
        pageRange: pageCount > 12 ? '1-12' : ''
      });
      thumbs = rendered.pages;
    } catch {
      thumbs = [];
    }
  }
  return { fileName, bytes, pageCount, summary, thumbs };
}

export function usePdfBytesSource(options: {
  initialFile?: File | null;
  onClearInitialFile?: () => void;
  onLoaded: (doc: LoadedPdfDoc) => Promise<void> | void;
}) {
  const { initialFile, onClearInitialFile, onLoaded } = options;
  const [doc, setDoc] = useState<LoadedPdfDoc | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const handledInitialRef = useRef<File | null>(null);
  const onLoadedRef = useRef(onLoaded);
  onLoadedRef.current = onLoaded;

  const loadBytes = useCallback(async (bytes: Uint8Array, fileName: string) => {
    setLoading(true);
    setError(null);
    const next: LoadedPdfDoc = { bytes, fileName };
    setDoc(next);
    try {
      await onLoadedRef.current(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process PDF document.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadFile = useCallback(
    async (file: File) => {
      try {
        const bytes = await readFileBytes(file);
        await loadBytes(bytes, file.name || 'document.pdf');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to read PDF file.');
      }
    },
    [loadBytes]
  );

  const loadSample = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const bytes = await createSamplePdfBytes();
      await loadBytes(bytes, 'leelkit-sample.pdf');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate sample PDF.');
      setLoading(false);
    }
  }, [loadBytes]);

  useEffect(() => {
    if (initialFile && initialFile !== handledInitialRef.current) {
      handledInitialRef.current = initialFile;
      void loadFile(initialFile).finally(() => onClearInitialFile?.());
    }
  }, [initialFile, loadFile, onClearInitialFile]);

  return { doc, loading, error, setError, setLoading, loadFile, loadSample };
}

export function ErrorAlertBanner({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="p-3 bg-[var(--accent-danger)] text-[#111111] font-mono-jk text-xs font-bold flex items-center gap-2"
      style={{ border: 'var(--border-on-accent)', borderRadius: 'var(--radius-sm)' }}
    >
      <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{error}</span>
    </div>
  );
}

export function FromPdfToolbar({
  doc,
  loading,
  error,
  onPickFile,
  onLoadSample,
  extraActions
}: {
  doc: LoadedPdfDoc | null;
  loading: boolean;
  error: string | null;
  onPickFile: (file: File) => void;
  onLoadSample: () => void;
  extraActions?: ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,application/pdf"
        aria-label="Choose PDF file"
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
          onClick={() => inputRef.current?.click()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-60"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Choose PDF</span>
        </button>

        <button
          type="button"
          onClick={onLoadSample}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-60"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Load Sample PDF</span>
        </button>

        {doc && (
          <span
            data-testid="pdf-source-meta"
            className="jk-pill bg-[var(--bg-subtle)] text-[var(--ink)]"
          >
            {doc.fileName} · {formatFileBytes(doc.bytes.byteLength)}
          </span>
        )}

        {extraActions && <div className="ms-auto flex flex-wrap items-center gap-2">{extraActions}</div>}
      </div>

      <ErrorAlertBanner error={error} />
    </div>
  );
}

export function EmptyDropPrompt({
  title,
  subtitle,
  sampleLabel,
  onPickFile,
  onLoadSample
}: {
  title: string;
  subtitle: string;
  sampleLabel: string;
  onPickFile?: (file: File) => void;
  onLoadSample: () => void;
}) {
  const [dragOver, setDragOver] = useState(false);

  return (
    <div
      data-drag-over={dragOver}
      onDragOver={(e) => {
        if (!onPickFile) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        if (!onPickFile) return;
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer.files?.[0];
        if (file) onPickFile(file);
      }}
      className="p-8 jk-dropzone-striped text-center space-y-3"
    >
      <p className="text-base font-extrabold">{title}</p>
      <p className="font-mono-jk text-xs">{subtitle}</p>
      <button
        type="button"
        onClick={onLoadSample}
        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold bg-white text-[#111111] jk-tactile-sm cursor-pointer"
        style={{ borderRadius: 'var(--radius-sm)' }}
      >
        <Play className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{sampleLabel}</span>
      </button>
    </div>
  );
}

export function PdfOutputSection({ preview }: { preview: BuiltPdfPreview | null }) {
  if (!preview) return null;
  return (
    <div className="space-y-3">
      <div
        data-testid="pdf-result-summary"
        className="p-4 jk-surface bg-[var(--surface-raised)] flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-start gap-2.5">
          <CheckCircle2 className="w-5 h-5 shrink-0 text-[#047857] mt-0.5" aria-hidden="true" />
          <div className="space-y-0.5">
            <div className="text-sm font-extrabold">{preview.fileName}</div>
            <div className="font-mono-jk text-xs text-[var(--ink-muted)]">
              {preview.summary} · {preview.pageCount} {preview.pageCount === 1 ? 'page' : 'pages'} ·{' '}
              {formatFileBytes(preview.bytes.byteLength)}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => downloadPdfBytes(preview.fileName, preview.bytes, 'application/pdf')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Download PDF</span>
        </button>
      </div>

      {preview.thumbs.length > 0 && (
        <div
          data-testid="pdf-preview-pages"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
        >
          {preview.thumbs.map((t) => (
            <div key={t.pageNumber} className="p-2.5 jk-surface space-y-1.5">
              <div className="flex items-center justify-between font-mono-jk text-[11px] font-bold">
                <span>Page {t.pageNumber}</span>
                <span className="text-[var(--ink-muted)]">
                  {t.width}×{t.height}
                </span>
              </div>
              <div className="bg-[var(--bg-subtle)] border border-[var(--line-strong)] rounded p-1.5 flex items-center justify-center">
                <img
                  src={t.previewUrl}
                  alt={`PDF preview page ${t.pageNumber}`}
                  className="max-h-64 w-auto object-contain"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
