import { useRef, useState, type ReactNode } from 'react';
import { Download, FileUp, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  generateSamplePdf,
  inspectPdfMetadata,
  renderPdfThumbnails,
  type PdfMetadataInfo,
  type PdfThumbnailItem,
  type SamplePdfVariant
} from '../../engines/pdf-assembly';
import { openFile, useCarriedFile, usePicking } from '../../state/picked-file';
import { useJob } from '../../state/job';
import { useToolShell } from '../../components/shell/ToolShell';
import { useOfferResult } from '../../state/tool-result';
import { FileDrop } from '../../components/shell/FileDrop';
import { saveFile } from '../../state/save-file';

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
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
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
  const { reading, refusal } = usePicking();

  const load = (read: () => Promise<Uint8Array>, name: string) =>
    openFile(async () => buildPdfSession(await read(), name, renderThumbs), (next) => {
      setSession(next);
      onLoaded?.(next);
    });
  const loadFile = (file: File) => load(() => readFileBytes(file), file.name || 'document.pdf');
  const loadSample = () => load(() => generateSamplePdf(sampleVariant), sampleName);
  useCarriedFile(initialFile, onClearInitialFile, (file) => void loadFile(file));

  return { session, loading: reading > 0, refusal, loadFile, loadSample };
}

export interface PageTask {
  bytes: Uint8Array;
  suffix: string;
  summary: (m: PdfMetadataInfo) => string;
  status: (m: PdfMetadataInfo) => string;
}

export function usePageTool(
  props: { initialFile?: File | null; onClearInitialFile?: () => void },
  settings: readonly unknown[],
  opts: { sampleVariant?: SamplePdfVariant; sampleName?: string; onLoaded?: (session: LoadedPdfSession) => void } = {}
) {
  const { setStatusText } = useToolShell();
  const { refusal, ...loader } = useSinglePdfLoader({
    ...props,
    ...opts,
    onLoaded: (loaded) => {
      setStatusText(`Loaded ${loaded.fileName} (${loaded.meta.pageCount} pages)`);
      opts.onLoaded?.(loaded);
    }
  });
  const { session } = loader;
  const job = useJob<PdfOutputState & { status: string }>(session, settings);

  const runJob = (task: (session: LoadedPdfSession) => Promise<PageTask>) => {
    if (!session) return;
    void job.run(async () => {
      const { bytes, suffix, summary, status } = await task(session);
      const meta = await inspectPdfMetadata(bytes);
      return { fileName: deriveOutputName(session.fileName, suffix), bytes, pageCount: meta.pageCount, summary: summary(meta), status: status(meta) };
    }, ({ status }) => setStatusText(status));
  };

  return { ...loader, busy: job.busy, error: refusal ?? job.error, output: job.result, runJob };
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
          title="Drop a PDF here"
          chooseLabel="Choose PDF"
          inputLabel="Choose PDF file"
          accept=".pdf,application/pdf"
          disabled={loading}
          onFiles={([file]) => onPickFile(file)}
          samples={[{ label: sampleLabel, onClick: onLoadSample }]}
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
          aria-label="Choose PDF"
          title="Choose PDF"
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
          {session.fileName} · {session.meta.pageCount} pages · {formatPdfBytes(session.bytes.byteLength)}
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
            {output.summary} · {output.pageCount} {output.pageCount === 1 ? 'page' : 'pages'} ·{' '}
            {formatPdfBytes(output.bytes.byteLength)}
          </div>
        </div>
      </div>

      <button
        type="button"
        aria-label="Download Output"
        title="Download Output"
        onClick={() => saveFile(output.bytes, output.fileName, output.mime ?? 'application/pdf')}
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
          alt={`Page ${pageNumber}`}
          className="max-w-full max-h-full object-contain transition-transform duration-150"
          style={{ transform: `rotate(${rotation}deg) scale(${rotation % 180 === 0 ? 1 : 0.75})` }}
        />
      ) : (
        <div
          className="text-xs font-semibold text-[var(--ink)] transition-transform duration-150"
          style={{ transform: `rotate(${rotation}deg)` }}
        >
          PAGE {pageNumber}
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
